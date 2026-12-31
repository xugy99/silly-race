#include "OctaneGameMode.h"
#include "Engine/Engine.h"
#include "Engine/AssetManager.h"
#include "Engine/StreamableManager.h"
#include "Engine/World.h"
#include "Misc/PackageName.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Vehicle/OctaneCar.h"
#include "Audio/OctaneAudio.h"
#include "Render/OctaneEffects.h"
#include "Render/OctaneFilm.h"
#include "Race/OctaneItems.h"
#include "Render/OctaneMirrors.h"
#include "Engine/TextureRenderTarget2D.h"
#include "QA/OctaneQA.h"
#include "Vehicle/OctaneRival.h"
#include "OctaneSession.h"
#include "World/OctaneVegetation.h"
#include "World/OctaneWeather.h"
#include "UI/SOctaneOverlay.h"

#include "OctaneGameModeDetail.h"

using namespace OctaneGameModeDetail;

void AOctaneGameMode::StartRace(){if(Checks&&!FParse::Param(FCommandLine::Get(),TEXT("OctaneAsyncRace")))DoStartRace();else QueueRace(false);}
void AOctaneGameMode::DoStartRace(){
    ApplySettings();Car->SetPersonalBest(Session->PersonalBest());Car->StartRace(Session->Settings,Checks?7:FPlatformTime::Cycles());SpawnRivals();ItemView->Reset();Effects->ClearMarks();Car->SetCamera(EOctaneCamera(Session->Settings.View));
    Countdown=0;View.Lights=0;View.SinceGo=1e9f;View.Results.Reset();View.NoticeAge=1e9f;Rank();bSetupFlow=false;Show(EOctaneScreen::Race);
}
void AOctaneGameMode::PlayFilm(){if(Checks)DoPlayFilm();else QueueRace(true);}
void AOctaneGameMode::DoPlayFilm(){
    ApplySettings();FOctaneSettings Cast=Session->Settings;Cast.Mode=Cast.Items=0;Cast.Grid=7;Cast.Laps=OctaneOptions()[1].Values.Num()-1;Car->SetFun(true);Car->StartRace(Cast,7);Car->bAutopilot=true;Car->bLocked=false;
    SpawnRivals();ItemView->Reset();Effects->ClearMarks();Film=MakeUnique<FOctaneFilm>(*Car);View.Screen=EOctaneScreen::Film;View.ScreenAge=0;View.Items.Reset();Film->Update(0,Rivals.IsEmpty()?nullptr:Rivals[0].Get());
}
void AOctaneGameMode::EndFilm(){Film.Reset();View.Cover=1;Car->SetCamera(EOctaneCamera::Chase);ApplySettings();Show(Session->bWelcomed?EOctaneScreen::Menu:EOctaneScreen::Title);FrameCar(true);}
void AOctaneGameMode::Go(){Car->bLocked=false;View.SinceGo=0;View.Lights=StartLamps;if(Car->bAutopilot)Notice(TEXT("DRIVING ASSIST ON"),3.5f);}
void AOctaneGameMode::ToggleAssist(){
    auto& s=Session->Settings;s.DriveAssist=!s.DriveAssist;Car->bAutopilot=s.DriveAssist!=0;
    Notice(Car->bAutopilot?TEXT("DRIVING ASSIST ON"):TEXT("DRIVING ASSIST OFF"),3.5f);
}
void AOctaneGameMode::ToggleMirrors(){
    auto& s=Session->Settings;s.Mirrors=!s.Mirrors;if(Mirrors)Mirrors->Enable(s.Mirrors!=0);
    Notice(s.Mirrors?TEXT("MIRRORS ON"):TEXT("MIRRORS OFF"),3.5f);
    if(View.Screen==EOctaneScreen::Paused)FillItems();
    s.Save();
}
void AOctaneGameMode::Finish(){Car->bAutopilot=true;Rank();Show(EOctaneScreen::Results);}
/** One visible car for every rival in the race. Spare ones are hidden and reused later. */
void AOctaneGameMode::SpawnRivals(){
    const TArray<int32>& Cars=Car->Field.Cars;
    for(int32 i=1;i<FMath::Max(Cars.Num(),Rivals.Num()+1);++i){
        if(!Rivals.IsValidIndex(i-1))Rivals.Add(GetWorld()->SpawnActor<AOctaneRival>());
        AOctaneRival* Rival=Rivals[i-1];const bool bRacing=i<Cars.Num()&&Rival&&Rival->Setup(*Car,i,Cars[i]);if(Rival)Rival->SetActorHiddenInGame(!bRacing);
    }
}
/** Pictures and short messages for what the race model reports. */
void AOctaneGameMode::ShowEvents(){
    using T=Race::Event::Type;auto& Sim=Car->Field.Sim;ItemView->Show(Sim.Events);
    for(const Race::Event& e:Sim.Events){
        const auto PowerOf=[&](int32 i){return Race::PowerOf(Sim.Racers[i].Model).Type;};
        if(e.What==T::PowerHit){if(!e.A)Notice(PowerOf(e.B)==Race::PowerType::Ice?TEXT("FROZEN"):PowerOf(e.B)==Race::PowerType::Bolt?TEXT("POWER CUT"):TEXT("MISSILE HIT"));else if(!e.B&&PowerOf(0)==Race::PowerType::Missile)Notice(TEXT("DIRECT HIT"));}
        else if(e.What==T::EggHit||e.What==T::JetHit){if(!e.A)Notice(e.What==T::EggHit?TEXT("EGG SLIP"):TEXT("FLAME HIT"));else if(!e.B)Notice(TEXT("DIRECT HIT"));}
        else if(e.What==T::PowerBlocked&&!e.A)Notice(TEXT("BLOCKED"));else if(e.What==T::BoxTaken&&!e.A)Notice(FString(Race::SpecOf(Sim.Racers[0].Item.Held).Name).ToUpper());else if(e.What==T::Rescue)Notice(TEXT("BACK ON TRACK"));
    }
    Sim.Events.clear();
}
/** Places, and the table after the finish. Rivals still on the road have no time yet. */
void AOctaneGameMode::Rank(){
    const auto& Race=Car->Field.Sim;const std::vector<int> Order=Race.Order();View.Racers=int32(Order.size());View.Results.Reset();
    for(int32 i=0;i<View.Racers;++i){
        const Race::Racer& p=Race.Racers[Order[i]];const auto& Info=OctaneCatalog::Cars()[Car->Field.Cars[p.Index]];if(!p.Index)View.Position=i+1;
        if(Race.bFinished)View.Results.Add({p.Index?FString(Race::DriverName(p.Index-1)).ToUpper():FString(TEXT("YOU")),(FString(Info.Name).StartsWith(Info.Maker)?FString():FString(Info.Maker)+TEXT(" "))+Info.Name,p.bFinished?p.Total:0,p.Best,p.Index==0});
    }
}
void AOctaneGameMode::Drive(APlayerController& Player,float DeltaSeconds){
    auto& s=Session->Settings;
    if(Car->bLocked){Countdown+=DeltaSeconds;View.Lights=FMath::Min(StartLamps,int32(Countdown/LightInterval));if(Countdown>StartLamps*LightInterval+LightHold)Go();}
    if(Pressed(Player,{EKeys::Escape,EKeys::P,EKeys::Gamepad_Special_Right})){Show(EOctaneScreen::Paused);return;}
    if(Pressed(Player,{EKeys::C,EKeys::Gamepad_FaceButton_Top}))Car->CycleCamera();
    auto& Race=Car->Field.Sim;const bool bFun=Car->IsFun(),bItems=bFun&&Race.bItems;
    if(!Car->bLocked){
        if(Pressed(Player,{EKeys::Gamepad_FaceButton_Right})||(bFun&&Pressed(Player,{EKeys::F}))){
            if(bItems)Race.UseItem(Car->Field.Player());else Notice(TEXT("ITEMS DISABLED IN THIS RACE"));
        }
        if(Pressed(Player,{EKeys::E,EKeys::Gamepad_FaceButton_Left})){
            if(bItems){if(const char* Why=Race.Special.Use(Car->Field.Player());*Why)Notice(Why);}
            else Notice(TEXT("ITEMS DISABLED IN THIS RACE"));
        }
        if(Pressed(Player,{EKeys::Gamepad_RightShoulder})||(!bFun&&Pressed(Player,{EKeys::F}))){
            if(!bFun&&Car->Sim.Car.bActiveAero)Car->bStraightAeroRequest=!Car->bStraightAeroRequest;
            else Notice(TEXT("ACTIVE AERO NOT AVAILABLE"));
        }
        if(Pressed(Player,{EKeys::R,EKeys::Gamepad_Special_Left}))Car->Recover();
    }
    if(Pressed(Player,{EKeys::B,EKeys::Gamepad_DPad_Left}))ToggleAssist();
    if(Pressed(Player,{EKeys::M,EKeys::Gamepad_DPad_Right}))ToggleMirrors();
    if(Pressed(Player,{EKeys::Gamepad_LeftShoulder})){if(s.Volume>0){LastAudibleVolume=s.Volume;s.Volume=0;}else s.Volume=LastAudibleVolume;Notice(s.Volume?TEXT("SOUND ON"):TEXT("SOUND OFF"));s.Save();}
    if(Pressed(Player,{EKeys::T,EKeys::Gamepad_DPad_Up})){if(bFun)Notice(TEXT("TELEMETRY REQUIRES SIMCADE"));else s.Telemetry=s.Telemetry==1?0:1;}
    if(Pressed(Player,{EKeys::Y,EKeys::Gamepad_DPad_Down})){if(bFun)Notice(TEXT("TELEMETRY REQUIRES SIMCADE"));else s.Telemetry=s.Telemetry==2?0:2;}
    if(Car->Lap.bNewBest&&Car->Lap.SincePassedLine<.5)Session->SetPersonalBest(Car->Lap.Best);
}
