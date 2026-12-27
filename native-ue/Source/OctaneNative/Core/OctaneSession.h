#pragma once
#include "CoreMinimal.h"
#include "Engine/GameInstance.h"
#include "Engine/StreamableManager.h"
#include "OctaneSettings.h"
#include "OctaneSession.generated.h"
/** What must survive a change of map: the settings, and what to do when the next circuit has loaded. */
UCLASS()
class UOctaneSession : public UGameInstance {
    GENERATED_BODY()
public:
    virtual void Init() override;
    virtual void Shutdown() override;
    FOctaneSettings Settings;
    /** Retains the preloaded destination package across level travel. Released by the arriving GameMode. */
    TSharedPtr<FStreamableHandle> PreparedMapHandle;
    /** Go straight to the grid after the map opens. */
    bool bRaceOnArrival=false;
    /** Continue the three-step race setup after the selected map opens. */
    bool bEventOnArrival=false;
    /** Restore the live menu after a preview map change. */
    int32 PreviewScreenOnArrival=INDEX_NONE;
    /** Guarded setup capture continues its sequence across real map changes. */
    int32 SetupCaptureStep=INDEX_NONE;
    /** The first map of this launch has been checked against the saved circuit. */
    bool bLaunched=false;
    /** The title page shows once per launch. */
    bool bWelcomed=false;
    double PersonalBest() const;
    void SetPersonalBest(double Seconds) const;
private:
    FString BestKey() const;
};
