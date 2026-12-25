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
    void ApplySettings();void ApplyScreen();void FitResolution(bool bForce);int32 ScreenLines=0,ScreenAsked=INDEX_NONE;
    AOctaneCar* GetCar() const {return Car;}
    UOctaneSession& GetSession() const {return *Session;}
    OctaneUI::FView& GetView() {return View;}
    /** Skips the five lights; used by the silent checks. */
    void Go();
private:
    UPROPERTY() TObjectPtr<AOctaneCar> Car;
    UPROPERTY() TObjectPtr<UOctaneSession> Session;
    UPROPERTY() TArray<TObjectPtr<AOctaneRival>> Rivals;
    UPROPERTY() TObjectPtr<AOctaneEffects> Effects;
    UPROPERTY() TObjectPtr<AOctaneItems> ItemView;
    UPROPERTY() TObjectPtr<AOctaneWeather> Weather;
    UPROPERTY() TObjectPtr<UOctaneMirrors> Mirrors;
    TSharedPtr<SOctaneOverlay> Overlay;TUniquePtr<FOctaneQA> Checks;TUniquePtr<FOctaneFilm> Film;OctaneUI::FView View;
    TFunction<void()> AfterCover;double Countdown=0;FVector2D LastMouse=FVector2D::ZeroVector;bool bQuitArmed=false;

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
    void Notice(const FString& Text){View.Notice=Text;View.NoticeAge=0;}
    void Publish();
};
