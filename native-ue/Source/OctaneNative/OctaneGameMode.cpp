#include "OctaneGameMode.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "OctaneCar.h"
#include "OctaneEffects.h"
#include "OctaneFilm.h"
#include "OctaneItems.h"
#include "OctaneMirrors.h"
#include "Engine/TextureRenderTarget2D.h"
#include "OctaneQA.h"
#include "OctaneRival.h"
#include "OctaneSession.h"
#include "OctaneVegetation.h"
#include "OctaneWeather.h"
#include "UI/SOctaneOverlay.h"

namespace {
constexpr double LightInterval=1.,LightHold=.7;constexpr float CoverSpeed=4.5f,ResultsHold=1;constexpr int32 StartLamps=5;constexpr float FilmAfterIdle=60;
bool Pressed(APlayerController& p,std::initializer_list<FKey> Keys){for(const FKey& k:Keys)if(p.WasInputKeyJustPressed(k))return true;return false;}
void SetVariable(const TCHAR* Name,float Value){if(auto* v=IConsoleManager::Get().FindConsoleVariable(Name))v->Set(Value,ECVF_SetByGameSetting);}
bool IsOffscreen(){return FParse::Param(FCommandLine::Get(),TEXT("RenderOffScreen"));}
}

AOctaneGameMode::AOctaneGameMode(FVTableHelper& Helper):Super(Helper){}
AOctaneGameMode::AOctaneGameMode(const FObjectInitializer& Initializer):Super(Initializer){PrimaryActorTick.bCanEverTick=true;DefaultPawnClass=AOctaneCar::StaticClass();}
AOctaneGameMode::~AOctaneGameMode()=default;

void AOctaneGameMode::StartPlay(){
    Super::StartPlay();
    Session=Cast<UOctaneSession>(GetGameInstance());Car=Cast<AOctaneCar>(UGameplayStatics::GetPlayerPawn(this,0));
    if(!Session||!Car){UE_LOG(LogTemp,Error,TEXT("The game instance or the car is missing; check DefaultEngine.ini"));return;}
    const int32 Open=OctaneCatalog::FindCourse(UGameplayStatics::GetCurrentLevelName(this)),Wanted=Session->Settings.Course;
    // A launch without a named map opens the default one first; go on to the saved or requested circuit.
    if(!Session->bLaunched){
        Session->bLaunched=true;
        if(Open!=Wanted&&!FCString::Stristr(FCommandLine::Get(),TEXT("/Game/Maps/"))&&OctaneCatalog::HasMap(Wanted)){UGameplayStatics::OpenLevel(this,FName(*OctaneCatalog::MapPath(Wanted)));return;}
    }
    // From here the open map decides the circuit, also when it was started directly.
    if(Open!=INDEX_NONE)Session->Settings.Course=Open;
    const Simcade::Circuit* Track=OctaneCatalog::Circuit(Session->Settings.Course);if(!Track){UE_LOG(LogTemp,Error,TEXT("No circuit data for this map; run Tools/bake_track.py"));return;}
    OctaneVegetation::Spawn(*GetWorld(),OctaneCatalog::Courses()[Session->Settings.Course].Key);
    if(!Car->SetCar(Session->Settings.Car)){Session->Settings.SelectCar(0);Car->SetCar(0);}Car->SetPaint(Session->Settings.Paint());
    Car->SetTrack(Track,Session->Settings.Course);
    Effects=GetWorld()->SpawnActor<AOctaneEffects>();Effects->Follow(Car);ItemView=GetWorld()->SpawnActor<AOctaneItems>();ItemView->Setup(Car,Effects);ItemView->Reset();Mirrors=UOctaneMirrors::Attach(*Car);
    Weather=GetWorld()->SpawnActor<AOctaneWeather>();Weather->Setup(Car,Effects,Session->Settings.Course);
    // The engine opens the window itself. The option follows it, unless the launch asked for something else.
    if(const auto Window=GEngine->GameViewport?GEngine->GameViewport->GetWindow():nullptr;Window&&!Session->Settings.FromLine.Contains(TEXT("screen")))Session->Settings.Screen=ScreenAsked=Window->GetWindowMode()!=EWindowMode::Windowed;
    ApplySettings();
    Overlay=SNew(SOctaneOverlay);if(GEngine->GameViewport)GEngine->GameViewport->AddViewportWidgetContent(Overlay.ToSharedRef(),10);
    View.Car=Car;View.Settings=&Session->Settings;View.Course=Track;View.Cover=1;
    if(auto* Player=UGameplayStatics::GetPlayerController(this,0)){Player->bShowMouseCursor=!IsOffscreen();FInputModeGameAndUI Mode;Mode.SetHideCursorDuringCapture(false);Player->SetInputMode(Mode);}
    Checks=FOctaneQA::Create(*this);
    if(Session->bRaceOnArrival)StartRace();else if(!Session->bWelcomed&&Session->Settings.Demo&&!Checks)PlayFilm();else Show(Session->bWelcomed?EOctaneScreen::Menu:EOctaneScreen::Title);
    Session->bRaceOnArrival=false;FrameCar(true);Publish();
}
void AOctaneGameMode::EndPlay(const EEndPlayReason::Type Reason){
    if(Overlay&&GEngine&&GEngine->GameViewport)GEngine->GameViewport->RemoveViewportWidgetContent(Overlay.ToSharedRef());
    Overlay.Reset();Checks.Reset();Super::EndPlay(Reason);
}
/** Moves between a window and the whole screen. Checks run without a screen, so they skip it. */
void AOctaneGameMode::ApplyScreen(){
    auto* User=GEngine->GetGameUserSettings();const auto Window=GEngine->GameViewport?GEngine->GameViewport->GetWindow():nullptr;if(IsOffscreen()||!User||!Window)return;
    const bool bFull=Session->Settings.Screen!=0,bIsFull=Window->GetWindowMode()!=EWindowMode::Windowed;
    // When the option did not change, the player may have used a key such as F11: the option then follows the window.
    if(Session->Settings.Screen==ScreenAsked){Session->Settings.Screen=ScreenAsked=bIsFull;return;}
    ScreenAsked=Session->Settings.Screen;if(bIsFull==bFull)return;
    User->SetFullscreenMode(bFull?EWindowMode::WindowedFullscreen:EWindowMode::Windowed);User->SetScreenResolution(bFull?User->GetDesktopResolution():FIntPoint(1600,900));User->ApplyResolutionSettings(false);User->SaveSettings();
}
/** Each level draws a set number of lines and the engine scales them up, so a big screen costs little more than a window. */
void AOctaneGameMode::FitResolution(bool bForce){
    static constexpr float Lines[]={600,680,900};FVector2D Size(0);if(GEngine->GameViewport)GEngine->GameViewport->GetViewportSize(Size);
    if(Size.Y<1||(!bForce&&ScreenLines==int32(Size.Y)))return;
    ScreenLines=int32(Size.Y);SetVariable(TEXT("r.ScreenPercentage"),FMath::Clamp(100*Lines[Session->Settings.Quality]/ScreenLines,33.f,100.f));
}
void AOctaneGameMode::ApplySettings(){
    ApplyScreen();
    const auto& s=Session->Settings;const int32 Level=s.Quality+2;
    if(UGameUserSettings* User=GEngine->GetGameUserSettings()){User->SetOverallScalabilityLevel(Level);User->SetVSyncEnabled(false);User->SetFrameRateLimit(IsOffscreen()?GEngine->GetMaxFPS():0);User->ApplyNonResolutionSettings();}
    static constexpr float Pool[]={2048,3072,4096},Pages[]={1024,2048,4096},Sharp[]={0,.35f,.8f};
    // Triangle size in pixels, shadow detail, shadow rays and pixels per light probe: together about a third of the frame on an M4 Pro.
    static constexpr float Edge[]={2.6f,2.4f,1},ShadowBias[]={1,.5f,-.5f},ShadowRays[]={2,4,8},ProbeStep[]={32,32,16};
    SetVariable(TEXT("r.Nanite.MaxPixelsPerEdge"),Edge[s.Quality]);SetVariable(TEXT("r.Lumen.ScreenProbeGather.DownsampleFactor"),ProbeStep[s.Quality]);SetVariable(TEXT("r.Shadow.Virtual.ResolutionLodBiasDirectional"),ShadowBias[s.Quality]);SetVariable(TEXT("r.Shadow.Virtual.SMRT.RayCountDirectional"),ShadowRays[s.Quality]);
    SetVariable(TEXT("r.Streaming.PoolSize"),Pool[s.Quality]);SetVariable(TEXT("r.Shadow.Virtual.MaxPhysicalPages"),Pages[s.Quality]);
    SetVariable(TEXT("r.Tonemapper.Sharpen"),Sharp[s.Sharpness]);SetVariable(TEXT("r.MotionBlurQuality"),s.MotionBlur?4:0);FitResolution(true);
    Car->Sim.Mode=Simcade::AssistMode(FMath::Max(0,s.Mode-1));Car->SetFun(s.Mode==0);Car->bAutopilot=s.DriveAssist!=0;Car->bMph=s.UsesMph();Car->SetCameraSettings(s.MotionSmooth/100.,s.CameraShake/100.);if(Mirrors)Mirrors->Enable(s.Mirrors!=0);if(Weather)Weather->Apply(s);
}
void AOctaneGameMode::Show(EOctaneScreen Next){
    View.bFromPause=View.Screen==EOctaneScreen::Paused;View.Screen=Next;View.ScreenAge=View.SelectionAge=0;View.Selected=0;
    if(Next==EOctaneScreen::Car)View.Selected=Session->Settings.Car;if(Next==EOctaneScreen::Track)View.Selected=Session->Settings.Course;
    const bool bDriving=Next==EOctaneScreen::Race;Car->bRunning=bDriving||Next==EOctaneScreen::Results;
    if(Next==EOctaneScreen::Results)Car->SetCamera(EOctaneCamera::Chase);
    else if(!bDriving&&Next!=EOctaneScreen::Paused&&Car->GetCamera()!=EOctaneCamera::Beauty){Car->Park();SpawnRivals();ItemView->Reset();Effects->ClearMarks();Car->SetCamera(EOctaneCamera::Beauty);}
    View.PersonalBest=Session->PersonalBest();FillItems();FrameCar(false);
}
void AOctaneGameMode::FrameCar(bool bCut){
    // Relative to the car: X forward, Y right, Z up. Scaled by car length, so a kart and a saloon fill the frame alike.
    // Lists stand on the left, so those shots aim beside the car and keep it on the right.
    struct FShot {FVector Eye,Target;float Fov;};FShot s{{610,-420,92},{40,60,58},34};
    switch(View.Screen){
    case EOctaneScreen::Menu:s={{640,-370,78},{74,128,62},41};break;
    case EOctaneScreen::Car:s={{590,-590,135},{-22,-8,28},39};break;
    case EOctaneScreen::Track:s={{-1600,0,1250},{5200,-2100,-300},58};break;
    case EOctaneScreen::Event:s={{-600,-410,120},{100,-122,56},50};break;
    case EOctaneScreen::Options:s={{440,-380,70},{216,-22,52},37};break;
    default:break;
    }
    const double k=Car->GetRig().Size.X/550.,High=Car->GetRig().Size.Z/113.;Car->SetBeautyShot(s.Eye*FVector(k,k,FMath::Lerp(k,High,.5)),s.Target*FVector(k,k,High),s.Fov,bCut);
}
void AOctaneGameMode::FillItems(){
    auto& Items=View.Items;Items.Reset();const auto& s=Session->Settings;const FCarInfo& CarInfo=OctaneCatalog::Cars()[s.Car];
    const auto Options=[&](EOptionPage Page){
        for(const FOctaneOption& o:OctaneOptions())if(o.Page==Page){
            FString Value=o.Values[s.*o.Field];bool bFixed=false;
            if(o.Field==&FOctaneSettings::Mode&&!OctaneCatalog::HasSimcade(s.Car,s.Course)){Value=TEXT("Fun");bFixed=true;}
            Items.Add({o.Label,Value,bFixed?FString(CarInfo.bSimcade?TEXT("This car is too low for a gravel or snow stage, so it uses the Fun driving model here."):TEXT("This car only has the Fun driving model.")):FString(o.Note),bFixed});
        }
    };
    switch(View.Screen){
    case EOctaneScreen::Menu:Items={{TEXT("RACE")},{TEXT("CAR"),CarInfo.Name},{TEXT("CIRCUIT"),OctaneCatalog::Courses()[s.Course].Name},{TEXT("OPTIONS")},{TEXT("QUIT")}};break;
    case EOctaneScreen::Car:for(const FCarInfo& c:OctaneCatalog::Cars())Items.Add({c.Name,c.Class});break;
    case EOctaneScreen::Track:for(int32 i=0;i<OctaneCatalog::Courses().Num();++i){const auto& c=OctaneCatalog::Courses()[i];Items.Add({c.Name,c.Surface,FString(),!OctaneCatalog::HasMap(i)});}break;
    case EOctaneScreen::Event:Options(EOptionPage::Event);Items.Add({TEXT("START"),FString(),TEXT("Enter starts the race from any row.")});break;
    case EOctaneScreen::Options:Options(View.Page);break;
    case EOctaneScreen::Paused:Items={{TEXT("RESUME")},{TEXT("RESTART")},{TEXT("BACK TO MENU")}};break;
    case EOctaneScreen::Results:Items={{TEXT("RACE AGAIN")},{TEXT("BACK TO MENU")}};break;
    default:break;
    }
}
void AOctaneGameMode::Move(int32 Step){if(View.Items.IsEmpty())return;View.Selected=(View.Selected+Step+View.Items.Num())%View.Items.Num();View.SelectionAge=0;}
void AOctaneGameMode::Change(int32 Step){
    auto& s=Session->Settings;
    if(OctaneUI::IsStrip(View.Screen)){
        Move(Step);
        if(View.Screen==EOctaneScreen::Car){if(Car->SetCar(View.Selected)){s.SelectCar(View.Selected);Car->SetCameraSettings(s.MotionSmooth/100.,s.CameraShake/100.);}Car->SetPaint(s.Paint());FrameCar(false);}
        else{View.Course=OctaneCatalog::Circuit(View.Selected);View.bCourseReady=OctaneCatalog::HasMap(View.Selected);}
        return;
    }
    if(View.Screen!=EOctaneScreen::Event&&View.Screen!=EOctaneScreen::Options)return;
    if(!View.Items.IsValidIndex(View.Selected)||View.Items[View.Selected].bFixed)return;
    const EOptionPage Page=View.Screen==EOctaneScreen::Event?EOptionPage::Event:View.Page;int32 Row=0;
    for(const FOctaneOption& o:OctaneOptions())if(o.Page==Page&&Row++==View.Selected){s.*o.Field=(s.*o.Field+Step+o.Values.Num())%o.Values.Num();break;}
    ApplySettings();FillItems();
}
void AOctaneGameMode::ChoosePaint(int32 Index){
    auto& s=Session->Settings;if(View.Screen!=EOctaneScreen::Car||!Car->CanRepaint())return;
    const int32 Count=OctaneCatalog::Paints().Num();s.Paints[s.Car]=(Index+Count)%Count;Car->SetPaint(s.Paint());
}
void AOctaneGameMode::Accept(){
    const int32 i=View.Selected;
    switch(View.Screen){
    case EOctaneScreen::Film:EndFilm();break;
    case EOctaneScreen::Title:Session->bWelcomed=true;Show(EOctaneScreen::Menu);break;
    case EOctaneScreen::Menu:
        if(i==4)Cover([this]{UKismetSystemLibrary::QuitGame(this,UGameplayStatics::GetPlayerController(this,0),EQuitPreference::Quit,false);});
        else{static constexpr EOctaneScreen Next[]={EOctaneScreen::Event,EOctaneScreen::Car,EOctaneScreen::Track,EOctaneScreen::Options};Show(Next[i]);}break;
    case EOctaneScreen::Car:Session->Settings.Save();Show(EOctaneScreen::Menu);break;
    case EOctaneScreen::Track:if(OctaneCatalog::HasMap(i)){if(i==Session->Settings.Course)Show(EOctaneScreen::Menu);else OpenCourse(i,false);}break;
    case EOctaneScreen::Event:Session->Settings.Save();Cover([this]{StartRace();});break;
    case EOctaneScreen::Options:Change(1);break;
    case EOctaneScreen::Paused:if(i==0)Show(EOctaneScreen::Race);else if(i==1)Cover([this]{StartRace();});else Cover([this]{Show(EOctaneScreen::Menu);FrameCar(true);});break;
    case EOctaneScreen::Results:if(i==0)Cover([this]{StartRace();});else Cover([this]{Show(EOctaneScreen::Menu);FrameCar(true);});break;
    default:break;
    }
}
void AOctaneGameMode::Back(){
    if(View.Screen==EOctaneScreen::Paused){Show(EOctaneScreen::Race);return;}
    if(View.Screen==EOctaneScreen::Film){EndFilm();return;}if(View.Screen==EOctaneScreen::Title||View.Screen==EOctaneScreen::Menu||View.Screen==EOctaneScreen::Results)return;
    Session->Settings.Save();View.Course=&Car->GetTrack();Show(EOctaneScreen::Menu);
}
void AOctaneGameMode::OpenCourse(int32 Course,bool bRace){
    Session->Settings.Course=Course;Session->Settings.Save();Session->bWelcomed=true;Session->bRaceOnArrival=bRace;
    Cover([this,Course]{UGameplayStatics::OpenLevel(this,FName(*OctaneCatalog::MapPath(Course)));});
}
void AOctaneGameMode::StartRace(){
    ApplySettings();Car->SetPersonalBest(Session->PersonalBest());Car->StartRace(Session->Settings,Checks?7:FPlatformTime::Cycles());SpawnRivals();ItemView->Reset();Effects->ClearMarks();Car->SetCamera(EOctaneCamera(Session->Settings.View));
    Countdown=0;View.Lights=0;View.SinceGo=1e9f;View.Results.Reset();View.NoticeAge=1e9f;Rank();Show(EOctaneScreen::Race);
}
void AOctaneGameMode::PlayFilm(){
    // Always the same cast: eight cars, no items, nobody at the wheel.
    ApplySettings();FOctaneSettings Cast=Session->Settings;Cast.Mode=Cast.Items=0;Cast.Grid=7;Cast.Laps=OctaneOptions()[1].Values.Num()-1;Car->SetFun(true);Car->StartRace(Cast,7);Car->bAutopilot=true;Car->bLocked=false;
    SpawnRivals();ItemView->Reset();Effects->ClearMarks();Film=MakeUnique<FOctaneFilm>(*Car);View.Screen=EOctaneScreen::Film;View.ScreenAge=0;View.Items.Reset();Film->Update(0,Rivals.IsEmpty()?nullptr:Rivals[0].Get());
}
void AOctaneGameMode::EndFilm(){Film.Reset();View.Cover=1;Car->SetCamera(EOctaneCamera::Chase);ApplySettings();Show(Session->bWelcomed?EOctaneScreen::Menu:EOctaneScreen::Title);FrameCar(true);}
void AOctaneGameMode::Go(){Car->bLocked=false;View.SinceGo=0;View.Lights=StartLamps;}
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
void AOctaneGameMode::Navigate(APlayerController& Player){
    if(Pressed(Player,{EKeys::Up,EKeys::W,EKeys::Gamepad_DPad_Up,EKeys::Gamepad_LeftStick_Up})){if(OctaneUI::IsStrip(View.Screen))ChoosePaint(Session->Settings.Paint()-1);else Move(-1);}
    if(Pressed(Player,{EKeys::Down,EKeys::S,EKeys::Gamepad_DPad_Down,EKeys::Gamepad_LeftStick_Down})){if(OctaneUI::IsStrip(View.Screen))ChoosePaint(Session->Settings.Paint()+1);else Move(1);}
    if(Pressed(Player,{EKeys::Left,EKeys::A,EKeys::Gamepad_DPad_Left,EKeys::Gamepad_LeftStick_Left}))Change(-1);
    if(Pressed(Player,{EKeys::Right,EKeys::D,EKeys::Gamepad_DPad_Right,EKeys::Gamepad_LeftStick_Right}))Change(1);
    if(View.Screen==EOctaneScreen::Options&&Pressed(Player,{EKeys::Tab,EKeys::Gamepad_RightShoulder})){View.Page=View.Page==EOptionPage::Driving?EOptionPage::Graphics:EOptionPage::Driving;View.Selected=0;View.ScreenAge=View.SelectionAge=0;FillItems();}
    bool bAccept=Pressed(Player,{EKeys::Enter,EKeys::SpaceBar,EKeys::Gamepad_FaceButton_Bottom,EKeys::Gamepad_Special_Right});
    FVector2D Mouse;int32 Width=0,Height=0;Player.GetViewportSize(Width,Height);
    if(Height>0&&Player.GetMousePosition(Mouse.X,Mouse.Y)){
        const float k=1080.f/Height;const FVector2f At(Mouse.X*k,Mouse.Y*k);const bool bMoved=!Mouse.Equals(LastMouse,.5),bClick=Player.WasInputKeyJustPressed(EKeys::LeftMouseButton);LastMouse=Mouse;
        if(bClick&&(View.Screen==EOctaneScreen::Title||View.Screen==EOctaneScreen::Film))bAccept=true;
        if(bClick)for(int32 i=0;i<OctaneCatalog::Paints().Num();++i)if(OctaneUI::PaintBounds(i).IsInside(At))ChoosePaint(i);
        for(int32 i=0;(bMoved||bClick)&&i<View.Items.Num();++i)if(OctaneUI::ItemBounds(View,i,Width*k).IsInside(At)){
            const bool bWas=i==View.Selected;if(!bWas&&(bClick||!OctaneUI::IsStrip(View.Screen))){if(OctaneUI::IsStrip(View.Screen))Change(i-View.Selected);else Move(i-View.Selected);}
            if(bClick&&(bWas||!OctaneUI::IsStrip(View.Screen))){if(View.Screen==EOctaneScreen::Event&&i<View.Items.Num()-1)Change(1);else bAccept=true;}break;
        }
    }
    // The handbrake uses the same buttons, so a press just after the finish must not skip the table.
    if(View.Screen==EOctaneScreen::Results&&View.ScreenAge<ResultsHold)bAccept=false;
    if(bAccept)Accept();else if(Pressed(Player,{EKeys::Escape,EKeys::BackSpace,EKeys::RightMouseButton,EKeys::Gamepad_FaceButton_Right}))Back();
}
void AOctaneGameMode::Drive(APlayerController& Player,float DeltaSeconds){
    auto& s=Session->Settings;
    if(Car->bLocked){Countdown+=DeltaSeconds;View.Lights=FMath::Min(StartLamps,int32(Countdown/LightInterval));if(Countdown>StartLamps*LightInterval+LightHold)Go();}
    if(Pressed(Player,{EKeys::Escape,EKeys::P,EKeys::Gamepad_Special_Right})){Show(EOctaneScreen::Paused);return;}
    if(Pressed(Player,{EKeys::C,EKeys::Gamepad_FaceButton_Top}))Car->CycleCamera();
    if(Car->IsFun()){
        // Items take over the buttons that Simcade uses for its wings and for the rescue.
        auto& Race=Car->Field.Sim;const bool bReady=!Car->bLocked&&Race.bItems;
        if(bReady&&Pressed(Player,{EKeys::F,EKeys::Gamepad_FaceButton_Right}))Race.UseItem(Car->Field.Player());
        if(bReady&&Pressed(Player,{EKeys::E,EKeys::Gamepad_FaceButton_Left}))if(const char* Why=Race.Special.Use(Car->Field.Player());*Why)Notice(Why);
        if(Pressed(Player,{EKeys::R,EKeys::Gamepad_Special_Left})&&!Car->bLocked)Car->Recover();
    }else{
        if(Pressed(Player,{EKeys::F,EKeys::Gamepad_RightShoulder}))Car->bStraightAeroRequest=!Car->bStraightAeroRequest;
        if(Pressed(Player,{EKeys::R,EKeys::Gamepad_FaceButton_Left,EKeys::Gamepad_Special_Left})&&!Car->bLocked)Car->Recover();
    }
    if(Pressed(Player,{EKeys::B})){s.DriveAssist=!s.DriveAssist;Car->bAutopilot=s.DriveAssist!=0;}
    if(Pressed(Player,{EKeys::T,EKeys::Gamepad_DPad_Up}))s.Telemetry=s.Telemetry==1?0:1;
    if(Pressed(Player,{EKeys::Y,EKeys::Gamepad_DPad_Down}))s.Telemetry=s.Telemetry==2?0:2;
    if(Car->Lap.bNewBest&&Car->Lap.SincePassedLine<.5)Session->SetPersonalBest(Car->Lap.Best);
}
void AOctaneGameMode::Publish(){if(Overlay)Overlay->View=View;}
void AOctaneGameMode::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if(!Overlay)return;FitResolution(false);
    if(View.Screen==EOctaneScreen::Race||View.Screen==EOctaneScreen::Results||Film){Rank();ShowEvents();}
    View.ScreenAge+=DeltaSeconds;View.NoticeAge+=DeltaSeconds;View.Rear=Mirrors?Mirrors->Strip():nullptr;View.SelectionAge+=DeltaSeconds;if(!Car->bLocked)View.SinceGo+=DeltaSeconds;
    if(Checks)Checks->Tick(DeltaSeconds);
    else if(auto* Player=UGameplayStatics::GetPlayerController(this,0)){
        for(const FKey& k:{EKeys::Gamepad_FaceButton_Bottom,EKeys::Gamepad_DPad_Up,EKeys::Gamepad_DPad_Down,EKeys::Gamepad_RightTrigger,EKeys::Gamepad_Special_Right})if(Player->WasInputKeyJustPressed(k))View.bGamepad=true;
        for(const FKey& k:{EKeys::Enter,EKeys::W,EKeys::Up,EKeys::Down,EKeys::LeftMouseButton})if(Player->WasInputKeyJustPressed(k))View.bGamepad=false;
        if(!AfterCover){if(View.Screen==EOctaneScreen::Race)Drive(*Player,DeltaSeconds);else Navigate(*Player);}
        if((View.Screen==EOctaneScreen::Title||View.Screen==EOctaneScreen::Menu)&&Session->Settings.Demo&&FMath::Min(View.ScreenAge,View.SelectionAge)>FilmAfterIdle)PlayFilm();
    }
    if(View.Screen==EOctaneScreen::Race&&!AfterCover&&Car->Field.Sim.bFinished)Finish();
    if(Film&&!Film->Update(DeltaSeconds,Rivals.IsEmpty()?nullptr:Rivals[0].Get()))EndFilm();
    View.Cover=Film?Film->Cover():FMath::Clamp(View.Cover+(AfterCover?1:-1)*CoverSpeed*DeltaSeconds,0.f,1.f);
    if(AfterCover&&View.Cover>=1){auto Then=MoveTemp(AfterCover);AfterCover=nullptr;Then();}
    Publish();
}
