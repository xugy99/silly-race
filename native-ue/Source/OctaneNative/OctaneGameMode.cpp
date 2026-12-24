#include "OctaneGameMode.h"
#include "Camera/CameraComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "HAL/PlatformFileManager.h"
#include "UnrealClient.h"
#if WITH_EDITOR
#include "ShaderCompiler.h"
#include "AssetCompilingManager.h"
#endif
#include "HAL/IConsoleManager.h"
#include "GameFramework/GameUserSettings.h"
#include <cfloat>

namespace {
struct FRouteSample { double X,Y,Z,S,Bridge; };
#include "LakeRoute.inl"
constexpr int32 SampleCount=UE_ARRAY_COUNT(LakeSamples);
int32 Wrap(int32 i){return (i%SampleCount+SampleCount)%SampleCount;}
FVector Point(int32 i){const auto& p=LakeSamples[Wrap(i)];return FVector(p.X,p.Y,p.Z);}
struct FProjection { FVector Point; FVector Forward; double Lateral; double Along; int32 Index; };
FProjection Closest(const FVector& xy,int32 Hint,bool All=false) {
    double best=DBL_MAX; FProjection result{};
    const int32 start=All?0:Hint-35, end=All?SampleCount:Hint+36;
    for(int32 j=start;j<end;++j){
        const int32 i=Wrap(j);const FVector a=Point(i),b=Point(i+1),d=b-a;
        const double t=FMath::Clamp(FVector2D::DotProduct(FVector2D(xy-a),FVector2D(d))/FMath::Max(.0001,FVector2D(d).SizeSquared()),0.,1.);
        const FVector q=a+t*d;
        const double dist=FVector2D(xy-q).SizeSquared();
        if(dist>=best) continue;
        best=dist;
        FVector f=d.GetSafeNormal();
        FVector right(-f.Y,f.X,0);
        const double endS=i==SampleCount-1?LakeLength:LakeSamples[i+1].S;
        result={q,f,FVector::DotProduct(xy-q,right),FMath::Lerp(LakeSamples[i].S,endS,t),i};
    }
    if(!All&&best>3600.)return Closest(xy,Hint,true);
    return result;
}
UStaticMesh* Asset(const TCHAR* name,const TCHAR* folder=TEXT("Car")) {
    const FString p=FString::Printf(TEXT("/Game/Generated/%s/%s.%s"),folder,name,name);
    return LoadObject<UStaticMesh>(nullptr,*p);
}
struct FTreeSample { int32 Variant; double X,Y,Z,Yaw,Scale; };
#include "ForestInstances.inl"
void ApplyQuality(){
    FString profile=TEXT("balanced");
    FParse::Value(FCommandLine::Get(),TEXT("quality="),profile);
    int32 level=3;
    if(profile.Equals(TEXT("balanced"),ESearchCase::IgnoreCase)) level=2;
    if(profile.Equals(TEXT("cinematic"),ESearchCase::IgnoreCase))level=4;
    if(UGameUserSettings* Settings=GEngine->GetGameUserSettings()){
        Settings->SetOverallScalabilityLevel(level);
        int32 width=960,height=540;
        FParse::Value(FCommandLine::Get(),TEXT("ResX="),width);
        FParse::Value(FCommandLine::Get(),TEXT("ResY="),height);
        const bool offscreen=FParse::Param(FCommandLine::Get(),TEXT("RenderOffScreen"));
        if(!offscreen){
        Settings->SetFullscreenMode(EWindowMode::Windowed);
        Settings->SetScreenResolution(FIntPoint(FMath::Clamp(width,640,2560),FMath::Clamp(height,360,1440)));
        Settings->SetVSyncEnabled(false);
        Settings->SetFrameRateLimit(0);
        Settings->ApplySettings(false);
        }else{ Settings->SetVSyncEnabled(false); Settings->SetFrameRateLimit(24); Settings->ApplyNonResolutionSettings(); }
    }
    const int32 pool=level==2?2048:level==4?4096:3072;
    auto Set=[](const TCHAR* n,int32 value){if(auto* c=IConsoleManager::Get().FindConsoleVariable(n))c->Set(value,ECVF_SetByGameSetting);};
    Set(TEXT("r.Streaming.PoolSize"),pool);
    Set(TEXT("r.ScreenPercentage"),level==2?75:level==4?100:88);
    Set(TEXT("r.Shadow.Virtual.MaxPhysicalPages"),level==2?1024:level==4?4096:2048);
}
}

AOctaneGameMode::AOctaneGameMode(){DefaultPawnClass=AOctaneCar::StaticClass();HUDClass=AOctaneHUD::StaticClass();}
void AOctaneGameMode::StartPlay(){
    Super::StartPlay();
    AActor* forest=GetWorld()->SpawnActor<AActor>();
    if(!forest)return;
    USceneComponent* root=NewObject<USceneComponent>(forest,TEXT("ForestRoot"));
    forest->SetRootComponent(root);forest->AddInstanceComponent(root);root->RegisterComponent();
    for(int32 v=0;v<3;++v){
        const FString name=FString::Printf(TEXT("Pine%d"),v);
        auto* mesh=Asset(*name,TEXT("World"));if(!mesh)continue;
        auto* batch=NewObject<UHierarchicalInstancedStaticMeshComponent>(forest,FName(*name));
        forest->AddInstanceComponent(batch);batch->SetupAttachment(root);batch->SetStaticMesh(mesh);
        batch->SetCollisionEnabled(ECollisionEnabled::NoCollision);batch->SetCullDistances(42000,110000);
        batch->RegisterComponent();
        TArray<FTransform> transforms;
        for(const auto& t:ForestSamples)if(t.Variant==v)transforms.Emplace(FRotator(0,t.Yaw,0),FVector(t.X,t.Y,t.Z),FVector(t.Scale));
        batch->AddInstances(transforms,false,false);
    }
}
AOctaneCar::AOctaneCar(){
    PrimaryActorTick.bCanEverTick=true;
    CarRoot=CreateDefaultSubobject<USceneComponent>(TEXT("CarRoot"));SetRootComponent(CarRoot);
    Body=CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Body"));Body->SetupAttachment(CarRoot);Body->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    for(int i=0;i<4;++i){
        auto* u=CreateDefaultSubobject<USceneComponent>(FName(*FString::Printf(TEXT("Upright%d"),i)));u->SetupAttachment(CarRoot);Uprights.Add(u);
        auto* w=CreateDefaultSubobject<UStaticMeshComponent>(FName(*FString::Printf(TEXT("Wheel%d"),i)));w->SetupAttachment(u);w->SetCollisionEnabled(ECollisionEnabled::NoCollision);Wheels.Add(w);
    }
    CockpitTrim=CreateDefaultSubobject<UStaticMeshComponent>(TEXT("CockpitTrim"));CockpitTrim->SetupAttachment(CarRoot);CockpitTrim->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    SteeringWheel=CreateDefaultSubobject<UStaticMeshComponent>(TEXT("SteeringWheel"));
    SteeringWheel->SetupAttachment(CarRoot);SteeringWheel->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    SteeringWheel->SetRelativeLocation(FVector(81,0,79.6));
    WheelDisplay=CreateDefaultSubobject<UTextRenderComponent>(TEXT("WheelDisplay"));
    WheelDisplay->SetupAttachment(SteeringWheel);WheelDisplay->SetRelativeLocation(FVector(-0.15,0,3.5));
    WheelDisplay->SetRelativeRotation(FRotator(31.5,180,0));WheelDisplay->SetHorizontalAlignment(EHTA_Center);
    WheelDisplay->SetVerticalAlignment(EVRTA_TextCenter);WheelDisplay->SetWorldSize(1.55f);
    WheelDisplay->SetTextRenderColor(FColor(220,240,255));
    CockpitCamera=CreateDefaultSubobject<UCameraComponent>(TEXT("Cockpit"));CockpitCamera->SetupAttachment(CarRoot);
    CockpitCamera->SetRelativeLocation(FVector(27.3,0,108.2));CockpitCamera->SetRelativeRotation(FRotator(-10.8,0,0));CockpitCamera->FieldOfView=82.f;
    CockpitCamera->bUsePawnControlRotation=false;
    ChaseCamera=CreateDefaultSubobject<UCameraComponent>(TEXT("Chase"));ChaseCamera->SetupAttachment(CarRoot);
    ChaseCamera->SetRelativeLocation(FVector(-625,0,250));ChaseCamera->SetRelativeRotation(FRotator(-10,0,0));ChaseCamera->FieldOfView=83.f;ChaseCamera->bUsePawnControlRotation=false;ChaseCamera->SetAutoActivate(false);
    for(UCameraComponent* camera : {CockpitCamera.Get(),ChaseCamera.Get()}) {
        auto& exposure=camera->PostProcessSettings;
        exposure.bOverride_AutoExposureMethod=true;
        exposure.AutoExposureMethod=AEM_Manual;
        exposure.bOverride_AutoExposureApplyPhysicalCameraExposure=true;
        exposure.AutoExposureApplyPhysicalCameraExposure=true;
        exposure.bOverride_CameraISO=true; exposure.CameraISO=100.f;
        exposure.bOverride_CameraShutterSpeed=true; exposure.CameraShutterSpeed=250.f;
        exposure.bOverride_DepthOfFieldFstop=true; exposure.DepthOfFieldFstop=8.f;
        exposure.bOverride_AutoExposureBias=true; exposure.AutoExposureBias=.70f;
        camera->PostProcessBlendWeight=1.f;
    }
    AutoPossessPlayer=EAutoReceiveInput::Player0;
}
void AOctaneCar::BeginPlay(){
    Super::BeginPlay();ApplyQuality();
    CockpitCamera->SetActive(true);ChaseCamera->SetActive(false);
    Body->SetStaticMesh(Asset(TEXT("McLarenBody")));
    CockpitTrim->SetStaticMesh(Asset(TEXT("CockpitTrim"),TEXT("Cockpit")));
    SteeringWheel->SetStaticMesh(Asset(TEXT("CockpitWheelRig"),TEXT("Cockpit")));
    HiddenExterior=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Generated/Cockpit/M_CockpitHiddenExterior.M_CockpitHiddenExterior"));
    for(int32 i=0;i<Body->GetNumMaterials();++i)OriginalMaterials.Add(Body->GetMaterial(i));
    if(!CockpitTrim->GetStaticMesh()||!SteeringWheel->GetStaticMesh()||!HiddenExterior){
        UE_LOG(LogTemp,Error,TEXT("Missing detailed cockpit assets; run setup-mac.sh"));
        SteeringWheel->SetStaticMesh(Asset(TEXT("SteeringWheel"),TEXT("World")));
    }
    ApplyView();
    const TCHAR* names[]={TEXT("WheelFL"),TEXT("WheelFR"),TEXT("WheelRL"),TEXT("WheelRR")};
    const FVector pivots[]={FVector(178,-75.208824,36.38781),FVector(178,75.20884,36.38781),FVector(-182,-76.29964,36.33920),FVector(-182,76.29964,36.33920)};
    bool ok=Body->GetStaticMesh()!=nullptr;
    for(int i=0;i<4;++i){Uprights[i]->SetRelativeLocation(pivots[i]);Wheels[i]->SetStaticMesh(Asset(names[i]));ok&=Wheels[i]->GetStaticMesh()!=nullptr;}
    if(!ok){UE_LOG(LogTemp,Error,TEXT("Missing McLaren rig: run Tools/setup-mac.sh first."));}
    StartAtGrid();
    if(FParse::Param(FCommandLine::Get(),TEXT("RenderOffScreen"))&&FParse::Value(FCommandLine::Get(),TEXT("OctaneCaptureDir="),PreviewDir)){
        PreviewDir=FPaths::ConvertRelativePathToFull(PreviewDir);
        IPlatformFile& files=FPlatformFileManager::Get().GetPlatformFile();
        if(!files.CreateDirectoryTree(*PreviewDir)){UE_LOG(LogTemp,Error,TEXT("Cannot make capture directory")); FPlatformMisc::RequestExit(false);return;}
        PreviewDeadline=FPlatformTime::Seconds()+6.;
        UE_LOG(LogTemp,Display,TEXT("OCTANE_OFFSCREEN_PREVIEW_READY"));
    }
}
void AOctaneCar::ApplyView(){
    CockpitCamera->SetActive(bCockpit);ChaseCamera->SetActive(!bCockpit);
    const bool detail=bCockpit&&CockpitTrim->GetStaticMesh()&&HiddenExterior;
    CockpitTrim->SetVisibility(detail);SteeringWheel->SetVisibility(bCockpit,true);
    for(int32 i=0;i<OriginalMaterials.Num();++i){
        auto* mat=OriginalMaterials[i].Get();if(!mat)continue;
        const FString name=mat->GetName();
        if(name.Equals(TEXT("halo"),ESearchCase::IgnoreCase)||name.Equals(TEXT("front_wheel_windlet"),ESearchCase::IgnoreCase)){
            Body->SetMaterial(i,detail?HiddenExterior.Get():mat);
        }
    }
}
void AOctaneCar::StartAtGrid(){
    const FVector a=Point(1),f=(Point(2)-a).GetSafeNormal();
    Octane::Reset(Drive,a.X,a.Y,FMath::Atan2(f.Y,f.X));Accumulator=0;LapTime=0;DistanceComplete=0;Laps=0;RouteHint=1;PreviousAlong=LakeSamples[1].S;CurrentAlong=PreviousAlong;DrawRig();
}
void AOctaneCar::Advance(double dt){
    auto* pc=Cast<APlayerController>(GetController());if(!pc)return;
    const auto key=[pc](const FKey& k){return pc->IsInputKeyDown(k);};
    Octane::Input in;
    in.Throttle=FMath::Max((key(EKeys::W)||key(EKeys::Up))?1.:0.,double(pc->GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis)));
    in.Brake=FMath::Max((key(EKeys::S)||key(EKeys::Down)||key(EKeys::SpaceBar))?1.:0.,double(pc->GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis)));
    const double steer=(key(EKeys::D)||key(EKeys::Right)?1.:0.)-(key(EKeys::A)||key(EKeys::Left)?1.:0.);
    const double stick=pc->GetInputAnalogKeyState(EKeys::Gamepad_LeftX);
    in.Steer=FMath::Abs(steer)>.1?steer:(FMath::Abs(stick)>.09?stick:0.);
    Octane::Step(Drive,in,{},dt);
    auto p=Closest(FVector(Drive.X,Drive.Y,0),RouteHint);RouteHint=p.Index;
    // Soft circuit wall, not scripted lap motion; player steering/yaw control remains active.
    constexpr double limit=6.0;
    if(FMath::Abs(p.Lateral)>limit){
        FVector r(-p.Forward.Y,p.Forward.X,0);FVector q=p.Point+r*FMath::Clamp(p.Lateral,-limit,limit);
        Drive.X=q.X;Drive.Y=q.Y;Drive.Speed*=.70;
    }
    double delta=p.Along-PreviousAlong;if(delta < -LakeLength*.5)delta+=LakeLength;if(delta>LakeLength*.5)delta-=LakeLength;
    DistanceComplete=FMath::Max(0.,DistanceComplete+FMath::Clamp(delta,-2.,5.));PreviousAlong=p.Along;CurrentAlong=p.Along;
    if(Drive.Speed>.5)LapTime+=dt;
    if(DistanceComplete>=LakeLength){++Laps;DistanceComplete-=LakeLength;LapTime=0;}
}
void AOctaneCar::DrawRig(){
    auto p=Closest(FVector(Drive.X,Drive.Y,0),RouteHint);
    const FVector pos(Drive.X*100,Drive.Y*100,(p.Point.Z+.018)*100);
    const double yaw=FMath::RadiansToDegrees(Drive.Yaw);
    SteeringWheel->SetRelativeRotation(FRotator(0,0,FMath::RadiansToDegrees(Drive.Steering)*3.25));
    WheelDisplay->SetText(FText::FromString(FString::Printf(TEXT("%d  %d"),Drive.Gear,int32(FMath::RoundToInt(Drive.Rpm)))));
    const double pitch=FMath::RadiansToDegrees(FMath::Asin(FMath::Clamp(p.Forward.Z,-.18,.18)));
    SetActorLocationAndRotation(pos,FRotator(pitch,yaw,0),false);
    for(int i=0;i<4;++i){
        Uprights[i]->SetRelativeRotation(FRotator(0,i<2?FMath::RadiansToDegrees(Drive.Steering):0,0));
        // Vehicle wheel axle is UE Y: pitch rotates around Y.
        Wheels[i]->SetRelativeRotation(FRotator(-FMath::RadiansToDegrees(Drive.WheelSpin),0,0));
    }
}
void AOctaneCar::TickPreview(){
    // Real game viewport frames, fixed route samples for repeatable visual QA (not a timed lap).
    static constexpr int32 routeIndices[]={1,1,240,240,550,550};
    const double now=FPlatformTime::Seconds();
    auto& files=FPlatformFileManager::Get().GetPlatformFile();
    if(!PendingPreview.IsEmpty()){
        if(files.FileExists(*PendingPreview)&&files.FileSize(*PendingPreview)>0){
            UE_LOG(LogTemp,Display,TEXT("OCTANE_PREVIEW_SAVED %s"),*PendingPreview);
            PendingPreview.Reset();++PreviewIndex;
            if(PreviewIndex>=UE_ARRAY_COUNT(routeIndices)){FPlatformMisc::RequestExit(false);return;}
            const int32 i=routeIndices[PreviewIndex];const FVector a=Point(i),f=(Point(i+1)-a).GetSafeNormal();
            Octane::Reset(Drive,a.X,a.Y,FMath::Atan2(f.Y,f.X));RouteHint=i;
            bCockpit=PreviewIndex%2==0;ApplyView();
            DrawRig();PreviewDeadline=now+4.;PreviewSettledFrames=0;
        }else if(now>PreviewDeadline){UE_LOG(LogTemp,Error,TEXT("OCTANE_PREVIEW_TIMEOUT %s"),*PendingPreview);FPlatformMisc::RequestExit(false);}
        return;
    }
#if WITH_EDITOR
    if((GShaderCompilingManager&&GShaderCompilingManager->IsCompiling())||FAssetCompilingManager::Get().GetNumRemainingAssets()>0){
        PreviewSettledFrames=0;return;
    }
#endif
    ++PreviewSettledFrames; // allow TSR/Lumen temporal accumulation AFTER async shader and asset compilation
    if(now<PreviewDeadline||PreviewSettledFrames<120)return;
    PendingPreview=FPaths::Combine(PreviewDir,FString::Printf(TEXT("%02d-%s.png"),PreviewIndex,bCockpit?TEXT("cockpit"):TEXT("chase")));
    FScreenshotRequest::RequestScreenshot(PendingPreview,false,false);
    PreviewDeadline=now+18.;
}
void AOctaneCar::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);
    if(!PreviewDir.IsEmpty()){TickPreview();return;}
    if(auto* pc=Cast<APlayerController>(GetController())){
        const bool c=pc->IsInputKeyDown(EKeys::C)||pc->IsInputKeyDown(EKeys::Gamepad_FaceButton_Top);
        const bool reset=pc->IsInputKeyDown(EKeys::R)||pc->IsInputKeyDown(EKeys::Gamepad_FaceButton_Left);
        if(c&&!bViewHeld){bCockpit=!bCockpit;ApplyView();}
        if(reset&&!bResetHeld)StartAtGrid();bViewHeld=c;bResetHeld=reset;
    }
    Accumulator+=FMath::Min(double(DeltaSeconds),.1);
    int32 steps=0;
    while(Accumulator>=Octane::StepSeconds&&steps<12){Advance(Octane::StepSeconds);Accumulator-=Octane::StepSeconds;++steps;}
    DrawRig();
}
void AOctaneHUD::DrawHUD(){
    Super::DrawHUD();if(!Canvas)return;
    auto* car=Cast<AOctaneCar>(GetOwningPawn());if(!car)return;
    const float x=Canvas->ClipX,y=Canvas->ClipY;
    DrawText(FString::Printf(TEXT("%d  km/h"),int32(FMath::RoundToInt(car->GetSpeed()))),FLinearColor::White,x-215,y-92,GEngine->GetLargeFont(),2.1f,false);
    DrawText(FString::Printf(TEXT("G%d  %d RPM"),car->GetGear(),int32(FMath::RoundToInt(car->GetRpm()))),FLinearColor(.99,.47,.07),x-215,y-49,GEngine->GetSmallFont(),1.5f,false);
    DrawText(FString::Printf(TEXT("LAKESIDE GP    LAP %d    %.1fs"),car->GetLaps()+1,car->GetLapTime()),FLinearColor::White,28,28,GEngine->GetSmallFont(),1.45f,false);
    DrawText(TEXT("WASD / Gamepad   C: View   R: Reset"),FLinearColor(.85,.9,.95),28,y-30,GEngine->GetSmallFont(),1.f,false);
}
