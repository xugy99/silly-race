#pragma once
// Direct port of src/render/simcade-camera.mjs and the chase framing in
// src/render/driving-camera.js. Units are web metres/radians, not UE degrees/cm.
#include "../Simcade/Math.h"

namespace OctaneDrivingCamera {
using namespace Simcade;
struct Settings {double Smoothing=.55,Shake=.65;};
struct Angles {double Pitch=0,Yaw=0,Roll=0;};
struct Feedback {Vec3 Seat;double Pitch=0,Roll=0;};
struct Chase {double Distance,Height,AimHeight,VerticalFov;};

inline Feedback CameraFeedback(double lateral,double longitudinal,double vertical,Settings s,double impact,double time){
    lateral=Clamp(lateral,-4,4);longitudinal=Clamp(longitudinal,-4,4);vertical=Clamp(vertical,-4,4);
    const double bump=std::min(.05,impact*.065);
    return {{s.Shake*(-lateral*.008+std::sin(time*66)*bump),s.Shake*(-vertical*.006+std::cos(time*73)*bump),s.Shake*longitudinal*.008},
        s.Shake*longitudinal*.008,s.Shake*-lateral*.012};
}
inline Angles StabilizedAngles(Angles body,const Vec3& velocity,Feedback feedback,double pitch){
    const double speed=std::hypot(velocity.X,velocity.Z);
    const double travel=speed>2?std::atan2(-velocity.X,-velocity.Z):body.Yaw;
    const double delta=std::atan2(std::sin(travel-body.Yaw),std::cos(travel-body.Yaw));
    const double look=Clamp(delta,-.45,.45)*.45*Clamp((speed-2)/6,0,1);
    return {pitch+Clamp(body.Pitch*.24,-.105,.105)+feedback.Pitch*.25,body.Yaw+look,Clamp(body.Roll*.08,-.035,.035)+feedback.Roll*.2};
}
inline double Blend(Settings s,double dt){return s.Smoothing==0?1:1-std::exp(-dt*(8-4.5*s.Smoothing));}
inline Chase ChaseFraming(bool close,double mass,double rearWheelZ,bool duck,bool pig,double vr,double drift){
    const double chaseDistance=mass>5000?9.6:5.16+rearWheelZ*1.05;
    return {close?5.42+vr*.31+std::abs(drift)*.82:chaseDistance+vr*.45+std::abs(drift)*.97,
        close?1.94:mass>5000?4.65:duck?2.15:pig?2.37:2.55,
        close?.49:mass>5000?1.6:.866,close?53+5*vr:56+7*vr};
}
inline double CockpitFov(bool mclaren,bool sedan,bool rally,bool sdk,double vr){
    return mclaren?50+4*vr:sedan?72+4*vr:sdk||rally?68+6*vr:72+16*vr;
}
inline double HorizontalFov(double vertical,double aspect){return 2*std::atan(std::tan(vertical*DegToRad*.5)*aspect)*RadToDeg;}
inline Quat Rotation(Angles a){
    return Quat::FromAxisAngle({0,1,0},a.Yaw)*Quat::FromAxisAngle({1,0,0},a.Pitch)*Quat::FromAxisAngle({0,0,1},a.Roll);
}
}
