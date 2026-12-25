#include "OctaneQA.h"
#include "EngineUtils.h"
#include "HAL/PlatformFileManager.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "OctaneCar.h"
#include "OctaneFilm.h"
#include "OctaneFloods.h"
#include "OctaneGameMode.h"
#include "OctaneSession.h"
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
    if(Mode==TEXT("stills"))q->PlanStills();else if(Mode==TEXT("camera"))q->PlanCamera();else if(Mode==TEXT("car"))q->PlanCar();else if(Mode==TEXT("tour"))q->PlanTour();else if(Mode==TEXT("items"))q->PlanItems();
    else if(Mode!=TEXT("drive")&&Mode!=TEXT("race")&&Mode!=TEXT("film")){UE_LOG(LogTemp,Error,TEXT("Unknown check %s"),*Mode);q->Finish(false);}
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
    Steps[Step].Set();Settled=0;Deadline=FPlatformTime::Seconds()+Steps[Step].Settle;
}
void FOctaneQA::Tick(float){
    if(Mode==TEXT("done"))return;if(Mode==TEXT("drive")||Mode==TEXT("race")){TickDrive();return;}if(Mode==TEXT("items")){TickItems();return;}if(Mode==TEXT("film")){TickFilm();return;}
    if(!Pending.IsEmpty()){
        if(FPaths::FileExists(Pending)&&IFileManager::Get().FileSize(*Pending)>0){Pending.Reset();Next();}
        else if(FPlatformTime::Seconds()>Deadline){UE_LOG(LogTemp,Error,TEXT("No screenshot %s"),*Pending);Finish(false);}
        return;
    }
    if(IsBusy())return;if(Step==INDEX_NONE){Next();return;}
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
        if(IsBusy())return;Game.StartRace();Car->bAutopilot=true;Game.Go();auto& Panel=Game.GetSession().Settings.Telemetry;Panel=FMath::Max(1,Panel);DriveStart=LastFrame=Now;UE_LOG(LogTemp,Display,TEXT("OCTANE_DRIVE_BEGIN"));return;
    }
    FrameMs.Add((Now-LastFrame)*1000);LastFrame=Now;const double Gpu=FPlatformTime::ToMilliseconds(RHIGetGPUFrameCycles());GpuMs.Add(Gpu);CompareLamps(Now-DriveStart,Gpu);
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
