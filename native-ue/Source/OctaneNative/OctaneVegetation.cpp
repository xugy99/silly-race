#include "OctaneVegetation.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

namespace {
// Matches KIND and RECORD in Tools/planting.py.
struct FKind {char Asset[128];float Fade,Cull;int32 bShadow,bDistanceField;};
struct FPlant {uint32 Kind;float X,Y,Z,Pitch,Yaw,Roll,Scale;};
struct FHeader {char Magic[4];int32 Kinds,Plants;};
static_assert(sizeof(FKind)==144&&sizeof(FPlant)==32&&sizeof(FHeader)==12);
}

int32 OctaneVegetation::Spawn(UWorld& World,const FString& Course){
    const FString Path=FPaths::ProjectContentDir()/TEXT("Generated/Data")/Course/TEXT("Vegetation.bin");TArray<uint8> Bytes;FHeader Header{};
    if(FFileHelper::LoadFileToArray(Bytes,*Path)&&Bytes.Num()>=int32(sizeof Header))FMemory::Memcpy(&Header,Bytes.GetData(),sizeof Header);
    if(FMemory::Memcmp(Header.Magic,"OVG1",4)!=0||Header.Kinds<0||Header.Plants<0||int64(Bytes.Num())!=int64(sizeof Header)+int64(Header.Kinds)*sizeof(FKind)+int64(Header.Plants)*sizeof(FPlant)){UE_LOG(LogTemp,Error,TEXT("Missing or damaged planting %s; run Tools/bake_track.py"),*Path);return 0;}
    const FKind* Kinds=reinterpret_cast<const FKind*>(Bytes.GetData()+sizeof Header);const FPlant* Plants=reinterpret_cast<const FPlant*>(Kinds+Header.Kinds);
    TArray<TArray<FTransform>> Placement;Placement.SetNum(Header.Kinds);
    for(int32 i=0;i<Header.Plants;++i){
        const FPlant& p=Plants[i];if(p.Kind>=uint32(Header.Kinds)){UE_LOG(LogTemp,Error,TEXT("Unknown plant kind %u in %s"),p.Kind,*Path);return 0;}
        Placement[p.Kind].Emplace(FRotator(p.Pitch,p.Yaw,p.Roll),FVector(p.X,p.Y,p.Z),FVector(p.Scale));
    }
    AActor* Owner=World.SpawnActor<AActor>();if(!Owner)return 0;
    USceneComponent* Root=NewObject<USceneComponent>(Owner,TEXT("VegetationRoot"));
    Owner->SetRootComponent(Root);Owner->AddInstanceComponent(Root);Root->RegisterComponent();
    int32 Placed=0;
    for(int32 k=0;k<Header.Kinds;++k){
        const FKind& Kind=Kinds[k];const FString Asset=ANSI_TO_TCHAR(Kind.Asset);if(Placement[k].IsEmpty())continue;
        UStaticMesh* Mesh=LoadObject<UStaticMesh>(nullptr,*(Asset+TEXT(".")+FPaths::GetBaseFilename(Asset)));
        if(!Mesh){UE_LOG(LogTemp,Error,TEXT("Missing scenery mesh %s"),*Asset);continue;}
        auto* Batch=NewObject<UInstancedStaticMeshComponent>(Owner,FName(*FString::Printf(TEXT("%s_%d"),*Mesh->GetName(),k)));
        Owner->AddInstanceComponent(Batch);Batch->SetupAttachment(Root);Batch->SetStaticMesh(Mesh);Batch->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        if(Kind.Cull>0)Batch->SetCullDistances(Kind.Fade,Kind.Cull);
        // Grass relies on screen-space contact shadows; per-blade shadow maps cost far more than they show.
        // The live mirror is too small to show grass, and leaving it out makes the mirror much cheaper.
        Batch->SetCastShadow(Kind.bShadow!=0);Batch->SetHiddenInSceneCapture(Kind.bShadow==0);Batch->SetAffectDistanceFieldLighting(Kind.bDistanceField!=0);Batch->bAffectDynamicIndirectLighting=Kind.bShadow!=0;
        Batch->RegisterComponent();Batch->AddInstances(Placement[k],false,false);Placed+=Placement[k].Num();
    }
    UE_LOG(LogTemp,Display,TEXT("OCTANE_VEGETATION %d instances"),Placed);
    return Placed;
}
