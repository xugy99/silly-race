#pragma once
// Load-sensitive Magic Formula with a friction ellipse and a stable wheel-spin solve.
#include "Suspension.h"
namespace Simcade {
inline double MagicFormula(double slip,const Pacejka& p,double B,double peak,double floor){
    const double s=std::abs(slip);if(s<1e-6)return 0;
    const double b=B*s;double value=p.D*std::sin(p.C*std::atan(b-p.E*(b-std::atan(b))));
    if(s>peak&&floor>0){
        const double low=p.D*floor;
        value=value<low?Lerp(value,low,.85):std::max(value,Lerp(p.D,low,Smoothstep(peak,peak*3.2,s)));
    }
    return Sign(slip)*value;
}
inline void Brake(Wheel& w,double torque,double inertia,double dt){
    if(torque>0)w.Omega-=Sign(w.Omega)*std::min(std::abs(w.Omega),torque/inertia*dt);
}
inline void Roll(Wheel& w,double dt){w.Spin=std::fmod(w.Spin+w.Omega*dt,Pi*2000);}
inline void StepTires(Wheels& wheels,Body& body,const std::array<double,4>& drive,const std::array<double,4>& brakes,const SurfaceTable& surfaces,RallySlide slide,const Vec3& gravity,double dt){
    double total=0;for(const Wheel& w:wheels)total+=w.Load;
    for(int i=0;i<4;++i){
        Wheel& w=wheels[i];const Tire& t=w.T;const double r=t.Radius,inertia=.5*t.Mass*r*r+.35,brake=std::max(0.,brakes[i]);
        if(!w.bGrounded||w.Load<=1){
            w.SlipRatio=w.SlipAngle=w.LongForce=w.LatForce=w.Skid=0;
            w.Omega+=(drive[i]-w.Omega*.4)/inertia*dt;Brake(w,brake,inertia,dt);w.Omega=Clamp(w.Omega,-450,450);Roll(w,dt);continue;
        }
        const Surface& s=surfaces[int(w.Ground)];const double sn=std::sin(w.Steer),cs=std::cos(w.Steer);
        const Vec3 forward=body.DirToWorld({sn,0,-cs}),n=w.Normal;
        const Vec3 along=(forward-n*forward.Dot(n)).Normalized(forward),across=along.Cross(n).Normalized(body.DirToWorld({cs,0,sn}));
        const Vec3 velocity=body.VelocityAt(w.Contact);const double vLong=velocity.Dot(along),vLat=velocity.Dot(across),planar=std::hypot(vLong,vLat);
        const double loadFactor=Clamp(1-t.LoadSensitivity*std::max(0.,(w.Load-t.ReferenceLoad)/t.ReferenceLoad),.72,1.12);
        const double grip=t.BaseMu*s.FrictionMu*loadFactor*w.ContactQuality*w.Load;
        w.SlipAngle=std::atan2(-vLat,std::max(std::abs(vLong),1.4))*Smoothstep(.15,1.35,planar);
        const double slipScale=s.PeakSlipAngleScale,peakAngle=t.PeakSlipAngleDeg*DegToRad*slipScale,floor=Clamp(t.PlateauFloor+s.PlateauBoost,.65,.98);
        const double fyn=MagicFormula(w.SlipAngle,t.Lat,t.Lat.B*(s.LateralStiffnessScale/slipScale),peakAngle,floor);
        const double denominator=std::max(std::abs(vLong),1.8),longB=t.Long.B/std::sqrt(slipScale),peakRatio=.14*slipScale;
        const double stiffness=longB*t.Long.C*t.Long.D*grip*r*r/(denominator*inertia);
        const int steps=std::max(4,int(std::ceil(dt*stiffness/.65)));const double h=dt/steps;double fx=0,fy=0;
        for(int k=0;k<steps;++k){
            // Sport rally: a locked or spinning rear tyre slides and gives up part of its cornering force.
            const double ratio=Clamp((w.Omega*r-vLong)/denominator,-2.5,2.5),keep=i<2||vLong<=2||slide==RallySlide::None?1:
                slide==RallySlide::Entry?1-.62*Smoothstep(.2,.9,-ratio):1-.35*Smoothstep(.12,.70,ratio);
            const double fxn=MagicFormula(ratio,t.Long,longB,peakRatio,floor),side=fyn*keep;
            const double magnitude=std::hypot(fxn,side),scale=magnitude>1?1/magnitude:1,x=fxn*scale*grip;
            fx+=x;fy+=side*std::min(1.,scale*1.06)*grip;
            const double rolling=s.RollingResistance*w.Load*r*std::tanh(w.Omega*.5);
            w.Omega+=(drive[i]-x*r-rolling)/inertia*h;Brake(w,brake,inertia,h);
        }
        Roll(w,dt);w.SlipRatio=Clamp((w.Omega*r-vLong)/denominator,-2.5,2.5);
        fx=fx/steps-s.RollingResistance*w.Load*std::tanh(vLong*.8)-s.CorneringDrag*w.Load*std::abs(std::sin(w.SlipAngle))*std::tanh(vLong*.5);fy/=steps;
        if(planar<1.1&&std::abs(drive[i])<15){
            const bool braked=brake>50;const double hold=(1-planar/1.1)*(braked?1:.45),limit=grip*.85,mass=braked?body.Mass*w.Load/total:0,longLimit=braked?std::min(limit,brake/r):limit;
            double hx=Clamp(-vLong*body.Mass*3.5*hold-mass*gravity.Dot(along),-longLimit,longLimit),hy=Clamp(-vLat*body.Mass*4.5*hold-mass*gravity.Dot(across),-limit,limit);
            const double m=std::hypot(hx,hy);if(m>limit){hx*=limit/m;hy*=limit/m;}
            fx=Lerp(fx,hx,hold*(braked?1:.7));fy=Lerp(fy,hy,hold);
        }
        w.LongForce=fx;w.LatForce=fy;
        const double ratioExcess=std::max(0.,(std::abs(w.SlipRatio)-peakRatio*.85)/.45),angleExcess=std::max(0.,(std::abs(w.SlipAngle)-peakAngle*.75)/(18*DegToRad));
        w.Skid=planar>1.5?Clamp(std::hypot(ratioExcess,angleExcess),0,1):0;
        body.AddForceAt(along*fx+across*fy,w.Contact+n*(r*.18));
    }
}
}
