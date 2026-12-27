#pragma once
// Fun driving: the cars and their handling. Same numbers as src/race/vehicle-physics.mjs and src/vehicles/catalog.js in the web game.
// Web space: X right, Y up, -Z forward, metres, seconds, radians. Yaw 0 looks along -Z.
#include "../Simcade/Math.h"
#include <cstring>
#include <limits>
namespace Race {
using Simcade::Clamp;using Simcade::Lerp;using Simcade::Pi;using Simcade::Quat;using Simcade::Sign;using Simcade::Vec3;
constexpr double Gravity=9.80665,AirDensity=1.225;
enum class Kind : int {McLaren,F1,Ferrari,Puma,Skoda,Polo,Mazda6,Polo2009,Golf,Comet,Manta,Duck,Pelican,Count};
constexpr int KindCount=int(Kind::Count);

struct Vehicle {
    const char* Key;
    double Mass,Kw,Top,Mu,Launch,BrakeMu,Cda,Aero,Base,Angle,Steer,Roll,TireFront,TireRear;int Gears;
    double Length,Width,Height,WheelX,WheelFront,WheelRear;      // wheel positions along Z: front is negative
    double ExhaustX,ExhaustY,ExhaustZ;
    double HalfWidth,Nose,Tail,Tall;                            // contact box around the art origin
    bool bLoose=false;
};
inline const Vehicle& VehicleOf(Kind kind){
    static constexpr Vehicle table[KindCount]={
        {"mclaren",798,735,96,1.65,1.16,1.85,1.05,1.36,3.6,.31,8.5,.007,.36,.36,8,5.498,2,1.133,.7875,-1.78,1.82,0,.5,2.5,.995,2.92,2.57,1.08},
        {"f1",798,735,96,1.65,1.16,1.85,1.05,1.36,3.6,.31,8.5,.007,.36,.36,8,5.625,2,1.134,.7875,-1.78,1.82,0,.5,2.5,.995,2.92,2.57,1.08},
        {"ferrari",1570,610,92,1.14,1.06,1.27,.74,.12,2.6,.49,6.5,.012,.35,.36,8,4.565,1.958,1.187,.804,-1.31,1.29,0,.574,2.35,.99,2.28,2.28,1.2},
        {"puma",1260,235,59,1.1,.94,1.19,.85,.16,2.6,.53,7.6,.016,.323,.323,5,4.289,1.875,1.43,.813,-1.305,1.295,0,.33,1.91,.94,2.28,2.01,1.43},
        {"skoda",1310,210,55,1.12,.9,1.18,.85,.13,2.47,.55,7.3,.017,.322,.322,5,3.994,1.82,1.43,.786,-1.143,1.327,.47,.28,1.94,.91,1.997,1.997,1.43},
        {"polo",1280,234,200/3.6,1.14,.97,1.22,.82,.16,2.48,.58,8.3,.015,.303,.303,6,3.976,1.82,1.356,.805,-1.1,1.38,.48,.38,1.93,.91,1.988,1.988,1.356},
        {"mazda6",1437,120,201/3.6,.96,.53,1,.65,0,2.675,.49563014534894867,4.7,.013,.31595,.31595,5,4.67,1.78,1.435,.77,-1.39,1.285,.621,.24,2.266,.8905,2.3725,2.3725,1.44},
        {"polo2009",1168,63,172/3.6,.91,.4,.92,.634,0,2.46,.5331187533364496,4.3,.013,.29775,.29775,6,3.916,1.65,1.465,.7175,-1.23,1.23,.4,.24,1.85,.825,1.958,1.958,1.465},
        {"golf",1430,180,69.4,1.03,.61,1.08,.69,0,2.63,.57,5.8,.012,.325,.325,7,4.287,1.789,1.463,.758,-1.34,1.291,.621,.24,2.15,.91,2.13,2.12,1.43},
        {"comet",690,328,82,1.25,.99,1.32,.72,.47,1.86,.46,8.1,.012,.267,.31,6,3.261,2.052,1.77,.812,-.93,.93,.349,.35,1.51,.97,1.67,1.53,1.77},
        {"manta",810,410,88,1.17,1.06,1.29,.69,.65,2.06,.41,7.8,.013,.28,.32,7,3.582,2.12,1.77,.856,-1.03,1.03,.349,.35,1.67,1.04,1.86,1.65,1.77},
        {"duck",798,735,96,1.65,1.16,1.85,1.05,1.36,3.6,.31,8.5,.007,.15,.17,8,2.222,1.26,1.737,.54,-.59,.56,0,.5,.9,.65,.99,.94,1.68},
        {"pelican",157,61,92,1.14,1.06,1.27,.074,.12,1.58,.49,6.5,.012,.41,.41,8,2.721,1.06,2.578,.41,-.79,.79,0,.6,1.12,.435,1.22,1.19,2.55}};
    return table[int(kind)];
}
/** Kind::Count when the key is unknown. */
inline Kind KindOf(const char* key){for(int i=0;i<KindCount;++i)if(!std::strcmp(VehicleOf(Kind(i)).Key,key))return Kind(i);return Kind::Count;}
inline bool IsRally(Kind k){return k==Kind::Puma||k==Kind::Skoda||k==Kind::Polo;}

/** Handling on the course's road. Rally cars keep more grip on loose roads. */
inline Vehicle OnSurface(Kind kind,bool gravel,bool snow){
    Vehicle v=VehicleOf(kind);if(!gravel)return v;
    v.bLoose=true;
    // Match the browser's Fun-only loose-road tuning for the fantasy racers.
    if(kind==Kind::Comet||kind==Kind::Manta){
        const bool red=kind==Kind::Comet;
        v.Mu=snow?(red?.97:.91):(red?1.12:1.05);
        v.BrakeMu=snow?(red?1.04:.98):(red?1.20:1.14);
        v.Launch=snow?(red?.78:.82):(red?.88:.93);
        v.Top=snow?(red?45:48):(red?58:61);
        v.Angle=red?.58:.54;v.Steer=red?10.2:9.4;
        v.Aero*=snow?.21:.27;v.Roll+=snow?.034:.026;return v;
    }
    const bool ready=IsRally(kind);
    if(snow){
        v.Mu=ready?.78:std::min(.57,v.Mu*.58);v.BrakeMu=ready?.82:std::min(.61,v.BrakeMu*.59);v.Launch=ready?.72:std::min(.5,v.Launch*.61);v.Aero*=.21;v.Roll+=.034;return v;
    }
    v.Mu=ready?.92:std::min(.70,v.Mu*.7);v.BrakeMu=ready?.93:std::min(.74,v.BrakeMu*.71);v.Launch=ready?.81:std::min(.61,v.Launch*.69);v.Aero*=.27;v.Roll+=.026;return v;
}
struct Limits {double Lateral,Brake;};
inline Limits LimitsOf(const Vehicle& v,double speed){const double r=speed/80,load=Gravity+v.Aero*Gravity*(r*r);return {v.Mu*load,v.BrakeMu*load};}
/** Largest turn rate at this speed: the steering lock when slow, tyre grip when fast. */
inline double SteerYaw(const Vehicle& v,double speed){const double s=std::abs(speed);return std::min(s*std::tan(v.Angle)/v.Base,LimitsOf(v,s).Lateral/std::max(3.,s));}
inline double Accelerate(const Vehicle& v,double s,double throttle,double brake,double dt,double lateralUse=0,double grade=0){
    const double use=Clamp(lateralUse,0,1),reserve=std::sqrt(1-.77*(use*use)),drag=Gravity*v.Roll+.5*AirDensity*v.Cda*s*s/v.Mass;
    const double crawl=Clamp(grade*10,0,1)*Clamp((9-s)/5,0,1),launch=v.Launch+std::max(0.,std::min(.32,v.Mu)-v.Launch)*crawl;
    const double engine=std::min(launch*Gravity,v.Kw*860/v.Mass/std::max(4.,s)),limiter=Clamp((v.Top-s)/std::max(1.5,v.Top*.045),0,1),braking=LimitsOf(v,s).Brake*brake;
    return Clamp(s+(engine*limiter*throttle*reserve-braking*reserve-drag-Gravity*grade)*dt,0,v.Top);
}

constexpr double DriftMinSpeed=10,DriftMaxAngle=.63;
/** Rotation of the body against its travel direction. Positive: nose right, tail left. */
struct Skid {double Angle=0,Rate=0,Lock=0,Lateral=0;};
struct DriftResult {Skid State;double Speed,Arc;};
inline DriftResult DriftStep(const Vehicle& v,double speed,const Skid& from,double steer,double input,double throttle,bool handbrake,double dt){
    double angle=from.Angle,rate=from.Rate,lock=from.Lock,arc=0,lateral=0;
    const int count=std::max(1,int(std::ceil(dt*120-1e-8)));const double h=dt/count,response=Clamp(std::sqrt(2.56/v.Base)*(.68+.32*v.Steer/7.6),.62,1.1);
    for(int i=0;i<count;++i){
        const double side=angle!=0?Sign(angle):Sign(input);const bool counter=input*side<0,grab=handbrake&&!counter&&speed>=DriftMinSpeed&&(input!=0||angle!=0);
        lock+=((grab?1:0)-lock)*(1-std::exp(-h*(grab?29:16)));
        const double rolling=Clamp((speed-5)/9,0,1),pace=Clamp((speed-10)/27,0,1),alignment=Clamp(steer*side,0,1);
        const double power=counter?0:throttle*alignment*Clamp(std::abs(angle)/.21,0,1),drive=(.27+.23*pace)*power*response,release=counter?0:lock*(.58+.13*pace)*(.68+.32*alignment);
        const double moment=side*rolling*(drive*(1-lock)+release)*(v.bLoose?1:.84),frequency=(grab?17:counter?14:throttle==0?10.6:input!=0?7.1:4.3)*response,damping=grab?.76:counter?.94:.89;
        const double acceleration=(moment-angle)*frequency*frequency-2*damping*frequency*rate,limit=(counter?2.65:3.35)*response;
        rate=Clamp(rate+h*acceleration,-limit,limit);angle+=rate*h;
        if(std::abs(angle)>DriftMaxAngle){angle=Sign(angle)*DriftMaxAngle;rate=0;}
        if(!grab&&(angle*side<0||(std::abs(angle)<.004&&std::abs(rate)<.071)))angle=rate=0;
        const double slip=angle/DriftMaxAngle,turn=Clamp(steer*(1-.52*std::abs(slip))+.74*slip,-1.1,1.1),angular=turn*SteerYaw(v,speed)*(1-.26*lock);
        lateral=angular*speed;arc+=angular*h;const double scrub=.18*slip*slip+.065*std::abs(slip);
        speed*=std::exp(-h*(.43*lock+scrub));if(speed<=5)angle=rate=lock=0;
    }
    return {{angle,rate,lock,lateral},speed,arc};
}

inline int GearFor(const Vehicle& v,double speed){return std::abs(speed)<.45?0:std::min(v.Gears,1+int(std::floor(std::pow(std::min(1.,std::abs(speed)/v.Top),.76)*v.Gears)));}
/** Engine speed as a part of the red line in the current gear. */
inline double EngineRev(const Vehicle& v,double speed){const double gear=std::max(1,GearFor(v,speed)),redline=v.Top*std::pow(gear/v.Gears,1/.76);return Clamp(std::abs(speed)/redline,0,1);}
inline double RpmOf(Kind kind,double rev){
    switch(kind){
    case Kind::Polo2009:return std::round(750+5500*rev);case Kind::Mazda6:return std::round(750+5750*rev);case Kind::Polo:return std::round(1450+6050*rev);case Kind::Skoda:return std::round(1250+5650*rev);
    case Kind::McLaren:return std::round(18+rev*122)*100;default:return std::round((.13+std::floor(rev*20)*.043)*(kind==Kind::F1||kind==Kind::Duck?14500:7800));
    }
}
}
