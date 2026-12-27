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
    auto& s=Session->Settings;const int32 Open=OctaneCatalog::FindCourse(UGameplayStatics::GetCurrentLevelName(this)),Wanted=s.Course;
    ActiveCourse=Open==INDEX_NONE?Wanted:Open;
    Overlay=SNew(SOctaneOverlay);if(GEngine->GameViewport){GEngine->GameViewport->bDisableWorldRendering=false;GEngine->GameViewport->AddViewportWidgetContent(Overlay.ToSharedRef(),10);}
    View.Car=Car;View.Settings=&s;View.Cover=1;SetLoading(TEXT("PREPARING OCTANE GP"),0);
    if(auto* Player=UGameplayStatics::GetPlayerController(this,0)){Player->bShowMouseCursor=!IsOffscreen();FInputModeGameAndUI Mode;Mode.SetHideCursorDuringCapture(false);Player->SetInputMode(Mode);}
    OctaneCatalog::PrepareMetadata();
    // The UI exists before expensive initialization. Avoid preparing the default world if a saved course is wanted.
    const bool First=!Session->bLaunched;Session->bLaunched=true;
    if(First&&ActiveCourse!=Wanted&&!FCString::Stristr(FCommandLine::Get(),TEXT("/Game/Maps/"))&&OctaneCatalog::HasMap(Wanted)){
        bBooting=false;OpenCourse(Wanted,Session->bRaceOnArrival);return;
    }
    s.Course=ActiveCourse;Session->PreparedMapHandle.Reset();
    if(const auto Window=GEngine->GameViewport?GEngine->GameViewport->GetWindow():nullptr;Window&&!s.FromLine.Contains(TEXT("screen")))s.Screen=ScreenAsked=Window->GetWindowMode()!=EWindowMode::Windowed;
    bBootFullRig=true;LoadingSince=FPlatformTime::Seconds();
    UE_LOG(LogTemp,Display,TEXT("OCTANE_BOOT_BEGIN course=%d car=%d"),ActiveCourse,s.Car);
}
void AOctaneGameMode::SetLoading(const FString& Label,float Progress){
    if(!View.bLoading){LoadingSince=FPlatformTime::Seconds();View.LoadingProgress=0;}
    View.bLoading=true;View.LoadingLabel=Label;View.LoadingProgress=FMath::Clamp(Progress,0.f,1.f);
}
void AOctaneGameMode::StopLoading(){View.bLoading=false;View.LoadingProgress=0;View.LoadingLabel.Reset();}
void AOctaneGameMode::FailLoading(const FString& Message){
    UE_LOG(LogTemp,Error,TEXT("OCTANE_LOAD_FAILED %s"),*Message);
    if(bBooting||Car->GetCarIndex()==INDEX_NONE){bBooting=false;bBootFailed=true;SetLoading(TEXT("ERROR: ")+Message,0);if(IsOffscreen())FPlatformMisc::RequestExitWithStatus(false,3);return;}
    Session->PreviewScreenOnArrival=INDEX_NONE;
    bRacePreparing=bRaceRenderWarming=bTraveling=false;RacingRoster.Reset();StopLoading();View.Cover=1;Show(EOctaneScreen::Menu);Notice(Message);
}
void AOctaneGameMode::TickBoot(){
    auto& s=Session->Settings;
    if(FPlatformTime::Seconds()-LoadingSince>240.){FailLoading(TEXT("World preparation timed out"));return;}
    const auto* Track=OctaneCatalog::ReadyCircuit(ActiveCourse);
    if(!Track&&!OctaneCatalog::IsCircuitPending(ActiveCourse))Track=OctaneCatalog::ReadyCircuit(ActiveCourse);
    if(!Track&&!OctaneCatalog::IsCircuitPending(ActiveCourse)){FailLoading(TEXT("Circuit data is unavailable"));return;}
    if(Track&&!Vegetation&&!bVegetationReady)Vegetation=MakeUnique<OctaneVegetation::FPreparation>(*GetWorld(),OctaneCatalog::Courses()[ActiveCourse].Key);
    if(Vegetation){const auto Plant=Vegetation->Tick(1.5f);if(Plant==OctaneVegetation::EState::Failed){FailLoading(TEXT("Scenery preparation failed"));return;}if(Plant==OctaneVegetation::EState::Ready){bVegetationReady=true;Vegetation.Reset();}}
    auto* Audio=GetWorld()->GetSubsystem<UOctaneAudioWorld>();const bool SoundReady=!Audio||Audio->IsReady()||Audio->HasFailed();const float SoundProgress=SoundReady?1.f:Audio->GetLoadProgress();
    const auto Common=Car->PrepareCommonMaterials();if(Common==EOctaneVehicleLoad::Failed){FailLoading(TEXT("Cockpit materials unavailable"));return;}
    const auto Vehicle=Car->PrepareCarAssets(s.Car,bBootFullRig);if(Vehicle==EOctaneVehicleLoad::Failed){FailLoading(TEXT("Vehicle resources unavailable"));return;}
    const auto Fx=OctaneFx::PrepareAssets();if(Fx==EOctaneFxLoad::Failed){FailLoading(TEXT("Effects resources unavailable"));return;}
    const float Plants=bVegetationReady?1.f:Vegetation?Vegetation->GetProgress():0.f;
    SetLoading(TEXT("LOADING CIRCUIT AND GARAGE"),.30f*Plants+.16f*SoundProgress+.16f*(Vehicle==EOctaneVehicleLoad::Ready)+.10f*(Fx==EOctaneFxLoad::Ready)+.20f*(float(BootStep)/8.f));
    if(!Track||Common!=EOctaneVehicleLoad::Ready||Vehicle!=EOctaneVehicleLoad::Ready||Fx!=EOctaneFxLoad::Ready)return;
    switch(BootStep){
    case 0:
        if(!Car->SetCarPrepared(s.Car,bBootFullRig)){FailLoading(TEXT("Could not mount vehicle"));return;}
        Car->SetPaint(s.Paint());Car->SetTrack(Track,ActiveCourse);View.Course=Track;break;
    case 1:
        Effects=GetWorld()->SpawnActorDeferred<AOctaneEffects>(AOctaneEffects::StaticClass(),FTransform::Identity);
        if(!Effects){FailLoading(TEXT("Effects actor unavailable"));return;}Effects->bIncrementalSetup=true;UGameplayStatics::FinishSpawningActor(Effects,FTransform::Identity);Effects->Follow(Car);break;
    case 2:if(!Effects->PreparePools())return;break;
    case 3:
        ItemView=GetWorld()->SpawnActor<AOctaneItems>();if(!ItemView){FailLoading(TEXT("Item actor unavailable"));return;}ItemView->Setup(Car,Effects,true);break;
    case 4:if(!ItemView->PrepareGrid(1))return;ItemView->Reset();break;
    case 5:Mirrors=UOctaneMirrors::Attach(*Car);break;
    case 6:Weather=GetWorld()->SpawnActor<AOctaneWeather>();if(!Weather){FailLoading(TEXT("Weather actor unavailable"));return;}Weather->Setup(Car,Effects,ActiveCourse);break;
    case 7:if(!Weather->Prepare(s))return;ApplySettings();break;
    default:
        if(!bVegetationReady||!SoundReady)return;
        // Legacy automated race/film checks expect prepared actors on the first synchronous test action.
        FString CheckMode;const bool bCheck=IsOffscreen()&&FParse::Value(FCommandLine::Get(),TEXT("OctaneCheck="),CheckMode);
        if(bCheck&&!FParse::Param(FCommandLine::Get(),TEXT("OctaneAsyncRace"))&&(CheckMode==TEXT("drive")||CheckMode==TEXT("race")||CheckMode==TEXT("film")||CheckMode==TEXT("items")||CheckMode==TEXT("tour")||CheckMode==TEXT("pause-graphics"))){
            const int32 Count=FMath::Max(s.GridSize(),CheckMode==TEXT("film")?8:1);float Progress=0;bool Failed=false;
            if(!PrepareRoster(FOctaneRace::PlannedCars(s.Car,Count),Progress,Failed)){if(Failed)FailLoading(TEXT("QA race resources unavailable"));return;}
        }
        FinishBoot();return;
    }
    ++BootStep;
}
void AOctaneGameMode::FinishBoot(){
    bBooting=false;StopLoading();Checks=FOctaneQA::Create(*this);
    UE_LOG(LogTemp,Display,TEXT("OCTANE_BOOT_READY %.2f seconds"),FPlatformTime::Seconds()-LoadingSince);
    if(Session->bRaceOnArrival){Session->bRaceOnArrival=false;StartRace();}
    else if(Session->PreviewScreenOnArrival!=INDEX_NONE){const auto Screen=EOctaneScreen(Session->PreviewScreenOnArrival);Session->PreviewScreenOnArrival=INDEX_NONE;bSetupFlow=true;SetupCourse=ActiveCourse;Show(Screen);}
    else if(Session->bEventOnArrival){Session->bEventOnArrival=false;bSetupFlow=true;Show(EOctaneScreen::Event);}
    else if(!Session->bWelcomed&&Session->Settings.Demo&&!Checks)PlayFilm();
    else Show(Session->bWelcomed?EOctaneScreen::Menu:EOctaneScreen::Title);
    FrameCar(true);Publish();
}
void AOctaneGameMode::EndPlay(const EEndPlayReason::Type Reason){
    if(Overlay&&GEngine&&GEngine->GameViewport){GEngine->GameViewport->bDisableWorldRendering=false;GEngine->GameViewport->RemoveViewportWidgetContent(Overlay.ToSharedRef());}
    Vegetation.Reset();MapHandle.Reset();Overlay.Reset();Checks.Reset();Super::EndPlay(Reason);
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
    const auto& s=Session->Settings;static constexpr float Percent[]={0,60,75,90,100,125};
    if(Size.Y<1||(!bForce&&ScreenLines==int32(Size.Y)&&LastRenderScale==s.RenderScale))return;
    ScreenLines=int32(Size.Y);LastRenderScale=s.RenderScale;
    const float Scale=s.RenderScale?Percent[s.RenderScale]:FMath::Clamp(100*Lines[s.Quality]/ScreenLines,33.f,100.f);
    SetVariable(TEXT("r.ScreenPercentage"),Scale);
}
void AOctaneGameMode::ApplyGraphicsSettings(){
    ApplyScreen();const auto& s=Session->Settings;const int32 Preset=s.Quality+2;
    const auto Level=[Preset](int32 Choice){return Choice?FMath::Clamp(Choice-1,0,4):Preset;};
    const TArray<int32> Levels{Level(s.Geometry),Level(s.ViewDistance),Level(s.Textures),Level(s.Shadows),Level(s.GlobalIllumination),Level(s.Reflections),Level(s.AntiAliasing),Level(s.Foliage),Level(s.Effects),Level(s.PostProcessing),Level(s.Shading)};
    const bool bQuality=LastQuality!=s.Quality||LastGraphicsLevels!=Levels;
    const bool bDisplay=LastVSync!=s.VSync||LastFrameLimit!=s.FrameLimit;
    const bool bReapply=bQuality||bDisplay;
    if(bReapply){
        if(auto* User=GEngine->GetGameUserSettings()){
            if(bQuality){
                User->SetOverallScalabilityLevel(Preset);
                User->SetViewDistanceQuality(Levels[1]);User->SetTextureQuality(Levels[2]);User->SetShadowQuality(Levels[3]);
                User->SetGlobalIlluminationQuality(Levels[4]);User->SetReflectionQuality(Levels[5]);User->SetAntiAliasingQuality(Levels[6]);
                User->SetFoliageQuality(Levels[7]);User->SetVisualEffectQuality(Levels[8]);User->SetPostProcessingQuality(Levels[9]);User->SetShadingQuality(Levels[10]);
            }
            static constexpr float Limits[]={0,60,90,100,120};
            User->SetVSyncEnabled(!IsOffscreen()&&s.VSync!=0);
            User->SetFrameRateLimit(IsOffscreen()?GEngine->GetMaxFPS():Limits[s.FrameLimit]);User->ApplyNonResolutionSettings();
        }
        static constexpr float Pool[]={768,1024,2048,3072,4096},Pages[]={512,768,1024,2048,4096};
        static constexpr float Edge[]={5.5f,3.8f,2.6f,2.4f,1},ShadowBias[]={2.5f,1.8f,1,.5f,-.5f},ShadowRays[]={1,1,2,4,8},ProbeStep[]={64,48,32,32,16};
        SetVariable(TEXT("r.Nanite.MaxPixelsPerEdge"),Edge[Levels[0]]);
        SetVariable(TEXT("r.Streaming.PoolSize"),Pool[Levels[2]]);
        SetVariable(TEXT("r.Shadow.Virtual.ResolutionLodBiasDirectional"),ShadowBias[Levels[3]]);
        SetVariable(TEXT("r.Shadow.Virtual.SMRT.RayCountDirectional"),ShadowRays[Levels[3]]);
        SetVariable(TEXT("r.Shadow.Virtual.MaxPhysicalPages"),Pages[Levels[3]]);
        SetVariable(TEXT("r.Lumen.ScreenProbeGather.DownsampleFactor"),ProbeStep[Levels[4]]);
        OctaneVegetation::ApplyQuality(*GetWorld(),Levels[7]);
        LastQuality=s.Quality;LastGraphicsLevels=Levels;LastVSync=s.VSync;LastFrameLimit=s.FrameLimit;
    }
    FitResolution(bReapply);
    static constexpr float Sharp[]={0,.35f,.8f};
    if(bReapply||LastSharpness!=s.Sharpness){LastSharpness=s.Sharpness;SetVariable(TEXT("r.Tonemapper.Sharpen"),Sharp[s.Sharpness]);}
    if(bReapply||LastBlur!=s.MotionBlur){LastBlur=s.MotionBlur;SetVariable(TEXT("r.MotionBlurQuality"),s.MotionBlur?4:0);}
}
void AOctaneGameMode::ApplySettings(){
    ApplyGraphicsSettings();const auto& s=Session->Settings;
    Car->Sim.Mode=Simcade::AssistMode(FMath::Max(0,s.Mode-1));Car->SetFun(s.Mode==0);Car->bAutopilot=s.DriveAssist!=0;Car->bMph=s.UsesMph();Car->SetCameraSettings(s.MotionSmooth/100.,s.CameraShake/100.);if(Mirrors)Mirrors->Enable(s.Mirrors!=0);if(Weather){bWeatherPending=!Weather->Prepare(s);if(!bWeatherPending)Weather->Apply(s);}
}
void AOctaneGameMode::Show(EOctaneScreen Next){
    View.bSetupFlow=bSetupFlow;View.bFromPause=View.Screen==EOctaneScreen::Paused;View.Screen=Next;
    if(GEngine&&GEngine->GameViewport)GEngine->GameViewport->bDisableWorldRendering=Next==EOctaneScreen::Track;
    View.ScreenAge=View.SelectionAge=0;View.Selected=0;
    if(Next!=EOctaneScreen::Track&&Next!=EOctaneScreen::Setup&&Next!=EOctaneScreen::Event&&!bTraveling&&MapHandle){MapHandle->CancelHandle();MapHandle.Reset();MapRequested=INDEX_NONE;}
    if(Next==EOctaneScreen::Car){View.Selected=Session->Settings.Car;PendingGarageCar=INDEX_NONE;View.bPreviewLoading=false;}
    if(Next==EOctaneScreen::Track){View.Selected=Session->Settings.Course;View.Course=OctaneCatalog::ReadyCircuit(View.Selected);View.bCourseReady=OctaneCatalog::HasMap(View.Selected);}
    else if(Next==EOctaneScreen::Setup){if(!OctaneCatalog::Courses().IsValidIndex(SetupCourse))SetupCourse=Session->Settings.Course;View.Selected=Session->Settings.Car;View.CourseSelection=SetupCourse;View.Course=OctaneCatalog::ReadyCircuit(SetupCourse);View.bCourseReady=OctaneCatalog::HasMap(SetupCourse);}
    else if(Car->GetCarIndex()!=INDEX_NONE)View.Course=&Car->GetTrack();
    const bool bDriving=Next==EOctaneScreen::Race;Car->bRunning=bDriving||Next==EOctaneScreen::Results;
    if(Next==EOctaneScreen::Results)Car->SetCamera(EOctaneCamera::Chase);
    else if(!bDriving&&Next!=EOctaneScreen::Paused&&Next!=EOctaneScreen::PauseGraphics&&Car->GetCamera()!=EOctaneCamera::Beauty){Car->Park();SpawnRivals();ItemView->Reset();Effects->ClearMarks();Car->SetCamera(EOctaneCamera::Beauty);}
    View.PersonalBest=Session->PersonalBest();FillItems();FrameCar(false);
    if(Next==EOctaneScreen::Car&&!bGaragePrimed){bGaragePriming=true;bPrimeLeaving=bPrimeRestored=false;PrimeIndex=PrimeFrames=0;SetLoading(TEXT("PREPARING GARAGE"),0);}
    else if(Next==EOctaneScreen::Car&&Car->GetCarIndex()!=Session->Settings.Car)RequestGarageCar(Session->Settings.Car);
}
void AOctaneGameMode::FrameCar(bool bCut){
    // Relative to the car: X forward, Y right, Z up. Scaled by car length, so a kart and a saloon fill the frame alike.
    // Lists stand on the left, so those shots aim beside the car and keep it on the right.
    struct FShot {FVector Eye,Target;float Fov;};FShot s{{610,-420,92},{40,60,58},34};
    switch(View.Screen){
    case EOctaneScreen::Setup:s={{610,470,110},{0,0,45},39};break;
    case EOctaneScreen::Menu:s={{640,-370,78},{74,128,62},41};break;
    case EOctaneScreen::Car:s={{590,-590,100},{-22,-8,28},39};break;
    case EOctaneScreen::Track:s={{-1600,0,1250},{5200,-2100,-300},58};break;
    case EOctaneScreen::Event:s={{-600,-410,120},{100,-122,56},50};break;
    case EOctaneScreen::Options:s={{440,-380,70},{216,-22,52},37};break;
    default:break;
    }
    const double k=Car->GetRig().Size.X/550.,High=Car->GetRig().Size.Z/113.;Car->SetBeautyShot(s.Eye*FVector(k,k,FMath::Lerp(k,High,.5)),s.Target*FVector(k,k,High),s.Fov,bCut);
    Car->SetMenuBeautyFrame(View.Screen==EOctaneScreen::Setup?1:View.Screen==EOctaneScreen::Car?2:View.Screen==EOctaneScreen::Event?3:0);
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
    case EOctaneScreen::Setup:for(const FCarInfo& c:OctaneCatalog::Cars())Items.Add({c.Name,c.Class});for(int32 j=0;j<OctaneCatalog::Courses().Num();++j){const auto& c=OctaneCatalog::Courses()[j];Items.Add({c.Name,c.Surface,FString(),!OctaneCatalog::HasMap(j)});}Items.Add({TEXT("CONFIGURE RACE")});break;
    case EOctaneScreen::Event:Options(EOptionPage::Event);Items.Add({TEXT("START"),FString(),TEXT("Enter starts the race from any row.")});break;
    case EOctaneScreen::Options:Options(View.Page);break;
    case EOctaneScreen::Paused:Items={{TEXT("RESUME")},{TEXT("RESTART")},{TEXT("MIRRORS"),s.Mirrors?TEXT("On"):TEXT("Off")},{TEXT("GRAPHICS"),OctaneOptions().FindByPredicate([](const FOctaneOption& o){return o.Field==&FOctaneSettings::Quality;})->Values[s.Quality]},{TEXT("BACK TO MENU")}};break;
    case EOctaneScreen::PauseGraphics:
        for(const FOctaneOption& o:OctaneOptions())if(o.Page==EOptionPage::Graphics&&o.Field!=&FOctaneSettings::Demo)Items.Add({o.Label,o.Values[s.*o.Field],o.Note});
        Items.Add({TEXT("BACK TO PAUSE"),FString(),TEXT("Changes take effect immediately. Resume to continue from the same point.")});break;
    case EOctaneScreen::Results:Items={{TEXT("RACE AGAIN")},{TEXT("BACK TO MENU")}};break;
    default:break;
    }
}
void AOctaneGameMode::OpenSetup(int32 Focus){
    bSetupFlow=true;bReturnToSetup=false;SetupCourse=Session->Settings.Course;Show(EOctaneScreen::Setup);
    if(Focus==1)View.Selected=OctaneCatalog::Cars().Num()+SetupCourse;
}
void AOctaneGameMode::SelectSetupItem(int32 Index){
    const int32 Cars=OctaneCatalog::Cars().Num(),Courses=OctaneCatalog::Courses().Num();
    if(Index<0||Index>Cars+Courses)return;
    View.Selected=Index;View.SelectionAge=0;
    if(Index<Cars){RequestGarageCar(Index);return;}
    if(Index<Cars+Courses){SetupCourse=Index-Cars;View.CourseSelection=SetupCourse;View.Course=OctaneCatalog::ReadyCircuit(SetupCourse);View.bCourseReady=OctaneCatalog::HasMap(SetupCourse);}
}
void AOctaneGameMode::MoveSetup(int32 Direction){
    const int32 Cars=OctaneCatalog::Cars().Num(),Courses=OctaneCatalog::Courses().Num();
    const int32 Row=View.Selected<Cars?0:View.Selected<Cars+Courses?1:2;
    switch((Row+Direction+3)%3){case 0:SelectSetupItem(Session->Settings.Car);break;case 1:SelectSetupItem(Cars+SetupCourse);break;default:SelectSetupItem(Cars+Courses);break;}
}
void AOctaneGameMode::Move(int32 Step){if(View.Items.IsEmpty())return;View.Selected=(View.Selected+Step+View.Items.Num())%View.Items.Num();View.SelectionAge=0;}
void AOctaneGameMode::Change(int32 Step){
    auto& s=Session->Settings;
    if(View.Screen==EOctaneScreen::Setup){const int32 Cars=OctaneCatalog::Cars().Num(),Courses=OctaneCatalog::Courses().Num();if(View.Selected<Cars)SelectSetupItem((s.Car+Step+Cars)%Cars);else if(View.Selected<Cars+Courses)SelectSetupItem(Cars+(SetupCourse+Step+Courses)%Courses);return;}
    if(OctaneUI::IsStrip(View.Screen)){
        Move(Step);
        if(View.Screen==EOctaneScreen::Car)RequestGarageCar(View.Selected);
        else RequestTrackPreview(View.Selected);
        return;
    }
    if(View.Screen==EOctaneScreen::Paused&&View.Selected==2){ToggleMirrors();return;}
    if(View.Screen==EOctaneScreen::PauseGraphics){
        int32 Row=0;for(const FOctaneOption& o:OctaneOptions())if(o.Page==EOptionPage::Graphics&&o.Field!=&FOctaneSettings::Demo&&Row++==View.Selected){
            s.*o.Field=(s.*o.Field+Step+o.Values.Num())%o.Values.Num();ApplyGraphicsSettings();s.Save();FillItems();return;
        }
        return;
    }
    if(View.Screen!=EOctaneScreen::Event&&View.Screen!=EOctaneScreen::Options)return;
    if(!View.Items.IsValidIndex(View.Selected)||View.Items[View.Selected].bFixed)return;
    const EOptionPage Page=View.Screen==EOctaneScreen::Event?EOptionPage::Event:View.Page;int32 Row=0;
    for(const FOctaneOption& o:OctaneOptions())if(o.Page==Page&&Row++==View.Selected){s.*o.Field=(s.*o.Field+Step+o.Values.Num())%o.Values.Num();break;}
    ApplySettings();FillItems();
}
void AOctaneGameMode::ChoosePaint(int32 Index){
    auto& s=Session->Settings;if(View.Screen!=EOctaneScreen::Car||View.bPreviewLoading||!Car->CanRepaint())return;
    const int32 Count=OctaneCatalog::Paints().Num();s.Paints[s.Car]=(Index+Count)%Count;Car->SetPaint(s.Paint());
}
void AOctaneGameMode::Accept(){
    const int32 i=View.Selected;
    switch(View.Screen){
    case EOctaneScreen::Film:EndFilm();break;
    case EOctaneScreen::Title:Session->bWelcomed=true;Show(EOctaneScreen::Menu);break;
    case EOctaneScreen::Menu:
        if(i==4)Cover([this]{UKismetSystemLibrary::QuitGame(this,UGameplayStatics::GetPlayerController(this,0),EQuitPreference::Quit,false);});
        else if(i==3){bSetupFlow=false;Show(EOctaneScreen::Options);}else OpenSetup(i==2?1:0);break;
    case EOctaneScreen::Car:if(HasPendingGarageCar())bConfirmGarage=true;else FinishGarageChoice();break;
    case EOctaneScreen::Track:ChooseTrack();break;
    case EOctaneScreen::Setup:if(!HasPendingGarageCar())ChooseTrack();break;
    case EOctaneScreen::Event:Session->Settings.Save();StartRace();break;
    case EOctaneScreen::Options:Change(1);break;
    case EOctaneScreen::PauseGraphics:if(i==View.Items.Num()-1)Show(EOctaneScreen::Paused);else Change(1);break;
    case EOctaneScreen::Paused:if(i==0)Show(EOctaneScreen::Race);else if(i==1)StartRace();else if(i==2)ToggleMirrors();else if(i==3)Show(EOctaneScreen::PauseGraphics);else Cover([this]{Show(EOctaneScreen::Menu);FrameCar(true);});break;
    case EOctaneScreen::Results:if(i==0)StartRace();else Cover([this]{Show(EOctaneScreen::Menu);FrameCar(true);});break;
    default:break;
    }
}
void AOctaneGameMode::RequestGarageCar(int32 Index){
    if(!OctaneCatalog::Cars().IsValidIndex(Index))return;
    View.Selected=Index;View.SelectionAge=0;bConfirmGarage=false;
    PendingGarageCar=Index==Car->GetCarIndex()?INDEX_NONE:Index;View.bPreviewLoading=PendingGarageCar!=INDEX_NONE;
    const int32 Count=OctaneCatalog::Cars().Num();if(!bGaragePrimed&&!bGaragePriming)Car->RetainCarAssets({Index,Car->GetCarIndex(),(Index+Count-1)%Count,(Index+1)%Count});
}
void AOctaneGameMode::RequestTrackPreview(int32 Index){
    if(!OctaneCatalog::Courses().IsValidIndex(Index))return;
    View.Selected=Index;View.SelectionAge=0;View.Course=OctaneCatalog::ReadyCircuit(Index);View.bCourseReady=OctaneCatalog::HasMap(Index);
}
void AOctaneGameMode::RequestCourseForQA(int32 Course){OpenSetup(1);SelectSetupItem(OctaneCatalog::Cars().Num()+Course);ChooseTrack();}
void AOctaneGameMode::TickGaragePrime(){
    const int32 Count=OctaneCatalog::Cars().Num();
    // One exterior group at a time. Present each rig under the loading cover so the first actual
    // Metal draw also takes place before interaction. Cockpits stay lazy and the race drops unused exteriors.
    if(!bPrimeLeaving&&FPlatformTime::Seconds()-LoadingSince>180){bPrimeLeaving=true;PrimeIndex=Count;}
    if(auto* Player=UGameplayStatics::GetPlayerController(this,0);Player&&Pressed(*Player,{EKeys::Escape,EKeys::Gamepad_FaceButton_Right})){bPrimeLeaving=true;PrimeIndex=Count;PrimeFrames=0;bPrimeRestored=false;}
    if(PrimeIndex<Count){
        SetLoading(TEXT("PREPARING GARAGE"),float(PrimeIndex)/Count*.95f);
        if(PrimeFrames>0){if(--PrimeFrames==0)++PrimeIndex;return;}
        const auto Status=Car->PrepareCarAssets(PrimeIndex,false);
        if(Status==EOctaneVehicleLoad::Loading)return;
        if(Status==EOctaneVehicleLoad::Failed||!Car->SetCarPrepared(PrimeIndex,false)){++PrimeIndex;return;}
        Car->SetCamera(EOctaneCamera::Beauty);FrameCar(true);PrimeFrames=4;return;
    }
    const int32 Selected=Session->Settings.Car;
    SetLoading(TEXT("PREPARING GARAGE"),.98f);
    if(!bPrimeRestored){
        const auto Status=Car->PrepareCarAssets(Selected,false);
        if(Status==EOctaneVehicleLoad::Loading)return;
        if(Status==EOctaneVehicleLoad::Failed||!Car->SetCarPrepared(Selected,false)){bGaragePriming=false;FailLoading(TEXT("Garage vehicle unavailable"));return;}
        Car->SetPaint(Session->Settings.Paint());Car->SetCamera(EOctaneCamera::Beauty);FrameCar(true);
        bPrimeRestored=true;PrimeFrames=4;return;
    }
    if(PrimeFrames>0){--PrimeFrames;return;}
    bGaragePriming=false;bGaragePrimed=!bPrimeLeaving;View.Selected=Selected;View.Cover=1;StopLoading();
    UE_LOG(LogTemp,Display,TEXT("OCTANE_GARAGE_PRIMED %.2fs complete=%d"),FPlatformTime::Seconds()-LoadingSince,bGaragePrimed);
    if(bPrimeLeaving){if(bReturnToSetup){bReturnToSetup=false;Show(EOctaneScreen::Setup);}else Show(EOctaneScreen::Menu);return;}
}
void AOctaneGameMode::TickGarage(){
    if(View.Screen!=EOctaneScreen::Car&&View.Screen!=EOctaneScreen::Setup)return;
    const int32 Index=PendingGarageCar!=INDEX_NONE?PendingGarageCar:Session->Settings.Car,Count=OctaneCatalog::Cars().Num();
    if(HasPendingGarageCar()){
        const auto Status=Car->PrepareCarAssets(PendingGarageCar,false);
        if(Status==EOctaneVehicleLoad::Failed){Notice(TEXT("VEHICLE UNAVAILABLE"));PendingGarageCar=INDEX_NONE;bConfirmGarage=false;View.bPreviewLoading=false;View.Selected=Car->GetCarIndex();return;}
        if(Status!=EOctaneVehicleLoad::Ready)return;
        if(!Car->SetCarPrepared(PendingGarageCar,false)){Notice(TEXT("VEHICLE UNAVAILABLE"));PendingGarageCar=INDEX_NONE;bConfirmGarage=false;View.bPreviewLoading=false;View.Selected=Car->GetCarIndex();return;}
        auto& s=Session->Settings;s.SelectCar(PendingGarageCar);Car->SetCameraSettings(s.MotionSmooth/100.,s.CameraShake/100.);Car->SetPaint(s.Paint());FrameCar(false);View.CarReveal=1;
        UE_LOG(LogTemp,Display,TEXT("OCTANE_GARAGE_READY car=%d age=%.3f"),PendingGarageCar,View.SelectionAge);
        PendingGarageCar=INDEX_NONE;View.bPreviewLoading=false;
        if(bConfirmGarage){bConfirmGarage=false;FinishGarageChoice();return;}
    }
    // Keep only nearby cars in the garage cache, and stagger their GPU work behind the visible car.
    if(View.SelectionAge>=.12f){const int32 Previous=(Index+Count-1)%Count,Next=(Index+1)%Count;if(!bGaragePrimed)Car->RetainCarAssets({Index,Previous,Next});
        if(Car->PrepareCarAssets(Next,false)!=EOctaneVehicleLoad::Loading)Car->PrepareCarAssets(Previous,false);
    }
}
void AOctaneGameMode::FinishGarageChoice(){Session->Settings.Save();View.bPreviewLoading=false;PendingGarageCar=INDEX_NONE;if(bReturnToSetup){bReturnToSetup=false;Show(EOctaneScreen::Setup);return;}Show(bSetupFlow?EOctaneScreen::Setup:EOctaneScreen::Menu);}
void AOctaneGameMode::ChooseTrack(){
    const int32 Course=View.Screen==EOctaneScreen::Setup?SetupCourse:View.Selected;if(!OctaneCatalog::HasMap(Course)){Notice(TEXT("CIRCUIT UNAVAILABLE"));return;}
    Session->Settings.Course=Course;Session->Settings.Save();
    if(Course!=ActiveCourse){Session->bEventOnArrival=bSetupFlow;OpenCourse(Course,false);}
    else Show(bSetupFlow?EOctaneScreen::Event:EOctaneScreen::Menu);
}
void AOctaneGameMode::Back(){
    if(View.Screen==EOctaneScreen::PauseGraphics){Session->Settings.Save();Show(EOctaneScreen::Paused);return;}
    if(View.Screen==EOctaneScreen::Paused){Show(EOctaneScreen::Race);return;}
    if(View.Screen==EOctaneScreen::Film){EndFilm();return;}if(View.Screen==EOctaneScreen::Title||View.Screen==EOctaneScreen::Menu||View.Screen==EOctaneScreen::Results)return;
    PendingGarageCar=INDEX_NONE;bConfirmGarage=false;View.bPreviewLoading=false;
    if(bReturnToSetup&&View.Screen==EOctaneScreen::Car){bReturnToSetup=false;Show(EOctaneScreen::Setup);return;}
    if(bSetupFlow){if(View.Screen==EOctaneScreen::Event){SetupCourse=Session->Settings.Course;Show(EOctaneScreen::Setup);return;}if(View.Screen==EOctaneScreen::Track){Show(EOctaneScreen::Setup);return;}bSetupFlow=false;}
    Session->Settings.Save();View.Course=&Car->GetTrack();Show(EOctaneScreen::Menu);
}
void AOctaneGameMode::BeginMapPreload(int32 Course){
    if(Course==ActiveCourse||!OctaneCatalog::HasMap(Course)){if(MapHandle){MapHandle->CancelHandle();MapHandle.Reset();}MapRequested=INDEX_NONE;return;}
    if(Course==MapRequested&&MapHandle&&!MapHandle->WasCanceled())return;
    if(MapHandle){MapHandle->CancelHandle();MapHandle.Reset();}MapRequested=Course;
    const FString Name=OctaneCatalog::MapPath(Course);const FSoftObjectPath Path(Name+TEXT(".")+FPackageName::GetLongPackageAssetName(Name));
    MapHandle=UAssetManager::GetStreamableManager().RequestAsyncLoad(Path);
    UE_LOG(LogTemp,Display,TEXT("OCTANE_COURSE_PRELOAD %s"),*Name);
}
void AOctaneGameMode::OpenCourse(int32 Course,bool bRace){
    Session->Settings.Course=Course;Session->Settings.Save();OctaneSettingsPersistence::FlushPending();Session->bWelcomed=true;
    bTravelRace=bRace;TravelCourse=Course;bTraveling=true;View.Cover=0;SetLoading(TEXT("PREPARING CIRCUIT"),0);BeginMapPreload(Course);
}
void AOctaneGameMode::TickTravel(){
    View.Cover=1;
    if(FPlatformTime::Seconds()-LoadingSince>180){FailLoading(TEXT("Circuit loading timed out"));return;}
    if(!MapHandle||MapHandle->WasCanceled()){FailLoading(TEXT("Unable to load circuit"));return;}
    SetLoading(TEXT("PREPARING CIRCUIT"),MapHandle->GetProgress()*.90f);
    if(!MapHandle->HasLoadCompleted())return;
    if(!Cast<UWorld>(MapHandle->GetLoadedAsset())){FailLoading(TEXT("Missing circuit map"));return;}
    Session->PreparedMapHandle=MapHandle;Session->bRaceOnArrival=bTravelRace;Session->Settings.Course=TravelCourse;
    SetLoading(TEXT("ENTERING CIRCUIT"),.99f);Publish();
    const FString Name=OctaneCatalog::MapPath(TravelCourse);bTraveling=false;
    // Map switching must still activate the world on the game thread. The map package and referenced assets were prefetched.
    UGameplayStatics::OpenLevel(this,FName(*Name));
}
bool AOctaneGameMode::PrepareRoster(const TArray<int32>& Roster,float& Progress,bool& bFailed){
    Progress=0;bFailed=false;if(Roster.IsEmpty()){bFailed=true;return false;}
    bGaragePrimed=false;Car->RetainCarAssets(Roster);int32 Ready=0;
    for(int32 Index:Roster){const bool bOwn=Index==Roster[0];const auto Status=bOwn?Car->PrepareCarAssets(Index,true):Car->PrepareRivalAssets(Index);
        if(Status==EOctaneVehicleLoad::Failed){bFailed=true;return false;}if(Status==EOctaneVehicleLoad::Loading)break;++Ready;}
    Progress=float(Ready)/Roster.Num()*.85f;if(Ready<Roster.Num())return false;
    if(!Car->SetCarPrepared(Roster[0],true)){bFailed=true;return false;}Car->SetPaint(Session->Settings.Paint());
    // UE actors and scene components must be created on the game thread. Prepare one hidden rival per frame.
    if(WarmedRoster!=Roster){WarmedRoster=Roster;WarmedRivals=0;}
    const int32 Count=Roster.Num()-1;
    if(WarmedRivals<Count){
        const int32 i=WarmedRivals;if(!Rivals.IsValidIndex(i))Rivals.Add(GetWorld()->SpawnActor<AOctaneRival>());
        auto* Rival=Rivals[i].Get();if(!Rival){bFailed=true;return false;}
        Rival->SetActorHiddenInGame(true);if(!Rival->Setup(*Car,i+1,Roster[i+1])){bFailed=true;return false;}
        ++WarmedRivals;Progress=.85f+.10f*float(WarmedRivals)/FMath::Max(1,Count);return false;
    }
    if(!ItemView->PrepareGrid(Roster.Num()))return false;
    Progress=.98f;return true;
}
void AOctaneGameMode::QueueRace(bool bFilm){
    if(bRacePreparing||bTraveling)return;
    if(!bFilm&&Session->Settings.Course!=ActiveCourse){OpenCourse(Session->Settings.Course,true);return;}
    bPreparingFilm=bFilm;bRacePreparing=true;bRaceRenderWarming=false;WarmRaceFrames=0;Car->bRunning=false;RacingRoster=FOctaneRace::PlannedCars(Session->Settings.Car,bFilm?8:Session->Settings.GridSize());
    SetLoading(bFilm?TEXT("PREPARING DEMO"):TEXT("PREPARING GRID"),0);View.Cover=1;
}
void AOctaneGameMode::TickRacePreparation(){
    if(FPlatformTime::Seconds()-LoadingSince>180){FailLoading(TEXT("Race preparation timed out"));return;}
    if(bRaceRenderWarming){
        // The first actual Metal draws of the visible grid, chosen cockpit and shadows may still
        // compile pipelines even when package and component precache requests have completed.
        // Keep all motion and the countdown stopped behind the loading cover for those frames.
        if(!bPreparingFilm){
            if(WarmRaceFrames==0)Car->SetCamera(EOctaneCamera::Cockpit);
            else if(WarmRaceFrames==6)Car->SetCamera(EOctaneCamera::Chase);
            else if(WarmRaceFrames==12&&Car->SupportsClose())Car->SetCamera(EOctaneCamera::Close);
            else if(WarmRaceFrames==18)Car->SetCamera(EOctaneCamera(Session->Settings.View));
        }
        if(WarmRaceFrames++<(bPreparingFilm?12:24))return;
        bRaceRenderWarming=bRacePreparing=false;StopLoading();View.Cover=1;Car->bRunning=true;
        UE_LOG(LogTemp,Display,TEXT("OCTANE_RACE_RENDER_READY %.2f seconds"),FPlatformTime::Seconds()-LoadingSince);
        return;
    }
    float Progress=0;bool Failed=false;
    const bool Ready=PrepareRoster(RacingRoster,Progress,Failed);if(Failed){FailLoading(TEXT("Race vehicle resources unavailable"));return;}
    SetLoading(bPreparingFilm?TEXT("PREPARING DEMO"):TEXT("PREPARING GRID"),Progress);
    if(!Weather->Prepare(Session->Settings))return;
    if(auto* Audio=GetWorld()->GetSubsystem<UOctaneAudioWorld>();Audio&&!Audio->IsReady()&&!Audio->HasFailed())return;
    if(!Ready)return;
    UE_LOG(LogTemp,Display,TEXT("OCTANE_RACE_ASSETS_READY %.2f seconds"),FPlatformTime::Seconds()-LoadingSince);
    if(bPreparingFilm)DoPlayFilm();else DoStartRace();
    Car->bRunning=false;View.Cover=1;SetLoading(TEXT("WARMING RENDERER"),.99f);bRaceRenderWarming=true;WarmRaceFrames=0;
}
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
void AOctaneGameMode::TickMenuPrefetch(){
    if(View.Screen==EOctaneScreen::Track){View.Course=OctaneCatalog::ReadyCircuit(View.Selected);if(View.SelectionAge>.25f)BeginMapPreload(View.Selected);}
    if(View.Screen==EOctaneScreen::Setup){
        View.Course=OctaneCatalog::ReadyCircuit(SetupCourse);
        if(View.SelectionAge>.8f&&SetupCourse!=ActiveCourse&&OctaneCatalog::HasMap(SetupCourse)&&!HasPendingGarageCar()){
            // Keep the old valid world while the destination package loads.
            BeginMapPreload(SetupCourse);
            if(MapHandle&&MapHandle->HasLoadCompleted()){
                Session->PreviewScreenOnArrival=int32(EOctaneScreen::Setup);
                OpenCourse(SetupCourse,false);
            }
        }
    }
    if(View.Screen==EOctaneScreen::Event){
        const auto& s=Session->Settings;const TArray<int32> Next=FOctaneRace::PlannedCars(s.Car,s.GridSize());if(!bGaragePrimed)Car->RetainCarAssets(Next);
        // The event page is the user's natural preparation time. Work on the exact roster, one asset group at a time.
        for(int32 i:Next){const auto Status=i==s.Car?Car->PrepareCarAssets(i,true):Car->PrepareRivalAssets(i);if(Status==EOctaneVehicleLoad::Loading)break;}
    }
}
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
void AOctaneGameMode::Navigate(APlayerController& Player){
    if((View.Screen==EOctaneScreen::Paused||View.Screen==EOctaneScreen::PauseGraphics)&&Pressed(Player,{EKeys::Gamepad_Special_Right})){Back();return;}
    if(View.Screen==EOctaneScreen::Paused&&Pressed(Player,{EKeys::M}))ToggleMirrors();
    if(View.Screen==EOctaneScreen::Setup&&Pressed(Player,{EKeys::Gamepad_LeftShoulder})){Show(EOctaneScreen::Options);return;}
    if(View.Screen==EOctaneScreen::Setup&&Pressed(Player,{EKeys::P,EKeys::Gamepad_RightShoulder})){bReturnToSetup=true;Show(EOctaneScreen::Car);return;}
    if(Pressed(Player,{EKeys::Up,EKeys::W,EKeys::Gamepad_DPad_Up,EKeys::Gamepad_LeftStick_Up})){if(View.Screen==EOctaneScreen::Setup)MoveSetup(-1);else if(OctaneUI::IsStrip(View.Screen))ChoosePaint(Session->Settings.Paint()-1);else Move(-1);}
    if(Pressed(Player,{EKeys::Down,EKeys::S,EKeys::Gamepad_DPad_Down,EKeys::Gamepad_LeftStick_Down})){if(View.Screen==EOctaneScreen::Setup)MoveSetup(1);else if(OctaneUI::IsStrip(View.Screen))ChoosePaint(Session->Settings.Paint()+1);else Move(1);}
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
            if(View.Screen==EOctaneScreen::Setup){if(bClick){SelectSetupItem(i);bAccept=i==View.Items.Num()-1;}break;}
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
void AOctaneGameMode::Publish(){View.Rear=Mirrors?Mirrors->Strip():nullptr;if(Overlay)Overlay->View=View;}
void AOctaneGameMode::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if(!Overlay)return;
    if(bBootFailed){Publish();return;}
    if(bBooting){TickBoot();Publish();return;}
    if(bGaragePriming){TickGaragePrime();Publish();return;}
    if(bTraveling){
        if(Car->GetCarIndex()!=INDEX_NONE)if(auto* Player=UGameplayStatics::GetPlayerController(this,0);Player&&Pressed(*Player,{EKeys::Escape,EKeys::Gamepad_FaceButton_Right})){
            if(MapHandle)MapHandle->CancelHandle();MapHandle.Reset();MapRequested=INDEX_NONE;bTraveling=false;Session->PreviewScreenOnArrival=INDEX_NONE;Session->bEventOnArrival=Session->bRaceOnArrival=false;Session->Settings.Course=ActiveCourse;StopLoading();Show(EOctaneScreen::Track);Publish();return;
        }
        TickTravel();Publish();return;}
    if(bRacePreparing){
        if(auto* Player=UGameplayStatics::GetPlayerController(this,0);Player&&Pressed(*Player,{EKeys::Escape,EKeys::Gamepad_FaceButton_Right})){const bool WasFilm=bPreparingFilm;bRacePreparing=bRaceRenderWarming=false;RacingRoster.Reset();if(WasFilm)Film.Reset();StopLoading();Show(WasFilm?EOctaneScreen::Menu:EOctaneScreen::Event);Publish();return;}
        TickRacePreparation();Publish();return;}
    FitResolution(false);
    if(bWeatherPending&&Weather&&Weather->Prepare(Session->Settings)){Weather->Apply(Session->Settings);bWeatherPending=false;}
    View.CarReveal=FMath::Max(0.f,View.CarReveal-DeltaSeconds/.15f);TickGarage();TickMenuPrefetch();
    if(View.Screen==EOctaneScreen::Race||View.Screen==EOctaneScreen::Results||Film){Rank();ShowEvents();}
    View.ScreenAge+=DeltaSeconds;View.NoticeAge+=DeltaSeconds;View.SelectionAge+=DeltaSeconds;if(!Car->bLocked)View.SinceGo+=DeltaSeconds;
    if(Checks)Checks->Tick(DeltaSeconds);
    else if(auto* Player=UGameplayStatics::GetPlayerController(this,0)){
        for(const FKey& k:{EKeys::Gamepad_FaceButton_Bottom,EKeys::Gamepad_FaceButton_Right,EKeys::Gamepad_FaceButton_Left,EKeys::Gamepad_FaceButton_Top,EKeys::Gamepad_DPad_Up,EKeys::Gamepad_DPad_Down,EKeys::Gamepad_DPad_Left,EKeys::Gamepad_DPad_Right,EKeys::Gamepad_LeftShoulder,EKeys::Gamepad_RightShoulder,EKeys::Gamepad_RightTrigger,EKeys::Gamepad_LeftTrigger,EKeys::Gamepad_Special_Left,EKeys::Gamepad_Special_Right})if(Player->WasInputKeyJustPressed(k))View.bGamepad=true;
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
