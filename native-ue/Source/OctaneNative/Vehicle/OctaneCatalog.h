#pragma once
// The garage and the circuits. Shapes and materials live in assets; this lists what exists and how it is described.
#include "CoreMinimal.h"
#include "Simcade/Circuit.h"

struct FCarInfo {
    const TCHAR* Key;const TCHAR* Maker;const TCHAR* Name;const TCHAR* Class;const TCHAR* Drive;const TCHAR* Story;
    int32 PowerKw,MassKg,TopKmh,Gears;
    /** Has a Simcade preset. Other cars always use the Fun model. */
    bool bSimcade;
};
struct FCourseInfo {const TCHAR* Key;const TCHAR* Name;const TCHAR* Place;const TCHAR* Surface;const TCHAR* Story;bool bNight;};

/** Where a car's parts, eyes and lights are. Written next to its meshes by the car build tools, in cm, Unreal axes. */
struct FCarRig {
    /** Lean is the fixed roll of the upright in degrees; the wheel spins inside it. */
    struct FWheel {FString Mesh;FVector At;bool bFront=false;double Lean=0;};
    /** Live number on a screen in the dash or on the wheel. Shows is gear, speed, rpm, lap, last, best, delta or place. */
    struct FReadout {FString Shows;FVector At;double Pitch=0,Yaw=0,Size=2;bool bOnWheel=false;};
    /** Dial needle, modelled at zero. Axis points at the driver; Sweep is in degrees, clockwise, up to Max. */
    struct FNeedle {FString Mesh,Shows;FVector At,Axis;double Sweep=240,Max=1;};
    struct FDriverPart {FString Mesh,Kind;int32 Side=0;bool bWheelSpace=false,bLongitudinal=false;FVector Wrist,Shoulder;};
    TArray<FDriverPart> DriverParts;bool bDriverRegrip=false;
    FString Body,Cockpit,SteeringWheel;TArray<FWheel> Wheels;TArray<FString> HiddenInCockpit;
    FVector Eye=FVector(0,0,120),SteeringWheelAt=FVector::ZeroVector;double EyePitch=-6,EyeFov=78,SteeringWheelRatio=4,SteeringWheelTilt=0;
    /** From the art origin (on the ground) forward to the middle between the axles. */
    double AxleMidpoint=0;
    FVector Size=FVector(450,190,130);
    bool bWheelDisplay=false;
    TArray<FReadout> Readouts;TArray<FNeedle> Needles;
    /** Body slots with mirror glass, and where the left, middle and right pane sit: Y, Z, half width, half height. */
    TArray<FString> MirrorSlots;FVector4f MirrorPanes[3]={FVector4f(0,0,1,1),FVector4f(0,0,1,1),FVector4f(0,0,1,1)};
};
/** Paint offered in the garage. The first one keeps the colours the car was designed with. */
struct FPaint {const TCHAR* Name;FLinearColor Color;};
namespace OctaneCatalog {
const TArray<FPaint>& Paints();
const TArray<FCarInfo>& Cars();
const TArray<FCourseInfo>& Courses();
/** INDEX_NONE when the key is unknown. */
int32 FindCar(const FString& Key);
int32 FindCourse(const FString& Key);
/** Whether the physics engine drives this car here. Formula cars bottom out on gravel, so they use the Fun model there. */
bool HasSimcade(int32 Car,int32 Course);
FString MapPath(int32 Course);
bool HasMap(int32 Course);
/** Launch all small, pure-data metadata reads. Repeated calls are cheap. */
void PrepareMetadata();
/** Nonblocking game-thread polling. Null/false while pending or if the data is invalid. */
const Simcade::Circuit* ReadyCircuit(int32 Course);
bool ReadyRig(int32 Car,FCarRig& Out);
bool IsCircuitPending(int32 Course);
bool IsRigPending(int32 Car);
/** Loaded once and kept. Null when the course has not been baked. */
const Simcade::Circuit* Circuit(int32 Course);
bool LoadRig(int32 Car,FCarRig& Out);
}
