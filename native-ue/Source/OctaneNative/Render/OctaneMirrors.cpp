#include "OctaneMirrors.h"
#include "Vehicle/OctaneCar.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace {
constexpr int32 Width=768,Height=256,FramesPerPicture=3;
constexpr float MirrorFieldOfView=62,NoPane=-1000; // the car data puts a missing middle mirror far below the ground
}

UOctaneMirrors::UOctaneMirrors(){
    PrimaryComponentTick.bCanEverTick=true;PrimaryComponentTick.TickGroup=TG_PostUpdateWork;
    bCaptureEveryFrame=bCaptureOnMovement=false;bAlwaysPersistRenderingState=true;ShowFlags.SetEyeAdaptation(true);ShowFlags.SetTonemapper(true);FOVAngle=MirrorFieldOfView;CaptureSource=ESceneCaptureSource::SCS_FinalColorLDR;LODDistanceFactor=2;
    // A mirror is a few centimetres wide on screen, so it does not need the costly parts of the picture.
    ShowFlags.SetLumenGlobalIllumination(false);ShowFlags.SetLumenReflections(false);ShowFlags.SetScreenSpaceReflections(false);ShowFlags.SetAmbientOcclusion(false);
    ShowFlags.SetVolumetricFog(false);ShowFlags.SetCloud(false);ShowFlags.SetDecals(false);ShowFlags.SetMotionBlur(false);ShowFlags.SetBloom(false);ShowFlags.SetDepthOfField(false);ShowFlags.SetLensFlares(false);
}
UOctaneMirrors* UOctaneMirrors::Attach(AOctaneCar& Car){
    auto* Mirrors=NewObject<UOctaneMirrors>(&Car);Mirrors->Car=&Car;Mirrors->SetupAttachment(Car.GetRootComponent());
    auto* Picture=NewObject<UTextureRenderTarget2D>(Mirrors);Picture->RenderTargetFormat=RTF_RGBA8_SRGB;Picture->ClearColor=FLinearColor::Black;Picture->bAutoGenerateMips=true;Picture->InitAutoFormat(Width,Height);Mirrors->TextureTarget=Picture;
    if(auto* Look=Cast<UMaterialInterface>(FSoftObjectPath(TEXT("/Game/Generated/NativeMaterials/cars/M_LiveMirror.M_LiveMirror")).ResolveObject())){Mirrors->Glass=UMaterialInstanceDynamic::Create(Look,Mirrors);Mirrors->Glass->SetTextureParameterValue(TEXT("Picture"),Picture);}
    else UE_LOG(LogTemp,Error,TEXT("Missing mirror material; run Tools/ue.py car mclaren"));
    Mirrors->RegisterComponent();Mirrors->Refresh();return Mirrors;
}
void UOctaneMirrors::Enable(bool bOn){
    bWanted=bOn;Refresh();
}
UTextureRenderTarget2D* UOctaneMirrors::Strip() const {
    return bWanted&&bShown&&bStrip&&Car&&Car->GetCamera()==EOctaneCamera::Cockpit?TextureTarget.Get():nullptr;
}
void UOctaneMirrors::ResetBinding(){
    // Preserve dynamic paint, lamp and hidden-exterior overrides, not just the base mesh material.
    // The mesh/camera can replace a slot independently; never undo its newer choice.
    for(int32 i=0;i<BoundSlots.Num();++i)if(auto* Part=BoundParts[i].Get()){
        const int32 Slot=BoundSlots[i];
        if(Slot<Part->GetNumMaterials()&&Part->GetMaterial(Slot)==Glass.Get())Part->SetMaterial(Slot,SavedMaterials[i].Get());
    }
    BoundParts.Reset();BoundSlots.Reset();SavedMaterials.Reset();
    bShown=bStrip=false;Frame=0;SetComponentTickEnabled(false);
}
void UOctaneMirrors::Refresh(){
    if(!Car||!TextureTarget||!bWanted||Car->GetCarIndex()==INDEX_NONE||Car->GetCamera()!=EOctaneCamera::Cockpit){
        if(bShown||!BoundSlots.IsEmpty())ResetBinding();
        else SetComponentTickEnabled(false);
        return;
    }
    if(bShown)return;
    Fit();SetComponentTickEnabled(true);
    // First live picture is requested immediately instead of waiting for the next capture cadence.
    CapturePicture();Frame=1;
}
/** Put the live glass into each real mirror slot and keep the exact material to restore. */
void UOctaneMirrors::Fit(){
    const auto& Rig=Car->GetRig();
    bShown=true;bStrip=Rig.MirrorSlots.IsEmpty()||Rig.MirrorPanes[1].Y<NoPane;
    if(Glass){
        for(auto* Part:{Car->GetBody(),Car->GetCockpitTrim()}){
            if(!Part||!Part->GetStaticMesh()||!Part->IsVisible())continue;
            TSet<int32> Bound;
            for(const FString& Slot:Rig.MirrorSlots){
                const int32 Index=Part->GetMaterialIndex(FName(*Slot));
                if(Index==INDEX_NONE||Bound.Contains(Index))continue;
                auto* Original=Part->GetMaterial(Index);
                if(!Original||Original==Glass.Get()||Original->GetName()==TEXT("M_CockpitHiddenExterior"))continue;
                Bound.Add(Index);BoundParts.Add(Part);BoundSlots.Add(Index);SavedMaterials.Add(Original);
                Part->SetMaterial(Index,Glass.Get());
            }
        }
        static const FName Panes[]={TEXT("Left"),TEXT("Middle"),TEXT("Right")};
        for(int32 i=0;i<3;++i)Glass->SetVectorParameterValue(Panes[i],FLinearColor(Rig.MirrorPanes[i]));
    }
    // A rig can claim mirror metadata yet not contain a visible matching mesh slot (for example
    // a missing cockpit or an importer renamed slot). Keep mirrors useful via the existing HUD.
    bStrip|=BoundSlots.IsEmpty();
    SetRelativeLocationAndRotation(FVector(-Rig.Size.X*.5-15,0,FMath::Max(95.,Rig.Size.Z*.8)),FRotator(-2.5f,180,0));
}
void UOctaneMirrors::CapturePicture(){
    // The same light reading as the driver's eyes, so the picture fits the scene by day and by night.
    if(const auto* Eyes=Car->FindComponentByTag<UCameraComponent>(TEXT("Cockpit")))PostProcessSettings=Eyes->PostProcessSettings;
    PostProcessSettings.bOverride_VignetteIntensity=PostProcessSettings.bOverride_FilmGrainIntensity=true;PostProcessSettings.VignetteIntensity=PostProcessSettings.FilmGrainIntensity=0;
    CaptureScene();
}
void UOctaneMirrors::TickComponent(float DeltaSeconds,ELevelTick Kind,FActorComponentTickFunction* Function){
    Super::TickComponent(DeltaSeconds,Kind,Function);
    Refresh();if(!bShown||Frame++%FramesPerPicture)return;
    CapturePicture();
}
