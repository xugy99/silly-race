#pragma once
// Plain state shared by the car, the game mode and the screens.
#include "CoreMinimal.h"
#include "Simcade/Circuit.h"

enum class EOctaneScreen : uint8 {Film,Title,Menu,Car,Track,Setup,Event,Options,Race,Paused,PauseGraphics,Results};
enum class ETelemetryView : uint8 {Off,Compact,Detail};
enum class EDrivingMode : uint8 {Fun,Sport,Pro,Simulation};
enum class EOctaneCamera : uint8 {Cockpit,Chase,Close,Beauty};

struct FLapBoard {
    static constexpr int32 Sectors=3;
    int32 Lap=1,Sector=0;
    double Current=0,Last=0,Best=0,Delta=0,Distance=0,SincePassedLine=1e9;
    double SectorTime[Sectors]{},BestSector[Sectors]{},SectorStart=0;
    bool bHasDelta=false,bClean=true,bNewBest=false;
    /** The car drove itself for some part of this lap, so it is no personal best. */
    bool bSelfDriven=false;
};
/** One telemetry sample, copied from the physics state thirty times a second. */
struct FTelemetrySample {float Time,Speed,Rpm,Throttle,Brake,Steer,LateralG,LongitudinalG;};
class FTelemetryHistory {
public:
    static constexpr int32 Capacity=900,TicksPerSample=4;
    void Reset(){Next=Count=0;}
    void Add(const FTelemetrySample& s){Samples[Next]=s;Next=(Next+1)%Capacity;Count=FMath::Min(Count+1,Capacity);}
    int32 Num() const {return Count;}
    const FTelemetrySample& operator[](int32 i) const {return Samples[(Next-Count+i+Capacity)%Capacity];}
private:
    FTelemetrySample Samples[Capacity]{};int32 Next=0,Count=0;
};
