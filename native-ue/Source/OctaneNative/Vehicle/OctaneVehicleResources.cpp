#include "OctaneVehicleResources.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/AssetManager.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInterface.h"
#include "Materials/Material.h"
#include "Engine/World.h"
#include "MaterialShaderPrecompileMode.h"
#include "MaterialShared.h"
#include "RHI.h"
#include "Misc/Paths.h"

namespace {
FSoftObjectPath PartPath(const FString& Path){
    return FSoftObjectPath(Path+TEXT(".")+FPaths::GetBaseFilename(Path));
}
// Editor builds can generate mesh render data/LODs on the first use of
// newly imported, high-detail source assets. Keep the shipping gate at
// 60 seconds; the editor cold path remains bounded by TickBoot's 240s.
#if WITH_EDITOR
constexpr double WarmTimeout=180.;
#else
constexpr double WarmTimeout=60.;
#endif
constexpr float ResidentWindow=5.f;
bool TextureReady(UTexture& Texture,bool bFullMips){
    if(Texture.IsCompiling()||!Texture.GetResource()||Texture.HasPendingRenderResourceInitialization())return false;
    if(Texture.IsStreamable()){
        const auto& State=Texture.GetStreamableResourceState();
        if(bFullMips)Texture.SetForceMipLevelsToBeResident(ResidentWindow);
        // Optional / cinematic mips may never exist on disk. UE explicitly warns against
        // waiting for IsFullyStreamedIn(). Required mips are the highest guaranteed resident set.
        const int32 Target=bFullMips?State.NumNonOptionalLODs:State.NumNonStreamingLODs;
        if(State.NumResidentLODs<FMath::Max(1,Target))return false;
    }
    // Streaming may continue beyond the gate (optional mips); render resource is already initialized.
    return true;
}
}

void FOctaneVehicleResources::FGroup::Release(){
    for(auto& Part:Staged)if(auto* Component=Part.Get())Component->DestroyComponent();
    Staged.Reset();Materials.Reset();InspectedMaterials.Reset();Textures.Reset();Paths.Reset();
    if(Handle){if(!Handle->HasLoadCompleted())Handle->CancelHandle();else Handle->ReleaseHandle();Handle.Reset();}
    Phase=EPhase::Empty;LastLog=0;StageIndex=0;
}
void FOctaneVehicleResources::FGroup::Fail(const TCHAR* Why){
    UE_LOG(LogTemp,Warning,TEXT("Vehicle asset preparation failed: %s"),Why);Release();Phase=EPhase::Failed;
}
EOctaneVehicleLoad FOctaneVehicleResources::FGroup::Poll(AActor& Owner,const TArray<FString>& Meshes,bool bFullMips){
    if(Phase==EPhase::Ready){
        // Keep nearby vehicles warm while the menu is active, without permanently pinning streaming pool mips.
        bool bNeedsMips=false;
        for(auto& Ref:Textures){
            auto* Texture=Ref.Get();
            bNeedsMips|=!Texture||!TextureReady(*Texture,bFullMips);
        }
        if(!bNeedsMips)return EOctaneVehicleLoad::Ready;
        // A dormant neighbour may have lost its high mips under pressure; do not expose it until warm again.
        Phase=EPhase::Warming;Started=FPlatformTime::Seconds();
    }
    if(Phase==EPhase::Failed)return EOctaneVehicleLoad::Failed;
    if(Phase==EPhase::Empty){
        for(const FString& Path:Meshes)if(!Path.IsEmpty())Paths.AddUnique(PartPath(Path));
        if(Paths.IsEmpty()){Phase=EPhase::Ready;return EOctaneVehicleLoad::Ready;}
        Started=FPlatformTime::Seconds();
        Handle=UAssetManager::GetStreamableManager().RequestAsyncLoad(Paths);
        if(!Handle){Fail(TEXT("could not request packages"));return EOctaneVehicleLoad::Failed;}
        Phase=EPhase::Package;
        return EOctaneVehicleLoad::Loading;
    }
    const double Now=FPlatformTime::Seconds();
    bool bLog=Now-LastLog>=3.;
    const auto LogPending=[&](const FString& Detail){
        if(bLog){UE_LOG(LogTemp,Display,TEXT("Vehicle preparation [%s] phase=%d elapsed=%.1fs %s"),Paths.IsEmpty()?TEXT("(empty)"):*Paths[0].ToString(),int32(Phase),Now-Started,*Detail);LastLog=Now;bLog=false;}
    };
    if(Now-Started>WarmTimeout){Fail(TEXT("package, texture or pipeline warm-up timed out"));return EOctaneVehicleLoad::Failed;}
    if(Phase==EPhase::Package){
        if(Handle->WasCanceled()){Fail(TEXT("package request canceled"));return EOctaneVehicleLoad::Failed;}
        if(!Handle->HasLoadCompleted()){LogPending(FString::Printf(TEXT("packages progress=%.2f"),Handle->GetProgress()));return EOctaneVehicleLoad::Loading;}
        for(const FSoftObjectPath& Path:Paths){
            if(!Cast<UStaticMesh>(Path.ResolveObject())){Fail(*Path.ToString());return EOctaneVehicleLoad::Failed;}
        }
        Phase=EPhase::Compiling;
    }
    const EShaderPlatform ShaderPlatform=GetFeatureLevelShaderPlatform_Checked(Owner.GetWorld()->GetFeatureLevel());
    if(Phase==EPhase::Compiling){
        // GetStaticMaterials / render data can wait on an editor compile. Poll first.
        for(const FSoftObjectPath& Path:Paths){
            auto* Mesh=CastChecked<UStaticMesh>(Path.ResolveObject());
            if(Mesh->IsCompiling()||Mesh->HasPendingInitOrStreaming()){
                LogPending(FString::Printf(TEXT("mesh %s compiling=%d pending=%d"),*Mesh->GetName(),Mesh->IsCompiling(),Mesh->HasPendingInitOrStreaming()));
                return EOctaneVehicleLoad::Loading;
            }
        }
        if(StageIndex<Paths.Num()){
            const FSoftObjectPath& Path=Paths[StageIndex++];
            auto* Mesh=CastChecked<UStaticMesh>(Path.ResolveObject());
            for(const FStaticMaterial& Slot:Mesh->GetStaticMaterials()){
                if(auto* Material=Slot.MaterialInterface.Get()){
                    const TWeakObjectPtr<UMaterialInterface> Ref(Material);
                    if(!Materials.Contains(Ref)){
                        Materials.Add(Ref);
#if WITH_EDITOR
                        // Async package loads need not submit lazy material shaders. Mirror the
                        // render proxy's actual world feature level and explicitly queue missing
                        // variants in background (not a synchronous FinishCompilation).
                        const auto* Resource=Material->GetMaterialResource(ShaderPlatform);
                        if(!Resource||!Resource->GetGameThreadShaderMap()){
                            if(auto* Base=Material->GetBaseMaterial())Base->CacheShaders(EMaterialShaderPrecompileMode::Background);
                            if(Material!=Material->GetBaseMaterial())Material->CacheShaders(EMaterialShaderPrecompileMode::Background);
                        }
#endif
                    }
                }
            }
            // Stage an invisible component using the same mesh/component settings as the visible car.
            // Registration asks UE's component PSO precache path to initialize its render state.
            auto* Part=NewObject<UStaticMeshComponent>(&Owner,NAME_None,RF_Transient);
            Part->SetMobility(EComponentMobility::Movable);
            Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            Part->SetVisibility(false);Part->SetHiddenInGame(true);Part->SetForcedLodModel(1);
            Part->SetStaticMesh(Mesh);Part->RegisterComponentWithWorld(Owner.GetWorld());
            Part->PrecachePSOs();Staged.Add(TWeakObjectPtr<UStaticMeshComponent>(Part));
            return EOctaneVehicleLoad::Loading;
        }
        Phase=EPhase::Warming;
        return EOctaneVehicleLoad::Loading;
    }
    bool bPending=false;
    for(auto& Ref:Materials)if(auto* Material=Ref.Get()){
        // FMaterialInstanceRenderProxy::GetMaterialNoFallback uses the world's
        // feature-level platform (not GMaxRHIShaderPlatform) and a non-null shader map.
        // HasValidGameThreadShaderMap additionally requires every permutation finalized;
        // that may remain false for a lazily compiled but renderable resource.
        const auto* Resource=Material->GetMaterialResource(ShaderPlatform);
        const bool bHasMap=Resource&&Resource->GetGameThreadShaderMap();
        if(!bHasMap||Material->IsCompiling()){
            bPending=true;
            LogPending(FString::Printf(TEXT("material %s platform=%d compiling=%d complete=%d shaderMap=%d shaderMapFinalized=%d"),*Material->GetName(),int32(ShaderPlatform),Material->IsCompiling(),Material->IsComplete(),bHasMap,Resource&&Resource->HasValidGameThreadShaderMap()));
        }else if(!InspectedMaterials.Contains(Ref)){
            InspectedMaterials.Add(Ref);
            // Shader parameter expressions may be unavailable during package load.
            // Enumerate used textures only after a shader map exists, including parent textures.
            TArray<UTexture*> Used;Material->GetUsedTextures(Used,TOptional<EMaterialQualityLevel::Type>(),ShaderPlatform);
            for(auto* Texture:Used)if(Texture)Textures.AddUnique(TWeakObjectPtr<UTexture>(Texture));
        }
    }
    for(auto& Ref:Textures){
        auto* Texture=Ref.Get();if(!Texture){Fail(TEXT("texture reference lost"));return EOctaneVehicleLoad::Failed;}
        if(!TextureReady(*Texture,bFullMips)){
            bPending=true;const auto& State=Texture->GetStreamableResourceState();
            LogPending(FString::Printf(TEXT("texture %s compiling=%d resource=%d pending=%d virtual=%d streamable=%d resident=%d required=%d tail=%d max=%d full=%d"),*Texture->GetName(),Texture->IsCompiling(),Texture->GetResource()!=nullptr,Texture->HasPendingInitOrStreaming(),Texture->IsCurrentlyVirtualTextured(),Texture->IsStreamable(),State.NumResidentLODs,State.NumNonOptionalLODs,State.NumNonStreamingLODs,State.MaxNumLODs,bFullMips));
        }
    }
    for(auto& Ref:Staged)if(auto* Part=Ref.Get())if(Part->IsPSOPrecaching()){
        bPending=true;LogPending(FString::Printf(TEXT("PSO staging %s"),*GetNameSafe(Part->GetStaticMesh())));
    }
    if(bPending)return EOctaneVehicleLoad::Loading;
    for(auto& Ref:Staged)if(auto* Part=Ref.Get())Part->DestroyComponent();
    Staged.Reset();Phase=EPhase::Ready;
    return EOctaneVehicleLoad::Ready;
}
EOctaneVehicleLoad FOctaneVehicleResources::Prepare(AActor& Owner,int32 Index,bool bCockpit,bool bFullMips){
    check(IsInGameThread());
    if(!OctaneCatalog::Cars().IsValidIndex(Index))return EOctaneVehicleLoad::Failed;
    auto& Entry=Entries.FindOrAdd(Index);
    if(!Entry.bRigLoaded&&!Entry.bRigFailed){
        if(!OctaneCatalog::ReadyRig(Index,Entry.Rig)){
            if(OctaneCatalog::IsRigPending(Index))return EOctaneVehicleLoad::Loading;
            // The worker can complete between the two polls.
            if(!OctaneCatalog::ReadyRig(Index,Entry.Rig)){Entry.bRigFailed=true;return EOctaneVehicleLoad::Failed;}
        }
        Entry.bRigLoaded=!Entry.Rig.Body.IsEmpty();
        Entry.bRigFailed=!Entry.bRigLoaded;
    }
    if(Entry.bRigFailed)return EOctaneVehicleLoad::Failed;
    TArray<FString> Outside{Entry.Rig.Body};
    for(const auto& Wheel:Entry.Rig.Wheels)Outside.Add(Wheel.Mesh);
    const auto Exterior=Entry.Exterior.Poll(Owner,Outside,bCockpit||bFullMips);
    if(!bCockpit||Exterior==EOctaneVehicleLoad::Failed)return Exterior;
    TArray<FString> Inside{Entry.Rig.Cockpit,Entry.Rig.SteeringWheel};
    for(const auto& Needle:Entry.Rig.Needles)Inside.Add(Needle.Mesh);
    for(const auto& Part:Entry.Rig.DriverParts)Inside.Add(Part.Mesh);
    const auto Interior=Entry.Interior.Poll(Owner,Inside,true);
    if(Interior==EOctaneVehicleLoad::Failed)return Interior;
    return Exterior==EOctaneVehicleLoad::Ready&&Interior==EOctaneVehicleLoad::Ready?EOctaneVehicleLoad::Ready:EOctaneVehicleLoad::Loading;
}
void FOctaneVehicleResources::Retain(const TArray<int32>& Indices){
    check(IsInGameThread());
    for(auto It=Entries.CreateIterator();It;++It)if(!Indices.Contains(It.Key())){
        It.Value().Exterior.Release();It.Value().Interior.Release();It.RemoveCurrent();
    }
}
const FCarRig* FOctaneVehicleResources::GetRig(int32 Index,bool bCockpit) const {
    const auto* Entry=Entries.Find(Index);
    return Entry&&Entry->Exterior.Phase==EPhase::Ready&&(!bCockpit||Entry->Interior.Phase==EPhase::Ready)?&Entry->Rig:nullptr;
}
UStaticMesh* FOctaneVehicleResources::GetMesh(int32 Index,const FString& Path,bool bCockpit) const {
    if(Path.IsEmpty()||!GetRig(Index,bCockpit))return nullptr;
    return Cast<UStaticMesh>(PartPath(Path).ResolveObject());
}
