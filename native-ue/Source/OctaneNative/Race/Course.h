#pragma once
// Makes the road of the race model from a baked circuit: the web game's sample spacing, zero at the painted start line,
// and the real barriers instead of the web's fixed limit.
#include "../Simcade/Circuit.h"
#include "Simulation.h"
#include <cstring>
namespace Race {
/** Where the start line is painted, in metres along the baked circuit. */
constexpr double StartLine=14.75;
/** Centre of the car to the barrier when its side touches. */
constexpr double WallMargin=1.05,TyreWall=.9;
struct Hump {int Sample;double Rise,Half;};
struct CourseShape {const char* Key;int Samples;std::vector<Hump> Humps;};
inline const CourseShape& ShapeOf(const char* key){
    static const CourseShape list[]={
        {"",720,{}},
        {"blossom",720,{{40,2.3,28},{200,2.4,29},{420,2.15,26},{610,2.6,30}}},
        {"forest",720,{{385,2.55,29},{555,2.1,25},{698,2.25,27}}},
        {"mesa",720,{{88,2.65,31},{212,2.3,30},{311,2.85,33},{415,2.4,31},{579,2.55,32}}},
        {"alpine",1920,{{104,2.35,27},{316,2.6,29},{459,2.2,26},{779,2.35,27},{1320,2,25},{1667,2.35,27}}}};
    for(const CourseShape& s:list)if(!std::strcmp(s.Key,key))return s;return list[0];
}
/** Race distance (zero at the start line) to baked distance and back. */
inline double ToCircuit(const Simcade::Circuit& c,double s){return std::fmod(s+StartLine+c.Length,c.Length);}
inline double FromCircuit(const Simcade::Circuit& c,double along){return std::fmod(along-StartLine+c.Length,c.Length);}
inline void LoadCourse(Simulation& race,const Simcade::Circuit& c,const char* key,int laps){
    const CourseShape& shape=ShapeOf(key);const int n=shape.Samples;race.Rule=Rules::For(c.RoadHalf,c.Road!=Simcade::RoadKind::Asphalt,c.Road==Simcade::RoadKind::Snow);race.Rule.Laps=laps;
    std::vector<Vec3> points(n);race.Road.WallLeft.assign(n,0);race.Road.WallRight.assign(n,0);
    const auto wall=[](float barrier,float trap){return barrier-(trap>.75f?TyreWall:0)-WallMargin;};
    for(int i=0;i<n;++i){
        const double f=ToCircuit(c,i*c.Length/n)/c.Step;const int k=int(f);const double t=f-k;const Vec3 a=c.Point(k),b=c.Point(k+1);points[i]=a+(b-a)*t;
        double left=1e9,right=1e9;const int reach=int(std::ceil(c.Length/n/c.Step/2));
        for(int j=k-reach;j<=k+reach;++j){const auto& s=c.At(j);left=std::min(left,double(wall(s.BarrierLeft,s.GravelLeft)));right=std::min(right,double(wall(s.BarrierRight,s.GravelRight)));}
        race.Road.WallLeft[i]=float(left);race.Road.WallRight[i]=float(right);
    }
    std::vector<Jump> jumps;for(const Hump& h:shape.Humps)jumps.push_back({FromCircuit(c,double(h.Sample)/n*c.Length),h.Rise,h.Half});
    race.Road.Build(std::move(points),c.Length,std::move(jumps),race.Rule);
}
/** The painted boxes: the front of slot 0 stands 9 m after station zero, then one every 8 m, right and left in turn. */
inline GridSlot SlotOf(int slot,double nose){return {9.-8.*slot-nose-StartLine,slot==0?0:slot%2?-3.1:3.1};}
/** Highest sensible speed behind the traffic ahead, for the self driving Simcade car. For a much slower car it also looks at the lane
    that the racing line takes where the two meet, not only at the lane of this moment. In the wet it leaves more room. */
inline double SpeedBehind(const Simulation& race,const Simcade::Circuit& track,bool bWet){
    const Racer& me=race.Racers[0];const double closing=bWet?.3:.6;double limit=1e9;
    for(const Racer& p:race.Racers){
        const double ahead=race.Gap(me,p),faster=me.Speed-p.Speed;if(&p==&me||ahead<=0||ahead>=6+me.Speed*1.6)continue;
        bool bInTheWay=std::abs(p.Lat-me.Lat)<2.4;
        if(!bInTheWay&&faster>9){
            const double meet=std::min(me.Speed*ahead/faster,me.Speed*3);
            bInTheWay=std::abs(p.Lat-track.At(int(ToCircuit(track,me.S+meet)/track.Step)).Line*.8)<2.4;
        }
        if(bInTheWay)limit=std::min(limit,std::max(0.,p.Speed)+std::max(0.,ahead-7.5)*closing);
    }
    return limit;
}
}
