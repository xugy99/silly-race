#include "OctaneCar.h"
#include "CockpitGrip.h"
#include "Render/OctaneMirrors.h"
#include "Render/MenuFrame.h"
#include "Core/OctaneSettings.h"
#include "Simcade/Presets.h"
#include "Camera/CameraComponent.h"
#include "Engine/Engine.h"
#include "Engine/AssetManager.h"
#include "Engine/GameViewportClient.h"
#include "Components/StaticMeshComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/DecalComponent.h"
#include "Components/TextRenderComponent.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInterface.h"
#include "Misc/Paths.h"

namespace {
constexpr int32 GridStation=1,TraceStep=10;
constexpr double StuckLimit=3,RolloverLimit=1.25;
constexpr double MaxFrameSeconds=.1,MphPerKmh=.621371;constexpr int32 MaxTicksPerFrame=12;
FVector ToUnreal(const Simcade::Vec3& v){return OctaneSpace::Direction(v);}
using OctaneRig::PartMesh;

void ExposeLikeBroadcast(UCameraComponent& Camera){
    auto& p=Camera.PostProcessSettings;
    p.bOverride_AutoExposureMethod=true;p.AutoExposureMethod=AEM_Manual;
    p.bOverride_AutoExposureApplyPhysicalCameraExposure=true;p.AutoExposureApplyPhysicalCameraExposure=true;
    p.bOverride_CameraISO=true;p.CameraISO=100.f;p.bOverride_CameraShutterSpeed=true;p.CameraShutterSpeed=250.f;
    p.bOverride_DepthOfFieldFstop=true;p.DepthOfFieldFstop=8.f;p.bOverride_AutoExposureBias=true;p.AutoExposureBias=.80f;
    p.bOverride_LocalExposureHighlightContrastScale=true;p.LocalExposureHighlightContrastScale=.80f;
    p.bOverride_LocalExposureShadowContrastScale=true;p.LocalExposureShadowContrastScale=.78f;
    p.bOverride_BloomIntensity=true;p.BloomIntensity=.35f;p.bOverride_VignetteIntensity=true;p.VignetteIntensity=.22f;
    p.bOverride_MotionBlurAmount=true;p.MotionBlurAmount=.32f;p.bOverride_MotionBlurMax=true;p.MotionBlurMax=3.f;
    p.bOverride_FilmGrainIntensity=true;p.FilmGrainIntensity=0;
    p.bOverride_ColorContrast=true;p.ColorContrast=FVector4(1.,1.,1.,1.045);
    p.bOverride_ColorGainShadows=true;p.ColorGainShadows=FVector4(.965,.992,1.036,1.);
    p.bOverride_ColorSaturationHighlights=true;p.ColorSaturationHighlights=FVector4(1.,1.,1.,.92);
    Camera.PostProcessBlendWeight=1.f;
}
}

constexpr int32 MaxReadouts=8,MaxNeedles=2;
static const FName PaintName(TEXT("Paint"));
AOctaneCar::AOctaneCar(){
    PrimaryActorTick.bCanEverTick=true;
    CarRoot=CreateDefaultSubobject<USceneComponent>(TEXT("CarRoot"));SetRootComponent(CarRoot);
    const auto MakePart=[this](const FName Name,USceneComponent* Parent){auto* Part=CreateDefaultSubobject<UStaticMeshComponent>(Name);Part->SetupAttachment(Parent);Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);Part->SetForcedLodModel(1);return Part;}; // full detail: small parts such as wheels and needles would drop to a far level even close up
    Body=MakePart(TEXT("Body"),CarRoot);CockpitTrim=MakePart(TEXT("CockpitTrim"),CarRoot);SteeringWheel=MakePart(TEXT("SteeringWheel"),CarRoot);
    SteeringWheel->SetRelativeLocation(FVector(81,0,79.6));
    for(int32 i=0;i<4;++i)DriverParts.Add(MakePart(FName(*FString::Printf(TEXT("DriverPart%d"),i)),CarRoot));
    RoadContact=CreateDefaultSubobject<UDecalComponent>(TEXT("RoadContact"));
    RoadContact->SetupAttachment(CarRoot);RoadContact->SetRelativeRotation(FRotator(-90,0,0));
    RoadContact->SetVisibility(false);
    // A dark core behind the Mazda mesh grille blocks the view through the engine bay.
    Radiator=MakePart(TEXT("Radiator"),Body);Radiator->SetVisibility(false);
    Radiator->SetRelativeLocation(FVector(209,0,36));Radiator->SetRelativeScale3D(FVector(.03,1.12,.32));
    for(int32 i=0;i<4;++i){
        auto* Upright=CreateDefaultSubobject<USceneComponent>(FName(*FString::Printf(TEXT("Upright%d"),i)));Upright->SetupAttachment(CarRoot);Uprights.Add(Upright);
        Wheels.Add(MakePart(FName(*FString::Printf(TEXT("Wheel%d"),i)),Upright));
    }
    const auto MakeText=[this](const FName Name,USceneComponent* Parent){
        auto* Text=CreateDefaultSubobject<UTextRenderComponent>(Name);Text->SetupAttachment(Parent);Text->SetHorizontalAlignment(EHTA_Center);
        Text->SetVerticalAlignment(EVRTA_TextCenter);Text->SetTextRenderColor(FColor(220,240,255));return Text;
    };
    WheelDisplay=MakeText(TEXT("WheelDisplay"),SteeringWheel);WheelDisplay->SetRelativeLocation(FVector(-0.15,0,3.5));
    WheelDisplay->SetRelativeRotation(FRotator(31.5,180,0));WheelDisplay->SetWorldSize(1.55f);
    for(int32 i=0;i<MaxReadouts;++i)Readouts.Add(MakeText(FName(*FString::Printf(TEXT("Readout%d"),i)),CarRoot));
    for(int32 i=0;i<MaxNeedles;++i)Needles.Add(MakePart(FName(*FString::Printf(TEXT("Needle%d"),i)),CarRoot));
    const auto MakeCamera=[this](const FName Name){auto* Camera=CreateDefaultSubobject<UCameraComponent>(Name);Camera->SetupAttachment(CarRoot);Camera->bUsePawnControlRotation=false;Camera->SetAutoActivate(false);ExposeLikeBroadcast(*Camera);return Camera;};
    CockpitCamera=MakeCamera(TEXT("Cockpit"));CockpitCamera->ComponentTags.Add(TEXT("Cockpit"));
    ChaseCamera=MakeCamera(TEXT("Chase"));ChaseCamera->SetFieldOfView(66.f);
    BeautyCamera=MakeCamera(TEXT("Beauty"));
    AutoPossessPlayer=EAutoReceiveInput::Player0;
}
namespace {
const FSoftObjectPath ContactPath(TEXT("/Game/Generated/NativeMaterials/cars/M_RoadContact.M_RoadContact"));
const FSoftObjectPath CorePath(TEXT("/Engine/BasicShapes/Cube.Cube"));
const FSoftObjectPath CutoutPath(TEXT("/Game/Generated/Cockpit/M_CockpitHiddenExterior.M_CockpitHiddenExterior"));
const FSoftObjectPath InstrumentPath(TEXT("/Game/Generated/Cockpit/M_InstrumentDisplay.M_InstrumentDisplay"));
const FSoftObjectPath MirrorPath(TEXT("/Game/Generated/NativeMaterials/cars/M_LiveMirror.M_LiveMirror"));
}
void AOctaneCar::BeginPlay(){
    Super::BeginPlay();CommonMaterials=UAssetManager::GetStreamableManager().RequestAsyncLoad(TArray<FSoftObjectPath>{CutoutPath,InstrumentPath,MirrorPath,ContactPath,CorePath});
}
EOctaneVehicleLoad AOctaneCar::PrepareCommonMaterials(){
    if(bCommonMaterialsReady)return EOctaneVehicleLoad::Ready;
    if(!CommonMaterials||CommonMaterials->WasCanceled())return EOctaneVehicleLoad::Failed;
    if(!CommonMaterials->HasLoadCompleted())return EOctaneVehicleLoad::Loading;
    auto* Cutout=Cast<UMaterialInterface>(CutoutPath.ResolveObject());
    auto* Instrument=Cast<UMaterialInterface>(InstrumentPath.ResolveObject());
    auto* Mirror=Cast<UMaterialInterface>(MirrorPath.ResolveObject());
    if(!Cutout||!Instrument||!Mirror)return EOctaneVehicleLoad::Failed;
    if(Cutout->IsCompiling()||Instrument->IsCompiling()||Mirror->IsCompiling())return EOctaneVehicleLoad::Loading;
    ContactMaterial=Cast<UMaterialInterface>(ContactPath.ResolveObject());
    if(ContactMaterial&&ContactMaterial->IsCompiling())return EOctaneVehicleLoad::Loading;
    Radiator->SetStaticMesh(Cast<UStaticMesh>(CorePath.ResolveObject()));
    HiddenExterior=Cutout;WheelDisplay->SetTextMaterial(Instrument);for(auto& Text:Readouts)Text->SetTextMaterial(Instrument);
    bCommonMaterialsReady=true;return EOctaneVehicleLoad::Ready;
}
void AOctaneCar::EndPlay(const EEndPlayReason::Type Reason){
    VehicleAssets.Reset();if(CommonMaterials){if(!CommonMaterials->HasLoadCompleted())CommonMaterials->CancelHandle();else CommonMaterials->ReleaseHandle();CommonMaterials.Reset();}
    Super::EndPlay(Reason);
}
bool AOctaneCar::SetCar(int32 Index){
    if(Index==CarIndex&&bHasCockpit)return true;
    FCarRig Next;if(!OctaneCatalog::LoadRig(Index,Next))return false;
    return ApplyRig(Index,Next,true,[](const FString& Path){return PartMesh(Path);});
}
bool AOctaneCar::SetCarPrepared(int32 Index,bool bCockpit){
    if(Index==CarIndex&&(!bCockpit||bHasCockpit))return true;
    const auto* Next=VehicleAssets.GetRig(Index,bCockpit);if(!Next)return false;
    return ApplyRig(Index,*Next,bCockpit,[this,Index,bCockpit](const FString& Path){return VehicleAssets.GetMesh(Index,Path,bCockpit);});
}
bool AOctaneCar::ApplyRig(int32 Index,const FCarRig& Next,bool bCockpit,TFunctionRef<UStaticMesh*(const FString&)> Resolve){
    // Resolve the entire requested bundle first so a missing wheel or cockpit cannot replace a complete car.
    TMap<FString,UStaticMesh*> Parts;
    const auto Load=[&](const FString& Path){if(Path.IsEmpty()||Parts.Contains(Path))return true;auto* Mesh=Resolve(Path);if(!Mesh)return false;Parts.Add(Path,Mesh);return true;};
    if(Next.Body.IsEmpty()||!Load(Next.Body))return false;
    for(const auto& Wheel:Next.Wheels)if(!Load(Wheel.Mesh))return false;
    if(bCockpit){if(!Load(Next.Cockpit)||!Load(Next.SteeringWheel))return false;for(const auto& Needle:Next.Needles)if(!Load(Needle.Mesh))return false;for(const auto& Part:Next.DriverParts)if(!Load(Part.Mesh))return false;}
    const auto Find=[&](const FString& Path){return Parts.FindRef(Path);};
    UStaticMesh* Shell=Find(Next.Body);
    if(auto* Mirrors=FindComponentByClass<UOctaneMirrors>())Mirrors->ResetBinding();
    const bool bDifferent=CarIndex!=Index;Rig=Next;CarIndex=Index;bHasCockpit=bCockpit;if(bDifferent){BestTrace.Reset();CurrentPaint=INDEX_NONE;}Body->EmptyOverrideMaterials();Body->SetStaticMesh(Shell);CockpitTrim->SetStaticMesh(bCockpit?Find(Rig.Cockpit):nullptr);SteeringWheel->SetStaticMesh(bCockpit?Find(Rig.SteeringWheel):nullptr);
    SteeringWheel->SetRelativeLocation(Rig.SteeringWheelAt);
    LastDriverWheel=0.;DriverLift[0]=DriverLift[1]=0.;
    for(int32 i=0;i<DriverParts.Num();++i)DriverParts[i]->SetStaticMesh(bCockpit&&Rig.DriverParts.IsValidIndex(i)?Find(Rig.DriverParts[i].Mesh):nullptr);
    for(int32 i=0;i<Wheels.Num();++i){Wheels[i]->SetStaticMesh(Rig.Wheels.IsValidIndex(i)?Find(Rig.Wheels[i].Mesh):nullptr);if(Rig.Wheels.IsValidIndex(i))Uprights[i]->SetRelativeLocation(Rig.Wheels[i].At);}
    if(Rig.Readouts.Num()>MaxReadouts||Rig.Needles.Num()>MaxNeedles)UE_LOG(LogTemp,Warning,TEXT("Car %d has more dash instruments than can be drawn"),Index);
    for(int32 i=0;i<FMath::Min(MaxReadouts,Rig.Readouts.Num());++i){const auto& r=Rig.Readouts[i];Readouts[i]->AttachToComponent(r.bOnWheel?static_cast<USceneComponent*>(SteeringWheel):CarRoot.Get(),FAttachmentTransformRules::KeepRelativeTransform);Readouts[i]->SetRelativeLocationAndRotation(r.At,FRotator(r.Pitch,180+r.Yaw,0));Readouts[i]->SetWorldSize(r.Size);}
    for(int32 i=0;i<MaxNeedles;++i){Needles[i]->SetStaticMesh(bCockpit&&Rig.Needles.IsValidIndex(i)?Find(Rig.Needles[i].Mesh):nullptr);if(Rig.Needles.IsValidIndex(i))Needles[i]->SetRelativeLocation(Rig.Needles[i].At);}
    SteeringWheel->EmptyOverrideMaterials();ShiftLit=-1;
    CockpitTrim->EmptyOverrideMaterials();Painted.Reset();
    for(UStaticMeshComponent* Part:{Body.Get(),CockpitTrim.Get()})for(int32 i=0;i<Part->GetNumMaterials();++i){
        FLinearColor Color;UMaterialInterface* Material=Part->GetMaterial(i);if(Material&&Material->GetVectorParameterValue(PaintName,Color))Painted.Add(Part->CreateDynamicMaterialInstance(i,Material));
    }
    const FString Key=OctaneCatalog::Cars()[Index].Key;
    const bool Mazda=Key==TEXT("mazda6");
    const bool Road=Mazda||Key==TEXT("polo2009")||Key==TEXT("golf");
    Radiator->SetVisibility(false);
    if(Mazda)for(int32 i=0;i<Body->GetNumMaterials();++i){
        auto* Mat=Body->GetMaterial(i);
        if(Mat&&Mat->GetName().EndsWith(TEXT("_Black"))){Radiator->SetMaterial(0,Mat);Radiator->SetVisibility(true);break;}
    }
    RoadContact->SetVisibility(false);
    if(Road&&ContactMaterial&&Rig.Wheels.Num()==4){
        // One shallow projection follows the floor pan and fades out beyond the tyre patches.
        const FVector Front=Rig.Wheels[0].At,Rear=Rig.Wheels[2].At;
        const float HalfWidth=FMath::Abs(Front.Y)*1.93,HalfLength=Rig.Size.X*.57;
        RoadContact->SetRelativeLocation(FVector((Front.X+Rear.X)*.5,0,-2));
        RoadContact->DecalSize=FVector(19,HalfWidth,HalfLength);
        RoadContact->SetDecalMaterial(ContactMaterial);
        if(auto* Contact=RoadContact->CreateDynamicMaterialInstance()){
            Contact->SetVectorParameterValue(TEXT("Hubs"),FLinearColor(FMath::Abs(Front.Y)/HalfWidth,(Front.X-Rear.X)*.5/HalfLength,0));
            RoadContact->SetVisibility(true);
        }
    }
    Lamps.Find(*Body);Lamps.Set(0,Night,bLightsOn);OriginalMaterials.Reset();for(int32 i=0;i<Body->GetNumMaterials();++i)OriginalMaterials.Add(Body->GetMaterial(i));
    if(CurrentPaint!=INDEX_NONE)SetPaint(CurrentPaint);
    if(Track&&bDifferent)Park();SetCamera(View);return true;
}
void AOctaneCar::SetTrack(const Simcade::Circuit* Circuit,int32 Course){
    CourseIndex=Course;Track=Circuit;Ground.Track=Circuit;Autopilot=Simcade::RouteDriver();Autopilot.Track=Circuit;BestTrace.Reset();Field.Load(*Circuit,Course);Park();
}
void AOctaneCar::SetPaint(int32 Index){if(!OctaneCatalog::Paints().IsValidIndex(Index))return;CurrentPaint=Index;for(auto& Material:Painted)Material->SetVectorParameterValue(PaintName,OctaneCatalog::Paints()[Index].Color);}
void AOctaneCar::Park(){Field.Alone(CarIndex);PlaceAt(GridStation);}
bool AOctaneCar::SupportsClose() const {
    if(CarIndex==INDEX_NONE)return false;
    const auto Kind=Race::KindOf(TCHAR_TO_UTF8(OctaneCatalog::Cars()[CarIndex].Key));
    return Kind==Race::Kind::McLaren||Kind==Race::Kind::Polo2009||Race::IsRally(Kind);
}
void AOctaneCar::CycleCamera(){SetCamera(View==EOctaneCamera::Cockpit?EOctaneCamera::Chase:View==EOctaneCamera::Chase?EOctaneCamera::Close:EOctaneCamera::Cockpit);}
void AOctaneCar::SetCamera(EOctaneCamera Camera){
    auto* Mirrors=FindComponentByClass<UOctaneMirrors>();
    if(Mirrors)Mirrors->ResetBinding();
    if(Camera==EOctaneCamera::Close&&!SupportsClose())Camera=EOctaneCamera::Cockpit;
    View=Camera;ResetDrivingCamera();const bool bInside=View==EOctaneCamera::Cockpit,bDetail=bInside&&CockpitTrim->GetStaticMesh()&&HiddenExterior;
    CockpitCamera->SetActive(bInside);ChaseCamera->SetActive(View==EOctaneCamera::Chase||View==EOctaneCamera::Close);BeautyCamera->SetActive(View==EOctaneCamera::Beauty);
    CockpitTrim->SetVisibility(bDetail);SteeringWheel->SetVisibility(bInside);WheelDisplay->SetVisibility(bInside&&Rig.bWheelDisplay);
    for(int32 i=0;i<MaxReadouts;++i)Readouts[i]->SetVisibility(bInside&&Rig.Readouts.IsValidIndex(i));
    for(auto& Needle:Needles)Needle->SetVisibility(bInside);
    for(auto& Part:DriverParts)Part->SetVisibility(bInside&&Part->GetStaticMesh()!=nullptr);
    if(bInside&&GetWorld()){NumbersDrawn=-1;DrawInstruments();}
    for(int32 i=0;i<OriginalMaterials.Num();++i){
        UMaterialInterface* Material=OriginalMaterials[i];if(!Material)continue;const FString Name=Material->GetBaseMaterial()->GetName();
        // Exterior-only steering pieces must disappear even on rally cars
        // whose cabin shares the Body mesh and has no separate CockpitTrim.
        if(Rig.HiddenInCockpit.Contains(Name))Body->SetMaterial(i,bInside&&HiddenExterior?HiddenExterior.Get():Material);
    }
    if(Mirrors)Mirrors->Refresh();
}
void AOctaneCar::SetExposure(const FCameraExposure& e){
    for(UCameraComponent* Camera:{CockpitCamera.Get(),ChaseCamera.Get(),BeautyCamera.Get()}){
        // Fixed at night too: every lamp and effect is as strong as this camera needs, and an automatic one would turn night into day.
        auto& p=Camera->PostProcessSettings;p.AutoExposureMethod=AEM_Manual;p.AutoExposureBias=e.Bias;
        // Lamps need a wider glow at night, and dark corners must stay readable.
        p.BloomIntensity=e.bNight?.36f:.235f;p.LocalExposureShadowContrastScale=e.bNight?.69f:.84f;
        p.LocalExposureHighlightContrastScale=e.bNight?.78f:.88f;
    }
    Lamps.Set(Dash.Brake,Night,bLightsOn);
}
void AOctaneCar::SetBeautyShot(const FVector& Location,const FVector& Target,float FieldOfView,bool bCut){
    MenuBeautyPage=0;BeautyCamera->bOverrideAspectRatioAxisConstraint=false;
    ShotLocation=Location;ShotTarget=Target;ShotFov=FieldOfView;if(bCut){EyeLocation=Location;EyeTarget=Target;EyeFov=FieldOfView;}
}
void AOctaneCar::SetMenuBeautyFrame(int32 Page){
    MenuBeautyPage=Page;bMenuSightReady=false;MenuSightYaw=0;
    // Existing road station, safely past the start gantry; the race still uses
    // PlaceOnGrid. No geometry, lateral lane offset or vehicle scale changes.
    if(Page&&Track)PlaceAt(FMath::Clamp(int32(90/Track->Step),1,Track->Count()-1));
}
void AOctaneCar::FitMenuBeauty(FVector& Eye,FVector& Target,float Fov){
    FVector2D Viewport(1920,1080);
    if(GEngine&&GEngine->GameViewport)GEngine->GameViewport->GetViewportSize(Viewport);
    if(Viewport.X<1||Viewport.Y<1)return;
    const double Aspect=Viewport.X/Viewport.Y,MenuViewportWidth=1080*Aspect;
    BeautyCamera->SetAspectRatio(float(Aspect));
    BeautyCamera->bOverrideAspectRatioAxisConstraint=true;
    BeautyCamera->AspectRatioAxisConstraint=AspectRatio_MaintainXFOV;
    if(bMenuSightReady&&FMath::IsNearlyEqual(MenuSightAspect,Aspect,1e-4)&&FMath::IsNearlyEqual(MenuSightFov,double(Fov),.1)){
        Eye=MenuSightEye;Target=MenuSightTarget;return;
    }
    // Mesh bounds include wings, mirrors and tires. Cameras, lamps, decals
    // and hidden cockpit parts must not enlarge the frame.
    const auto ReadBounds=[&](){
        FBox Result(ForceInit);
        TInlineComponentArray<UStaticMeshComponent*> Meshes;GetComponents(Meshes);
        for(const auto* Mesh:Meshes){
            if(!Mesh->GetStaticMesh()||!Mesh->IsVisible()||Mesh->bHiddenInGame)continue;
            bool bHiddenByParent=false;
            for(auto* Parent=Mesh->GetAttachParent();Parent&&Parent!=CarRoot;Parent=Parent->GetAttachParent())
                if(!Parent->IsVisible()||Parent->bHiddenInGame){bHiddenByParent=true;break;}
            if(bHiddenByParent)continue;
            const FTransform Relative=Mesh->GetComponentTransform().GetRelativeTransform(CarRoot->GetComponentTransform());
            Result+=Mesh->CalcBounds(Relative).GetBox();
        }
        return Result;
    };
    FBox Bounds=ReadBounds();if(!Bounds.IsValid)return;
    FVector Centre=Bounds.GetCenter();
    const double PreferredYaw=FMath::RadiansToDegrees(FMath::Atan2(ShotLocation.Y-ShotTarget.Y,ShotLocation.X-ShotTarget.X));
    const auto SolveView=[&](double Yaw,double Pitch,FVector& OutEye,FVector& OutTarget){
    const double A=FMath::DegreesToRadians(Yaw),B=FMath::DegreesToRadians(Pitch);
    const FVector Forward(-std::cos(A)*std::cos(B),-std::sin(A)*std::cos(B),-std::sin(B));
    const FVector Right=FVector::CrossProduct(FVector::UpVector,Forward).GetSafeNormal();
    const FVector Up=FVector::CrossProduct(Forward,Right).GetSafeNormal();
    std::array<OctaneMenuFrame::Point,8> Points;
    for(int32 i=0;i<8;++i){
        const FVector Corner((i&1)?Bounds.Max.X:Bounds.Min.X,(i&2)?Bounds.Max.Y:Bounds.Min.Y,(i&4)?Bounds.Max.Z:Bounds.Min.Z);
        const FVector Delta=Corner-Centre;
        Points[i]={FVector::DotProduct(Delta,Right),FVector::DotProduct(Delta,Up),FVector::DotProduct(Delta,Forward)};
    }
    // Page 1: setup, 2: car/paint, 3: event. Positions follow Menus.cpp's
    // 1080-high design space. Keep whole tires above the strips at y=884.
    OctaneMenuFrame::Rect Safe{.22,.28,.96,.78};double CX=.60,CY=.53;
    if(MenuBeautyPage==2){Safe={.07,.40,std::max(.45,1-490/MenuViewportWidth),.78};CX=(Safe.Left+Safe.Right)*.5;CY=.59;}
    if(MenuBeautyPage==3){Safe={std::min(.70,790/MenuViewportWidth),.30,.96,.80};CX=(Safe.Left+Safe.Right)*.5;CY=.55;}
    const auto Fit=OctaneMenuFrame::Solve(Points,std::tan(FMath::DegreesToRadians(double(Fov)*.5)),Aspect,Safe,CX,CY);
    OutTarget=Centre-Right*Fit.Horizontal-Up*Fit.Vertical;
    OutEye=OutTarget-Forward*Fit.Distance;
    };
    if(!bMenuSightReady||!FMath::IsNearlyEqual(MenuSightAspect,Aspect,1e-4)||!FMath::IsNearlyEqual(MenuSightFov,double(Fov),.1)){
        std::vector<OctaneMenuFrame::Point> Road;
        if(Track)for(const auto& Station:Track->Stations)Road.push_back({Station.X*100.,Station.Y*100.,Station.Z*100.});
        const auto Point=[](const FVector& V){return OctaneMenuFrame::Point{V.X,V.Y,V.Z};};
        // Imported scenery has NO_COLLISION. Retain ALL visible component and
        // instance bounds, including course-wide aggregates and low vegetation.
        // Their conservative intersections are evidence of uncertainty, never
        // a reason to treat an omitted barrier/grass mesh as transparent.
        TArray<FBox> Obstacles;
        for(TActorIterator<AActor> It(GetWorld());It;++It){
            if(*It==this||It->IsHidden())continue;
            TInlineComponentArray<UStaticMeshComponent*> Parts;It->GetComponents(Parts);
            for(const auto* Part:Parts){
                if(!Part->IsVisible()||Part->bHiddenInGame||!Part->GetStaticMesh())continue;
                bool bHiddenByParent=false;
                for(auto* Parent=Part->GetAttachParent();Parent;Parent=Parent->GetAttachParent())
                    if(!Parent->IsVisible()||Parent->bHiddenInGame){bHiddenByParent=true;break;}
                if(bHiddenByParent)continue;
                if(const auto* Instances=Cast<UInstancedStaticMeshComponent>(Part)){
                    for(int32 i=0;i<Instances->GetInstanceCount();++i){FTransform Transform;
                        if(Instances->GetInstanceTransform(i,Transform,true))Obstacles.Add(Part->GetStaticMesh()->GetBoundingBox().TransformBy(Transform).ExpandBy(12));}
                }else Obstacles.Add(Part->Bounds.GetBox().ExpandBy(12));
            }
        }
        double Best=1e30;int BestStation=RouteHint;bool Found=false;
        // Keep the Mesa fix's station first. Only move to another actual road
        // station when no clear safe view exists; physical scale stays intact.
        for(double Metres:{90.,160.,260.,380.}){
            const int Station=Track?FMath::Clamp(int32(Metres/Track->Step),1,Track->Count()-1):RouteHint;
            if(Track&&Station!=RouteHint)PlaceAt(Station);
            Bounds=ReadBounds();if(!Bounds.IsValid)continue;Centre=Bounds.GetCenter();
            const FTransform Pose=CarRoot->GetComponentTransform();
            const FVector WorldCentre=Pose.TransformPosition(Centre);
            struct FCandidate {double Yaw,Pitch;FVector Eye,Aim,Start;};
            TArray<FCandidate> Candidates;
            FBox ViewRegion=Bounds.TransformBy(Pose);
            for(double Pitch:{10.,16.,22.})for(double Yaw:{PreferredYaw,-PreferredYaw,30.,-30.,20.,-20.,10.,-10.,0.,180.,160.,-160.}){
                FVector Candidate,Aim;SolveView(Yaw,Pitch,Candidate,Aim);
                const FVector Start=Pose.TransformPosition(Candidate);
                if(!Track||!OctaneMenuFrame::RoadSightSafe(Road,Point(Start),Point(WorldCentre),Track->RoadHalf*100.))continue;
                Candidates.Add(FCandidate{Yaw,Pitch,Candidate,Aim,Start});ViewRegion+=Start;
            }
            // Exact broad-phase envelope of all checked eyes and body corners.
            // This cannot drop an obstacle crossed by any candidate sight ray.
            TArray<FBox> Nearby;
            for(const FBox& Box:Obstacles)if(Box.Intersect(ViewRegion))Nearby.Add(Box);
            for(const FCandidate& Candidate:Candidates){
                double Score=0;
                for(int32 i=0;i<9;++i){
                    const FVector Local=i==8?Centre:FVector((i&1)?Bounds.Max.X:Bounds.Min.X,(i&2)?Bounds.Max.Y:Bounds.Min.Y,(i&4)?Bounds.Max.Z:Bounds.Min.Z);
                    const FVector End=Pose.TransformPosition(FMath::Lerp(Local,Centre,.06));
                    const FVector Direction=End-Candidate.Start;
                    // Count each bound: an enclosing aggregate must not mask
                    // the additional cost of a real foreground pole/arch.
                    for(const FBox& Obstacle:Nearby)if(FMath::LineBoxIntersection(Obstacle,Candidate.Start,End,Direction))Score+=1;
                }
                if(Score<Best){Best=Score;BestStation=Station;MenuSightYaw=Candidate.Yaw;MenuSightPitch=Candidate.Pitch;MenuSightEye=Candidate.Eye;MenuSightTarget=Candidate.Aim;Found=true;}
                if(Score==0)break;
            }
            if(Best==0)break;
        }
        if(Track&&RouteHint!=BestStation)PlaceAt(BestStation);
        bMenuSightReady=true;MenuSightAspect=Aspect;MenuSightFov=Fov;
        // All supported-road tests find a fitted view. If malformed/new input
        // defeats the search, stay over the road rather than reuse the rejected
        // roadside eye. This emergency view is explicitly NOT a framing pass.
        if(!Found){
            const FTransform Pose=CarRoot->GetComponentTransform();
            const FVector WorldEye=Pose.TransformPosition(Eye);
            const auto OnRoad=OctaneMenuFrame::ProjectRoad(Road,Point(WorldEye));
            MenuSightEye=std::isfinite(OnRoad.Distance)?Pose.InverseTransformPosition(FVector(OnRoad.Centre.X,OnRoad.Centre.Y,std::max(WorldEye.Z,OnRoad.Centre.Z+100))):Eye;
            MenuSightTarget=Centre;
        }
        UE_LOG(LogTemp,Display,TEXT("OCTANE_MENU_SIGHT car=%d course=%d yaw=%.1f score=%.2f roadSafe=%d station=%d pitch=%.1f"),CarIndex,CourseIndex,MenuSightYaw,Best,int(Found),BestStation,MenuSightPitch);
    }
    Eye=MenuSightEye;Target=MenuSightTarget;
}
FRacePose AOctaneCar::ReadPose() const {
    if(bFun)return Field.Drawn(0,1);
    const auto& c=Sim.Chassis;const FVector Forward=ToUnreal(c.DirToWorld({0,0,-1})),Up=ToUnreal(c.DirToWorld({0,1,0}));
    const FVector Origin=ToUnreal(c.Position())*100.-Up*Sim.Car.NominalClearance*100.-Forward*Rig.AxleMidpoint;
    return {Origin,FRotationMatrix::MakeFromXZ(Forward,Up).ToQuat()};
}
void AOctaneCar::PlaceAt(int32 Station,double Speed){
    bFun=bWantsFun||!OctaneCatalog::HasSimcade(CarIndex,CourseIndex);
    Ground.Hint=RouteHint=Station;Autopilot.Reset();Filter=Simcade::InputFilter();
    static constexpr const char* Setups[]={"","tarmac","gravel","snow"}; // the first one picks by road
    Sim.Configure(Simcade::PresetFor(TCHAR_TO_UTF8(OctaneCatalog::Cars()[CarIndex].Key),Setups[CarSetup],Track->Road));
    Sim.ResetOnSurface(Track->Point(Station),Track->Rotation(Station),Ground,Speed);
    Field.Sim.Stand(Field.Player(),Race::FromCircuit(*Track,Station*Track->Step),0,Speed);Field.Settle();Field.Remember();
    Accumulator=StuckSeconds=0;PreviousAlong=Station*Track->Step;bStraightAeroRequest=false;ResetDrivingCamera();Jolt=0;LastTravel=Field.Player().Yaw;Dash=FDash();ReadDash();
    Previous=Current=ReadPose();DrawRig(1);
}
/** Moves the Simcade car to where the race model lined the player up. */
void AOctaneCar::PlaceOnGrid(){
    const Race::Racer& p=Field.Player();const double Along=Field.Along(p);const int32 Station=int32(Along/Track->Step);const Simcade::Quat q=Track->Rotation(Station);
    const Race::GridSlot Slot{p.S,p.Lat};PlaceAt(Station);Field.Sim.Stand(Field.Player(),Slot.S,Slot.Lat);Field.Settle();Field.Remember();
    Sim.ResetOnSurface(Track->Point(Station)+q.Rotate({Slot.Lat,0,0}),q,Ground);PreviousAlong=Along;Previous=Current=ReadPose();DrawRig(1);
}
void AOctaneCar::StartRace(const FOctaneSettings& Settings,uint32 Seed){
    CarSetup=Settings.Setup;Ground.bWet=Autopilot.bWet=Settings.Weather!=0;
    const double Best=Lap.Best;Lap=FLapBoard();Lap.Best=Best;History.Reset();Trace.Reset();Ticks=0;
    SimulatedSeconds=PeakKmh=MaxLateral=0;BarrierContacts=0;SinceImpact=1e9;bFun=bWantsFun||!OctaneCatalog::HasSimcade(CarIndex,CourseIndex);
    // The live gap only makes sense against a lap in the same driving mode.
    const int32 Mode=bFun?0:Settings.Mode;if(Mode!=TraceMode)BestTrace.Reset();TraceMode=Mode;
    Field.LineUp(CarIndex,Settings,Settings.LapCount(),!bFun,Seed);PlaceOnGrid();Lap.Distance=Field.Distance(Field.Player());bRunning=true;bLocked=true;
}
void AOctaneCar::Recover(){
    const int32 Station=RouteHint;auto& Racer=Field.Player();PlaceAt(Station);Lap.bClean=false;Field.Sim.Checked.Relocate(Racer.S,true);
    Field.Sim.Events.push_back({Race::Event::Type::Rescue,0,-1,Racer.Pos});
}

Simcade::Controls AOctaneCar::ReadControls(Simcade::AnalogSources& Analog) const {
    Simcade::Controls In;const auto* Player=Cast<APlayerController>(GetController());if(!Player)return In;
    const auto Any=[Player](std::initializer_list<FKey> Keys){for(const FKey& k:Keys)if(Player->IsInputKeyDown(k))return true;return false;};
    const double Gas=Player->GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis),Stop=Player->GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis),Stick=Player->GetInputAnalogKeyState(EKeys::Gamepad_LeftX);
    const bool bGas=Any({EKeys::W,EKeys::Up}),bStop=Any({EKeys::S,EKeys::Down}),bLeft=Any({EKeys::A,EKeys::Left}),bRight=Any({EKeys::D,EKeys::Right});
    Analog.bThrottle=!bGas&&Gas>.02;Analog.bBrake=!bStop&&Stop>.02;Analog.bSteer=!bLeft&&!bRight&&FMath::Abs(Stick)>.09;
    In.Throttle=bGas?1:Gas;In.Brake=bStop?1:Stop;In.Steer=bLeft||bRight?double(bRight)-double(bLeft):Analog.bSteer?Stick:0;
    In.Handbrake=Any({EKeys::SpaceBar,EKeys::Gamepad_FaceButton_Bottom})?1:0;return In;
}
void AOctaneCar::Advance(){
    if(bFun)AdvanceFun();else AdvanceSimcade();
    ReadDash();const Race::Racer& Me=Field.Player();MaxLateral=FMath::Max(MaxLateral,FMath::Abs(Me.Lat));PeakKmh=FMath::Max(PeakKmh,Dash.SpeedKmh());
    if(bLocked)return;
    SimulatedSeconds+=Simcade::StepSeconds;SinceImpact+=Simcade::StepSeconds;Lap.bSelfDriven|=bAutopilot;TimeLap(Field.Along(Me),TookLap());AddSample();
}
/** The race model decides when a lap counts: the car must pass every sector. */
bool AOctaneCar::TookLap() const {
    for(size_t i=EventMark;i<Field.Sim.Events.size();++i)if(Field.Sim.Events[i].What==Race::Event::Type::Lap&&!Field.Sim.Events[i].A)return true;return false;
}
void AOctaneCar::AdvanceFun(){
    auto& Game=Field.Sim;EventMark=Game.Events.size();if(bLocked)return;
    Simcade::AnalogSources Analog;Simcade::Controls In=bAutopilot?Simcade::Controls():ReadControls(Analog);if(Script){In.Throttle=Script->Throttle;In.Brake=Script->Brake;In.Steer=Script->Steer;In.Handbrake=Script->bHandbrake;}const bool bHand=In.Handbrake>0;
    if(bHand&&!bWasHandbrake)Game.Kick();bWasHandbrake=bHand;
    Game.bAssist=bAutopilot;Game.Step(Simcade::StepSeconds,{In.Throttle,In.Brake,In.Steer,bHand});RouteHint=int32(Field.Along(Field.Player())/Track->Step);
    Dash.Throttle=In.Throttle;Dash.Brake=In.Brake;Dash.Steer=In.Steer;
    if(bAutopilot||Game.bFinished){const auto Own=Game.SelfDrive();Dash.Throttle=Own.Throttle;Dash.Brake=Own.Brake;Dash.Steer=Own.Steer;}
    for(size_t i=EventMark;i<Game.Events.size();++i){const auto& e=Game.Events[i];if(e.What==Race::Event::Type::Crash&&(!e.A||!e.B)){BarrierContacts+=e.B<0;LastImpact=e.Force;SinceImpact=0;}}
    if(NeedsRescue(In))Recover();
}
void AOctaneCar::AdvanceSimcade(){
    using namespace Simcade;
    auto& Game=Field.Sim;EventMark=Game.Events.size();Controls In;
    if(bLocked)In.Brake=1;
    else if(bAutopilot){
        In=Autopilot.Drive(Sim);const double Room=Race::SpeedBehind(Game,*Track,Ground.bWet)-Sim.ForwardSpeed();
        // Ease off before the speed of the car ahead is reached; an on/off throttle upsets the car in traffic.
        In.Throttle=FMath::Min(In.Throttle,Simcade::Clamp(.3+Room*.25,0,1));if(Room<-1)In.Brake=FMath::Max(In.Brake,Simcade::Clamp((-Room-1)*.2,0,1));
    }else{
        AnalogSources Analog;In=ReadControls(Analog);
        // Same rule as the web game: braking, steering or sliding closes the flaps and clears the request.
        if(In.Brake>.08||FMath::Abs(In.Steer)>.15||FMath::Abs(Sim.SideslipDeg())>5)bStraightAeroRequest=false;
        In.bStraightAero=bStraightAeroRequest;In=Filter.Update(In,Sim,Analog,StepSeconds);
    }
    if(bLocked)In.bAllowReverse=false;
    const Race::RigidState Before=FOctaneRace::StateOf(Sim);
    Sim.Step(In,Ground);
    if(!Sim.IsHealthy()){UE_LOG(LogTemp,Error,TEXT("Unstable vehicle state at station %d; recovering"),RouteHint);Recover();return;}
    const BarrierHit Hit=ResolveBarrier(*Track,Sim,RouteHint);
    if(Hit.bHit){++BarrierContacts;if(Hit.ImpactSpeed>1.5){LastImpact=Hit.ImpactSpeed;SinceImpact=0;}}
    const Vec3 At=Sim.Chassis.Position();RouteHint=Track->Locate(-At.Z,At.X,RouteHint).Index;if(bLocked)return;
    for(const auto& Push:Game.StepAround(StepSeconds,Before,FOctaneRace::StateOf(Sim),Sim.ForwardSpeed(),-Sim.SideslipDeg()*DegToRad)){
        Sim.Chassis.ApplyImpulse(Push.Impulse,Push.Point);Sim.Chassis.Com=Sim.Chassis.Com+Push.Correction;if(Push.ImpactSpeed>1.5){LastImpact=Push.ImpactSpeed;SinceImpact=0;}
    }
    Race::Racer& Me=Field.Player();Me.bScraping=Hit.bHit;Me.Braking=In.Brake;
    if(Hit.bHit&&Race::IsNewImpact(Me.Body,Me.Lat<0?Race::LeftWall:Race::RightWall,Game.Time)&&Hit.ImpactSpeed>1)
        Game.Events.push_back({Race::Event::Type::Crash,0,-1,Hit.Point,Game.Road.Right[Me.Idx]*Simcade::Sign(Me.Lat),Hit.ImpactSpeed});
    if(NeedsRescue(In))Recover();
}
/** On its roof, or pushing against something without moving. Same delays as the web game. */
bool AOctaneCar::NeedsRescue(const Simcade::Controls& In){
    const bool bOver=!bFun&&Sim.Chassis.DirToWorld({0,1,0}).Y<.35,bStuck=FMath::Abs(Dash.Speed)<1&&(bAutopilot||In.Throttle>.5)&&!Field.Sim.bFinished&&SimulatedSeconds>4;
    StuckSeconds=bOver||bStuck?StuckSeconds+Simcade::StepSeconds:0;return StuckSeconds>(bOver?RolloverLimit:StuckLimit);
}
void AOctaneCar::ReadDash(){
    if(!bFun){
        Dash.Speed=Sim.ForwardSpeed();Dash.Rpm=Sim.Drive.Rpm;Dash.MaxRpm=Sim.Car.MaxRpm;Dash.ShiftRpm=Sim.Car.ShiftUpRpm;Dash.Gear=Sim.Drive.Gear;Dash.Gears=int32(Sim.Car.Gears.size());
        Dash.Throttle=Sim.Input.Throttle;Dash.Brake=Sim.Input.Brake;Dash.Steer=Sim.Input.Steer;Dash.LateralG=Sim.LateralG();Dash.LongitudinalG=Sim.LongitudinalG();Dash.YawRate=-Sim.Chassis.Omega.Y;return;
    }
    // The Fun model has no forces, so the accelerations come from how speed and direction changed.
    const Race::Racer& p=Field.Player();const double Travel=p.Yaw+p.Drift(),Turn=FMath::FindDeltaAngleRadians(LastTravel,Travel)/Simcade::StepSeconds,k=.12;
    Dash.LongitudinalG+=(FMath::Clamp((p.Speed-Dash.Speed)/Simcade::StepSeconds/9.81,-6.,6.)-Dash.LongitudinalG)*k;Dash.LateralG+=(FMath::Clamp(-Turn*p.Speed/9.81,-6.,6.)-Dash.LateralG)*k;Dash.YawRate+=(FMath::Clamp(-Turn,-4.,4.)-Dash.YawRate)*k;
    LastTravel=Travel;Dash.Speed=p.Speed;Dash.Gears=p.V.Gears;Dash.Gear=p.Speed<-.4?-1:FMath::Max(1,Race::GearFor(p.V,p.Speed));Dash.Rpm=Race::RpmOf(p.Model,Race::EngineRev(p.V,p.Speed));Dash.MaxRpm=Race::RpmOf(p.Model,1);Dash.ShiftRpm=Dash.MaxRpm*.95;
}
void AOctaneCar::AddSample(){
    if(++Ticks%FTelemetryHistory::TicksPerSample==0)
        History.Add({float(SimulatedSeconds),float(Dash.SpeedKmh()),float(Dash.Rpm),float(Dash.Throttle),float(Dash.Brake),float(Dash.Steer),float(Dash.LateralG),float(Dash.LongitudinalG)});
}
void AOctaneCar::TimeLap(double Along,bool bLapDone){
    const double Length=Track->Length,Step=Along-PreviousAlong;PreviousAlong=Along;
    Lap.Distance+=Step-Length*FMath::RoundToDouble(Step/Length);Lap.Current+=Simcade::StepSeconds;Lap.SincePassedLine+=Simcade::StepSeconds;
    const int32 Mark=int32(Lap.Distance/TraceStep);
    while(Lap.Distance>=0&&Trace.Num()<=Mark)Trace.Add(float(Lap.Current));
    Lap.bHasDelta=BestTrace.IsValidIndex(Mark);if(Lap.bHasDelta)Lap.Delta=Lap.Current-BestTrace[Mark];
    const bool bCounts=Lap.bClean&&!Lap.bSelfDriven;const int32 Sector=FMath::Clamp(int32(Lap.Distance/Length*FLapBoard::Sectors),0,FLapBoard::Sectors);
    if(Sector>Lap.Sector){
        const double Split=Lap.Current-Lap.SectorStart;Lap.SectorTime[Lap.Sector]=Split;Lap.SectorStart=Lap.Current;
        double& Best=Lap.BestSector[Lap.Sector];if(bCounts&&(Best==0||Split<Best))Best=Split;Lap.Sector=Sector;
    }
    if(!bLapDone)return;
    Lap.Last=Lap.Current;Lap.bNewBest=bCounts&&(Lap.Best==0||Lap.Last<Lap.Best);
    if(Lap.bNewBest)Lap.Best=Lap.Last;
    if(bCounts&&(BestTrace.IsEmpty()||Lap.Last<BestTrace.Last()))BestTrace=Trace;
    ++Lap.Lap;Lap.Distance=Field.Distance(Field.Player());Lap.Current=Lap.SectorStart=Lap.SincePassedLine=0;Lap.Sector=0;Lap.bClean=true;Lap.bSelfDriven=false;Trace.Reset();
}
/** What the driver reads: numbers on the wheel or dash screen and the needles of round dials. */
FString AOctaneCar::ReadoutText(const FString& Shows,const FString& Gear,const FString& Speed) const {
    const auto Time=[](double s){return s>0?FString::Printf(TEXT("%d:%06.3f"),int32(s/60),FMath::Fmod(s,60.)):FString(TEXT("-:--.---"));};
    if(Shows==TEXT("gear"))return Gear;if(Shows==TEXT("speed"))return Speed;if(Shows==TEXT("last"))return Time(Lap.Last);if(Shows==TEXT("best"))return Time(Lap.Best);
    if(Shows==TEXT("lap"))return FString::FromInt(Lap.Lap);if(Shows==TEXT("delta"))return Lap.bHasDelta?FString::Printf(TEXT("%+.2f"),Lap.Delta):FString(TEXT("--"));
    if(Shows==TEXT("place")){const std::vector<int> Order=Field.Sim.Order();for(size_t i=0;i<Order.size();++i)if(!Field.Sim.Racers[Order[i]].Index)return FString::Printf(TEXT("%d/%d"),int32(i+1),int32(Order.size()));return FString();}
    return FString::FromInt(FMath::RoundToInt32(Dash.Rpm/10)*10);
}
void AOctaneCar::DrawInstruments(){
    for(int32 i=0;i<FMath::Min(MaxNeedles,Rig.Needles.Num());++i){
        const auto& n=Rig.Needles[i];const double Reading=n.Shows==TEXT("rpm")?Dash.Rpm:FMath::Abs(Dash.SpeedKmh());
        Needles[i]->SetRelativeRotation(FQuat(n.Axis,FMath::DegreesToRadians(n.Sweep*FMath::Clamp(Reading/n.Max,0.,1.05))));
    }
    // Shift lights: green, red, then blue at the best moment to change up.
    static const TPair<const TCHAR*,double> Lights[]={{TEXT("ShiftGreen"),.84},{TEXT("ShiftRed"),.91},{TEXT("ShiftBlue"),.97}};int32 Lit=0;for(const auto& l:Lights)Lit+=Dash.Rpm>=l.Value*Dash.ShiftRpm;
    if(const int32 Off=SteeringWheel->GetMaterialIndex(TEXT("LedOff"));Off!=INDEX_NONE&&Lit!=ShiftLit){
        ShiftLit=Lit;for(int32 i=0;i<3;++i)if(const int32 Slot=SteeringWheel->GetMaterialIndex(Lights[i].Key);Slot!=INDEX_NONE)SteeringWheel->SetMaterial(Slot,i<Lit?nullptr:SteeringWheel->GetMaterial(Off));
    }
    // Real displays refresh a few times a second; numbers that change every frame smear.
    const double Now=GetWorld()->GetTimeSeconds();if(Now-NumbersDrawn<.25&&Now>=NumbersDrawn&&Dash.Gear==GearDrawn)return;
    NumbersDrawn=Now;GearDrawn=Dash.Gear;
    const FString Gear=Dash.Gear<0?TEXT("R"):Dash.Gear==0?TEXT("N"):FString::FromInt(Dash.Gear),Speed=FString::FromInt(FMath::RoundToInt32(FMath::Abs(Dash.SpeedKmh())*(bMph?MphPerKmh:1)));
    if(Rig.bWheelDisplay)WheelDisplay->SetText(FText::FromString(Gear+TEXT("  ")+Speed));
    for(int32 i=0;i<FMath::Min(MaxReadouts,Rig.Readouts.Num());++i){
        Readouts[i]->SetText(FText::FromString(ReadoutText(Rig.Readouts[i].Shows,Gear,Speed)));
    }
}
void AOctaneCar::DrawRig(double Alpha){
    const FVector Location=FMath::Lerp(Previous.Location,Current.Location,Alpha);const FQuat Rotation=FQuat::Slerp(Previous.Rotation,Current.Rotation,Alpha);
    SetActorLocationAndRotation(Location,Rotation,false);const Race::Racer& Me=Field.Player();
    const double Steer=bFun?Me.WheelAngle:(Sim.Tyres[0].Steer+Sim.Tyres[1].Steer)*.5;Lamps.Set(Me.Braking,Night,bLightsOn);
    // From the driver's seat the body must stay fixed to the cockpit parts.
    Body->SetRelativeTransform(bFun&&View!=EOctaneCamera::Cockpit?OctaneRig::LeanOf(Me,Rig.Size.Z):FTransform::Identity);
    double WheelDegrees=FMath::RadiansToDegrees(Steer)*Rig.SteeringWheelRatio;
    const auto Kind=Race::KindOf(TCHAR_TO_UTF8(OctaneCatalog::Cars()[CarIndex].Key));
    if(Kind==Race::Kind::Comet||Kind==Race::Kind::Manta||Kind==Race::Kind::Duck)
        WheelDegrees=OctaneCockpit::FormulaAngle(Steer,.45);
    else if(Kind==Race::Kind::F1||(Kind==Race::Kind::McLaren&&bFun))
        WheelDegrees=OctaneCockpit::FormulaAngle(Steer,.31);
    else if(Kind==Race::Kind::McLaren)
        WheelDegrees=FMath::Clamp(WheelDegrees,-OctaneCockpit::FormulaLockDegrees,OctaneCockpit::FormulaLockDegrees);
    const FQuat Tilt(FRotator(Rig.SteeringWheelTilt,0,0));
    SteeringWheel->SetRelativeRotation(Tilt*FQuat(FRotator(0,0,WheelDegrees)));
    // Drive the hand and forearm independently in the car frame. A long
    // steering lock is never applied rigidly to a shoulder.
    const bool bTurning=bRunning&&FMath::Abs(WheelDegrees-LastDriverWheel)>.005;
    const double Dt=GetWorld()?GetWorld()->GetDeltaSeconds():0.;
    for(int32 side=0;side<2;++side){
        const double Target=bTurning?OctaneCockpit::Grip(WheelDegrees,side?1:-1,Rig.bDriverRegrip).Release:0.;
        DriverLift[side]=bRunning?FMath::FInterpConstantTo(DriverLift[side],Target,Dt,14.):0.;
    }
    // When steering turns quickly between strokes, never lift the next
    // hand while its counterpart is still in the air due to settling.
    if(DriverLift[0]>.0001&&DriverLift[1]>.0001){
        const auto Left=OctaneCockpit::Grip(WheelDegrees,-1,Rig.bDriverRegrip);
        DriverLift[Left.Release>0.?1:0]=0.;
    }
    LastDriverWheel=WheelDegrees;
    if(View==EOctaneCamera::Cockpit)for(int32 i=0;i<DriverParts.Num()&&i<Rig.DriverParts.Num();++i){
        const auto& Part=Rig.DriverParts[i];const auto Grip=OctaneCockpit::Grip(WheelDegrees,Part.Side,Rig.bDriverRegrip);
        const FQuat Turn=Tilt*FQuat(FRotator(0,0,Grip.Angle))*Tilt.Inverse();
        const FVector Lift=Tilt.RotateVector(FVector(-DriverLift[Part.Side>0?1:0]*4.,0,0));
        const FVector Center=Rig.SteeringWheelAt;
        const auto Follow=[&](const FVector& P){return Center+Turn.RotateVector(P-Center)+Lift;};
        const FTransform Base=Part.bWheelSpace?FTransform(Tilt,Center):FTransform::Identity;
        if(Part.Kind==TEXT("Hand"))DriverParts[i]->SetRelativeTransform(FTransform(Turn*Base.GetRotation(),Follow(Base.GetLocation())));
        else{
            // This wrist is authored/measured from the sleeve's actual opening.
            // Apply the SAME rotation as the hand to that shared neutral
            // contact point, preserving its neutral overlap with the cuff.
            const FVector Rest=Part.Wrist-Part.Shoulder,Target=Follow(Part.Wrist)-Part.Shoulder;
            const double S=Rest.Size()>1.e-4?Target.Size()/Rest.Size():1.;
            const FQuat Bend=FQuat::FindBetweenVectors(Rest,Target);
            if(Part.bLongitudinal){
                const FQuat RestFrame=FRotationMatrix::MakeFromXZ(Rest,FVector::UpVector).ToQuat();
                DriverParts[i]->SetRelativeTransform(FTransform(Bend*RestFrame,Part.Shoulder,FVector(S,1.,1.)));
            }else DriverParts[i]->SetRelativeTransform(FTransform(Bend*Base.GetRotation(),Part.Shoulder+Bend.RotateVector((Base.GetLocation()-Part.Shoulder)*S),FVector(S)));
        }
    }
    if(View==EOctaneCamera::Cockpit)DrawInstruments();
    if(bFun){for(int32 i=0;i<FMath::Min(Wheels.Num(),Rig.Wheels.Num());++i)OctaneRig::PlaceWheel(*Uprights[i],*Wheels[i],Rig.Wheels[i],Me);return;}
    const FTransform Pose(Current.Rotation,Current.Location);
    for(int32 i=0;i<FMath::Min(Wheels.Num(),Rig.Wheels.Num());++i){
        // The art decides where a wheel sits; the physics moves it up and down on its spring.
        const auto& w=Sim.Tyres[i];FVector Hub=Rig.Wheels[i].At;Hub.Z=Pose.InverseTransformPosition(ToUnreal(Sim.Hub(i))*100.).Z;
        Uprights[i]->SetRelativeLocationAndRotation(Hub,FRotator(0,FMath::RadiansToDegrees(w.Steer),Rig.Wheels[i].Lean));
        Wheels[i]->SetRelativeRotation(FRotator(-FMath::RadiansToDegrees(FMath::Fmod(w.Spin,2*UE_DOUBLE_PI)),0,0));
    }
}
void AOctaneCar::DrawCameras(double DeltaSeconds){
    const auto Ease=[DeltaSeconds](double Rate){return 1-FMath::Exp(-DeltaSeconds*Rate);};
    if(View==EOctaneCamera::Beauty){
        BeautyTime+=DeltaSeconds;const double k=Ease(2.2);
        EyeLocation=FMath::Lerp(EyeLocation,ShotLocation,k);EyeTarget=FMath::Lerp(EyeTarget,ShotTarget,k);EyeFov=FMath::Lerp(EyeFov,ShotFov,float(k));
        static const bool FixedShot=FParse::Param(FCommandLine::Get(),TEXT("RenderOffScreen"))&&FParse::Param(FCommandLine::Get(),TEXT("OctaneFixedShot"));
        FVector Eye=(FixedShot||MenuBeautyPage)?EyeLocation:(EyeLocation-EyeTarget).RotateAngleAxis(3.5*FMath::Sin(BeautyTime*.16),FVector::UpVector)+EyeTarget;
        FVector Target=EyeTarget;if(MenuBeautyPage){EyeFov=ShotFov;FitMenuBeauty(Eye,Target,EyeFov);}
        BeautyCamera->SetRelativeLocationAndRotation(Eye,(Target-Eye).Rotation());BeautyCamera->SetFieldOfView(EyeFov);
        auto& p=BeautyCamera->PostProcessSettings;
        p.bOverride_LumenFrontLayerTranslucencyReflections=true;p.LumenFrontLayerTranslucencyReflections=true;
        p.DepthOfFieldFstop=2.8f;p.CameraShutterSpeed=250.f*FMath::Square(8.f/2.8f);p.bOverride_DepthOfFieldFocalDistance=true;
        p.bOverride_LumenFinalGatherQuality=true;p.LumenFinalGatherQuality=1.5f;p.bOverride_LumenReflectionQuality=true;p.LumenReflectionQuality=1.5f; // still shots can afford it
        // wider lens, faster shutter: same brightness
        p.DepthOfFieldFocalDistance=float((Eye-Target).Size()-60);return;
    }
    using namespace OctaneDrivingCamera;
    const Race::Racer& Me=Field.Player();const auto& v=Me.V;
    const bool McLaren=Me.Model==Race::Kind::McLaren,Rally=Race::IsRally(Me.Model);
    const bool Sedan=Me.Model==Race::Kind::Mazda6||Me.Model==Race::Kind::Polo2009;
    const double vr=Clamp(std::abs(Dash.Speed)/std::max(1.,v.Top),0.,1.);
    const FVector Origin=GetActorLocation(),Forward=GetActorForwardVector(),Right=GetActorRightVector();
    const double Pitch=std::atan2(Forward.Z,std::hypot(Forward.X,Forward.Y));
    const double Yaw=-std::atan2(Forward.Y,Forward.X);
    const double Roll=std::asin(Clamp(Right.Z/std::max(.0001,std::cos(Pitch)),-1.,1.));
    const double Drift=bFun?Me.Drift():-Sim.SideslipDeg()*Simcade::DegToRad;
    const double CameraPitch=McLaren?-.189:Sedan?-.162:-.153;
    const double Impact=FMath::Max(Field.Sim.Shake,Jolt);
    Jolt*=std::exp(-DeltaSeconds*7);
    const double t=SimulatedSeconds;
    const double blend=Blend(CameraSettings,DeltaSeconds);
    Angles Stable{Pitch,Yaw,Roll};
    if(!bFun){
        const auto Feedback=CameraFeedback(Dash.LateralG,Dash.LongitudinalG,Sim.Chassis.LocalAcceleration.Y/9.81,CameraSettings,Impact,t);
        Stable=StabilizedAngles(Stable,Sim.Chassis.Velocity,Feedback,CameraPitch);
        const FVector Target=OctaneSpace::Point(Feedback.Seat*.25);
        if(!bSdkCameraActive||CameraSettings.Shake==0)SeatOffset=Target;
        else SeatOffset=FMath::Lerp(SeatOffset,Target,blend);
    }
    const auto WebRotation=[](Angles a){const auto q=Rotation(a);return FRotationMatrix::MakeFromXZ(OctaneSpace::Direction(q.Rotate({0,0,-1})),OctaneSpace::Direction(q.Rotate({0,1,0}))).ToQuat();};
    const auto Fov=[&](UCameraComponent* camera,double degrees){
        FVector2D Size(16,9);if(GEngine&&GEngine->GameViewport)GEngine->GameViewport->GetViewportSize(Size);
        const double Aspect=Size.Y>0?Size.X/Size.Y:16./9.;
        camera->SetFieldOfView(float(HorizontalFov(degrees,Aspect)));
    };
    if(View==EOctaneCamera::Cockpit){
        bChaseActive=false;
        FVector Eye;FQuat Orientation;
        if(!bFun){
            Eye=GetActorTransform().TransformPosition(Rig.Eye+SeatOffset);
            const FQuat Target=WebRotation(Stable);
            CameraOrientation=bSdkCameraActive?FQuat::Slerp(CameraOrientation,Target,blend):Target;
            bSdkCameraActive=true;Orientation=CameraOrientation;
        }else{
            const double Heading=Yaw+Drift*(Rally?.16:.34);
            const FVector Flat(std::cos(Yaw),-std::sin(Yaw),0),Side(std::sin(Yaw),std::cos(Yaw),0);
            Eye=Origin+Flat*Rig.Eye.X+Side*Rig.Eye.Y+FVector(0,0,Rig.Eye.Z);
            Eye.Z+=Me.Body.Compression*(McLaren||Rally?100.:74.);
            Eye.Z+=std::sin(t*13.7)*(McLaren||Rally?.2:.9)*vr;
            if(Field.Sim.Rule.bGravel)Eye.Z+=.7*vr*(std::sin(Me.S*1.7)+std::sin(Me.S*2.13));
            Eye.Y+=(FMath::FRand()-.5)*Impact*22;Eye.Z+=(FMath::FRand()-.5)*Impact*22;
            const FRotator Lean=OctaneRig::LeanOf(Me,Rig.Size.Z).GetRotation().Rotator();
            const double BodyPitch=FMath::DegreesToRadians(Lean.Pitch),BodyRoll=-FMath::DegreesToRadians(Lean.Roll);
            const double Slope=McLaren?Me.Body.Pitch+BodyPitch-.189:Rally?Me.Body.Pitch+BodyPitch-.153:Me.Body.Pitch*.85-(Sedan?.162:0);
            Orientation=WebRotation({Slope,Heading,-Me.Steer*vr*.05+BodyRoll*.55+(FMath::FRand()-.5)*Impact*.03});
        }
        CockpitCamera->SetWorldLocationAndRotation(Eye,Orientation);
        Fov(CockpitCamera.Get(),CockpitFov(McLaren,Sedan,Rally,!bFun,vr));return;
    }
    // Same world-space orbit and look-at point as the web camera; a chase view
    // never inherits the chassis roll or pitch, including when countersteering.
    const bool Close=View==EOctaneCamera::Close;
    const auto Frame=ChaseFraming(Close,v.Mass,v.WheelRear,Me.Model==Race::Kind::Duck,Me.Model==Race::Kind::Comet||Me.Model==Race::Kind::Manta,vr,Drift);
    const double Travel=bFun?Yaw+Drift:Stable.Yaw;
    FVector Fwd(std::cos(Travel),-std::sin(Travel),0);
    const FVector Desired=-Fwd*Frame.Distance*100+FVector(0,0,Frame.Height*100);
    if(!bChaseActive||(bFun&&FVector::Dist(ChaseOffset,Desired)>350)){ChaseOffset=Desired;bChaseActive=true;}
    ChaseOffset=FMath::Lerp(ChaseOffset,Desired,bFun?1-std::exp(-10*DeltaSeconds):blend);
    if(!bFun){
        FVector Horizontal(ChaseOffset.X,ChaseOffset.Y,0);
        if(Horizontal.SizeSquared()>10){Horizontal=Horizontal.GetSafeNormal()*Frame.Distance*100;ChaseOffset.X=Horizontal.X;ChaseOffset.Y=Horizontal.Y;Fwd=-Horizontal.GetSafeNormal();}
    }
    FVector Eye=Origin+ChaseOffset;
    Eye.Z-=Frame.Distance*100*(bFun?Me.Body.Pitch:Pitch)*(bFun?.72:.15);
    Eye.Z+=Me.Body.Clearance*18.;
    if(!bFun){Eye+=GetActorQuat().RotateVector(SeatOffset);bSdkCameraActive=true;}
    const FVector Aim=Origin+Fwd*310+FVector(0,0,Frame.AimHeight*100);
    ChaseCamera->SetWorldLocationAndRotation(Eye,FRotationMatrix::MakeFromXZ(Aim-Eye,FVector::UpVector).ToQuat());
    Fov(ChaseCamera.Get(),Frame.VerticalFov);

}
void AOctaneCar::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);
    if(!Track||CarIndex==INDEX_NONE)return;
    if(bRunning){
        Accumulator+=FMath::Min(double(DeltaSeconds),MaxFrameSeconds);
        for(int32 i=0;Accumulator>=Simcade::StepSeconds&&i<MaxTicksPerFrame;++i){Previous=Current;Field.Remember();Advance();Field.Settle();Current=ReadPose();Accumulator-=Simcade::StepSeconds;}
        DrawRig(GetAlpha());
    }
    DrawCameras(DeltaSeconds);
}

void AOctaneCar::CalcCamera(float DeltaTime,FMinimalViewInfo& OutResult){
    Super::CalcCamera(DeltaTime,OutResult);
    // Three.js setViewOffset(aspect,1,0,-.108,aspect,1): raise the lens
    // centre by 10.8% of the frame without tilting the McLaren driver's head.
    if(View==EOctaneCamera::Cockpit&&CarIndex!=INDEX_NONE&&FCString::Strcmp(OctaneCatalog::Cars()[CarIndex].Key,TEXT("mclaren"))==0)
        OutResult.OffCenterProjectionOffset.Y=.216;
}
