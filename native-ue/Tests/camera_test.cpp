#include "../Source/OctaneNative/Render/OctaneDrivingCamera.h"
#include <cstdio>
using namespace OctaneDrivingCamera;
int main(){
    for(double smooth:{0.,.55,.75,1.})for(double shake:{0.,.1,.65,1.})
    for(double yaw:{-3.13,-.7,0.,.7,3.13})for(double slide:{-1.1,-.25,0.,.25,1.1})
    for(double speed:{0.,3.,10.,50.}){
        const Settings s{smooth,shake};const Angles body{.23,yaw,-.19};
        const Vec3 velocity{-std::sin(yaw+slide)*speed,0,-std::cos(yaw+slide)*speed};
        const auto f=CameraFeedback(5,-5,2,s,.45,2.3);const auto a=StabilizedAngles(body,velocity,f,-.189);
        const auto c=ChaseFraming(false,798,1.82,false,false,.6,slide);
        const auto n=ChaseFraming(true,798,1.82,false,false,.6,slide);
        std::printf("%.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g %.14g\n",smooth,shake,yaw,slide,speed,f.Seat.X,f.Seat.Y,f.Seat.Z,f.Pitch,f.Roll,a.Pitch,a.Yaw,a.Roll,Blend(s,1./60),c.Distance,n.Distance,c.VerticalFov,n.VerticalFov,HorizontalFov(54,16./9.));
    }
}
