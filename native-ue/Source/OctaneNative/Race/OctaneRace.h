#pragma once
// The race around the player's car: every racer, places and laps, and where each car is drawn between two physics ticks.
#include "CoreMinimal.h"
#include "Vehicle/OctaneCatalog.h"
#include "Race/Course.h"

struct FOctaneSettings;
struct FRacePose {FVector Location=FVector::ZeroVector;FQuat Rotation=FQuat::Identity;};
namespace OctaneSpace {
/** Web and Simcade space (metres, Y up) to Unreal (centimetres, Z up). */
inline FVector Direction(const Simcade::Vec3& v){return FVector(-v.Z,v.X,v.Y);}
inline FVector Point(const Simcade::Vec3& v){return Direction(v)*100.;}
}

class FOctaneRace {
public:
    Race::Simulation Sim;
    /** Catalog index of every racer, the player first. */
    TArray<int32> Cars;
    const Simcade::Circuit* Track=nullptr;

    void Load(const Simcade::Circuit& Circuit,int32 Course);
    /** Fills the grid and puts everybody in a painted box. The player starts last, as in the web game. */
    void LineUp(int32 PlayerCar,const FOctaneSettings& Settings,int32 Laps,bool bSimcade,uint32 Seed);
    /** Same roster selection used by preloading and the actual race. */
    static TArray<int32> PlannedCars(int32 PlayerCar,int32 Count);
    /** Only the player, for the menus. */
    void Alone(int32 PlayerCar);
    Race::Racer& Player(){return Sim.Racers[0];}
    const Race::Racer& Player() const {return Sim.Racers[0];}
    /** Metres along the baked circuit. */
    double Along(const Race::Racer& Racer) const {return Race::ToCircuit(*Track,Racer.S);}
    /** Metres since the start line in this lap; negative on the grid. */
    double Distance(const Race::Racer& Racer) const {return Racer.Lap<0?Racer.S-Track->Length:Racer.S;}
    /** Call before and after each tick. */
    void Remember(){Before=After;}
    void Settle(){for(int32 i=0;i<After.Num();++i)After[i]=PoseOf(i);}
    FRacePose Drawn(int32 Racer,double Alpha) const;
    /** One racer as a rigid body, from the Simcade vehicle. */
    static Race::RigidState StateOf(const Simcade::Vehicle& Car);
private:
    TArray<FRacePose> Before,After;FString Key;
    FRacePose PoseOf(int32 Racer) const;
    void Fill(const TArray<int32>& NewCars,int32 Difficulty);
};
