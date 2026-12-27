#include "OctaneRace.h"
#include "Misc/Paths.h"
#include "Core/OctaneSettings.h"
#include <string>

namespace {
constexpr double BoxSpacing=430;constexpr int32 BoxesPerRow=4;
bool HasParts(int32 Car){return FPaths::FileExists(FPaths::ProjectContentDir()/FString::Printf(TEXT("Generated/Data/cars/%s.json"),OctaneCatalog::Cars()[Car].Key));}
Race::Kind KindOfCar(int32 Car){return Race::KindOf(TCHAR_TO_UTF8(OctaneCatalog::Cars()[Car].Key));}
/** The next cars of the garage after the player's own; repeats only when the garage is too small. */
TArray<int32> PickRivals(int32 Own,int32 Count){
    const int32 All=OctaneCatalog::Cars().Num();TArray<int32> Ready,Out;
    for(int32 i=1;i<All;++i)if(HasParts((Own+i)%All))Ready.Add((Own+i)%All);
    if(Ready.IsEmpty())Ready.Add(Own);
    for(int32 i=0;i<Count;++i)Out.Add(Ready[i%Ready.Num()]);return Out;
}
}

void FOctaneRace::Load(const Simcade::Circuit& Circuit,int32 Course){Track=&Circuit;Key=OctaneCatalog::Courses()[Course].Key;Race::LoadCourse(Sim,Circuit,TCHAR_TO_UTF8(*Key),1);}
void FOctaneRace::Fill(const TArray<int32>& NewCars,int32 Difficulty){
    Cars=NewCars;std::vector<Race::Kind> Kinds;for(const int32 c:Cars)Kinds.push_back(KindOfCar(c));Sim.SetField(Kinds,Difficulty);
}
TArray<int32> FOctaneRace::PlannedCars(int32 PlayerCar,int32 Count){TArray<int32> All{PlayerCar};All.Append(PickRivals(PlayerCar,FMath::Max(0,Count-1)));return All;}
void FOctaneRace::LineUp(int32 PlayerCar,const FOctaneSettings& Settings,int32 Laps,bool bSimcade,uint32 Seed){
    const int32 Count=FMath::Max(1,Settings.GridSize());const TArray<int32> All=PlannedCars(PlayerCar,Count);Sim.SetRain(Settings.Weather!=0);Fill(All,Settings.Difficulty);
    Sim.Rule.Laps=Laps;Sim.bSimcadePlayer=bSimcade;Sim.bItems=Settings.Items!=0&&!bSimcade;Sim.Boxes.clear();if(Sim.bItems)Sim.PlaceBoxes(BoxSpacing,BoxesPerRow);
    std::vector<Race::GridSlot> Slots;for(int32 i=0;i<Count;++i)Slots.push_back(Race::SlotOf(i?i-1:Count-1,Sim.Racers[i].V.Nose));
    Sim.Reset(Slots,Seed,-1);After.SetNum(Count);Settle();Remember();
}
void FOctaneRace::Alone(int32 PlayerCar){
    Fill({PlayerCar},0);Sim.Boxes.clear();Sim.bItems=false;Sim.Reset({Race::SlotOf(0,Sim.Racers[0].V.Nose)},1,-1);After.SetNum(1);Settle();Remember();
}
FRacePose FOctaneRace::PoseOf(int32 Index) const {
    const Race::Racer& p=Sim.Racers[Index];const FVector At=OctaneSpace::Point(p.Pos);
    // The simulated road is a coarse line; the picture needs the real surface under this car.
    const auto Road=Track->Locate(At.X/100,At.Y/100,int32(Along(p)/Track->Step));const auto& s=Track->At(Road.Index);
    const double Height=Road.RoadZ+Track->SurfaceOffset(s,Road.Lateral)+p.Body.Clearance;
    const double Slope=p.Body.bAir?p.Body.Pitch:FMath::Atan(Road.Grade*FMath::Cos(p.Yaw-Sim.Road.Yaw[p.Idx]));
    const FVector Flat(FMath::Cos(p.Yaw),-FMath::Sin(p.Yaw),0),Forward=Flat*FMath::Cos(Slope)+FVector::UpVector*FMath::Sin(Slope);
    return {FVector(At.X,At.Y,Height*100),FRotationMatrix::MakeFromXZ(Forward,FVector::UpVector).ToQuat()};
}
FRacePose FOctaneRace::Drawn(int32 Racer,double Alpha) const {return {FMath::Lerp(Before[Racer].Location,After[Racer].Location,Alpha),FQuat::Slerp(Before[Racer].Rotation,After[Racer].Rotation,Alpha)};}
Race::RigidState FOctaneRace::StateOf(const Simcade::Vehicle& Car){
    const auto& b=Car.Chassis;Race::RigidState s;s.Rotation=b.Rotation;s.Position=b.Position()-b.Rotation.Rotate({0,Car.Car.NominalClearance,0});s.Velocity=b.Velocity;s.Omega=b.Omega;s.Com=b.Com;
    s.Mass=b.Mass;s.Inertia=b.Inertia;s.Width=Car.Car.Width;s.Height=Car.Car.Height;s.Length=Car.Car.Length;return s;
}
