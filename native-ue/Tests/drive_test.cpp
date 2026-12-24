#include "../Source/OctaneNative/OctaneDrive.h"
#include <cassert>
#include <iostream>
using namespace Octane;
int main(){
    State s;Reset(s,0,0,0);
    for(int i=0;i<120*10;i++) Step(s,{1,0,0});
    assert(s.Speed>45 && s.Gear>3 && s.Rpm>=3500 && s.Rpm<=12500);
    double speed=s.Speed;
    for(int i=0;i<120*4;i++) Step(s,{0,1,0});
    assert(s.Speed<speed*.1);
    for(int i=0;i<120*3;i++) Step(s,{1,0,.4});
    assert(s.Yaw>0 && std::isfinite(s.X) && std::isfinite(s.Y));
    const State original=s;State copy=s;
    for(int i=0;i<120*30;i++){Step(s,{1,0,-.4});Step(copy,{1,0,-.4});}
    assert(s.X==copy.X&&s.Y==copy.Y&&s.Speed==copy.Speed&&s.Yaw==copy.Yaw);
    assert(s.Speed<=95&&s.Gear<=8&&std::isfinite(s.WheelSpin));
    std::cout<<"120 Hz acceleration, braking, steering, reset, RPM and determinism: PASS\n";
}
