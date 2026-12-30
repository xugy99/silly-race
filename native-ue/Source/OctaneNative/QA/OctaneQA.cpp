#include "OctaneQA.h"
#include "EngineUtils.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "UI/SOctaneOverlay.h"
#include "GameFramework/GameUserSettings.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformFileManager.h"
#include "HAL/PlatformMemory.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Vehicle/OctaneCar.h"
#include "Render/OctaneFilm.h"
#include "World/OctaneFloods.h"
#include "Core/OctaneGameMode.h"
#include "Render/OctaneMirrors.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Camera/CameraComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "ImageUtils.h"
#include "RenderingThread.h"
#include "Materials/MaterialInterface.h"
#include "Materials/Material.h"
#include "Core/OctaneSession.h"
#include "RHI.h"
#include "UnrealClient.h"
#if WITH_EDITOR
#include "AssetCompilingManager.h"
#include "ShaderCompiler.h"
#endif

namespace {constexpr int32 SettleFrames=90;constexpr double FirstWait=6,ShotTimeout=25,LapTimeout=600;}

TUniquePtr<FOctaneQA> FOctaneQA::Create(AOctaneGameMode& Game){
    FString Mode,Folder;const TCHAR* Line=FCommandLine::Get();
    if(!FParse::Param(Line,TEXT("RenderOffScreen"))||!FParse::Value(Line,TEXT("OctaneCheck="),Mode)||!FParse::Value(Line,TEXT("OctaneOut="),Folder))return nullptr;
    TUniquePtr<FOctaneQA> q(new FOctaneQA(Game));q->Mode=Mode;q->Folder=FPaths::ConvertRelativePathToFull(Folder);
    if(!FPlatformFileManager::Get().GetPlatformFile().CreateDirectoryTree(*q->Folder)){UE_LOG(LogTemp,Error,TEXT("Cannot make %s"),*q->Folder);q->Finish(false);return q;}
    if(Mode==TEXT("stills"))q->PlanStills();else if(Mode==TEXT("camera"))q->PlanCamera();else if(Mode==TEXT("car"))q->PlanCar();else if(Mode==TEXT("tour"))q->PlanTour();else if(Mode==TEXT("controls"))q->PlanControls();else if(Mode==TEXT("cockpit-grip"))q->PlanCockpitGrip();else if(Mode==TEXT("setup"))q->PlanSetup();else if(Mode==TEXT("pause-graphics"))q->PlanPauseGraphics();else if(Mode==TEXT("items"))q->PlanItems();
    else if(Mode!=TEXT("road-gallery")&&Mode!=TEXT("drive")&&Mode!=TEXT("race")&&Mode!=TEXT("film")&&Mode!=TEXT("garage-switch")&&Mode!=TEXT("garage-portraits")&&Mode!=TEXT("garage-heroes")&&Mode!=TEXT("tracks-preview")&&Mode!=TEXT("scenic-gallery")&&Mode!=TEXT("travel")){UE_LOG(LogTemp,Error,TEXT("Unknown check %s"),*Mode);q->Finish(false);}
    if(Mode==TEXT("setup")&&q->Steps.IsValidIndex(Game.GetSession().SetupCaptureStep))q->Step=Game.GetSession().SetupCaptureStep;
    q->Deadline=FPlatformTime::Seconds()+FirstWait;UE_LOG(LogTemp,Display,TEXT("OCTANE_CHECK %s"),*Mode);return q;
}
void FOctaneQA::PlanStills(){
    FString Text;if(!FParse::Value(FCommandLine::Get(),TEXT("OctaneAt="),Text,false))Text=TEXT("0.0015,0.333,0.764");
    TArray<FString> Parts;Text.ParseIntoArray(Parts,TEXT(","));
    for(const FString& Part:Parts)for(const EOctaneCamera Camera:{EOctaneCamera::Cockpit,EOctaneCamera::Chase}){
        const double At=FCString::Atod(*Part);
        Steps.Add({FString::Printf(TEXT("%02d-%s-%03d"),Steps.Num(),Camera==EOctaneCamera::Cockpit?TEXT("cockpit"):TEXT("chase"),int32(At*1000)),[this,At,Camera]{
            auto* Car=Game.GetCar();Game.Show(EOctaneScreen::Race);Car->bRunning=false;Car->PlaceAt(int32(At*Car->GetTrack().Count()));Car->SetCamera(Camera);}});
        if(Camera==EOctaneCamera::Chase)Steps.Add({FString::Printf(TEXT("%02d-trackside-%03d"),Steps.Num(),int32(At*1000)),[this]{
            auto* Car=Game.GetCar();Car->SetCamera(EOctaneCamera::Beauty);Car->SetBeautyShot(FVector(1150,-620,95),FVector(0,40,70),40,true);}});
    }
}
// Reproducible live-rendered camera checks, including both directions of a 30-degree
// sideslip. The car is held at a fixed race point so all three views can be compared.
void FOctaneQA::PlanCamera(){
    auto* Car=Game.GetCar();
    if(!Car->SupportsClose()){UE_LOG(LogTemp,Error,TEXT("Camera check needs a car with Close view"));Finish(false);return;}
    for(int32 Slip:{0,-30,30})for(int32 ViewIndex=0;ViewIndex<3;++ViewIndex){
        const TCHAR* Names[]={TEXT("cockpit"),TEXT("chase"),TEXT("close")};
        Steps.Add({FString::Printf(TEXT("%02d-%s-slip%+d"),Steps.Num(),Names[ViewIndex],Slip),[this,Slip,ViewIndex]{
            auto* Car=Game.GetCar();Game.Show(EOctaneScreen::Race);Car->bRunning=false;
            Car->PlaceAt(int32(.155*Car->GetTrack().Count()),24);
            Car->Dash.Speed=24;
            if(Car->IsFun())Car->Field.Player().Slip.Angle=FMath::DegreesToRadians(double(Slip));
            else{
                const double Beta=FMath::DegreesToRadians(double(Slip));
                Car->Sim.Chassis.Velocity=Car->Sim.Chassis.Rotation.Rotate({24*std::sin(Beta),0,-24*std::cos(Beta)});
            }
            Car->SetCamera(EOctaneCamera::Cockpit);
            for(int32 i=0;i<ViewIndex;++i)Car->CycleCamera();
            if(int32(Car->GetCamera())!=ViewIndex){UE_LOG(LogTemp,Error,TEXT("Camera cycle mismatch"));Finish(false);}
        }});
    }
}
// Fixed steering inputs exercise the real rendering rig, including road
// locks past 180 degrees. These are pose captures, not timed driving laps.
void FOctaneQA::PlanCockpitGrip(){
    const bool all=FParse::Param(FCommandLine::Get(),TEXT("OctaneGripAll"));
    const int32 first=all?0:Game.GetCar()->GetCarIndex(),last=all?OctaneCatalog::Cars().Num():first+1;
    for(int32 index=first;index<last;++index)for(double steer:{0.,.25,.60,-.25,-.60,0.}){
        const FString Key=OctaneCatalog::Cars()[index].Key;
        Steps.Add({FString::Printf(TEXT("%02d-%s-steer%+.0f"),Steps.Num(),*Key,FMath::RadiansToDegrees(steer)),[this,steer,index]{
            auto* car=Game.GetCar();Game.Show(EOctaneScreen::Race);car->bRunning=false;
            if(!car->SetCar(index)){UE_LOG(LogTemp,Error,TEXT("Could not load grip rig"));Finish(false);return;}
            car->PlaceAt(int32(.155*car->GetTrack().Count()));car->SetCamera(EOctaneCamera::Cockpit);
            if(car->IsFun())car->Field.Player().WheelAngle=steer;
            else {car->Sim.Tyres[0].Steer=steer;car->Sim.Tyres[1].Steer=steer;}
            car->DrawRig(1.);
            const auto& rig=car->GetRig();
            if(index!=OctaneCatalog::FindCar(TEXT("golf"))&&rig.DriverParts.Num()<2){UE_LOG(LogTemp,Error,TEXT("Missing generated driver parts"));Finish(false);return;}
            UE_LOG(LogTemp,Display,TEXT("OCTANE_GRIP car=%d steer=%.3f parts=%d ratio=%.3f"),car->GetCarIndex(),steer,rig.DriverParts.Num(),rig.SteeringWheelRatio);
            FString report=FString::Printf(TEXT("%s %.3f\n"),OctaneCatalog::Cars()[index].Key,steer);
            for(int32 j=0;j<rig.DriverParts.Num()&&j<car->DriverParts.Num();++j){
                const auto& part=rig.DriverParts[j];const auto* comp=car->DriverParts[j].Get();if(!comp||!comp->GetStaticMesh())continue;
                FBox box=comp->GetStaticMesh()->GetBoundingBox();const auto t=comp->GetRelativeTransform();
                FVector lo=box.Min,hi=box.Max;
                report+=FString::Printf(TEXT("%s %d bounds(%s) (%s) T(%s) Origin(%s) End(%s) wrist(%s) shoulder(%s)\n"),*part.Kind,part.Side,*lo.ToString(),*hi.ToString(),*t.ToString(),*t.TransformPosition(FVector::ZeroVector).ToString(),*t.TransformPosition(FVector((part.Wrist-part.Shoulder).Size(),0,0)).ToString(),*part.Wrist.ToString(),*part.Shoulder.ToString());
            }FFileHelper::SaveStringToFile(report,*(Folder/TEXT("grip-report.txt")),FFileHelper::EEncodingOptions::AutoDetect,&IFileManager::Get(),FILEWRITE_Append);

        },1.0});
    }
}
void FOctaneQA::PlanControls(){
    const auto Park=[this]{auto* Car=Game.GetCar();Game.Show(EOctaneScreen::Race);Car->bRunning=false;Car->bLocked=false;Car->SetCamera(EOctaneCamera::Cockpit);Game.GetView().SinceGo=10;};
    const auto Live=[this]{
        auto* Car=Game.GetCar();auto* Mirror=Car->FindComponentByClass<UOctaneMirrors>();
        if(!Mirror||!Mirror->IsComponentTickEnabled())return false;
        if(Game.GetView().Rear)return true;
        for(auto* Part:{Car->GetBody(),Car->GetCockpitTrim()})for(const FString& Name:Car->GetRig().MirrorSlots){
            const int32 Index=Part->GetMaterialIndex(FName(*Name));
            if(Index!=INDEX_NONE)if(auto* Material=Part->GetMaterial(Index))if(auto* Base=Material->GetBaseMaterial();Base&&Base->GetName()==TEXT("M_LiveMirror"))return true;
        }
        return false;
    };
    Steps.Add({TEXT("00-pause-controls"),[this,Park]{Park();Game.Show(EOctaneScreen::Paused);},.4});
    Steps.Add({TEXT("01-assist-on"),[this,Park]{Park();Game.GetSession().Settings.DriveAssist=0;Game.ToggleAssist();Game.GetView().NoticeDuration=8;},.4});
    Steps.Add({TEXT("02-mirrors-on"),[this,Park]{Park();Game.GetSession().Settings.Mirrors=0;Game.ToggleMirrors();Game.GetView().NoticeDuration=8;},.4});
    Steps.Add({TEXT("03-mirrors-off"),[this,Live]{
        if(!Live()){UE_LOG(LogTemp,Error,TEXT("Expected active rear-view rendering"));Finish(false);return;}
        Game.ToggleMirrors();Game.GetView().NoticeDuration=8;},.4});
    Steps.Add({TEXT("04-assist-off"),[this,Live]{
        if(Live()||Game.GetView().Rear){UE_LOG(LogTemp,Error,TEXT("Rear view remains after mirrors off"));Finish(false);return;}
        Game.ToggleAssist();Game.GetView().NoticeDuration=8;},.4});
    Steps.Add({TEXT("05-mirrors-reenabled"),[this]{Game.ToggleMirrors();Game.GetView().NoticeDuration=8;},.4});
}
void FOctaneQA::PlanPauseGraphics(){
    struct FPausedRace { double Seconds=0,Distance=0;int32 Lap=0,Car=INDEX_NONE,Racers=0;EOctaneCamera Camera=EOctaneCamera::Cockpit;bool bAutopilot=false; };
    auto State=MakeShared<FPausedRace>();
    const auto SameState=[this,State](){
        const auto& Car=*Game.GetCar();
        return !Car.bRunning&&FMath::IsNearlyEqual(Car.SimulatedSeconds,State->Seconds,1.e-8)&&FMath::IsNearlyEqual(Car.Lap.Distance,State->Distance,1.e-8)&&Car.Lap.Lap==State->Lap&&Car.GetCarIndex()==State->Car&&int32(Car.Field.Sim.Racers.size())==State->Racers&&Car.GetCamera()==State->Camera&&Car.bAutopilot==State->bAutopilot;
    };
    const auto Adjust=[this](int32 FOctaneSettings::*Field,int32 Target){
        int32 Row=0;auto& s=Game.GetSession().Settings;
        for(const auto& Option:OctaneOptions())if(Option.Page==EOptionPage::Graphics&&Option.Field!=&FOctaneSettings::Demo){
            if(Option.Field==Field){Game.GetView().Selected=Row;if(s.*Field!=Target)Game.Change((Target-s.*Field+Option.Values.Num())%Option.Values.Num());return s.*Field==Target;}
            ++Row;
        }
        return false;
    };
    const auto CVar=[](const TCHAR* Key,float Value){auto* C=IConsoleManager::Get().FindConsoleVariable(Key);return C&&FMath::IsNearlyEqual(C->GetFloat(),Value,.015f);};
    Steps.Add({TEXT("00-race-before"),[this]{Game.StartRace();Game.GetCar()->bAutopilot=true;Game.Go();},2});
    Steps.Add({TEXT("01-paused"),[this,State]{
        Game.Show(EOctaneScreen::Paused);const auto& Car=*Game.GetCar();State->Seconds=Car.SimulatedSeconds;State->Distance=Car.Lap.Distance;State->Lap=Car.Lap.Lap;State->Car=Car.GetCarIndex();State->Racers=int32(Car.Field.Sim.Racers.size());State->Camera=Car.GetCamera();State->bAutopilot=Car.bAutopilot;
    },.4});
    Steps.Add({TEXT("02-graphics-cinematic-native"),[this,Adjust,SameState,CVar]{
        Game.GetView().Selected=3;Game.Accept();
        if(Game.GetView().Screen!=EOctaneScreen::PauseGraphics||!Adjust(&FOctaneSettings::Quality,2)||!Adjust(&FOctaneSettings::Geometry,0)||!Adjust(&FOctaneSettings::RenderScale,4)||!CVar(TEXT("r.ScreenPercentage"),100)||!CVar(TEXT("r.Nanite.MaxPixelsPerEdge"),1)||!SameState()){UE_LOG(LogTemp,Error,TEXT("Pause graphics cinematic/native verification failed"));Finish(false);}
    },.5});
    Steps.Add({TEXT("03-graphics-individual-overrides"),[this,Adjust,SameState,CVar]{
        if(!Adjust(&FOctaneSettings::RenderScale,5)||!Adjust(&FOctaneSettings::Geometry,3)||!Adjust(&FOctaneSettings::Shadows,2)||!Adjust(&FOctaneSettings::GlobalIllumination,3)||!Adjust(&FOctaneSettings::Reflections,3)||!Adjust(&FOctaneSettings::AntiAliasing,4)||!Adjust(&FOctaneSettings::Textures,3)||!Adjust(&FOctaneSettings::ViewDistance,3)||!Adjust(&FOctaneSettings::Foliage,2)||!Adjust(&FOctaneSettings::Effects,3)||!Adjust(&FOctaneSettings::PostProcessing,3)||!Adjust(&FOctaneSettings::Shading,3)||!CVar(TEXT("r.ScreenPercentage"),125)||!CVar(TEXT("r.Nanite.MaxPixelsPerEdge"),2.6f)||!CVar(TEXT("r.Shadow.Virtual.ResolutionLodBiasDirectional"),1.8f)||!SameState()){UE_LOG(LogTemp,Error,TEXT("Pause graphics independent override verification failed"));Finish(false);return;}
        auto* User=GEngine->GetGameUserSettings();
        if(!User||User->GetTextureQuality()!=2||User->GetShadowQuality()!=1||User->GetGlobalIlluminationQuality()!=2||User->GetReflectionQuality()!=2||User->GetAntiAliasingQuality()!=3||User->GetFoliageQuality()!=1){UE_LOG(LogTemp,Error,TEXT("Engine scalability override verification failed"));Finish(false);}
    },.5});
    Steps.Add({TEXT("04-graphics-motion-and-sharpness"),[this,Adjust,SameState,CVar]{
        if(!Adjust(&FOctaneSettings::MotionBlur,0)||!Adjust(&FOctaneSettings::Sharpness,2)||!Adjust(&FOctaneSettings::VSync,1)||!Adjust(&FOctaneSettings::FrameLimit,3)||!CVar(TEXT("r.MotionBlurQuality"),0)||!CVar(TEXT("r.Tonemapper.Sharpen"),.8f)||!SameState()){UE_LOG(LogTemp,Error,TEXT("Pause graphics effects verification failed"));Finish(false);}
    },.5});
    Steps.Add({TEXT("05-back-to-pause"),[this,SameState,Adjust,CVar]{
        for(auto Field:{&FOctaneSettings::Geometry,&FOctaneSettings::ViewDistance,&FOctaneSettings::Textures,&FOctaneSettings::Shadows,&FOctaneSettings::GlobalIllumination,&FOctaneSettings::Reflections,&FOctaneSettings::AntiAliasing,&FOctaneSettings::Foliage,&FOctaneSettings::Effects,&FOctaneSettings::PostProcessing,&FOctaneSettings::Shading})if(!Adjust(Field,0)){Finish(false);return;}
        if(!CVar(TEXT("r.ScreenPercentage"),125)||!CVar(TEXT("r.Nanite.MaxPixelsPerEdge"),1)){Finish(false);return;}
        Game.Back();if(Game.GetView().Screen!=EOctaneScreen::Paused||!SameState()){UE_LOG(LogTemp,Error,TEXT("Pause state was reset by graphics settings"));Finish(false);}
    },.4});
    Steps.Add({TEXT("06-resume-same-race"),[this,SameState]{if(!SameState()){Finish(false);return;}Game.GetView().Selected=0;Game.Accept();if(!Game.GetCar()->bRunning){Finish(false);return;}},2});
    Steps.Add({TEXT("07-race-continued"),[this,State]{const auto& Car=*Game.GetCar();if(Car.SimulatedSeconds<=State->Seconds||Car.GetCarIndex()!=State->Car||int32(Car.Field.Sim.Racers.size())!=State->Racers||Car.GetCamera()!=State->Camera){UE_LOG(LogTemp,Error,TEXT("Race did not resume with the same car, camera and roster"));Finish(false);return;}UE_LOG(LogTemp,Display,TEXT("OCTANE_PAUSE_GRAPHICS_OK frozen=%.3f resumed=%.3f grid=%d"),State->Seconds,Car.SimulatedSeconds,State->Racers);},.4});
}
void FOctaneQA::PlanSetup(){
    const auto Select=[this](int32 Car,int32 Course){Game.SelectSetupItem(Car);Game.SelectSetupItem(OctaneCatalog::Cars().Num()+Course);};
    if(FParse::Param(FCommandLine::Get(),TEXT("OctaneSetupMatrix"))){
        const auto& Cars=OctaneCatalog::Cars();const auto& Courses=OctaneCatalog::Courses();
        const bool Single=FParse::Param(FCommandLine::Get(),TEXT("OctaneSingleCourse"));
        const int32 First=Single?Game.ActiveCourse:0,End=Single?First+1:Courses.Num();
        for(int32 Course=First;Course<End;++Course)for(int32 Car=0;Car<Cars.Num();++Car){
            FString Name=FString::Printf(TEXT("matrix-%s-%s"),Courses[Course].Key,Cars[Car].Key);
            Steps.Add({Name,[this,Select,Course,Car]{if(Game.GetView().Screen!=EOctaneScreen::Setup)Game.Show(EOctaneScreen::Setup);Select(Car,Course);},1.,Car,Course});
        }
        return;
    }
    if(FParse::Param(FCommandLine::Get(),TEXT("OctaneHeroRoadOnly"))){
        Steps.Add({TEXT("00-lake-mazda"),[this,Select]{Game.Accept();Game.Accept();
            if(Game.GetView().Screen!=EOctaneScreen::Setup){Finish(false);return;}
            Select(6,0);},2});
        Steps.Add({TEXT("01-city-mazda"),[Select]{Select(6,5);},1});
        Steps.Add({TEXT("02-lake-polo"),[Select]{Select(7,0);},1});
        Steps.Add({TEXT("03-city-polo"),[Select]{Select(7,5);},1});
        Steps.Add({TEXT("04-lake-golf"),[Select]{Select(8,0);},1});
        Steps.Add({TEXT("05-city-golf"),[Select]{Select(8,5);},1});
        if(FParse::Param(FCommandLine::Get(),TEXT("OctaneIncludeRally"))){
            Steps.Add({TEXT("06-forest-mazda"),[Select]{Select(6,4);},1});
            Steps.Add({TEXT("07-forest-polo"),[Select]{Select(7,4);},1});
            Steps.Add({TEXT("08-forest-golf"),[Select]{Select(8,4);},1});
        }
        return;
    }
    Steps.Add({TEXT("00-lake-mclaren"),[this,Select]{Game.Show(EOctaneScreen::Setup);Select(0,0);},1});
    Steps.Add({TEXT("01-lake-motion"),[]{},2});
    Steps.Add({TEXT("02-alpine-puma"),[Select]{Select(3,7);},1});
    Steps.Add({TEXT("03-city-polo"),[Select]{Select(7,5);},1});
    Steps.Add({TEXT("04-mesa-skoda"),[Select]{Select(4,6);},1});
    Steps.Add({TEXT("05-cape-f1"),[Select]{Select(1,1);},1});
    Steps.Add({TEXT("06-blossom-ferrari"),[Select]{Select(2,2);},1});
    Steps.Add({TEXT("07-orbit-polo-wrc"),[Select]{Select(5,3);},1});
    Steps.Add({TEXT("08-forest-mazda"),[Select]{Select(6,4);},1});
    Steps.Add({TEXT("09-neon-golf"),[Select]{Select(8,8);},1});
    Steps.Add({TEXT("10-lake-comet"),[Select]{Select(9,0);},1});
    Steps.Add({TEXT("11-alpine-manta"),[Select]{Select(10,7);},1});
    Steps.Add({TEXT("12-forest-duck"),[Select]{Select(11,4);},1});
    Steps.Add({TEXT("13-cape-pelican"),[Select]{Select(12,1);},1});
}
void FOctaneQA::PlanCar(){
    struct FShot {const TCHAR* Name;FVector Eye,Target;float Fov;};
    static const FShot Shots[]={{TEXT("front"),{610,-420,92},{0,0,50},34},{TEXT("side"),{0,-900,80},{0,0,50},36},{TEXT("rear"),{-600,-430,130},{0,0,50},34},{TEXT("top"),{260,-330,470},{0,0,40},42},{TEXT("wheel"),{270,-230,55},{170,-80,36},30},{TEXT("nose"),{520,40,60},{120,0,45},38}};
    for(const FShot& s:Shots)Steps.Add({FString::Printf(TEXT("%02d-%s"),Steps.Num(),s.Name),[this,s]{auto* Car=Game.GetCar();Car->bRunning=false;Car->SetCamera(EOctaneCamera::Beauty);const FVector Size=Car->GetRig().Size;const double k=FMath::Max(Size.X/550.,Size.Z/175.);Car->SetBeautyShot(s.Eye*k,s.Target*k,s.Fov,true);Game.GetView().Screen=EOctaneScreen::Race;}});
    Steps.Add({FString::Printf(TEXT("%02d-cockpit"),Steps.Num()),[this]{Game.GetCar()->SetCamera(EOctaneCamera::Cockpit);}});
}
void FOctaneQA::PlanTour(){
    const TPair<const TCHAR*,EOctaneScreen> Pages[]={{TEXT("title"),EOctaneScreen::Title},{TEXT("menu"),EOctaneScreen::Menu},{TEXT("car"),EOctaneScreen::Car},{TEXT("circuit"),EOctaneScreen::Track},{TEXT("race"),EOctaneScreen::Event},{TEXT("options"),EOctaneScreen::Options}};
    for(const auto& p:Pages)Steps.Add({FString::Printf(TEXT("%02d-%s"),Steps.Num(),p.Key),[this,Page=p.Value]{Game.Show(Page);},4.});
    Steps.Add({FString::Printf(TEXT("%02d-lights"),Steps.Num()),[this]{Game.StartRace();Game.GetView().Lights=3;}});
}
bool FOctaneQA::IsBusy(){
#if WITH_EDITOR
    if((GShaderCompilingManager&&GShaderCompilingManager->IsCompiling())||FAssetCompilingManager::Get().GetNumRemainingAssets()>0){Settled=0;return true;}
#endif
    // Lumen and temporal upscaling need still frames after the last shader has arrived.
    return ++Settled<SettleFrames||FPlatformTime::Seconds()<Deadline;
}
void FOctaneQA::Finish(bool bOk){UE_LOG(LogTemp,Display,TEXT("OCTANE_CHECK_%s"),bOk?TEXT("DONE"):TEXT("FAILED"));Steps.Reset();Mode=TEXT("done");FPlatformMisc::RequestExitWithStatus(false,bOk?0:3);}
void FOctaneQA::Next(){
    if(++Step>=Steps.Num()){Finish(true);return;}
    if(Mode==TEXT("setup"))Game.GetSession().SetupCaptureStep=Step;
    Steps[Step].Set();if(Mode==TEXT("done")||!Steps.IsValidIndex(Step))return;Settled=0;Deadline=FPlatformTime::Seconds()+Steps[Step].Settle;
}
void FOctaneQA::Tick(float){
    if(Mode==TEXT("done"))return;if(Mode==TEXT("garage-switch")||Mode==TEXT("garage-portraits")||Mode==TEXT("garage-heroes")){TickGarage();return;}if(Mode==TEXT("tracks-preview")){TickTracks();return;}if(Mode==TEXT("road-gallery")){TickRoadGallery();return;}if(Mode==TEXT("scenic-gallery")){TickScenic();return;}if(Mode==TEXT("travel")){TickTravel();return;}if(Mode==TEXT("drive")||Mode==TEXT("race")){TickDrive();return;}if(Mode==TEXT("items")){TickItems();return;}if(Mode==TEXT("film")){TickFilm();return;}
    if(!Pending.IsEmpty()){
        if(FPaths::FileExists(Pending)&&IFileManager::Get().FileSize(*Pending)>0){Pending.Reset();Next();}
        else if(FPlatformTime::Seconds()>Deadline){UE_LOG(LogTemp,Error,TEXT("No screenshot %s"),*Pending);Finish(false);}
        return;
    }
    if(IsBusy())return;if(Step==INDEX_NONE){Next();return;}
    if(Mode==TEXT("setup")){
        const auto& View=Game.GetView();
        if(Game.HasPendingGarageCar()||View.bLoading||View.CourseSelection!=Game.ActiveCourse){
            if(FPlatformTime::Seconds()>Deadline+180){
                UE_LOG(LogTemp,Error,TEXT("Live preview unavailable for setup step %d"),Step);Finish(false);
            }
            return;
        }
    }
    const auto& Requested=Steps[Step];
    if(Requested.ExpectedCar!=INDEX_NONE){
        if(Game.GetCar()->GetCarIndex()!=Requested.ExpectedCar||Game.ActiveCourse!=Requested.ExpectedCourse){
            UE_LOG(LogTemp,Error,TEXT("OCTANE_SETUP_MATRIX WRONG CAR/COURSE: wanted %d/%d actual %d/%d"),Requested.ExpectedCar,Requested.ExpectedCourse,Game.GetCar()->GetCarIndex(),Game.ActiveCourse);Finish(false);return;
        }
        UE_LOG(LogTemp,Display,TEXT("OCTANE_SETUP_MATRIX %s VERIFIED car=%d course=%d"),*Requested.Name,Requested.ExpectedCar,Requested.ExpectedCourse);
    }
    Pending=Folder/Steps[Step].Name+TEXT(".png");FScreenshotRequest::RequestScreenshot(Pending,Mode!=TEXT("car"),false);Deadline=FPlatformTime::Seconds()+ShotTimeout;
}
// ------------------------------------------------------------------ items and powers in action
/** Each act places the cars, starts one thing, and takes its picture while the race is running. */
void FOctaneQA::PlanItems(){
    using namespace Race;using enum EOctaneCamera;struct FCar {double Ahead,Lat;};
    // Lap position in metres, own speed, where the others stand, and the camera relative to the player.
    const auto Act=[this](const TCHAR* Name,double After,std::vector<FCar> Others,double Speed,FVector Eye,FVector Target,float Fov,TFunction<void(Simulation&)> Start,DriverInput Script=DriverInput(),bool bScript=false,double Lat=0){
        Acts.Add({FString::Printf(TEXT("%02d-%s"),Acts.Num(),Name),After,[=,this]{
            auto* Car=Game.GetCar();Game.StartRace();Game.Go();auto& Sim=Car->Field.Sim;Sim.Boxes.clear();Sim.Reset(std::vector<GridSlot>(Sim.Racers.size(),GridSlot{-400,0}),3,0);const double At=Stage*Car->GetTrack().Length;
            Sim.Stand(Sim.Racers[0],At,Lat,Speed);for(size_t i=1;i<Sim.Racers.size();++i){const bool bUsed=i<=Others.size();Sim.Stand(Sim.Racers[i],bUsed?At+Others[i-1].Ahead:At-600-20*double(i),bUsed?Others[i-1].Lat:0,Speed);Sim.Racers[i].Item.Wait=Sim.Racers[i].Power.Wait=99;Sim.Racers[i].LaneBase=bUsed?Others[i-1].Lat:0;}
            Car->Script.Reset();if(bScript)Car->Script=Script;Car->bAutopilot=!bScript;Car->Field.Settle();Car->Field.Remember();
            if(Fov>0){Car->SetCamera(Beauty);Car->SetBeautyShot(Eye,Target,Fov,true);}else Car->SetCamera(Chase);
        },[=,this]{auto& Sim=Game.GetCar()->Field.Sim;for(auto& p:Sim.Racers)p.Power.Wait=p.Item.Wait=0;Start(Sim);for(size_t i=1;i<Sim.Racers.size();++i)Sim.Racers[i].Item.Wait=Sim.Racers[i].Power.Wait=99;}});
    };
    const auto Jet=[](ItemId Id){return [Id](Simulation& s){s.Racers[0].Item.Held=Id;s.UseItem(s.Racers[0]);};};
    const auto Cast=[](int32 Who,Kind As){return [Who,As](Simulation& s){s.Racers[Who].Model=As;if(const char* Why=s.Special.Use(s.Racers[Who]);*Why)UE_LOG(LogTemp,Error,TEXT("Power did not start: %s"),UTF8_TO_TCHAR(Why));};};
    const FVector Side(-760,-520,190),Mid(-150,0,60);
    Act(TEXT("afterburner"),.55,{{26,2.5},{-22,-2.6}},46,{},{},0,Jet(ItemId::Afterburner));
    Act(TEXT("plasma-jets"),.6,{{18,2.8}},46,{-820,-460,150},{-190,0,60},44,Jet(ItemId::PlasmaJets));
    Act(TEXT("twin-flame"),.6,{{15,2.8}},40,{-620,430,120},{-230,0,60},46,Jet(ItemId::TwinFlame));
    Act(TEXT("egg-drop"),.42,{{-34,2.8}},38,{420,-330,190},{-420,0,40},46,Jet(ItemId::Egg));
    Act(TEXT("egg-hit"),.95,{{-19,0}},36,{-2150,-560,240},{-2900,20,50},62,Jet(ItemId::Egg));
    Act(TEXT("bolt"),.14,{{21,2.2},{33,-2.4}},44,{},{},0,Cast(0,Kind::McLaren));
    Act(TEXT("power-cut"),.7,{{15,2.4},{25,-1.8}},40,{-500,-640,240},{900,60,40},50,Cast(0,Kind::Golf));
    Act(TEXT("missile-flight"),.42,{{52,1.6}},40,{-420,-260,230},{1500,60,120},52,Cast(0,Kind::Comet));
    Act(TEXT("missile-impact"),1.13,{{25,1.8}},34,{},{},0,Cast(0,Kind::Comet));
    Act(TEXT("ice-wave"),.5,{{11,2.6},{-10,-2.4}},12,{1250,-900,520},{-420,0,30},56,Cast(0,Kind::Manta));
    Act(TEXT("frozen"),.8,{{7,2.6}},12,{1180,-260,220},{120,200,50},44,Cast(0,Kind::Manta));
    Act(TEXT("shield"),.8,{{16,2.8}},42,{-760,-520,190},{0,0,60},44,Cast(0,Kind::Duck));
    Act(TEXT("shield-hit"),.12,{{-14,0}},40,{-620,-620,210},{0,0,60},46,[](Simulation& s){s.Racers[0].Power.Shield=3;s.Special.Block(s.Racers[0]);});
    Act(TEXT("boxes"),.1,{{24,-2.4}},30,{},{},0,[](Simulation& s){s.PlaceBoxes(400,4);double Best=1e9;ItemBox Row[4];for(const auto& b:s.Boxes){const double d=std::abs(b.S-s.Racers[0].S);Best=std::min(Best,d);}int n=0;for(auto& b:s.Boxes)if(std::abs(std::abs(b.S-s.Racers[0].S)-Best)<.1&&n<4)Row[n++]=b;for(int i=0;i<n;++i){const auto At=s.Road.At(s.Racers[0].S+19,Row[i].Lat);s.Boxes.push_back({s.Racers[0].S+19,Row[i].Lat,0,At.Yaw,At.Pos});}});
    Act(TEXT("box-taken"),.12,{{24,-2.4}},34,{-520,-430,200},{160,0,80},48,[](Simulation& s){const auto At=s.Road.At(s.Racers[0].S+2.4,0);s.Boxes.push_back({s.Racers[0].S+2.4,0,0,At.Yaw,At.Pos});});
    Act(TEXT("drift"),.85,{},34,{},{},0,[](Simulation& s){s.Kick();},DriverInput{1,0,-.6,true},true,2);
    Act(TEXT("barrier"),.42,{{30,-2}},55,{-640,430,190},{60,-90,40},52,[](Simulation&){},DriverInput{1,0,-.7,false},true,-6.5);
}
void FOctaneQA::TickItems(){
    auto* Car=Game.GetCar();const double Race=Car->Field.Sim.Time;
    if(Step==INDEX_NONE){if(IsBusy())return;Step=0;Phase=0;}
    if(!Pending.IsEmpty()){if(FPaths::FileExists(Pending)&&IFileManager::Get().FileSize(*Pending)>0){Pending.Reset();++Step;Phase=0;}else if(FPlatformTime::Seconds()>Deadline){UE_LOG(LogTemp,Error,TEXT("No screenshot %s"),*Pending);Finish(false);}return;}
    if(!Acts.IsValidIndex(Step)){if(bRehearsal){bRehearsal=false;Step=0;Phase=0;return;}Finish(true);return;}
    const FAct& a=Acts[Step];
    // The first pass only makes the GPU compile every effect; pictures come from the second one.
    if(Phase==0){a.Stage();Phase=1;return;}
    if(Phase==1){if(Race>.55){a.Start();Began=Car->Field.Sim.Time;Phase=2;}return;}
    if(Phase==2){if(Race-Began<a.After)return;if(!bRehearsal){Pending=Folder/a.Name+TEXT(".png");FScreenshotRequest::RequestScreenshot(Pending,true,false);Deadline=FPlatformTime::Seconds()+ShotTimeout;return;}Phase=3;Settled=0;Car->bRunning=false;return;}
    if(IsBusy())return;Car->bRunning=true;++Step;Phase=0;
}
/** Both states see the same load of the machine this way; two separate runs would not. */
void FOctaneQA::CompareLamps(double Seconds,double Gpu){
    static const bool bAsked=[]{int32 v=0;return FParse::Value(FCommandLine::Get(),TEXT("LampCost="),v)&&v;}();if(!bAsked)return;
    constexpr double Turn=4,Settle=1;const int32 Now=int32(Seconds/Turn);
    if(Now!=LampTurn){LampTurn=Now;for(TActorIterator<AOctaneFloods> i(Game.GetWorld());i;++i)i->Show(Now%2==0);}
    if(FMath::Fmod(Seconds,Turn)>Settle)LampMs[Now%2].Add(Gpu);
}
/** One picture from the middle of every shot of the opening film. The first showing only warms up the renderer. */
void FOctaneQA::TickFilm(){
    const FOctaneFilm* Film=Game.GetFilm();
    if(!Film){if(IsBusy())return;if(Phase>1){Finish(Step==FOctaneFilm::Shots());return;}++Phase;Step=0;Game.PlayFilm();return;}
    if(Phase>1&&Film->Shot==Step&&Film->Clock>Film->Length()*.5){FScreenshotRequest::RequestScreenshot(Folder/FString::Printf(TEXT("%02d-film.png"),Step),true,false);++Step;}
}
void FOctaneQA::TickDrive(){
    const double Now=FPlatformTime::Seconds();auto* Car=Game.GetCar();
    if(DriveStart==0){
        if(Phase==0){
            if(IsBusy())return;
            if(FParse::Param(FCommandLine::Get(),TEXT("OctaneViaSetup"))){
                if(Game.GetView().Screen==EOctaneScreen::Title)Game.Accept();
                if(Game.GetView().Screen!=EOctaneScreen::Menu){Finish(false);return;}
                Game.Accept();
                if(Game.GetView().Screen!=EOctaneScreen::Setup){Finish(false);return;}
                const auto& Settings=Game.GetSession().Settings;
                Game.SelectSetupItem(Settings.Car);
                Game.SelectSetupItem(OctaneCatalog::Cars().Num()+Settings.Course);
                Game.Accept();
                if(Game.GetView().Screen!=EOctaneScreen::Event){Finish(false);return;}
                Game.Accept();
            }else Game.StartRace();
            Phase=1;
        }
        if(Game.GetView().Screen!=EOctaneScreen::Race||Game.GetView().bLoading)return;
        FVector2D Size(0);GEngine->GameViewport->GetViewportSize(Size);
        const auto& Settings=Game.GetSession().Settings;
        const auto* Scale=IConsoleManager::Get().FindConsoleVariable(TEXT("r.ScreenPercentage"));
        const FString Render=FString::Printf(TEXT("%s / %s / %dx%d / preset %d / %.2f%% / grid %d / via setup %d\n"),
            OctaneCatalog::Courses()[Settings.Course].Key,OctaneCatalog::Cars()[Car->GetCarIndex()].Key,
            int32(Size.X),int32(Size.Y),Settings.Quality,Scale?Scale->GetFloat():-1.f,Settings.GridSize(),
            FParse::Param(FCommandLine::Get(),TEXT("OctaneViaSetup")));
        FFileHelper::SaveStringToFile(Render,*(Folder/TEXT("render.txt")));
        Car->bAutopilot=true;Game.Go();if(FParse::Param(FCommandLine::Get(),TEXT("OctaneGripDrive")))Car->SetCamera(EOctaneCamera::Cockpit);auto& Panel=Game.GetSession().Settings.Telemetry;Panel=FMath::Max(1,Panel);DriveStart=LastFrame=Now;UE_LOG(LogTemp,Display,TEXT("OCTANE_DRIVE_BEGIN"));return;
    }
    FrameMs.Add((Now-LastFrame)*1000);LastFrame=Now;const double Gpu=FPlatformTime::ToMilliseconds(RHIGetGPUFrameCycles());GpuMs.Add(Gpu);CompareLamps(Now-DriveStart,Gpu);
    // Capture actual steering while the built-in driver races, not a held pose.
    if(FParse::Param(FCommandLine::Get(),TEXT("OctaneGripDrive"))){
        const double Wheel=Car->LastDriverWheel,Speed=Car->Dash.Speed*3.6;
        const int32 Sign=Wheel>0?1:2;
        const FString Key=OctaneCatalog::Cars()[Car->GetCarIndex()].Key;
        // A racing yoke or handlebar often needs only small corrections at speed.
        const double Minimum=Key==TEXT("pelican")?6.:Key==TEXT("f1")?10.:25.;
        if(FMath::Abs(Wheel)>=Minimum&&Speed>15.&&!(DriveShot&Sign)&&!FScreenshotRequest::IsScreenshotRequested()){
            const FString Name=Sign==1?TEXT("turn-positive"):TEXT("turn-negative");
            FScreenshotRequest::RequestScreenshot(Folder/Name+TEXT(".png"),true,false);DriveShot|=Sign;
            FFileHelper::SaveStringToFile(FString::Printf(TEXT("%s %.2f wheel-deg %.2f km/h\n"),*Name,Wheel,Speed),*(Folder/TEXT("drive-grip.txt")),FFileHelper::EEncodingOptions::AutoDetect,&IFileManager::Get(),FILEWRITE_Append);
        }
        if(DriveShot==3&&!FScreenshotRequest::IsScreenshotRequested()){Finish(true);return;}
        if(Now-DriveStart>150){Finish(false);return;}
        return;
    }
    const double Part=Car->Lap.Distance/Car->GetTrack().Length;
    static constexpr double Marks[]={.12,.30,.47,.62,.78,.92};
    if(DriveShot<UE_ARRAY_COUNT(Marks)&&Car->Lap.Lap==1&&Part>=Marks[DriveShot]&&!FScreenshotRequest::IsScreenshotRequested()){
        const bool bInside=Car->GetCamera()==EOctaneCamera::Cockpit;FScreenshotRequest::RequestScreenshot(Folder/FString::Printf(TEXT("%02d-moving-%s.png"),DriveShot,bInside?TEXT("cockpit"):TEXT("chase")),true,false);++DriveShot;
    }else if(DriveShot%2==0&&Part>.02+(DriveShot?Marks[DriveShot-1]:0)&&Car->GetCamera()!=EOctaneCamera::Chase)Car->SetCamera(EOctaneCamera::Chase);
    else if(DriveShot<UE_ARRAY_COUNT(Marks)&&DriveShot%2==1&&Part>.02+Marks[DriveShot-1]&&Car->GetCamera()!=EOctaneCamera::Cockpit)Car->SetCamera(EOctaneCamera::Cockpit);
    // A race runs all its laps and ends with a picture of the results page.
    const bool bRace=Mode==TEXT("race"),bResults=Game.GetView().Screen==EOctaneScreen::Results;const FString Page=Folder/TEXT("06-results.png");
    if(bRace&&bResults&&Game.GetView().ScreenAge>2&&DriveShot==UE_ARRAY_COUNT(Marks)){FScreenshotRequest::RequestScreenshot(Page,true,false);++DriveShot;}
    const bool bDone=bRace?FPaths::FileExists(Page):Car->Lap.Lap>1;if(!bDone&&Now-DriveStart<LapTimeout*(bRace?3:1))return;
    double Mean=0;for(double m:FrameMs)Mean+=m;Mean/=FMath::Max(1,FrameMs.Num());const auto Share=[](TArray<double>& List,double p){if(List.IsEmpty())return 0.;List.Sort();return List[FMath::Clamp(int32(p*List.Num()),0,List.Num()-1)];};
    const FString Report=FString::Printf(TEXT("{\"laps\":%d,\"lap_seconds\":%.3f,\"wall_seconds\":%.3f,\"max_lateral_m\":%.3f,\"peak_speed_kmh\":%.3f,\"barrier_contacts\":%d,\"frames\":%d,\"mean_frame_ms\":%.3f,\"p50_ms\":%.3f,\"p95_ms\":%.3f,\"p99_ms\":%.3f,\"gpu_p50_ms\":%.3f,\"gpu_lamps_on_ms\":%.3f,\"gpu_lamps_off_ms\":%.3f}\n"),
        bDone?1:0,Car->Lap.Last,Now-DriveStart,Car->MaxLateral,Car->PeakKmh,Car->BarrierContacts,FrameMs.Num(),Mean,Share(FrameMs,.5),Share(FrameMs,.95),Share(FrameMs,.99),Share(GpuMs,.5),Share(LampMs[0],.5),Share(LampMs[1],.5));
    FFileHelper::SaveStringToFile(Report,*(Folder/TEXT("drive-report.json")));UE_LOG(LogTemp,Display,TEXT("OCTANE_DRIVE_END %s"),*Report);Finish(bDone);
}

namespace {
bool IsRoadHero(int32 Car){
    if(!OctaneCatalog::Cars().IsValidIndex(Car))return false;
    const FString Key=OctaneCatalog::Cars()[Car].Key;
    return Key==TEXT("mazda6")||Key==TEXT("polo2009")||Key==TEXT("golf");
}
// Offline asset generation only. Render the true car with its full scene lighting, then render
// the same camera with only its primitives to obtain Unreal's inverse-opacity silhouette.
// No manually painted model, replacement texture, or foreground chroma-key is involved.
bool CaptureHero(AOctaneCar& Car,const FString& Path){
    constexpr int32 Width=1600,Height=900;
    const bool bRoadHero=IsRoadHero(Car.GetCarIndex());
    UCameraComponent* Camera=nullptr;TInlineComponentArray<UCameraComponent*> Cameras(&Car);
    for(auto* Candidate:Cameras)if(Candidate->IsActive()){Camera=Candidate;break;}
    if(!Camera)return false;
    auto* Capture=NewObject<USceneCaptureComponent2D>(&Car,NAME_None,RF_Transient);
    Capture->bCaptureEveryFrame=Capture->bCaptureOnMovement=false;Capture->bAlwaysPersistRenderingState=true;
    Capture->FOVAngle=Camera->FieldOfView;Capture->PostProcessSettings=Camera->PostProcessSettings;Capture->PostProcessBlendWeight=1;
    Capture->PostProcessSettings.bOverride_MotionBlurAmount=true;Capture->PostProcessSettings.MotionBlurAmount=0;
    Capture->ShowFlags.SetMotionBlur(false);Capture->ShowFlags.SetDepthOfField(false);Capture->ShowFlags.SetLensFlares(false);
    Capture->SetWorldLocationAndRotation(Camera->GetComponentLocation(),Camera->GetComponentRotation());
    Capture->RegisterComponentWithWorld(Car.GetWorld());
    const auto Target=[&](ETextureRenderTargetFormat Format,FLinearColor Clear){
        auto* RT=NewObject<UTextureRenderTarget2D>(Capture,NAME_None,RF_Transient);
        RT->RenderTargetFormat=Format;RT->ClearColor=Clear;RT->bAutoGenerateMips=false;RT->InitAutoFormat(Width,Height);RT->UpdateResourceImmediate(true);return RT;
    };
    auto* ColorTarget=Target(RTF_RGBA8_SRGB,FLinearColor::Black);
    Capture->TextureTarget=ColorTarget;Capture->CaptureSource=ESceneCaptureSource::SCS_FinalColorLDR;
    Capture->CaptureScene();FlushRenderingCommands();
    TArray<FColor> Color;FReadSurfaceDataFlags ColorFlags(RCM_UNorm);ColorFlags.SetLinearToGamma(false);
    if(!ColorTarget->GameThread_GetRenderTargetResource()->ReadPixels(Color,ColorFlags)||Color.Num()!=Width*Height){Capture->DestroyComponent();return false;}
    // The exact same camera without the vehicle gives the unoccluded lit ground. Differencing
    // its luminance against the car frame extracts the native cast/contact shadow, matching
    // the position of every tyre instead of a detached generic oval.
    Capture->HideActorComponents(&Car);Capture->bCameraCutThisFrame=true;Capture->CaptureScene();FlushRenderingCommands();
    TArray<FColor> Ground;
    const bool bGround=ColorTarget->GameThread_GetRenderTargetResource()->ReadPixels(Ground,ColorFlags)&&Ground.Num()==Width*Height;
    Capture->ClearHiddenComponents();
    // Road car glass is transparent. Using the full source track RGB with an isolated
    // alpha mask bakes literal garage guardrails/buildings into the windscreen. Retain
    // full-scene RGB for shadow extraction; take a separate isolated, native car-only
    // color pass with screen-space/world reflections disabled, leaving the actual car
    // materials, textures, interior, illumination and geometry untouched.
    TArray<FColor> NativeColor;
    if(bRoadHero){
        NativeColor=MoveTemp(Color);
        Capture->PrimitiveRenderMode=ESceneCapturePrimitiveRenderMode::PRM_UseShowOnlyList;Capture->ShowOnlyActorComponents(&Car);
        Capture->ShowFlags.SetAtmosphere(false);Capture->ShowFlags.SetFog(false);Capture->ShowFlags.SetCloud(false);
        Capture->ShowFlags.SetScreenSpaceReflections(false);Capture->ShowFlags.SetLumenReflections(false);
        Capture->ShowFlags.SetTemporalAA(true);Capture->bAlwaysPersistRenderingState=true;Capture->bCameraCutThisFrame=false;
        // Persist the view state: otherwise the isolated Metal view loses the physical-camera pre-exposure and clips white.
        for(int32 Frame=0;Frame<6;++Frame){Capture->CaptureScene();FlushRenderingCommands();}
        if(!ColorTarget->GameThread_GetRenderTargetResource()->ReadPixels(Color,ColorFlags)||Color.Num()!=Width*Height){Capture->DestroyComponent();return false;}
    }
    auto* MaskTarget=Target(RTF_RGBA16f,FLinearColor(0,0,0,1));
    Capture->TextureTarget=MaskTarget;Capture->CaptureSource=ESceneCaptureSource::SCS_SceneColorHDR;
    Capture->PrimitiveRenderMode=ESceneCapturePrimitiveRenderMode::PRM_UseShowOnlyList;Capture->ShowOnlyActorComponents(&Car);
    Capture->ShowFlags.SetAtmosphere(false);Capture->ShowFlags.SetFog(false);Capture->ShowFlags.SetCloud(false);Capture->ShowFlags.SetTemporalAA(false);Capture->bAlwaysPersistRenderingState=false;
    Capture->CaptureScene();FlushRenderingCommands();
    TArray<FLinearColor> Mask;
    if(!MaskTarget->GameThread_GetRenderTargetResource()->ReadLinearColorPixels(Mask)||Mask.Num()!=Width*Height){Capture->DestroyComponent();return false;}
    int32 X0,Y0,X1,Y1,Opaque;
    const auto ApplyMask=[&](bool bDepth){
        X0=Width;Y0=Height;X1=Y1=-1;Opaque=0;
        for(int32 y=0;y<Height;++y)for(int32 x=0;x<Width;++x){
            const int32 Index=y*Width+x;const float Value=Mask[Index].R;
            const float A=bDepth?float(Value>0.1f&&Value<20000.f):1.f-FMath::Clamp(Mask[Index].A,0.f,1.f);
            Color[Index].A=uint8(FMath::RoundToInt(255.f*A));
            if(Color[Index].A<12){Color[Index].A=0;continue;}
            X0=FMath::Min(X0,x);X1=FMath::Max(X1,x);Y0=FMath::Min(Y0,y);Y1=FMath::Max(Y1,y);++Opaque;
        }
        return Opaque>=Width*Height/100&&Opaque<=Width*Height*8/10&&X1>=X0&&Y1>=Y0;
    };
    bool bValid=ApplyMask(false);
    if(!bValid){
        // A render platform without scene-color alpha can still give an exact isolated depth matte.
        Capture->CaptureSource=ESceneCaptureSource::SCS_SceneDepth;Capture->CaptureScene();FlushRenderingCommands();
        bValid=MaskTarget->GameThread_GetRenderTargetResource()->ReadLinearColorPixels(Mask)&&Mask.Num()==Width*Height&&ApplyMask(true);
    }
    Capture->DestroyComponent();
    UE_LOG(LogTemp,Display,TEXT("OCTANE_HERO_MASK opaque=%d %d,%d..%d,%d"),Opaque,X0,Y0,X1,Y1);
    if(!bValid)return false;
    if(bRoadHero&&FString(OctaneCatalog::Cars()[Car.GetCarIndex()].Key)==TEXT("polo2009")){
        // The source road rig contains a tiny detached underside piece. Keep the rig intact;
        // omit only that disconnected foreground island from this photograph's opacity matte.
        const int32 CX0=X0,CY0=Y0,CW=X1-X0+1,CH=Y1-Y0+1;
        TBitArray<> Visited(false,Width*Height);TArray<int32> Region;
        for(int32 Start=0;Start<Color.Num();++Start){
            if(Visited[Start]||Color[Start].A<160)continue;
            Region.Reset();Region.Add(Start);Visited[Start]=true;
            int32 Left=Width,Top=Height,Right=0,Bottom=0;
            for(int32 At=0;At<Region.Num();++At){
                const int32 Current=Region[At],x=Current%Width,y=Current/Width;
                Left=FMath::Min(Left,x);Top=FMath::Min(Top,y);Right=FMath::Max(Right,x);Bottom=FMath::Max(Bottom,y);
                for(int32 dy=-1;dy<=1;++dy)for(int32 dx=-1;dx<=1;++dx){
                    const int32 X=x+dx,Y=y+dy;if(X<0||X>=Width||Y<0||Y>=Height)continue;
                    const int32 Next=Y*Width+X;if(Visited[Next]||Color[Next].A<160)continue;
                    Visited[Next]=true;Region.Add(Next);
                }
            }
            if(Region.Num()<Opaque*.012f&&Left>CX0+.43f*CW&&Right<CX0+.67f*CW&&Top>CY0+.83f*CH){
                for(int32 yy=FMath::Max(0,Top-2);yy<=FMath::Min(Height-1,Bottom+2);++yy)
                    for(int32 xx=FMath::Max(0,Left-2);xx<=FMath::Min(Width-1,Right+2);++xx)Color[yy*Width+xx].A=0;
                UE_LOG(LogTemp,Display,TEXT("OCTANE_ROAD_PREVIEW_ISLAND %d pixels"),Region.Num());
            }
        }
    }
    // PNG is straight-alpha. The isolated RGB is color over black; remove that
    // premultiplication for partially transparent glass and anti-aliased edge samples.
    if(bRoadHero)for(FColor& Pixel:Color)if(Pixel.A>=12&&Pixel.A<255){
        const uint8 Alpha=Pixel.A;const float A=float(Alpha)/255.f;
        FLinearColor C=FLinearColor::FromSRGBColor(Pixel);
        C.R=FMath::Clamp(C.R/A,0.f,1.f);C.G=FMath::Clamp(C.G/A,0.f,1.f);C.B=FMath::Clamp(C.B/A,0.f,1.f);
        Pixel=C.ToFColorSRGB();Pixel.A=Alpha;
    }
    int32 Clipped=0,Black=0;
    for(const FColor& Pixel:Color)if(Pixel.A>=128){if(Pixel.R>245&&Pixel.G>245&&Pixel.B>245)++Clipped;if(Pixel.R<5&&Pixel.G<5&&Pixel.B<5)++Black;}
    UE_LOG(LogTemp,Display,TEXT("OCTANE_HERO_COLOR clipped=%d dark=%d opaque=%d"),Clipped,Black,Opaque);
    if(Clipped>Opaque*.75||Black>Opaque*.92){UE_LOG(LogTemp,Error,TEXT("Hero scene capture exposure invalid"));return false;}
    const int32 CarMinX=X0,CarMinY=Y0,CarMaxX=X1,CarMaxY=Y1;
    const int32 CarW=X1-X0+1,CarH=Y1-Y0+1;
    const int32 ShadowMinX=FMath::Max(0,X0-int32(CarW*.25f)),ShadowMaxX=FMath::Min(Width-1,X1+int32(CarW*.18f));
    const int32 ShadowMinY=Y0+int32(CarH*.52f),ShadowMaxY=FMath::Min(Height-1,Y1+int32(CarH*.18f));
    int32 ShadowPixels=0;
    const auto Luma=[](FColor Pixel){const FLinearColor C=FLinearColor::FromSRGBColor(Pixel);return .2126f*C.R+.7152f*C.G+.0722f*C.B;};
    const int32 SW=ShadowMaxX-ShadowMinX+1,SH=ShadowMaxY-ShadowMinY+1;
    TArray<float> RoadShadow,Blurred;
    if(bRoadHero&&bGround){RoadShadow.Init(0,SW*SH);Blurred.Init(0,SW*SH);}
    if(bGround)for(int32 y=ShadowMinY;y<=ShadowMaxY;++y)for(int32 x=ShadowMinX;x<=ShadowMaxX;++x){
        const int32 Index=y*Width+x;if(Color[Index].A>=12)continue;
        const float Unshadowed=Luma(Ground[Index]);if(Unshadowed<.018f)continue;
        const float Darkening=FMath::Clamp(1.f-Luma(bRoadHero?NativeColor[Index]:Color[Index])/Unshadowed,0.f,.94f);
        if(Darkening<.085f)continue;
        const float Edge=FMath::Min(1.f,FMath::Min(FMath::Min(float(x-ShadowMinX),float(ShadowMaxX-x)),float(ShadowMaxY-y))/(bRoadHero?24.f:18.f));
        if(bRoadHero){RoadShadow[(y-ShadowMinY)*SW+x-ShadowMinX]=Darkening*Edge;continue;}
        const int32 A=FMath::RoundToInt(255.f*Darkening*Edge*.96f);
        if(A<12)continue;
        Color[Index]=FColor(0,0,0,uint8(A));X0=FMath::Min(X0,x);X1=FMath::Max(X1,x);Y1=FMath::Max(Y1,y);++ShadowPixels;
    }
    if(bRoadHero&&bGround){
        // Separate softly feathered cast shadow (actual native lighting) while retaining
        // more of its original contrast beside tyre contacts. No pasted opaque asphalt.
        constexpr int32 R=9;constexpr float Div=1.f/(2*R+1);
        for(int32 y=0;y<SH;++y)for(int32 x=0;x<SW;++x){
            float Sum=0;for(int32 q=-R;q<=R;++q)if(x+q>=0&&x+q<SW)Sum+=RoadShadow[y*SW+x+q];
            Blurred[y*SW+x]=Sum*Div;
        }
        const float Night=FMath::Clamp(float(Car.Night),0.f,1.f),MaxAlpha=FMath::Lerp(.58f,.42f,Night);
        const auto Contact=[&](float Fraction){
            const int32 Center=CarMinX+FMath::RoundToInt(Fraction*CarW);
            int32 X=Center,Y=CarMinY;
            for(int32 yy=CarMaxY;yy>=CarMinY;--yy){
                int32 Sum=0,Count=0;
                for(int32 xx=FMath::Max(CarMinX,Center-CarW/11);xx<=FMath::Min(CarMaxX,Center+CarW/11);++xx)if(Color[yy*Width+xx].A>=160){Sum+=xx;++Count;}
                if(Count>=3){X=Sum/Count;Y=yy;break;}
            }
            return FVector2f(X,Y);
        };
        const FVector2f Front=Contact(.415f),Rear=Contact(.9f);
        const float Slope=(Rear.Y-Front.Y)/FMath::Max(1.f,Rear.X-Front.X);
        const auto Radial=[](float dx,float dy){return FMath::Exp(-3.f*(dx*dx+dy*dy));};
        for(int32 y=0;y<SH;++y)for(int32 x=0;x<SW;++x){
            const int32 Px=x+ShadowMinX,Py=y+ShadowMinY,Index=Py*Width+Px;
            if(Color[Index].A>=12)continue;
            float Sum=0;for(int32 q=-R;q<=R;++q)if(y+q>=0&&y+q<SH)Sum+=Blurred[(y+q)*SW+x];
            const float Soft=Sum*Div;
            const float Value=.75f*Soft+.25f*RoadShadow[y*SW+x];
            // A diffuse night scene may have no detectable cast shadow: add subtle ambient contact
            // occlusion projected from the two measured near-side tyre contacts, not the PNG border.
            const float BaseY=Front.Y+Slope*(Px-Front.X);
            const float Under=Radial((Px-(CarMinX+CarW*.53f))/(CarW*.54f),(Py-BaseY+CarH*.04f)/(CarH*.11f));
            const float AtFront=Radial((Px-Front.X)/(CarW*.095f),(Py-Front.Y)/(CarH*.045f));
            const float AtRear=Radial((Px-Rear.X)/(CarW*.095f),(Py-Rear.Y)/(CarH*.045f));
            const float ContactAlpha=FMath::Lerp(.18f,.45f,Night)*Under+FMath::Lerp(.30f,.58f,Night)*FMath::Max(AtFront,AtRear);
            const int32 A=FMath::RoundToInt(255.f*FMath::Clamp(FMath::Max(MaxAlpha*Value,ContactAlpha),0.f,.64f));
            if(A<4)continue;
            Color[Index]=FColor(0,0,0,uint8(A));X0=FMath::Min(X0,Px);X1=FMath::Max(X1,Px);Y1=FMath::Max(Y1,Py);++ShadowPixels;
        }
    }
    for(FColor& Pixel:Color)if(!Pixel.A)Pixel=FColor(0,0,0,0);
    UE_LOG(LogTemp,Display,TEXT("OCTANE_HERO_SHADOW pixels=%d ground=%d"),ShadowPixels,bGround);
    const int32 Pad=FMath::Max(12,(X1-X0)/50);X0=FMath::Max(0,X0-Pad);Y0=FMath::Max(0,Y0-Pad);X1=FMath::Min(Width-1,X1+Pad);Y1=FMath::Min(Height-1,Y1+Pad);
    const int32 W=X1-X0+1,H=Y1-Y0+1;
    if(bRoadHero)UE_LOG(LogTemp,Display,TEXT("OCTANE_ROAD_HERO_FRAME %s width=%d height=%d car_rect=%d,%d,%d,%d"),OctaneCatalog::Cars()[Car.GetCarIndex()].Key,W,H,CarMinX-X0,CarMinY-Y0,CarMaxX-X0,CarMaxY-Y0);
    TArray<FColor> Cropped;Cropped.Reserve(W*H);
    for(int32 y=Y0;y<=Y1;++y)Cropped.Append(Color.GetData()+y*Width+X0,W);
    TArray64<uint8> Png;FImageUtils::PNGCompressImageArray(W,H,Cropped,Png);return FFileHelper::SaveArrayToFile(Png,*Path);
}
}
// Exercise the actual asynchronous garage transition, not the synchronous compatibility setter.
void FOctaneQA::TickGarage(){
    const double Now=FPlatformTime::Seconds();
    const bool bRoadOnly=Mode==TEXT("garage-heroes")&&FParse::Param(FCommandLine::Get(),TEXT("OctaneHeroRoadOnly"));
    TArray<int32> RoadCars;
    if(bRoadOnly)for(const TCHAR* Key:{TEXT("mazda6"),TEXT("polo2009"),TEXT("golf")}){const int32 Index=OctaneCatalog::FindCar(Key);if(Index==INDEX_NONE){Finish(false);return;}RoadCars.Add(Index);}
    const int32 Count=bRoadOnly?RoadCars.Num():OctaneCatalog::Cars().Num();
    const auto WantedAt=[&](int32 At){return bRoadOnly?RoadCars[At]:At==Count?4:At;};
    if(Step==INDEX_NONE){if(Phase==0){if(IsBusy())return;Game.Show(EOctaneScreen::Car);Phase=1;return;}if(Game.IsGaragePriming())return;Step=0;Game.RequestGarageCar(WantedAt(Step));Began=LastFrame=Now;Deadline=Now+130;return;}
    FrameMs.Add((Now-LastFrame)*1000);LastFrame=Now;PeakMemory=FMath::Max(PeakMemory,double(FPlatformMemory::GetStats().UsedPhysical));
    if(Now>Deadline){UE_LOG(LogTemp,Error,TEXT("Garage switch timed out for %d"),Step);Finish(false);return;}
    if(bGarageReady||!Pending.IsEmpty()){
        if(Now<GarageAdvanceAfter)return;
        if(!Pending.IsEmpty()&&(!FPaths::FileExists(Pending)||IFileManager::Get().FileSize(*Pending)<=0))return;
        Pending.Reset();bGarageReady=bPortraitFramed=false;++Step;
        if(Step>Count||(bRoadOnly&&Step>=Count)){
            FrameMs.Sort();const auto At=[&](double P){return FrameMs.IsEmpty()?0.:FrameMs[FMath::Clamp(int32(P*FrameMs.Num()),0,FrameMs.Num()-1)];};
            const FString Report=FString::Printf(TEXT("{\"cars\":%d,\"rapid_final\":%d,\"frames\":%d,\"p95_ms\":%.3f,\"p99_ms\":%.3f,\"max_ms\":%.3f,\"peak_process_bytes\":%.0f}\n"),Count,bRoadOnly?INDEX_NONE:4,FrameMs.Num(),At(.95),At(.99),At(1.),PeakMemory);
            FFileHelper::SaveStringToFile(Report,*(Folder/TEXT("garage-report.json")));UE_LOG(LogTemp,Display,TEXT("OCTANE_GARAGE_END %s"),*Report);Finish(true);return;
        }
        if(!bRoadOnly&&Step==Count){Game.RequestGarageCar(2);Game.RequestGarageCar(8);Game.RequestGarageCar(4);}else Game.RequestGarageCar(WantedAt(Step));
        Began=Now;Deadline=Now+130;return;
    }
    const int32 Wanted=WantedAt(Step);
    if(Game.HasPendingGarageCar()||Game.GetCar()->GetCarIndex()!=Wanted)return;
    if(Mode==TEXT("garage-portraits")||Mode==TEXT("garage-heroes")){
        if(!bPortraitFramed){auto* Car=Game.GetCar();const FVector Size=Car->GetRig().Size;const double k=FMath::Max(Size.X/480.,Size.Z/155.);
            if(Mode==TEXT("garage-heroes")&&IsRoadHero(Wanted))Car->SetBeautyShot(FVector(1050,-1000,108)*k,FVector(0,0,Size.Z*.42),27,true);
            else Car->SetBeautyShot(FVector(620,-730,185)*k,FVector(0,0,Size.Z*.4),39,true);Began=Now;bPortraitFramed=true;return;}
        if(Now-Began<.85)return;
    }
    // Get the first displayed frame after readiness so incomplete first renders cannot hide behind settling time.
    const FString Name=!bRoadOnly&&Step==Count?TEXT("13-rapid-final"):FString::Printf(TEXT("%02d-%s"),Wanted,OctaneCatalog::Cars()[Wanted].Key);
    UE_LOG(LogTemp,Display,TEXT("OCTANE_GARAGE_TEST_READY %d %.3f"),Wanted,Now-Began);
    float Dwell=0;FParse::Value(FCommandLine::Get(),TEXT("OctaneGarageDwell="),Dwell);GarageAdvanceAfter=Now+FMath::Max(0.f,Dwell);
    if(FParse::Param(FCommandLine::Get(),TEXT("OctaneGarageNoShots"))){bGarageReady=true;return;}
    if(Mode==TEXT("garage-heroes")){Pending=Folder/Name+TEXT("-hero.png");if(!CaptureHero(*Game.GetCar(),Pending)){UE_LOG(LogTemp,Error,TEXT("Failed native hero capture %s"),*Name);Finish(false);}}
    else{Pending=Folder/Name+TEXT(".png");FScreenshotRequest::RequestScreenshot(Pending,Mode!=TEXT("garage-portraits"),false);}
}
void FOctaneQA::TickTracks(){
    const double Now=FPlatformTime::Seconds();const int32 Count=OctaneCatalog::Courses().Num();
    if(Step==INDEX_NONE){if(IsBusy())return;Game.Show(EOctaneScreen::Track);Step=0;Game.RequestTrackPreview(Step);Began=Now;Deadline=Now+30;return;}
    if(Now>Deadline){Finish(false);return;}
    if(!Pending.IsEmpty()){if(!FPaths::FileExists(Pending)||IFileManager::Get().FileSize(*Pending)<=0)return;Pending.Reset();++Step;if(Step>=Count){Finish(true);return;}Game.RequestTrackPreview(Step);Began=Now;Deadline=Now+30;return;}
    if(!Game.GetView().Course||Now-Began<1.5)return;
    Pending=Folder/FString::Printf(TEXT("%02d-%s.png"),Step,OctaneCatalog::Courses()[Step].Key);FScreenshotRequest::RequestScreenshot(Pending,true,false);
}
// A normal beauty camera in the selected map. No mask, detached ground
// plane or separate exposure pass. Travel recreates this check for each map.
void FOctaneQA::TickRoadGallery(){
    static const TCHAR* Models[]={TEXT("mazda6"),TEXT("polo2009"),TEXT("golf")};
    const bool SingleCar=FParse::Param(FCommandLine::Get(),TEXT("OctaneSingleCar"));
    const bool NightOnly=FParse::Param(FCommandLine::Get(),TEXT("OctaneNightPhotos"));
    static const TMap<FString,double> Spots={
        {TEXT("lake"),.299},{TEXT("cape"),.45},{TEXT("blossom"),.05},
        {TEXT("orbit"),.18},{TEXT("forest"),.05},{TEXT("city"),.333},
        {TEXT("mesa"),.30},{TEXT("alpine"),.33},{TEXT("neon"),.33}};
    const int32 Course=Game.GetSession().Settings.Course;
    const FString Track=OctaneCatalog::Courses()[Course].Key;
    const double Now=FPlatformTime::Seconds();
    auto* Car=Game.GetCar();
    if(Step==INDEX_NONE){
        Game.Show(EOctaneScreen::Race);Car->bRunning=false;Step=0;Began=Now;
    }
    if(Now-Began>160){Finish(false);return;}
    if(!Pending.IsEmpty()){
        if(IFileManager::Get().FileSize(*Pending)<=0)return;
        Pending.Reset();bPortraitFramed=false;Began=Now;
        if(++Step==UE_ARRAY_COUNT(Models)||SingleCar){
            int32 Next=Course+1;
            const auto& Courses=OctaneCatalog::Courses();
            while(NightOnly&&Courses.IsValidIndex(Next)&&!Courses[Next].bNight)++Next;
            if(!Courses.IsValidIndex(Next)||FParse::Param(FCommandLine::Get(),TEXT("OctaneSingleCourse")))Finish(true);
            else Game.RequestCourseForQA(Next);
            return;
        }
    }
    const TCHAR* Model=SingleCar?OctaneCatalog::Cars()[Game.GetSession().Settings.Car].Key:Models[Step];
    if(!bPortraitFramed){
        const int32 Index=OctaneCatalog::FindCar(Model);
        const auto Status=Car->PrepareCarAssets(Index);
        if(Status==EOctaneVehicleLoad::Loading)return;
        if(Status==EOctaneVehicleLoad::Failed||!Car->SetCarPrepared(Index,false)){Finish(false);return;}
        Car->SetPaint(0);Car->SetCamera(EOctaneCamera::Beauty);
        double At=Spots.FindChecked(Track);
        FParse::Value(FCommandLine::Get(),TEXT("OctanePhotoAt="),At);
        if(!(At>=0&&At<1)){Finish(false);return;}
        Car->PlaceAt(int32(At*Car->GetTrack().Count()));
        const FVector Size=Car->GetRig().Size;
        const double Scale=FMath::Max(Size.X/450.,Size.Z/162.);
        Car->SetBeautyShot(FVector(585,-502,148)*Scale,FVector(31,0,Size.Z*.395),45,true);
        Settled=0;Deadline=Now+1.65;bPortraitFramed=true;return;
    }
    if(IsBusy())return;
    Pending=Folder/(Track+TEXT("-")+Model+TEXT(".png"));
    FScreenshotRequest::RequestScreenshot(Pending,false,false);
}
void FOctaneQA::TickScenic(){
    const double Now=FPlatformTime::Seconds();auto* Car=Game.GetCar();const int32 Course=Game.GetSession().Settings.Course;
    if(Step==INDEX_NONE){
        if(IsBusy())return;
        Game.Show(EOctaneScreen::Race);Car->bRunning=false;Car->PlaceAt(int32(.333*Car->GetTrack().Count()));
        Car->SetCamera(EOctaneCamera::Chase);Car->SetActorHiddenInGame(true);Step=0;Deadline=Now+2.5;Settled=0;return;
    }
    if(Step==0){
        if(IsBusy())return;Pending=Folder/FString(OctaneCatalog::Courses()[Course].Key)+TEXT("-scene.png");
        FScreenshotRequest::RequestScreenshot(Pending,false,false);Step=1;Deadline=Now+30;return;
    }
    if(Step==1){
        if(!FPaths::FileExists(Pending)||IFileManager::Get().FileSize(*Pending)<=0){if(Now>Deadline)Finish(false);return;}
        Car->SetActorHiddenInGame(false);Pending.Reset();Step=2;
        if(Course+1>=OctaneCatalog::Courses().Num()){Finish(true);return;}
        Game.RequestCourseForQA(Course+1);
    }
}
void FOctaneQA::TickTravel(){
    FString Target=TEXT("forest");FParse::Value(FCommandLine::Get(),TEXT("OctaneTravelTo="),Target);const int32 Course=OctaneCatalog::FindCourse(Target);
    if(Course==INDEX_NONE){Finish(false);return;}
    if(Step==INDEX_NONE){if(IsBusy())return;Step=0;Deadline=FPlatformTime::Seconds()+180;
        if(Game.GetSession().Settings.Course!=Course){Game.RequestCourseForQA(Course);return;}
        Pending=Folder/FString::Printf(TEXT("00-travel-arrived-%s.png"),*Target);FScreenshotRequest::RequestScreenshot(Pending,true,false);return;
    }
    if(!Pending.IsEmpty()&&FPaths::FileExists(Pending)&&IFileManager::Get().FileSize(*Pending)>0){Finish(true);return;}
    if(FPlatformTime::Seconds()>Deadline)Finish(false);
}
