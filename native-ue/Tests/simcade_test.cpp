// Prints a trace of the native engine; simcade_parity.mjs replays it on the web engine and compares.
// Usage: trace <car> <setup> <mode 0-2> <surface index> <scenario 0-3>
#include "../Source/OctaneNative/Simcade/InputFilter.h"
#include "../Source/OctaneNative/Simcade/Presets.h"
#include <cstdio>
#include <cstdlib>
using namespace Simcade;
// The same four drives as in simcade_parity.mjs: starting speed, starting climb speed, seconds and inputs.
struct Drive {double Speed,Climb,Seconds;void (*Read)(double t,Controls& in);};
static const Drive Drives[]={
    {0,0,20,[](double t,Controls& in){ // full throttle, brake, swerve, handbrake, stop
        in.Throttle=t<7?1:t>9&&t<14?.6:0;in.Brake=t>7&&t<9?1:t>16?1:0;in.Steer=t>5&&t<6?.3:t>9.5&&t<11?-1:t>11&&t<12?1:t>13&&t<13.6?.7:0;in.Handbrake=t>13&&t<13.5?1:0;in.bStraightAero=t>3&&t<6.5;}},
    {22,0,7,[](double t,Controls& in){ // handbrake flick, slide on the throttle, catch it
        in.Throttle=t<4?.9:0;in.Steer=t<.2?0:t<1.8?.8:t<2.6?-.6:t<4?.9:0;in.Handbrake=(t>.3&&t<.4)||(t>2.7&&t<3.1)?1:0;if(t>1&&t<2)in.SlipTargetDeg=28;}},
    {12,0,10,[](double t,Controls& in){in.Brake=t<4?.35:t<7?1:0;in.Throttle=t>7?1:0;in.Steer=t>5&&t<6?.6:0;}}, // stop, reverse, drive off
    {25,5,5,[](double t,Controls& in){in.Throttle=t<.8||t>1.6?.7:0;in.Steer=t>.3&&t<.7?.4:t>2&&t<3?-.5:0;}}}; // fly, land, corner
int main(int argc,char** argv){
    if(argc!=6||!HasPreset(argv[1]))return 2;
    const int surface=std::atoi(argv[4]);const Drive& drive=Drives[std::atoi(argv[5])];
    const auto plane=[&](const Vec3& o,const Vec3& d,double reach){
        GroundHit h;const double t=-o.Y/d.Y;if(std::abs(d.Y)<1e-6||t<0||t>reach)return h;
        h.bHit=true;h.Distance=t;h.Point={o.X+d.X*t,0,o.Z+d.Z*t};h.Surface=SurfaceId(surface);return h;
    };
    Vehicle car(PresetFor(argv[1],argv[2],RoadKind::Asphalt));car.Mode=AssistMode(std::atoi(argv[3]));car.ResetOnSurface({},{},plane,drive.Speed);
    if(drive.Climb>0){car.Chassis.Velocity.Y=drive.Climb;car.Chassis.Omega={.4,.2,.3};}
    InputFilter filter;
    for(int i=0;i<120*drive.Seconds;++i){
        Controls in;drive.Read(i/120.,in);car.Step(filter.Update(in,car,{},StepSeconds),plane);
        if(i%12==0)std::printf("%d %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %d %.12g %.12g %.12g %d\n",i,car.Chassis.Position().X,car.Chassis.Position().Y,car.Chassis.Position().Z,car.SpeedKmh(),car.SideslipDeg(),car.Drive.Rpm,car.Tyres[0].SlipRatio,car.Tyres[2].SlipRatio,car.Drive.Gear,car.LateralG(),car.Wings.DownforceRear,car.Aids.YawTorque,int(car.Aids.bDrifting));
    }
}
