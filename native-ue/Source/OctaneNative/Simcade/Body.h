#pragma once
// 6-DOF chassis: the pose is the chassis origin, integration tracks the centre of mass.
#include "Config.h"
namespace Simcade {
class Body {
public:
    double Mass=0,InvMass=0;
    Vec3 ComLocal,Inertia,Com,Velocity,Omega,LocalAcceleration;
    Quat Rotation;
    explicit Body(const Config& c):Mass(c.Mass),InvMass(1/c.Mass),ComLocal(c.Com){
        const double k=(1./12.)*c.Mass*.78;
        Inertia={k*(c.Height*c.Height+c.Length*c.Length)*c.InertiaScale.X,k*(c.Width*c.Width+c.Length*c.Length)*c.InertiaScale.Y,k*(c.Width*c.Width+c.Height*c.Height)*c.InertiaScale.Z};
    }
    void SetPose(const Vec3& position,const Quat& rotation){
        Rotation=rotation.Normalized();Com=position+Rotation.Rotate(ComLocal);
        Velocity=Omega=LocalAcceleration=Force=Torque={};
    }
    Vec3 Position() const {return Com-Rotation.Rotate(ComLocal);}
    Vec3 ToWorld(const Vec3& local) const {return Com+Rotation.Rotate(local-ComLocal);}
    Vec3 DirToWorld(const Vec3& d) const {return Rotation.Rotate(d);}
    Vec3 DirToLocal(const Vec3& d) const {return Rotation.Unrotate(d);}
    Vec3 VelocityAt(const Vec3& p) const {return Velocity+Omega.Cross(p-Com);}
    void AddForce(const Vec3& f){Force=Force+f;}
    void AddForceAt(const Vec3& f,const Vec3& p){Force=Force+f;Torque=Torque+(p-Com).Cross(f);}
    void AddTorque(const Vec3& t){Torque=Torque+t;}
    void ClearForces(){Force=Torque={};}
    Vec3 InverseInertia(const Vec3& w) const {const Vec3 l=DirToLocal(w);return DirToWorld({l.X*(1/Inertia.X),l.Y*(1/Inertia.Y),l.Z*(1/Inertia.Z)});}
    void ApplyImpulse(const Vec3& impulse,const Vec3& point){
        Velocity=Velocity+impulse*InvMass;Omega=Omega+InverseInertia((point-Com).Cross(impulse));
    }
    void Integrate(double dt,const Vec3& gravity){
        const Vec3 before=Velocity;
        Velocity=(Velocity+(Force*InvMass+gravity)*dt)*std::max(0.,1-.015*dt);
        const double speed=Velocity.Length();if(speed>155)Velocity=Velocity*(155/speed);
        const Vec3 l=DirToLocal(Omega),iw=DirToWorld({l.X*Inertia.X,l.Y*Inertia.Y,l.Z*Inertia.Z});
        Omega=(Omega+InverseInertia(Torque-Omega.Cross(iw))*dt)*std::max(0.,1-.12*dt);
        Omega={Clamp(Omega.X,-18,18),Clamp(Omega.Y,-18,18),Clamp(Omega.Z,-18,18)};
        Com=Com+Velocity*dt;Rotation=Rotation.Integrated(Omega,dt);
        const Vec3 felt=DirToLocal((Velocity-before)*(1/dt)-gravity);
        LocalAcceleration=LocalAcceleration+(felt-LocalAcceleration)*Clamp(dt*22,0,1);
        ClearForces();
    }
private:
    Vec3 Force,Torque;
};
}
