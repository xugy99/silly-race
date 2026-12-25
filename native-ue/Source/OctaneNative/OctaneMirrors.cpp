#include "OctaneMirrors.h"
#include "OctaneCar.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace {
constexpr int32 Width=768,Height=256,FramesPerPicture=3;
constexpr float FieldOfView=62,NoPane=-1000; // the car data puts a missing middle mirror far below the ground
}

UOctaneMirrors::UOctaneMirrors(){
    PrimaryComponentTick.bCanEverTick=true;PrimaryComponentTick.TickGroup=TG_PostUpdateWork;
    bCaptureEveryFrame=bCaptureOnMovement=false;bAlwaysPersistRenderingState=true;ShowFlags.SetEyeAdaptation(true);ShowFlags.SetTonemapper(true);FOVAngle=FieldOfView;CaptureSource=ESceneCaptureSource::SCS_FinalColorLDR;LODDistanceFactor=2;
    // A mirror is a few centimetres wide on screen, so it does not need the costly parts of the picture.
    ShowFlags.SetLumenGlobalIllumination(false);ShowFlags.SetLumenReflections(false);ShowFlags.SetScreenSpaceReflections(false);ShowFlags.SetAmbientOcclusion(false);
    ShowFlags.SetVolumetricFog(false);ShowFlags.SetCloud(false);ShowFlags.SetDecals(false);ShowFlags.SetMotionBlur(false);ShowFlags.SetBloom(false);ShowFlags.SetDepthOfField(false);ShowFlags.SetLensFlares(false);
}
UOctaneMirrors* UOctaneMirrors::Attach(AOctaneCar& Car){
    auto* Mirrors=NewObject<UOctaneMirrors>(&Car);Mirrors->Car=&Car;Mirrors->SetupAttachment(Car.GetRootComponent());
    auto* Picture=NewObject<UTextureRenderTarget2D>(Mirrors);Picture->RenderTargetFormat=RTF_RGBA8_SRGB;Picture->ClearColor=FLinearColor::Black;Picture->bAutoGenerateMips=true;Picture->InitAutoFormat(Width,Height);Mirrors->TextureTarget=Picture;
    if(auto* Look=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Generated/NativeMaterials/cars/M_LiveMirror.M_LiveMirror"))){Mirrors->Glass=UMaterialInstanceDynamic::Create(Look,Mirrors);Mirrors->Glass->SetTextureParameterValue(TEXT("Picture"),Picture);}
    else UE_LOG(LogTemp,Error,TEXT("Missing mirror material; run Tools/ue.py car mclaren"));
    Mirrors->RegisterComponent();return Mirrors;
}
/** Puts the live glass into every mirror slot of the car, or gives the slots their own glass back. */
void UOctaneMirrors::Fit(bool bShow){
    const auto& Rig=Car->GetRig();bShown=bShow;ShownCar=Car->GetCarIndex();bStrip=Rig.MirrorSlots.IsEmpty()||Rig.MirrorPanes[1].Y<NoPane;
    for(auto* Part:{Car->GetBody(),Car->GetCockpitTrim()})for(const FString& Slot:Rig.MirrorSlots)if(const int32 i=Part->GetMaterialIndex(FName(*Slot));i!=INDEX_NONE)Part->SetMaterial(i,bShow?Glass.Get():nullptr);
    if(!bShow)return;
    static const FName Panes[]={TEXT("Left"),TEXT("Middle"),TEXT("Right")};
    for(int32 i=0;i<3;++i)Glass->SetVectorParameterValue(Panes[i],FLinearColor(Rig.MirrorPanes[i]));
    SetRelativeLocationAndRotation(FVector(-Rig.Size.X*.5-15,0,FMath::Max(95.,Rig.Size.Z*.8)),FRotator(-2.5f,180,0));
}
void UOctaneMirrors::TickComponent(float DeltaSeconds,ELevelTick Kind,FActorComponentTickFunction* Function){
    Super::TickComponent(DeltaSeconds,Kind,Function);if(!Car||!Glass)return;
    const bool bShow=bWanted&&Car->GetCamera()==EOctaneCamera::Cockpit;
    if(bShow!=bShown||(bShow&&ShownCar!=Car->GetCarIndex()))Fit(bShow);
    if(!bShow||Frame++%FramesPerPicture)return;
    // The same light reading as the driver's eyes, so the picture fits the scene by day and by night.
    if(const auto* Eyes=Car->FindComponentByTag<UCameraComponent>(TEXT("Cockpit")))PostProcessSettings=Eyes->PostProcessSettings;
    PostProcessSettings.bOverride_VignetteIntensity=PostProcessSettings.bOverride_FilmGrainIntensity=true;PostProcessSettings.VignetteIntensity=PostProcessSettings.FilmGrainIntensity=0;
    CaptureScene();
}
