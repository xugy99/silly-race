// The parts of the race model that only exist natively, on a baked circuit: start behind the line, real barriers, item boxes
// and a Simcade player among rivals. Usage: race-course-test <Circuit.bin> <key>
#include "../Source/OctaneNative/Race/Course.h"
#include "../Source/OctaneNative/Simcade/Presets.h"
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <set>
using namespace Race;
static void Require(bool ok,const char* what){if(!ok){std::fprintf(stderr,"FAILED: %s\n",what);std::exit(1);}}
static std::vector<GridSlot> Slots(const Simulation& race){std::vector<GridSlot> list;const int n=int(race.Racers.size());for(int i=0;i<n;++i)list.push_back(SlotOf(i?i-1:n-1,race.Racers[i].V.Nose));return list;}
static void CheckRoad(const Simulation& race,const Simcade::Circuit& track){
    const Track& r=race.Road;double step=0,off=0;
    for(int i=0;i<r.N;++i){
        const auto at=track.Locate(-r.Pos[i].Z,r.Pos[i].X,int(ToCircuit(track,i*r.Ds)/track.Step));off=std::max(off,std::abs(at.Lateral));
        const double a=r.BaseHeight[(i+r.N-1)%r.N],b=r.BaseHeight[i],c=r.BaseHeight[(i+1)%r.N];step=std::max(step,std::abs(a-2*b+c));
        Require(r.WallLeft[i]>race.Rule.HalfWidth-1.5&&r.WallRight[i]>race.Rule.HalfWidth-1.5,"room up to the barrier");
    }
    std::printf("Road: %d samples every %.2f m, off centre %.3f m, height kink without jumps %.3f m\n",r.N,r.Ds,off,step);Require(off<.2,"samples on the centre line");Require(step<.5,"jumps are where the road has them");
}
int main(int argc,char** argv){
    Require(argc==3,"usage: race-course-test <Circuit.bin> <key>");std::ifstream file(argv[1],std::ios::binary);const std::vector<char> bytes{std::istreambuf_iterator<char>(file),{}};
    Simcade::Circuit track;Require(Simcade::Circuit::Parse(bytes.data(),bytes.size(),track),"circuit data");
    const std::vector<Kind> field{Kind::McLaren,Kind::F1,Kind::Ferrari,Kind::Puma,Kind::Duck,Kind::Pelican,Kind::Comet,Kind::Golf};
    {   // Fun race with boxes, self driving
        Simulation race;LoadCourse(race,track,argv[2],2);CheckRoad(race,track);race.SetField(field,2);race.PlaceBoxes(420,4);Require(race.Boxes.size()>=8,"boxes on the road");
        race.Reset(Slots(race),7,-1);Require(race.Place==8,"the player starts last");race.bAssist=true;int boxes=0,laps=0,finished=0;std::set<int> items;double wall=0;
        for(int i=0;i<120*900&&finished<8;++i){
            race.Step(1/120.,{});for(const Event& e:race.Events){boxes+=e.What==Event::Type::BoxTaken;laps+=e.What==Event::Type::Lap;finished+=e.What==Event::Type::Finished;if(e.What==Event::Type::BoxTaken)items.insert(int(race.Racers[e.A].Item.Held));}
            race.Events.clear();if(race.Racers[0].Item.Wait<=0)race.UseItem(race.Racers[0]);for(const Racer& p:race.Racers){Require(p.Pos.IsFinite(),"finite");wall=std::max(wall,std::abs(p.Lat));}
        }
        std::printf("Fun: %d boxes taken, %zu kinds of item, %d player laps, %d of 8 finished, player time %.1f s, best %.1f s, widest %.1f m\n",boxes,items.size(),laps,finished,race.Racers[0].Total,race.Racers[0].Best,wall);
        Require(boxes>10&&items.size()>6,"boxes give different items");Require(laps==2&&finished==8,"everybody finishes two laps");Require(race.Racers[0].Total>race.Racers[0].Best*1.9,"race time covers both laps");
        const auto order=race.Order();for(size_t i=1;i<order.size();++i)Require(race.Racers[order[i-1]].Total<=race.Racers[order[i]].Total,"result is sorted by time");
    }
    // Rain: only asphalt gets slippery, the self driven field is slower, and a dry race afterwards is the same as before.
    if(track.Road==Simcade::RoadKind::Asphalt){
        const auto total=[&](Simulation& race,bool rain){
            race.SetRain(rain);race.SetField(field,1);race.bItems=false;race.bAssist=true;race.Reset(Slots(race),7,-1);bool all=false;double wall=0;
            for(int i=0;i<120*900&&!all;++i){race.Step(1/120.,{});race.Events.clear();all=true;for(const Racer& p:race.Racers){all&=p.bFinished;wall=std::max(wall,std::abs(p.Lat));}}
            Require(all,"everybody finishes");double sum=0;for(const Racer& p:race.Racers)sum+=p.Total;return sum/double(race.Racers.size());
        };
        Simulation race;LoadCourse(race,track,argv[2],1);const double dry=total(race,false),grip=race.Racers[0].V.Mu,wet=total(race,true);
        Require(std::abs(race.Racers[0].V.Mu-grip*WetGrip)<1e-12&&std::abs(race.Rule.Brake-30*WetGrip)<1e-12,"wet grip");const double again=total(race,false);
        std::printf("Rain in Fun: mean time %.1f s dry, %.1f s wet\n",dry,wet);Require(wet>dry*1.02,"rain costs time");Require(again==dry,"dry is unchanged after rain");
    }else{Simulation race;LoadCourse(race,track,argv[2],1);race.SetRain(true);Require(!race.Rule.bWet,"loose roads keep their grip");}
    // Simcade player from the back of the grid. Several fields, because hard hits between cars only show in some of them.
    for(const bool bWet:{false,true})for(const int seed:{1,3,9,14,23}){
        if(bWet&&track.Road!=Simcade::RoadKind::Asphalt)continue;
        Simulation race;LoadCourse(race,track,argv[2],1);race.SetRain(bWet);race.SetField(field,1);race.bSimcadePlayer=true;race.bItems=false;race.Reset(Slots(race),seed,-1);
        Simcade::Vehicle car(Simcade::PresetFor(track.Road==Simcade::RoadKind::Asphalt?"mclaren":"puma","",track.Road));Simcade::CircuitGround ground;Simcade::RouteDriver driver;ground.Track=driver.Track=&track;ground.bWet=driver.bWet=bWet;
        const GridSlot at=SlotOf(7,race.Racers[0].V.Nose);const int start=int(ToCircuit(track,at.S)/track.Step);const auto q=track.Rotation(start);ground.Hint=start;car.ResetOnSurface(track.Point(start)+q.Rotate({at.Lat,0,0}),q,ground);
        const auto state=[&]{RigidState s;const auto& b=car.Chassis;s.Rotation=b.Rotation;s.Position=b.Position()-b.Rotation.Rotate({0,car.Car.NominalClearance,0});s.Velocity=b.Velocity;s.Omega=b.Omega;s.Com=b.Com;s.Mass=b.Mass;s.Inertia=b.Inertia;s.Width=car.Car.Width;s.Height=car.Car.Height;s.Length=car.Car.Length;return s;};
        int crashes=0,station=start,best=8;double hardest=0;bool lapped=false;
        for(int i=0;i<120*400&&!race.bFinished;++i){
            const RigidState before=state();Simcade::Controls in=driver.Drive(car);const double room=SpeedBehind(race,track,ground.bWet)-car.ForwardSpeed();in.Throttle=std::min(in.Throttle,Simcade::Clamp(.3+room*.25,0,1));if(room<-1)in.Brake=std::max(in.Brake,Simcade::Clamp((-room-1)*.2,0,1));
            car.Step(in,ground);ResolveBarrier(track,car,station);const RigidState after=state();
            for(const auto& p:race.StepAround(1/120.,before,after,car.ForwardSpeed(),0)){car.Chassis.ApplyImpulse(p.Impulse,p.Point);car.Chassis.Com=car.Chassis.Com+p.Correction;hardest=std::max(hardest,p.ImpactSpeed);}
            Require(car.IsHealthy(),"finite Simcade state");const auto p=car.Chassis.Position();station=track.Locate(-p.Z,p.X,station).Index;best=std::min(best,race.Place);
            for(const Event& e:race.Events){crashes+=e.What==Event::Type::Crash&&!e.A;lapped|=e.What==Event::Type::Lap;Require(e.What!=Event::Type::ItemFired&&e.What!=Event::Type::PowerCast,"no items in Simcade");}race.Events.clear();
        }
        std::printf("Simcade%s, seed %d: lap %.1f s, best place %d, %d contacts up to %.1f m/s\n",bWet?" in the wet":"",seed,race.Racers[0].Total,best,crashes,hardest);Require(race.bFinished&&lapped,"the Simcade player finishes the lap");Require(best<8,"the player passes a rival");Require(hardest<15,"no contact is harder than the difference in speed explains");
    }
}
