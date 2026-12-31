#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "OctaneTypes.h"
#include "UI/Screens.h"
#include "OctaneGameMode.generated.h"

class AOctaneCar;
class AOctaneEffects;
class AOctaneItems;
class AOctaneWeather;
class AOctaneRival;
class FOctaneFilm;
class APlayerController;
class FOctaneQA;
class SOctaneOverlay;
class UOctaneSession;
class UOctaneMirrors;
struct FStreamableHandle;
namespace OctaneVegetation {class FPreparation;}

/** Runs the game on the open map: pages, input, start lights, the race and its result. */
UCLASS()
class AOctaneGameMode : public AGameModeBase {
    GENERATED_BODY()
public:
    AOctaneGameMode(const FObjectInitializer& Initializer);
    AOctaneGameMode(FVTableHelper& Helper);
    virtual ~AOctaneGameMode();
    virtual void StartPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    virtual void Tick(float DeltaSeconds) override;

    void Show(EOctaneScreen Next);
    void StartRace();
    /** Plays the opening film, then shows the title page. */
    void PlayFilm();
    const FOctaneFilm* GetFilm() const {return Film.Get();}
    void ApplySettings();void ApplyGraphicsSettings();void ApplyScreen();void FitResolution(bool bForce);int32 ScreenLines=0,ScreenAsked=INDEX_NONE;
    AOctaneCar* GetCar() const {return Car;}
    UOctaneSession& GetSession() const {return *Session;}
    OctaneUI::FView& GetView() {return View;}
    /** Skips the five lights; used by the silent checks. */
    void Go();
    void ToggleAssist();void ToggleMirrors();
    /** Uses the same selection path as the garage. For guarded automated checks. */
    void RequestGarageCar(int32 Index);
    void RequestTrackPreview(int32 Index);
    void RequestCourseForQA(int32 Course);
    void SelectSetupItem(int32 Index);
    bool HasPendingGarageCar() const {return GarageLoad.PendingCar!=INDEX_NONE;}
    bool IsGaragePriming() const {return GarageLoad.bPriming;}
private:
    friend class FOctaneQA;
    UPROPERTY() TObjectPtr<AOctaneCar> Car;
    UPROPERTY() TObjectPtr<UOctaneSession> Session;
    UPROPERTY() TArray<TObjectPtr<AOctaneRival>> Rivals;
    UPROPERTY() TObjectPtr<AOctaneEffects> Effects;
    UPROPERTY() TObjectPtr<AOctaneItems> ItemView;
    UPROPERTY() TObjectPtr<AOctaneWeather> Weather;
    UPROPERTY() TObjectPtr<UOctaneMirrors> Mirrors;
    TSharedPtr<SOctaneOverlay> Overlay;TUniquePtr<FOctaneQA> Checks;TUniquePtr<FOctaneFilm> Film;OctaneUI::FView View;
    TFunction<void()> AfterCover;double Countdown=0;FVector2D LastMouse=FVector2D::ZeroVector;bool bQuitArmed=false;int32 LastAudibleVolume=8;
    bool bBooting=true,bBootFailed=false,bVegetationReady=false,bSetupFlow=false,bConfirmGarage=false,bWeatherPending=false;
    int32 BootStep=0,ActiveCourse=INDEX_NONE,LastQuality=INDEX_NONE,LastRenderScale=INDEX_NONE,LastSharpness=INDEX_NONE,LastBlur=INDEX_NONE,LastVSync=INDEX_NONE,LastFrameLimit=INDEX_NONE;TArray<int32> LastGraphicsLevels;
    double LoadingSince=0;TUniquePtr<OctaneVegetation::FPreparation> Vegetation;
    bool bBootFullRig=false;
    bool bReturnToSetup=false;int32 SetupCourse=INDEX_NONE;
    // Loading sub-states have separate ownership and reset boundaries.
    struct FGarageLoadState {
        int32 PendingCar=INDEX_NONE,PrimeIndex=0,PrimeFrames=0;
        bool bPrimed=false,bPriming=false,bLeaving=false,bRestored=false;
    } GarageLoad;
    struct FRaceLoadState {
        bool bPreparing=false,bRenderWarming=false,bFilm=false;
        int32 WarmFrames=0,WarmedRivals=0;
        TArray<int32> Roster,WarmedRoster;
    } RaceLoad;
    struct FTravelLoadState {
        bool bTraveling=false,bRace=false;
        int32 Requested=INDEX_NONE,Course=INDEX_NONE;
        TSharedPtr<FStreamableHandle> Handle;
    } TravelLoad;

    void TickBoot();void TickGarage();void TickGaragePrime();void TickTravel();void TickRacePreparation();void TickMenuPrefetch();
    void FinishBoot();void DoStartRace();void DoPlayFilm();void QueueRace(bool bFilm);
    bool PrepareRoster(const TArray<int32>& Roster,float& Progress,bool& bFailed);
    void BeginMapPreload(int32 Course);void SetLoading(const FString& Label,float Progress);void StopLoading();void FailLoading(const FString& Message);
    void FinishGarageChoice();void ChooseTrack();void OpenSetup(int32 Focus=0);void MoveSetup(int32 Direction);

    void FillItems();
    void Navigate(APlayerController& Player);
    void Drive(APlayerController& Player,float DeltaSeconds);
    void Move(int32 Step);
    void Change(int32 Step);
    void ChoosePaint(int32 Index);
    void Accept();
    void Back();
    void OpenCourse(int32 Course,bool bRace);
    void Cover(TFunction<void()> Then){AfterCover=MoveTemp(Then);}
    void FrameCar(bool bCut);
    void EndFilm();
    void Finish();
    void SpawnRivals();
    void Rank();
    void ShowEvents();
    void Notice(const FString& Text,float Duration=1.6f){View.Notice=Text;View.NoticeAge=0;View.NoticeDuration=Duration;}
    void Publish();
};
