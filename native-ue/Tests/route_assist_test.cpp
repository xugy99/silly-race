#include "../Source/OctaneNative/OctaneRouteAssist.h"
#include <cassert>
#include <iostream>
struct FRouteSample {double X,Y,Z,S,Bridge;};
#include "../Source/OctaneNative/LakeRoute.inl"
int main(){
    using namespace Octane;
    State s;const auto&a=LakeSamples[1];const auto&b=LakeSamples[2];Reset(s,a.X,a.Y,std::atan2(b.Y-a.Y,b.X-a.X));
    double along=a.S,travel=0,maxLateral=0,maxSpeed=0;int hint=1;
    for(int step=0;step<120*180;++step){
        Step(s,FollowRoute(s,LakeSamples,LakeLength,hint));
        auto p=ProjectRoute(s,LakeSamples,LakeLength,hint);hint=p.Index;double delta=p.Along-along;
        if(delta < -LakeLength*.5)delta+=LakeLength;if(delta>LakeLength*.5)delta-=LakeLength;
        travel=std::max(0.,travel+delta);along=p.Along;maxLateral=std::max(maxLateral,std::abs(p.Lateral));maxSpeed=std::max(maxSpeed,s.Speed);
        if(travel>=LakeLength){std::cout<<"Full deterministic input-driven lap "<<step/120.<<" s, lateral "<<maxLateral<<" m, peak "<<maxSpeed*3.6<<" km/h\n";assert(maxLateral<5.5);return 0;}
    }
    std::cerr<<"Failed: travel="<<travel<<" max lateral="<<maxLateral<<" speed="<<s.Speed<<"\n";return 1;
}
