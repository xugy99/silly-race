#pragma once
// Native port of the web Simcade vehicle. One call to Step is one fixed 120 Hz tick.
#include "Aero.h"
#include "Drivetrain.h"
#include "Tires.h"
namespace Simcade {
constexpr double StepSeconds=1./120.;
class Vehicle {
public:
    Config Car;Body Chassis{Car};Wheels Tyres=MakeWheels(Car);Drivetrain Drive{Car};Aero Wings;Assists Aids;
    AssistMode Mode=AssistMode::Sport;Controls Input;SuspensionReport Contact;double AirborneSeconds=0;
    static constexpr Vec3 Gravity{0,-9.81,0};
    Vehicle()=default;
    explicit Vehicle(const Config& c):Car(c){}
    /** Changes the car or its setup. Place it on the road afterwards. The driving mode stays. */
    void Configure(const Config& c){const AssistMode mode=Mode;*this=Vehicle(c);Mode=mode;}
    /** Grip of every surface for these tyres in this driving mode. */
    const SurfaceTable& Surfaces() const {return SurfacesFor(Car.Tuning,Mode);}

    /** Places the car at static ride height. `rotation` aligns the car with the road surface. */
    template<class RaycastFn> void ResetOnSurface(const Vec3& surface,const Quat& rotation,const RaycastFn& raycast,double speed=0){
        const Quat q=rotation.Normalized();const Vec3 up=q.Rotate({0,1,0});const double weight=std::max(0.,-Gravity.Dot(up))*Chassis.Mass;
        const double share=Clamp(.5-Car.Com.Z/Car.Wheelbase,0,1),front=Clearance(Car.Front,Car.FrontTire,weight*share/2),rear=Clearance(Car.Rear,Car.RearTire,weight*(1-share)/2);
        Tyres=MakeWheels(Car);Drive=Drivetrain(Car);Wings=Aero();Aids=Assists();Input={};AirborneSeconds=0;
        Chassis.SetPose(surface+up*((front+rear)/2),q*Quat::FromAxisAngle({1,0,0},std::atan2(front-rear,Car.Wheelbase)));
        Contact=StepSuspension(Tyres,Chassis,raycast,Car,Surfaces(),StepSeconds);Chassis.ClearForces();
        Chassis.Velocity=q.Rotate({0,0,-speed});for(Wheel& w:Tyres)w.Omega=speed/w.T.Radius;
    }
    template<class RaycastFn> void Step(const Controls& controls,const RaycastFn& raycast,double dt=StepSeconds){
        Input=controls;const SurfaceTable& surfaces=Surfaces();
        Contact=StepSuspension(Tyres,Chassis,raycast,Car,surfaces,dt);AirborneSeconds=Contact.Grounded?0:AirborneSeconds+dt;
        Wings.Step(Chassis,Input,Car,Contact.RideHeight,Contact.Grounded,dt);
        const AssistOutput aid=Aids.Step(Input,Chassis,Tyres,Car,surfaces,Mode,dt);
        const WheelTorques torque=Drive.Step(Input,aid,Tyres,Car,ForwardSpeed(),dt);
        StepTires(Tyres,Chassis,torque.Drive,torque.Brake,surfaces,aid.Slide,Gravity,dt);Chassis.Integrate(dt,Gravity);
    }
    double ForwardSpeed() const {return -Chassis.DirToLocal(Chassis.Velocity).Z;}
    double SpeedKmh() const {return Chassis.Velocity.Length()*3.6;}
    double SideslipDeg() const {const Vec3 v=Chassis.DirToLocal(Chassis.Velocity);return std::hypot(v.X,v.Z)>1.5?std::atan2(v.X,std::abs(v.Z))*RadToDeg:0;}
    double LateralG() const {return Chassis.LocalAcceleration.X/9.81;}
    double LongitudinalG() const {return -Chassis.LocalAcceleration.Z/9.81;}
    Vec3 Hub(int i) const {return Chassis.ToWorld(Tyres[i].Mount-Vec3{0,Tyres[i].StrutLength,0});}
    bool IsHealthy() const {return Chassis.Com.IsFinite()&&Chassis.Velocity.IsFinite()&&Chassis.Omega.IsFinite()&&std::abs(Chassis.Rotation.Length()-1)<.01;}
private:
    static double Clearance(const Strut& s,const Tire& t,double load){
        double lo=0,hi=s.MaxTravel;
        for(int i=0;i<24;++i){const double x=(lo+hi)/2,r=x/s.MaxTravel;(s.SpringRate*x*(1+s.Progressive*r*r)<load?lo:hi)=x;}
        return t.Radius+s.RestLength-(lo+hi)/2-s.MountY;
    }
};
}
