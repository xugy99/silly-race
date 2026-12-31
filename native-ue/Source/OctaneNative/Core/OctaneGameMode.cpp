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
void AOctaneGameMode::EndPlay(const EEndPlayReason::Type Reason){
    if(Overlay&&GEngine&&GEngine->GameViewport){GEngine->GameViewport->bDisableWorldRendering=false;GEngine->GameViewport->RemoveViewportWidgetContent(Overlay.ToSharedRef());}
    Vegetation.Reset();TravelLoad.Handle.Reset();Overlay.Reset();Checks.Reset();Super::EndPlay(Reason);
}
void AOctaneGameMode::Publish(){View.Rear=Mirrors?Mirrors->Strip():nullptr;if(Overlay)Overlay->View=View;}
void AOctaneGameMode::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if(!Overlay)return;
    if(bBootFailed){Publish();return;}
    if(bBooting){TickBoot();Publish();return;}
    if(GarageLoad.bPriming){TickGaragePrime();Publish();return;}
    if(TravelLoad.bTraveling){
        if(Car->GetCarIndex()!=INDEX_NONE)if(auto* Player=UGameplayStatics::GetPlayerController(this,0);Player&&Pressed(*Player,{EKeys::Escape,EKeys::Gamepad_FaceButton_Right})){
            if(TravelLoad.Handle)TravelLoad.Handle->CancelHandle();TravelLoad.Handle.Reset();TravelLoad.Requested=INDEX_NONE;TravelLoad.bTraveling=false;Session->PreviewScreenOnArrival=INDEX_NONE;Session->bEventOnArrival=Session->bRaceOnArrival=false;Session->Settings.Course=ActiveCourse;StopLoading();Show(EOctaneScreen::Track);Publish();return;
        }
        TickTravel();Publish();return;}
    if(RaceLoad.bPreparing){
        if(auto* Player=UGameplayStatics::GetPlayerController(this,0);Player&&Pressed(*Player,{EKeys::Escape,EKeys::Gamepad_FaceButton_Right})){const bool WasFilm=RaceLoad.bFilm;RaceLoad.bPreparing=RaceLoad.bRenderWarming=false;RaceLoad.Roster.Reset();if(WasFilm)Film.Reset();StopLoading();Show(WasFilm?EOctaneScreen::Menu:EOctaneScreen::Event);Publish();return;}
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
