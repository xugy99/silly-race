#pragma once
#include "CoreMinimal.h"
#include "Engine/GameInstance.h"
#include "OctaneSettings.h"
#include "OctaneSession.generated.h"

/** What must survive a change of map: the settings, and what to do when the next circuit has loaded. */
UCLASS()
class UOctaneSession : public UGameInstance {
    GENERATED_BODY()
public:
    virtual void Init() override;
    FOctaneSettings Settings;
    /** Go straight to the grid after the map opens. */
    bool bRaceOnArrival=false;
    /** The first map of this launch has been checked against the saved circuit. */
    bool bLaunched=false;
    /** The title page shows once per launch. */
    bool bWelcomed=false;
    double PersonalBest() const;
    void SetPersonalBest(double Seconds) const;
private:
    FString BestKey() const;
};
