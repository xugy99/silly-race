#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "OctaneCatalog.h"
#include "Simcade/InputFilter.h"
#include "OctaneRace.h"
#include "OctaneRival.h"
#include "OctaneTypes.h"
#include "OctaneDrivingCamera.h"
#include "OctaneCar.generated.h"

class UCameraComponent;
class UStaticMeshComponent;
class UTextRenderComponent;
class UMaterialInterface;class UMaterialInstanceDynamic;
struct FOctaneSettings;

/** What the dashboard, the sound and the cameras need, from whichever driving model runs. */
struct FDash {
    double Speed=0,Rpm=0,MaxRpm=12000,ShiftRpm=11500,Throttle=0,Brake=0,Steer=0,LateralG=0,LongitudinalG=0,YawRate=0;int32 Gear=1,Gears=8;
    double SpeedKmh() const {return FMath::Abs(Speed)*3.6;}
};
/** How a driving camera reads the light: fixed like a broadcast camera, or measured within limits (EV100) for the night. */
struct FCameraExposure {bool bNight=false;float Bias=.8f;};
/** The player's car: Fun or Simcade driving, visible rig, cameras, lap timing and telemetry history. The race around it is in Field. */
UCLASS()
class AOctaneCar : public APawn {
    GENERATED_BODY()
public:
    AOctaneCar();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void CalcCamera(float DeltaTime,FMinimalViewInfo& OutResult) override;
    /** Loads the parts of a catalog car. Safe to call again to change cars in the garage. */
    bool SetCar(int32 CarIndex);
    void SetTrack(const Simcade::Circuit* Circuit,int32 Course);
    /** Ends the race: the car stands alone at the start, for the menus. */
    void Park();
    void PlaceAt(int32 Station,double Speed=0);
    /** Lines up the whole grid. Seed picks the small random choices of the rivals. */
    void StartRace(const FOctaneSettings& Settings,uint32 Seed);
    /** Fun model instead of Simcade. Cars without a Simcade preset always use it. Takes effect at the next PlaceAt or StartRace. */
    void SetFun(bool bWanted){bWantsFun=bWanted;}
    bool IsFun() const {return bFun;}
    /** Puts the car back on the road where it is. The current lap no longer counts. */
    void Recover();
    void SetCamera(EOctaneCamera Camera);
    void CycleCamera();
    bool SupportsClose() const;
    void SetCameraSettings(double Smoothing,double Shake){CameraSettings={Smoothing,Shake};}
    void SetExposure(const FCameraExposure& Exposure);
    /** Frames the car for a menu page; the camera glides there. */
    void SetBeautyShot(const FVector& Location,const FVector& Target,float FieldOfView,bool bCut=false);
    void SetPersonalBest(double Seconds){Lap.Best=Seconds;}

    Simcade::Vehicle Sim;
    FOctaneRace Field;
    FDash Dash;
    /** 0 in daylight, 1 at night; drives the lamps. */
    double Night=0;
    FLapBoard Lap;
    FTelemetryHistory History;
    bool bRunning=false,bLocked=true,bAutopilot=false,bStraightAeroRequest=false;
    /** Unit of the numbers on the dash; printed dials keep theirs. */
    bool bMph=false;
    double SimulatedSeconds=0,PeakKmh=0,MaxLateral=0,LastImpact=0,SinceImpact=1e9;
    int32 BarrierContacts=0;
    /** Replaces the player's hands in silent checks. */
    TOptional<Race::DriverInput> Script;
    int32 GetStation() const {return RouteHint;}
    EOctaneCamera GetCamera() const {return View;}
    const Simcade::Circuit& GetTrack() const {return *Track;}
    const FCarRig& GetRig() const {return Rig;}
    int32 GetCarIndex() const {return CarIndex;}
    /** Position between the last two physics ticks, 0..1. */
    double GetAlpha() const {return FMath::Clamp(Accumulator/Simcade::StepSeconds,0.,1.);}
    UStaticMeshComponent* GetBody() const {return Body;}
    UStaticMeshComponent* GetCockpitTrim() const {return CockpitTrim;}
    bool CanRepaint() const {return !Painted.IsEmpty();}
    /** Position in OctaneCatalog::Paints(). */
    void SetPaint(int32 Index);
    /** A short push of the picture, for hits and boosts. Fades in about a third of a second. */
    void Kick(double Strength){Jolt=FMath::Max(Jolt,Strength);}
private:
    UPROPERTY() TObjectPtr<USceneComponent> CarRoot;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> Body;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> SteeringWheel;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> CockpitTrim;
    UPROPERTY() TObjectPtr<UMaterialInterface> HiddenExterior;
    UPROPERTY() TArray<TObjectPtr<UMaterialInterface>> OriginalMaterials;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Painted;
    UPROPERTY() TObjectPtr<UTextRenderComponent> WheelDisplay;
    UPROPERTY() TArray<TObjectPtr<UTextRenderComponent>> Readouts;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Needles;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> Uprights;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Wheels;
    UPROPERTY() TObjectPtr<UCameraComponent> CockpitCamera;
    UPROPERTY() TObjectPtr<UCameraComponent> ChaseCamera;
    UPROPERTY() TObjectPtr<UCameraComponent> BeautyCamera;

    FCarRig Rig;int32 CarIndex=INDEX_NONE,CourseIndex=0;const Simcade::Circuit* Track=nullptr;
    using FPose=FRacePose;
    Simcade::CircuitGround Ground;Simcade::InputFilter Filter;Simcade::RouteDriver Autopilot;
    TArray<float> BestTrace,Trace;
    FPose Previous,Current;
    EOctaneCamera View=EOctaneCamera::Beauty;
    double NumbersDrawn=-1,Accumulator=0,PreviousAlong=0,LastTravel=0;int32 GearDrawn=0;size_t EventMark=0;int32 RouteHint=0,CarSetup=0,TraceMode=-1;int64 Ticks=0;
    FVector ShotLocation=FVector::ZeroVector,ShotTarget=FVector::ZeroVector,EyeLocation=FVector::ZeroVector,EyeTarget=FVector::ZeroVector;
    float ShotFov=40,EyeFov=40;double BeautyTime=0;
    OctaneDrivingCamera::Settings CameraSettings;
    FVector ChaseOffset=FVector::ZeroVector,SeatOffset=FVector::ZeroVector;
    FQuat CameraOrientation=FQuat::Identity;
    bool bChaseActive=false,bSdkCameraActive=false;
    double Jolt=0,StuckSeconds=0;
    void ResetDrivingCamera(){bChaseActive=bSdkCameraActive=false;SeatOffset=FVector::ZeroVector;}
    bool bWantsFun=false,bFun=false,bWasHandbrake=false;
    UPROPERTY() FCarLamps Lamps;

    Simcade::Controls ReadControls(Simcade::AnalogSources& Analog) const;
    void Advance();
    void AdvanceFun();
    void AdvanceSimcade();
    void ReadDash();
    void AddSample();
    bool NeedsRescue(const Simcade::Controls& In);
    void TimeLap(double Along,bool bLapDone);
    bool TookLap() const;
    void PlaceOnGrid();
    void DrawInstruments();
    FString ReadoutText(const FString& Shows,const FString& Gear,const FString& Speed) const;
    int32 ShiftLit=-1;
    void DrawRig(double Alpha);
    void DrawCameras(double DeltaSeconds);
    FPose ReadPose() const;
};
