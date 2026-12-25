#pragma once
// Drag, axle downforce, floor ground effect and the 2026 low-drag straight mode.
#include "Body.h"
namespace Simcade {
class Aero {
public:
    double StraightBlend=0,Drag=0,DownforceFront=0,DownforceRear=0,GroundEffect=1;bool bStraight=false;
    void Step(Body& body,const Controls& in,const Config& c,double ride,int grounded,double dt){
        bStraight=c.bActiveAero&&in.bStraightAero&&in.Brake<=.08; // flaps close as soon as the driver brakes
        StraightBlend=Lerp(StraightBlend,bStraight?1:0,Clamp(dt*7.5,0,1));
        const auto mix=[&](double AeroMode::*m){return Lerp(c.Corner.*m,c.Straight.*m,StraightBlend);};
        if(!c.bGroundEffect)GroundEffect=1;
        else if(!grounded)GroundEffect=c.GroundStallFactor;
        else if(ride<=c.GroundOptimal)GroundEffect=Lerp(.96,c.GroundBonus,Clamp(ride/std::max(.008,c.GroundOptimal),0,1));
        else GroundEffect=Lerp(c.GroundBonus,c.GroundStallFactor,Clamp((ride-c.GroundOptimal)/std::max(.01,c.GroundStall-c.GroundOptimal),0,1));
        const double speed2=body.Velocity.Dot(body.Velocity);Drag=DownforceFront=DownforceRear=0;if(speed2<.25)return;
        const double q=.5*c.AirDensity*c.FrontalArea,speed=std::sqrt(speed2),forward=std::max(0.,-body.DirToLocal(body.Velocity).Z);
        Drag=q*mix(&AeroMode::Cd)*speed2;body.AddForce(body.Velocity*(-Drag/speed));
        DownforceFront=q*mix(&AeroMode::ClFront)*GroundEffect*forward*forward;DownforceRear=q*mix(&AeroMode::ClRear)*GroundEffect*forward*forward;
        const Vec3 down=body.DirToWorld({0,-1,0});const double half=c.Wheelbase*.5;
        body.AddForceAt(down*DownforceFront,body.ToWorld({0,body.ComLocal.Y,-half}));body.AddForceAt(down*DownforceRear,body.ToWorld({0,body.ComLocal.Y,half}));
    }
};
}
