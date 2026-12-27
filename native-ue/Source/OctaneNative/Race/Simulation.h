#pragma once
// A whole Fun race: the player's car, the rivals, contacts, items, laps and places. Port of src/race/simulation.js and
// src/render/item-effects.js. One call to Step is one fixed tick. Racer 0 is the player.
#include "Boxes.h"
#include "Powers.h"
#include "Progress.h"
#include <string>
namespace Race {
struct DriverInput {double Throttle=0,Brake=0,Steer=0;bool bHandbrake=false;};
struct Level {double Pace,Throttle,Reaction;};
inline const Level& LevelOf(int difficulty){static constexpr Level table[]={{.74,.67,1.25},{.90,.88,1.65},{.98,.97,2.05},{1.045,1,2.45}};return table[std::max(0,std::min(3,difficulty))];}
inline const char* DriverName(int rival){static constexpr const char* names[]={"M. Storm","L. Viper","K. Blaze","S. Nitro","D. Rocket","R. Quinn","J. Vega","F. Birch","T. Swiftwind","P. Skipper"};return names[rival%10];}

/** Small repeatable generator, so the same seed gives the same race. */
class Random {
public:
    explicit Random(uint32_t seed=1):State(seed*2654435769u+1){}
    double Next(){State+=0x6D2B79F5u;uint32_t t=State;t=(t^(t>>15))*(t|1u);t^=t+(t^(t>>7))*(t|61u);return double((t^(t>>14)))/4294967296.;}
    int Below(int count){return std::min(count-1,int(Next()*count));}
private:
    uint32_t State;
};
struct Egg {int Owner=0;double Life=0,Start=0,Speed=0,Lat=0;Vec3 At;double Turn=0,Yaw=0;bool Landed() const {return Age()>=.52;}double Age() const {return 9-Life;}};
/** A box on the road holds one random item, ready to use. The web game has none; cars there only have their own item. */
struct ItemBox {double S=0,Lat=0,Wait=0,Yaw=0;Vec3 At;};
struct GridSlot {double S,Lat;};

class Simulation {
public:
    static constexpr double BoxReload=4;
    Rules Rule;Track Road;std::vector<Racer> Racers;Level Skill=LevelOf(1);Powers Special;std::vector<Egg> Eggs;std::vector<ItemBox> Boxes;std::vector<Event> Events;Random Dice{1};
    double Time=0,Shake=0;int Place=1;bool bAssist=false,bFinished=false,bItems=true;
    /** Second model: the player's car is moved by Simcade and only takes part in contacts, places and laps. */
    bool bSimcadePlayer=false;Progress Checked;

    Simulation():Special(Racers,Road.Length,[this](Event::Type what,int a,int b){OnPower(what,a,b);}){}
    Simulation(const Simulation&)=delete;Simulation& operator=(const Simulation&)=delete;

    /** Call before SetField: grip of the cars and the planned speed of the rivals follow the weather. */
    void SetRain(bool rain){const Rules next=Rule.In(rain);if(next.bWet==Rule.bWet)return;Rule=next;Road.PlanSpeed(Rule);}
    /** Player first, then the rivals from the front of the grid. */
    void SetField(const std::vector<Kind>& kinds,int difficulty){
        Skill=LevelOf(difficulty);Racers.clear();Racers.resize(kinds.size());
        for(size_t i=0;i<kinds.size();++i){
            Racer& p=Racers[i];p.Index=int(i);p.Model=kinds[i];p.V=OnSurface(p.Model,Rule.bGravel,Rule.bSnow);if(Rule.bWet){p.V.Mu*=WetGrip;p.V.BrakeMu*=WetGrip;p.V.Launch*=WetGrip;}
            if(i){p.Skill=Skill.Pace*(1-.012*double(i-1));p.GripPart=std::min(1.,std::sqrt(LimitsOf(p.V,40).Lateral/Rule.LateralGrip));}
        }
    }
    /** slots[0] belongs to the player. startLap -1 puts the grid behind the line: crossing it starts lap one. */
    void Reset(const std::vector<GridSlot>& slots,uint32_t seed,int startLap=0){
        Dice=Random(seed);Time=Shake=0;bFinished=false;Eggs.clear();Events.clear();Special.bAllowed=bItems;Special.Reset();
        for(Racer& p:Racers){
            const GridSlot& at=slots[p.Index];Racer fresh;fresh.Index=p.Index;fresh.Model=p.Model;fresh.V=p.V;fresh.Skill=p.Skill;fresh.GripPart=p.GripPart;fresh.Power=p.Power;p=std::move(fresh);
            Stand(p,at.S,at.Lat);p.LaneBase=at.Lat;p.Phase=p.Index?Dice.Next()*6.28:0;p.Lap=startLap;p.Item.Wait=p.Index?3+p.Index*.67:0;p.Item.Held=p.Item.Firing=ItemOf(p.Model);
        }
        for(ItemBox& b:Boxes)b.Wait=0;
        Checked.Setup(Road.Length,Rule.Sectors,Road.Ds);Checked.Reset(Racers[0].S);Rank();
    }
    /** Puts a car on the road, standing still. Laps, items and timers stay. */
    void Stand(Racer& p,double s,double lateral,double speed=0){
        s=std::fmod(s+Road.Length,Road.Length);const Track::Pose pose=Road.At(s,lateral);p.Pos=pose.Pos;p.Yaw=pose.Yaw;p.Idx=Road.IndexAt(s);p.S=p.PreviousS=s;p.Lat=lateral;p.Speed=speed;
        p.Steer=p.Slide=p.LateralSpeed=p.Kick=p.DriftDistance=0;p.Slip={};p.Body={};p.Omega={};p.bScraping=p.bWrongWay=false;p.Body.bPlaced=true;p.Body.Y=p.Pos.Y;p.Body.Pitch=std::atan(Road.RoadAt(s).Grade);p.PassTarget=-1;Orient(p,p.Index?pose.Roll:0);
    }
    /** Equal rows of boxes along the lap, away from the start and from jumps. */
    void PlaceBoxes(double spacing,int perRow){
        Boxes.clear();const int rows=std::max(1,int(Road.Length/spacing));
        for(int row=0;row<rows;++row){
            double s=(row+.5)*Road.Length/rows;for(const Jump& j:Road.Jumps)if(std::abs(s-j.At)<j.Half+12)s=j.At-j.Half-14;
            const double width=(Rule.HalfWidth-1.9)*2;for(int k=0;k<perRow;++k){const double lat=perRow>1?-width/2+width*k/(perRow-1):0;const Track::Pose at=Road.At(s,lat);Boxes.push_back({s,lat,0,at.Yaw,at.Pos});}
        }
    }

    /** One tick of a race in which the player drives the Fun model. */
    void Step(double dt,const DriverInput& input){
        Time+=dt;MovePlayer(Racers[0],dt,input);for(size_t i=1;i<Racers.size();++i)MoveRival(Racers[i],dt);
        Collide();UpdateItems(dt);Rank();Shake*=std::exp(-3.5*dt);
    }
    /** One tick with a Simcade player. `before` and `after` are the car around its own step; returns the impulses to give it. */
    struct SimcadePush {Vec3 Impulse,Point,Correction;double ImpactSpeed;};
    std::vector<SimcadePush> StepAround(double dt,const RigidState& before,const RigidState& after,double forwardSpeed,double slip){
        Time+=dt;Racer& me=Racers[0];const double travel=(after.Position-before.Position).Length();std::vector<RigidState> old(Racers.size());old[0]=before;SyncSimcade(after,forwardSpeed,slip);
        for(size_t i=1;i<Racers.size();++i){Racer& p=Racers[i];old[i]=RigidOf(p);const Quat q=p.Rotation;const double way=Road.At(p.S,p.Lat).Yaw;MoveRival(p,dt);p.Omega=TurnRate(q,p.Rotation,dt);
            // A hit shows in the drawn pose at once. Taken as a turn rate, that jump made the next contact many times harder, so use the real one.
            p.Omega.Y=std::remainder(Road.At(p.S,p.Lat).Yaw-way,2*Pi)/dt+p.Body.Spin;}
        std::vector<SimcadePush> pushes;RigidState car=after;
        for(size_t i=0;i<Racers.size();++i)for(size_t j=i+1;j<Racers.size();++j){
            const RigidState a=i?RigidOf(Racers[i]):car,b=RigidOf(Racers[j]);const auto reach=[](const RigidState& s){return std::sqrt(s.Width*s.Width+s.Height*s.Height+s.Length*s.Length)/2+s.Height/2;};
            const Vec3 gap=a.Position-b.Position;const double limit=reach(a)+reach(b)+(a.Position-old[i].Position).Length()+(b.Position-old[j].Position).Length();if(gap.Dot(gap)>limit*limit)continue;
            const PairHit hit=CollidePair(old[i],a,old[j],b);if(!hit.bHit)continue;
            const Vec3 move=hit.Normal*hit.Separation;const double share=b.Mass/(a.Mass+b.Mass);
            if(i)Push(Racers[i],hit.Impulse,hit.PointA,move*share,dt);
            else{
                pushes.push_back({hit.Impulse,hit.PointA,move*share,hit.ImpactSpeed});const Vec3 m=car.Rotation.Unrotate((hit.PointA-car.Com).Cross(hit.Impulse));
                car.Velocity=car.Velocity+hit.Impulse*(1/car.Mass);car.Omega=car.Omega+car.Rotation.Rotate({m.X/car.Inertia.X,m.Y/car.Inertia.Y,m.Z/car.Inertia.Z});car.Position=car.Position+move*share;car.Com=car.Com+move*share;
            }
            Push(Racers[j],hit.Impulse*-1,hit.PointB,move*(share-1),dt);const double severity=std::min(23.,hit.ImpactSpeed);
            if(severity>1.05&&IsNewImpact(Racers[i].Body,int(j),Time)){Events.push_back({Event::Type::Crash,int(i),int(j),hit.Point,hit.Normal,severity});if(!i)Shake=std::max(Shake,std::min(.65,.08+severity*.032));}
        }
        const bool legal=std::abs(me.Lat)<=Rule.HalfWidth&&std::abs(me.Pos.Y-Road.Pos[me.Idx].Y)<3;const Vec3& t=Road.Tan[me.Idx];const double flat=std::hypot(after.Velocity.X,after.Velocity.Z);
        me.bWrongWay=flat>5&&after.Velocity.X*t.X+after.Velocity.Z*t.Z<-.25*flat;
        const Progress::Passed passed=Checked.Observe(me.S,legal,travel,me.Lap>0);if(passed==Progress::Passed::Lap||(me.Lap<0&&passed==Progress::Passed::Nothing&&CrossedStart(me)))PlayerLap(me);else if(passed==Progress::Passed::Reverse&&me.Lap>0)--me.Lap;
        me.PreviousS=me.S;for(size_t i=0;i<Racers.size();++i)StepItem(Racers[i],dt);Rank();Shake*=std::exp(-3.5*dt);return pushes;
    }

    /** Fires the held item. False while it recharges, in the air or after a hit. */
    bool UseItem(Racer& p){
        if(!bItems||!Activate(p))return false;
        if(SpecOf(p.Item.Firing).bEgg){
            if(Eggs.size()>=8)Eggs.erase(Eggs.begin());Egg e;e.Owner=p.Index;e.Life=9;e.Start=p.S-1.3;e.Speed=p.Speed;e.Lat=p.Lat;e.Yaw=p.Yaw;e.At=Road.At(e.Start,p.Lat).Pos;e.At.Y+=.46;Eggs.push_back(e);
            Events.push_back({Event::Type::EggDropped,p.Index,-1,e.At});
        }else Events.push_back({Event::Type::ItemFired,p.Index,-1,p.Pos});
        p.Item.Held=ItemOf(p.Model);return true;
    }
    /** Handbrake tap: starts a slide even when the key was down for less than one frame. */
    void Kick(){if(!bAssist&&!bFinished&&Racers[0].Speed>=DriftMinSpeed)Racers[0].Kick=.15;}
    std::vector<int> Order() const {
        std::vector<int> order;for(const Racer& p:Racers)order.push_back(p.Index);
        std::stable_sort(order.begin(),order.end(),[this](int a,int b){const Racer &p=Racers[a],&q=Racers[b];if(p.bFinished&&q.bFinished)return p.Total<q.Total;if(p.bFinished!=q.bFinished)return p.bFinished;return p.Progress(Road.Length)>q.Progress(Road.Length);});return order;
    }
    /** Pedals and steering of the self driving player. */
    DriverInput SelfDrive() const {return Follow(Racers[0]);}
    /** Metres from a forward to b along the lap; negative when b is behind. */
    double Gap(const Racer& a,const Racer& b) const {return std::fmod(b.S-a.S+1.5*Road.Length,Road.Length)-Road.Length*.5;}
    /** The motion of a Fun car as a rigid body, for contacts with a Simcade car. */
    RigidState RigidOf(const Racer& p) const {
        const double yaw=p.Index?Road.Yaw[p.Idx]:p.Yaw,travel=yaw+p.Drift(),side=p.Slide*.6+p.LateralSpeed+p.Body.Side;const Vehicle& v=p.V;RigidState s;s.Position=p.Pos;s.Rotation=p.Rotation;s.Omega=p.Omega;s.Mass=v.Mass;s.Width=v.Width;s.Height=v.Height;s.Length=v.Length;
        s.Velocity={-std::sin(travel)*p.Speed+std::cos(yaw)*side,p.Body.Vy,-std::cos(travel)*p.Speed-std::sin(yaw)*side};s.Com=p.Rotation.Rotate({0,v.Height/2,0})+p.Pos;
        s.Inertia={v.Mass*(v.Height*v.Height+v.Length*v.Length)/12,v.Mass*(v.Width*v.Width+v.Length*v.Length)/12,v.Mass*(v.Width*v.Width+v.Height*v.Height)/12};return s;
    }
    void Rank(){const double mine=Racers[0].Progress(Road.Length);Place=1;for(size_t i=1;i<Racers.size();++i)Place+=Racers[i].Progress(Road.Length)>=mine;}
private:
    static Quat Turn(double pitch,double yaw,double roll){return Quat::FromAxisAngle({0,1,0},yaw)*Quat::FromAxisAngle({1,0,0},pitch)*Quat::FromAxisAngle({0,0,1},roll);}
    void Orient(Racer& p,double roll){p.Rotation=Turn(p.Body.Pitch,p.Yaw,roll);}
    static Vec3 TurnRate(const Quat& from,const Quat& to,double dt){
        Quat d=(to*Quat{-from.X,-from.Y,-from.Z,from.W}).Normalized();if(d.W<0)d={-d.X,-d.Y,-d.Z,-d.W};const Vec3 axis{d.X,d.Y,d.Z};const double n=axis.Length();return n>0&&dt>0?axis*(2*std::atan2(n,d.W)/(n*dt)):Vec3{};
    }
    bool CrossedStart(const Racer& p) const {return p.S-p.PreviousS<-Road.Length/2;}

    #include "Player.inl"
    #include "Rivals.inl"
    #include "Items.inl"
};
}
