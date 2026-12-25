// Drives a rally car over a snow circuit and prints what the driver saw and did, for Tests/rally_parity.mjs. Usage: rally-test <Circuit.bin> <car> <seconds>
#include "../Source/OctaneNative/Simcade/Circuit.h"
#include "../Source/OctaneNative/Simcade/Presets.h"
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
using namespace Simcade;
int main(int argc,char** argv){
    if(argc!=4)return 2;
    std::ifstream file(argv[1],std::ios::binary);const std::vector<char> bytes{std::istreambuf_iterator<char>(file),{}};Circuit track;if(!Circuit::Parse(bytes.data(),bytes.size(),track))return 1;
    CircuitGround ground;ground.Track=&track;ground.Hint=1;RallyDriver driver;driver.Prepare(track);Vehicle car(PresetFor(argv[2],"",track.Road));car.ResetOnSurface(track.Point(1),track.Rotation(1),ground);
    std::printf("%.17g %.17g %zu %.17g %.17g\n",track.Length,track.RoadHalf,driver.Samples.size(),car.Car.Wheelbase,car.Car.MaxSteerDeg);
    for(const auto& s:driver.Samples)std::printf("%.17g %.17g %.17g %.17g %.17g %.17g %.17g\n",s.At.X,s.At.Y,s.At.Z,s.Right.X,s.Right.Y,s.Right.Z,s.Curvature);
    int hint=1;for(int i=0,end=std::atoi(argv[3])*120;i<end;++i){
        const auto v=driver.Look(car,hint);const Controls in=driver.Drive(v,car.Car);
        for(const double x:{v.At.X,v.At.Y,v.At.Z,double(v.Index),double(v.Grounded),v.Along,v.Lateral,v.Yaw,v.Speed,v.Slip,v.Velocity.X,v.Velocity.Y,v.Velocity.Z,in.Steer,in.Throttle,in.Brake,in.Handbrake,in.SlipTargetDeg})std::printf("%.17g ",x);
        std::puts("");car.Step(in,ground);ResolveBarrier(track,car,hint);
    }
}
