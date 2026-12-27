#include "OctaneVegetation.h"
#include "Async/Async.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/AssetManager.h"
#include "Engine/StaticMesh.h"
#include "Engine/StreamableManager.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "HAL/PlatformTime.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include <atomic>

namespace
{
// Matches KIND and RECORD in Tools/planting.py.
struct FKind { char Asset[128]; float Fade, Cull; int32 bShadow, bDistanceField; };
struct FPlant { uint32 Kind; float X, Y, Z, Pitch, Yaw, Roll, Scale; };
struct FHeader { char Magic[4]; int32 Kinds, Plants; };
static_assert(sizeof(FKind)==144 && sizeof(FPlant)==32 && sizeof(FHeader)==12);

struct FPlantKind
{
    FString Asset;
    float Fade = 0, Cull = 0;
    bool bShadow = false, bDistanceField = false;
    TArray<FTransform> Placement;

    FString ObjectPath() const
    {
        return Asset + TEXT(".") + FPaths::GetBaseFilename(Asset);
    }
};

struct FParsed
{
    TArray<FPlantKind> Kinds;
    int32 Plants = 0;
    FString Error;
};

using FParsedPtr = TSharedPtr<FParsed, ESPMode::ThreadSafe>;
using FCancelFlag = TSharedPtr<std::atomic_bool, ESPMode::ThreadSafe>;

FString PlantingPath(const FString& Course)
{
    return FPaths::ProjectContentDir()/TEXT("Generated/Data")/Course/TEXT("Vegetation.bin");
}

// No UObjects or world pointers are accessed here; safe on a worker thread.
FParsedPtr Parse(const FString& Path, const FCancelFlag& Cancel)
{
    FParsedPtr Result = MakeShared<FParsed, ESPMode::ThreadSafe>();
    TArray<uint8> Bytes;
    FHeader Header{};
    if (FFileHelper::LoadFileToArray(Bytes, *Path) && Bytes.Num() >= int32(sizeof Header))
        FMemory::Memcpy(&Header, Bytes.GetData(), sizeof Header);
    if (FMemory::Memcmp(Header.Magic, "OVG1", 4) != 0 || Header.Kinds < 0 || Header.Plants < 0 ||
        int64(Bytes.Num()) != int64(sizeof Header) + int64(Header.Kinds)*sizeof(FKind) + int64(Header.Plants)*sizeof(FPlant))
    {
        Result->Error = FString::Printf(TEXT("Missing or damaged planting %s; run Tools/bake_track.py"), *Path);
        return Result;
    }

    Result->Kinds.SetNum(Header.Kinds);
    for (int32 K = 0; K < Header.Kinds; ++K)
    {
        FKind Kind;
        FMemory::Memcpy(&Kind, Bytes.GetData() + sizeof Header + K*sizeof(FKind), sizeof Kind);
        Kind.Asset[sizeof Kind.Asset - 1] = '\0';
        auto& Out = Result->Kinds[K];
        Out.Asset = ANSI_TO_TCHAR(Kind.Asset);
        Out.Fade = Kind.Fade;
        Out.Cull = Kind.Cull;
        Out.bShadow = Kind.bShadow != 0;
        Out.bDistanceField = Kind.bDistanceField != 0;
    }
    const uint8* Plants = Bytes.GetData() + sizeof Header + Header.Kinds*sizeof(FKind);
    for (int32 I = 0; I < Header.Plants; ++I)
    {
        if ((I & 1023) == 0 && Cancel && Cancel->load(std::memory_order_relaxed))
            return nullptr;
        FPlant P;
        FMemory::Memcpy(&P, Plants + I*sizeof(FPlant), sizeof P);
        if (P.Kind >= uint32(Header.Kinds))
        {
            Result->Error = FString::Printf(TEXT("Unknown plant kind %u in %s"), P.Kind, *Path);
            return Result;
        }
        Result->Kinds[P.Kind].Placement.Emplace(FRotator(P.Pitch,P.Yaw,P.Roll), FVector(P.X,P.Y,P.Z), FVector(P.Scale));
    }
    Result->Plants = Header.Plants;
    return Result;
}

// Cull ranges are relative to the authored vegetation data, never cumulative.
TMap<TWeakObjectPtr<UInstancedStaticMeshComponent>,FIntPoint> AuthoredCull;
TMap<TWeakObjectPtr<UWorld>,float> FoliageScale;
float PlantScale(UWorld* World){const auto* Found=FoliageScale.Find(TWeakObjectPtr<UWorld>(World));return Found?*Found:1.f;}
AActor* MakeOwner(UWorld& World)
{
    AActor* Owner = World.SpawnActor<AActor>();
    if (!Owner) return nullptr;
    USceneComponent* Root = NewObject<USceneComponent>(Owner, TEXT("VegetationRoot"));
    Owner->SetRootComponent(Root);
    Owner->AddInstanceComponent(Root);
    Root->RegisterComponent();
    return Owner;
}

UInstancedStaticMeshComponent* MakeBatch(AActor& Owner, UStaticMesh& Mesh, const FPlantKind& Kind, int32 Index)
{
    auto* Batch = NewObject<UInstancedStaticMeshComponent>(&Owner, FName(*FString::Printf(TEXT("%s_%d"), *Mesh.GetName(), Index)));
    Owner.AddInstanceComponent(Batch);
    Batch->SetupAttachment(Owner.GetRootComponent());
    Batch->SetStaticMesh(&Mesh);
    Batch->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Batch->SetCanEverAffectNavigation(false);
    if (Kind.Cull > 0){AuthoredCull.Add(Batch,FIntPoint(FMath::RoundToInt(Kind.Fade),FMath::RoundToInt(Kind.Cull)));const float Scale=PlantScale(Owner.GetWorld());Batch->SetCullDistances(FMath::RoundToInt(Kind.Fade*Scale),FMath::RoundToInt(Kind.Cull*Scale));}
    // Grass relies on screen-space contact shadows; the small live mirror omits it.
    Batch->SetCastShadow(Kind.bShadow);
    Batch->SetHiddenInSceneCapture(!Kind.bShadow);
    Batch->SetAffectDistanceFieldLighting(Kind.bDistanceField);
    Batch->bAffectDynamicIndirectLighting = Kind.bShadow;
    return Batch;
}
}

void OctaneVegetation::ApplyQuality(UWorld& World,int32 Level){
    check(IsInGameThread());static constexpr float Scales[]={.42f,.70f,1.f,1.15f,1.30f};
    const float Scale=Scales[FMath::Clamp(Level,0,4)];
    for(auto It=FoliageScale.CreateIterator();It;++It)if(!It.Key().IsValid())It.RemoveCurrent();
    FoliageScale.Add(TWeakObjectPtr<UWorld>(&World),Scale);
    for(auto It=AuthoredCull.CreateIterator();It;++It){
        auto* Batch=It.Key().Get();if(!Batch){It.RemoveCurrent();continue;}if(Batch->GetWorld()!=&World)continue;
        int32 OldStart,OldEnd;Batch->GetCullDistances(OldStart,OldEnd);
        const int32 Start=FMath::RoundToInt(It.Value().X*Scale),End=FMath::RoundToInt(It.Value().Y*Scale);
        if(OldStart!=Start||OldEnd!=End)Batch->SetCullDistances(Start,End);
    }
}

struct OctaneVegetation::FPreparation::FImpl
{
    TWeakObjectPtr<UWorld> World;
    TWeakObjectPtr<AActor> Owner;
    TWeakObjectPtr<UInstancedStaticMeshComponent> Batch;
    FCancelFlag Canceled = MakeShared<std::atomic_bool, ESPMode::ThreadSafe>(false);
    TFuture<FParsedPtr> Parsing;
    FParsedPtr Parsed;
    TSharedPtr<FStreamableHandle> MeshLoad;
    EState State = EState::Loading;
    float Progress = 0.f;
    int32 KindIndex = 0, InstanceIndex = 0, Placed = 0;
    bool bMeshesReady = false;

    void Discard()
    {
        Canceled->store(true, std::memory_order_relaxed);
        if (MeshLoad) { MeshLoad->CancelHandle(); MeshLoad.Reset(); }
        if (AActor* Actor = Owner.Get())
            if (UWorld* OwningWorld = World.Get(); OwningWorld && !OwningWorld->bIsTearingDown && !Actor->IsActorBeingDestroyed())
                Actor->Destroy();
        Owner.Reset();
        Batch.Reset();
        Parsed.Reset();
        State = EState::Failed;
    }

    EState Fail(const FString& Message)
    {
        UE_LOG(LogTemp, Error, TEXT("OCTANE_VEGETATION: %s"), *Message);
        Discard();
        return State;
    }
};

OctaneVegetation::FPreparation::FPreparation(UWorld& World, const FString& Course)
    : Impl(MakeUnique<FImpl>())
{
    check(IsInGameThread());
    Impl->World = &World;
    const FString Path = PlantingPath(Course);
    const FCancelFlag Flag = Impl->Canceled;
    Impl->Parsing = Async(EAsyncExecution::ThreadPool, [Path, Flag] { return Parse(Path, Flag); });
}

OctaneVegetation::FPreparation::~FPreparation()
{
    if (Impl->State == EState::Loading) Cancel();
}

void OctaneVegetation::FPreparation::Cancel()
{
    check(IsInGameThread());
    Impl->Discard();
}

float OctaneVegetation::FPreparation::GetProgress() const { return Impl->Progress; }
int32 OctaneVegetation::FPreparation::GetPlaced() const { return Impl->Placed; }

OctaneVegetation::EState OctaneVegetation::FPreparation::Tick(float BudgetMS)
{
    check(IsInGameThread());
    FImpl& P = *Impl;
    if (P.State != EState::Loading) return P.State;
    UWorld* World = P.World.Get();
    if (!World || World->bIsTearingDown) return P.Fail(TEXT("World is no longer available"));

    if (!P.Parsed)
    {
        if (!P.Parsing.IsReady()) return P.State;
        P.Parsed = P.Parsing.Get();
        if (!P.Parsed) return P.Fail(TEXT("Planting preparation canceled"));
        if (!P.Parsed->Error.IsEmpty()) return P.Fail(P.Parsed->Error);

        TArray<FSoftObjectPath> Paths;
        for (const auto& Kind : P.Parsed->Kinds)
            if (!Kind.Placement.IsEmpty()) Paths.AddUnique(FSoftObjectPath(Kind.ObjectPath()));
        if (!Paths.IsEmpty())
        {
            P.MeshLoad = UAssetManager::GetStreamableManager().RequestAsyncLoad(MoveTemp(Paths));
            if (!P.MeshLoad) return P.Fail(TEXT("Unable to request vegetation meshes"));
        }
        P.Progress = 0.2f;
        return P.State;
    }

    if (!P.bMeshesReady)
    {
        if (P.MeshLoad && !P.MeshLoad->HasLoadCompleted())
        {
            P.Progress = FMath::Max(P.Progress, 0.2f + 0.25f*P.MeshLoad->GetProgress());
            return P.State;
        }
        for (const auto& Kind : P.Parsed->Kinds)
        {
            if (!Kind.Placement.IsEmpty() && !Cast<UStaticMesh>(FSoftObjectPath(Kind.ObjectPath()).ResolveObject()))
                return P.Fail(FString::Printf(TEXT("Missing scenery mesh %s"), *Kind.Asset));
        }
        P.bMeshesReady = true;
        P.Progress = 0.5f;
        return P.State;
    }

    if (!P.Owner.IsValid())
    {
        if (P.Placed != 0) return P.Fail(TEXT("Vegetation owner was destroyed"));
        AActor* Actor = MakeOwner(*World);
        if (!Actor) return P.Fail(TEXT("Unable to create vegetation owner"));
        P.Owner = Actor;
        Actor->SetActorHiddenInGame(true);
        return P.State;
    }

    constexpr int32 ChunkSize = 512;
    constexpr int32 MaxChunksPerTick = 4;
    const double Deadline = FPlatformTime::Seconds() + FMath::Max(BudgetMS, 0.1f)*0.001;
    int32 Chunks = 0;
    while (P.KindIndex < P.Parsed->Kinds.Num())
    {
        const auto& Kind = P.Parsed->Kinds[P.KindIndex];
        if (Kind.Placement.IsEmpty()) { ++P.KindIndex; continue; }
        if (!P.Batch.IsValid())
        {
            UStaticMesh* Mesh = Cast<UStaticMesh>(FSoftObjectPath(Kind.ObjectPath()).ResolveObject());
            if (!Mesh) return P.Fail(FString::Printf(TEXT("Missing scenery mesh %s"), *Kind.Asset));
            auto* Batch = MakeBatch(*P.Owner.Get(), *Mesh, Kind, P.KindIndex);
            P.Batch = Batch;
            // Allocate once. Populate before registration to avoid a proxy/scene update for each chunk.
            Batch->PreAllocateInstancesMemory(Kind.Placement.Num());
            return P.State;
        }

        if (P.InstanceIndex < Kind.Placement.Num())
        {
            const int32 Count = FMath::Min(ChunkSize, Kind.Placement.Num() - P.InstanceIndex);
            TArray<FTransform> Transforms;
            Transforms.Append(Kind.Placement.GetData() + P.InstanceIndex, Count);
            P.Batch->AddInstances(Transforms, false, false, false);
            P.InstanceIndex += Count;
            P.Placed += Count;
            P.Progress = 0.5f + 0.48f * float(P.Placed)/float(FMath::Max(P.Parsed->Plants, 1));
            if (++Chunks >= MaxChunksPerTick || FPlatformTime::Seconds() >= Deadline) return P.State;
        }
        else
        {
            // Registration is an engine operation that cannot be divided into smaller slices;
            // isolate it from the next batch and never register more than one kind per Tick.
            P.Batch->RegisterComponent();
            P.Batch.Reset();
            ++P.KindIndex;
            P.InstanceIndex = 0;
            return P.State;
        }
    }

    // Publish only once every plant is present. The world owns the actor/components;
    // the handle can be released without destroying successfully prepared scenery.
    P.Owner->SetActorHiddenInGame(false);
    if (P.MeshLoad) { P.MeshLoad->ReleaseHandle(); P.MeshLoad.Reset(); }
    P.Parsed.Reset();
    P.Progress = 1.f;
    P.State = EState::Ready;
    UE_LOG(LogTemp, Display, TEXT("OCTANE_VEGETATION %d instances"), P.Placed);
    return P.State;
}

int32 OctaneVegetation::Spawn(UWorld& World, const FString& Course)
{
    const FParsedPtr Parsed = Parse(PlantingPath(Course), nullptr);
    if (!Parsed || !Parsed->Error.IsEmpty())
    {
        if (Parsed) UE_LOG(LogTemp, Error, TEXT("%s"), *Parsed->Error);
        return 0;
    }
    AActor* Owner = MakeOwner(World);
    if (!Owner) return 0;
    int32 Placed = 0;
    for (int32 K = 0; K < Parsed->Kinds.Num(); ++K)
    {
        const auto& Kind = Parsed->Kinds[K];
        if (Kind.Placement.IsEmpty()) continue;
        UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, *Kind.ObjectPath());
        if (!Mesh)
        {
            UE_LOG(LogTemp, Error, TEXT("Missing scenery mesh %s"), *Kind.Asset);
            continue;
        }
        auto* Batch = MakeBatch(*Owner, *Mesh, Kind, K);
        Batch->RegisterComponent();
        Batch->AddInstances(Kind.Placement, false, false);
        Placed += Kind.Placement.Num();
    }
    UE_LOG(LogTemp, Display, TEXT("OCTANE_VEGETATION %d instances"), Placed);
    return Placed;
}
