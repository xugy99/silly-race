#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/HUD.h"
#include "OctaneDrive.h"
#include "OctaneGameMode.generated.h"

class UCameraComponent;
class UStaticMeshComponent;
class USceneComponent;
class UTextRenderComponent;
class UMaterialInterface;

UCLASS()
class AOctaneCar : public APawn {
    GENERATED_BODY()
public:
    AOctaneCar();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    double GetSpeed() const { return Drive.Speed*3.6; }
    double GetRpm() const { return Drive.Rpm; }
    int32 GetGear() const { return Drive.Gear; }
    double GetLapTime() const { return LapTime; }
    int32 GetLaps() const { return Laps; }
    bool IsCockpit() const { return bCockpit; }
private:
    UPROPERTY() TObjectPtr<USceneComponent> CarRoot;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> Body;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> SteeringWheel;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> CockpitTrim;
    UPROPERTY() TObjectPtr<UMaterialInterface> HiddenExterior;
    UPROPERTY() TArray<TObjectPtr<UMaterialInterface>> OriginalMaterials;
    UPROPERTY() TObjectPtr<UTextRenderComponent> WheelDisplay;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> Uprights;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Wheels;
    UPROPERTY() TObjectPtr<UCameraComponent> CockpitCamera;
    UPROPERTY() TObjectPtr<UCameraComponent> ChaseCamera;
    Octane::State Drive;
    double Accumulator=0, LapTime=0, PreviousAlong=0, DistanceComplete=0, CurrentAlong=0;
    int32 RouteHint=0,Laps=0;
    bool bCockpit=true,bViewHeld=false,bResetHeld=false;
    FString PreviewDir;
    FString PendingPreview;
    double PreviewDeadline=0;
    int32 PreviewIndex=0,PreviewSettledFrames=0;
    void TickPreview();
    void ApplyView();
    void StartAtGrid();
    void Advance(double dt);
    void DrawRig();
};
UCLASS()
class AOctaneHUD : public AHUD {
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
};
UCLASS()
class AOctaneGameMode : public AGameModeBase {
    GENERATED_BODY()
public:
    AOctaneGameMode();
    virtual void StartPlay() override;
};
