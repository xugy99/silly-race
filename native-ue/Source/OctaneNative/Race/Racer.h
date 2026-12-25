#pragma once
// One car in a race, and what it carries. Port of the records in src/app.js, src/race/items.mjs and src/race/abilities.mjs.
#include "Track.h"
#include <cstdint>
namespace Race {
enum class ItemId : int {Tailwind,Egg,SolarFlare,PlasmaJets,Afterburner,GravelTorch,TwinFlame,HotHatch,BlueJet,BlastFurnace,RocketBus,Count};
/** Colour is sRGB. An egg has no jet. */
struct ItemSpec {const char* Name;double Reload,Seconds,Power,Reach;uint32_t Color;bool bEgg;};
inline const ItemSpec& SpecOf(ItemId id){
    static constexpr ItemSpec table[int(ItemId::Count)]={
        {"Tailwind",7,1.65,8,6,0x00ffcf,false},{"Egg drop",6,0,0,0,0xffb223,true},{"Solar flare",8,1.7,9,8,0xff5120,false},{"Plasma jets",8,2.2,7,6,0x00cfff,false},{"Afterburner",8,1.6,10,5,0xff8421,false},{"Gravel torch",7,1.7,6,7,0xff5210,false},
        {"Twin flame",8,2,8,6,0xff3058,false},{"Hot hatch",6,1.4,8,6,0xf267ff,false},{"Blue jet",7,1.8,7,6,0x228aff,false},{"Blast furnace",9,2.6,4,9,0xff3209,false},{"Rocket bus",8,2.3,6,7,0xff9a00,false}};
    return table[int(id)];
}
inline ItemId ItemOf(Kind kind){
    static constexpr ItemId table[KindCount]={ItemId::Afterburner,ItemId::Afterburner,ItemId::TwinFlame,ItemId::GravelTorch,ItemId::GravelTorch,ItemId::GravelTorch,ItemId::BlueJet,ItemId::HotHatch,ItemId::HotHatch,ItemId::SolarFlare,ItemId::PlasmaJets,ItemId::Egg,ItemId::Tailwind};
    return table[int(kind)];
}
enum class PowerType : int {Bolt,Missile,Ice,Shield};
struct PowerSpec {PowerType Type;const char* Name;double Range;int Count;double Reload,Duration,Flight;};
inline const PowerSpec& PowerOf(Kind kind){
    static constexpr PowerSpec arc{PowerType::Bolt,"Arc flash",75,2,12,1.15,0},freeze{PowerType::Ice,"Deep freeze",23,2,12,2.2,0},cut{PowerType::Bolt,"Power cut",58,2,12,1.5,0};
    static constexpr PowerSpec table[KindCount]={arc,arc,{PowerType::Missile,"Longshot",150,1,12,0,.94},freeze,freeze,freeze,cut,cut,{PowerType::Bolt,"Chain bolt",46,3,11,1,0},{PowerType::Missile,"Comet missile",105,1,10,0,.78},
        {PowerType::Ice,"Ice wave",32,3,14,1.8,0},{PowerType::Shield,"Bubble shield",0,0,10,3,0},{PowerType::Bolt,"Storm wing",64,2,11,1.2,0}};
    return table[int(kind)];
}
struct ItemState {double Wait=0,Active=0,Stun=0;int Uses=0,Hits=0;uint32_t Struck=0;ItemId Held=ItemId::Afterburner,Firing=ItemId::Afterburner;};
struct PowerState {double Wait=0,Shield=0,Pulse=0,Shock=0,Ice=0,Immune=0;int Uses=0,Hits=0,Blocks=0,Incoming=0;};

struct Racer {
    int Index=0;Kind Model=Kind::McLaren;Vehicle V;
    Vec3 Pos;Quat Rotation;Vec3 Omega;double Yaw=0,Speed=0,Steer=0,Slide=0,LateralSpeed=0,Kick=0,DriftDistance=0;Skid Slip;Motion Body;
    int Idx=0;double S=0,PreviousS=0,Lat=0;
    int Lap=0,SectorMask=0;double LapStart=0,Best=0,LastLap=0,Total=0;bool bFinished=false,bWrongWay=false,bScraping=false;
    // Rivals only
    double Skill=1,GripPart=1,LaneBase=0,Phase=0,PassSide=0;int PassTarget=-1;
    // For drawing: brake lamps, steered angle and wheel turns
    double Braking=0,WheelAngle=0,SpinFront=0,SpinRear=0;
    ItemState Item;PowerState Power;
    double Drift() const {return Slip.Angle;}
    double Progress(double length) const {return Lap*length+S;}
};
/** Engine power left after a bolt or ice hit. */
inline double EnginePart(const Racer& p){return p.Power.Shock>0?0:1-.88*std::min(1.,p.Power.Ice/.8);}
inline double SteeringPart(const Racer& p){return 1-.68*std::min(1.,p.Power.Ice/.8);}
inline Footprint FootprintOf(const Racer& p){
    const Vehicle& v=p.V;const double x=std::cos(p.Yaw),z=-std::sin(p.Yaw),offset=(v.Nose-v.Tail)/2,yaw=p.Yaw+p.Drift(),side=p.Body.Side+p.Slide*.6+p.LateralSpeed;
    return {p.Pos.X+z*offset,p.Pos.Z-x*offset,v.HalfWidth,(v.Nose+v.Tail)/2,v.Tall,p.Pos.Y,v.Mass,x,z,z,-x,-std::sin(yaw)*p.Speed+x*side,-std::cos(yaw)*p.Speed+z*side};
}
inline bool Activate(Racer& p){
    ItemState& s=p.Item;if(s.Wait>0||s.Stun>0||p.Body.bAir||p.bFinished||p.Speed<0)return false;
    const ItemSpec& item=SpecOf(s.Held);s.Firing=s.Held;s.Wait=item.Reload;s.Active=item.Seconds;s.Struck=0;++s.Uses;return true;
}
inline void StepItem(Racer& p,double dt){
    ItemState& s=p.Item;if(s.Active>0&&!p.Body.bAir&&p.Speed>=0&&p.Speed<p.V.Top)p.Speed=std::min(p.V.Top,p.Speed+SpecOf(s.Firing).Power*std::min(dt,s.Active));
    s.Active=std::max(0.,s.Active-dt);s.Wait=std::max(0.,s.Wait-dt);s.Stun=std::max(0.,s.Stun-dt);
}
inline bool Strike(Racer& p,bool egg,double side){
    if(p.Item.Stun>0||p.Body.bAir||p.bFinished)return false;
    p.Item.Stun=egg?1.6:1.2;++p.Item.Hits;p.Speed*=egg?.64:.79;p.Body.Rear=std::min(1.,p.Body.Rear+(egg?.95:.48));p.Body.Spin=side*(egg?.96:.42);p.Body.Side=side*(egg?3.5:1.6);p.Body.Flash=1.5;p.Body.LastHit=egg?"EGG SLIP":"FLAME HIT";return true;
}
inline bool InJet(const Racer& source,const Racer& target){
    const double x=target.Pos.X-source.Pos.X,z=target.Pos.Z-source.Pos.Z,s=std::sin(source.Yaw),c=std::cos(source.Yaw),back=x*s+z*c-source.V.ExhaustZ;
    return back>0&&back<SpecOf(source.Item.Firing).Reach+target.V.Base*.5&&std::abs(x*c-z*s)<1.25+back*.125&&std::abs(source.Pos.Y-target.Pos.Y)<1.75;
}

/** What happened in a step, for sound, light and pictures. A and B are racer indices. */
struct Event {
    enum class Type : int {Crash,Land,Jump,ItemFired,EggDropped,EggHit,JetHit,PowerCast,PowerHit,PowerBlocked,Arc,MissileWarning,MissileMissed,BoxTaken,Lap,Finished,Rescue};
    Type What=Type::Crash;int A=0,B=-1;Vec3 At{},Normal{};double Force=0;
};
}
