#pragma once
// Pure C++ kernel; no dependency on Unreal. SI units, fixed 120 Hz, tested in cloud.
#include <algorithm>
#include <cmath>
namespace Octane {
struct Input { double Throttle=0, Brake=0, Steer=0; };
struct State { double X=0,Y=0,Yaw=0,Speed=0,Steering=0,WheelSpin=0,Rpm=3500; int Gear=1; };
struct Tuning {
    double Mass=800, Wheelbase=3.6, WheelRadius=.3635, MaxSpeed=95;
    double Power=570000, BrakeForce=16800, Drag=.75, Downforce=3.4, TireMu=1.6;
};
constexpr double StepSeconds=1.0/120.0;
inline void Reset(State& s,double x,double y,double yaw){s=State{};s.X=x;s.Y=y;s.Yaw=yaw;}
inline void Step(State& s,Input in,const Tuning& t=Tuning{},double dt=StepSeconds) {
    in.Throttle=std::clamp(in.Throttle,0.,1.);in.Brake=std::clamp(in.Brake,0.,1.);in.Steer=std::clamp(in.Steer,-1.,1.);
    const double v=std::max(0.,s.Speed),down=t.Downforce*v*v;
    double engine=std::min(t.Power/std::max(10.,v),12500.);
    double limit=t.TireMu*(t.Mass*9.81+down);
    const double a=(std::min(engine,limit)*in.Throttle-std::min(t.BrakeForce+down*.45,limit)*in.Brake-t.Drag*v*v-110.)/t.Mass;
    s.Speed=std::clamp(v+a*dt,0.,t.MaxSpeed);
    const double maxAngle=.48/(1.+v*.043);
    double target=in.Steer*maxAngle;
    s.Steering+=std::clamp(target-s.Steering,-1.9*dt,1.9*dt);
    const double maxLat=std::min(42.,limit/t.Mass);
    double yawrate=s.Speed*std::tan(s.Steering)/t.Wheelbase;
    yawrate=std::clamp(yawrate,-maxLat/std::max(1.,s.Speed),maxLat/std::max(1.,s.Speed));
    s.Yaw=std::remainder(s.Yaw+yawrate*dt,2*3.141592653589793);
    s.X+=std::cos(s.Yaw)*s.Speed*dt;s.Y+=std::sin(s.Yaw)*s.Speed*dt;
    s.WheelSpin=std::fmod(s.WheelSpin+s.Speed*dt/t.WheelRadius,2*3.141592653589793);
    const double gh[]={0,16,28,40,53,65,76,87,95};
    while(s.Gear<8&&s.Speed>gh[s.Gear])++s.Gear;
    while(s.Gear>1&&s.Speed<gh[s.Gear-1]-2.5)--s.Gear;
    s.Rpm=std::clamp(3900.+(s.Speed-gh[s.Gear-1])/std::max(1.,gh[s.Gear]-gh[s.Gear-1])*8500.,3500.,12500.);
}
}
