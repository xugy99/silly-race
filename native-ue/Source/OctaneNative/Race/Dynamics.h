#pragma once
// Jumps, springs, crash effects and the contact box of a Fun car. Port of src/race/race-dynamics.mjs.
#include "Vehicles.h"
#include <map>
namespace Race {
constexpr double Fall=9.81;
struct Motion {
    double Y=0,Vy=0,Pitch=0,AirTime=0,Clearance=0,Landed=0,Compression=0,Spring=0,Roll=0,Load=0,Spin=0,Side=0,Front=0,Rear=0,Pull=0,Flash=0;
    int Jumps=0,Hits=0;bool bPlaced=false,bAir=false;const char* LastHit="";std::map<int,double> Touches;
};
struct CrestShape {double Height=0,Grade=0,Curvature=0;};
/** A smooth 50 to 65 m hump. */
inline CrestShape Crest(double offset,double rise,double half){
    if(std::abs(offset)>=half)return {};const double k=Pi/half,a=offset*Pi/half;return {rise*.5*(1+std::cos(a)),-rise*.5*Pi/half*std::sin(a),-rise*.5*(k*k)*std::cos(a)};
}
/** Moves the car up and down over the road. Returns the landing speed in the step where the wheels touch down. */
inline double Vertical(Motion& d,double road,double grade,double curvature,double speed,double dt){
    const double slope=std::atan(grade);if(!d.bPlaced){d.bPlaced=true;d.Y=road;d.Pitch=slope;}
    if(!d.bAir&&d.Landed<=0&&curvature<0&&-curvature*speed*speed>Fall&&grade>.01&&speed>0){d.bAir=true;d.AirTime=0;++d.Jumps;d.Y=road;d.Clearance=0;d.Vy=Clamp(speed*grade,0,7);d.Pitch=slope;return 0;}
    double landing=0;
    if(d.bAir){
        d.AirTime+=dt;d.Y+=d.Vy*dt-Fall*.5*dt*dt;d.Vy-=Fall*dt;d.Pitch+=(Clamp(std::atan2(d.Vy,std::max(5.,speed)),-.21,.22)-d.Pitch)*(1-std::exp(-dt*5));
        if(d.AirTime>.06&&d.Y<=road&&d.Vy<=speed*grade){landing=std::max(0.,speed*grade-d.Vy);d.bAir=false;d.Landed=.58;d.Spring-=std::min(3.5,landing*.54);}
    }
    if(!d.bAir){d.Y=road;d.Vy=speed*grade;d.Pitch+=(slope-d.Pitch)*(1-std::exp(-dt*21));}
    d.Clearance=std::max(0.,d.Y-road);
    const int count=std::max(1,int(std::ceil(dt*120)));const double h=dt/count;
    for(int i=0;i<count;++i){d.Spring+=(-235*d.Compression-13*d.Spring)*h;d.Compression=Clamp(d.Compression+h*d.Spring,-.13,.068);}
    return landing;
}
inline void Recover(Motion& d,double dt){
    const double fade=std::exp(-dt*.81);d.Front*=fade;d.Rear*=fade;d.Pull*=fade;d.Side*=std::exp(-dt*3.9);d.Spin*=std::exp(-dt*5.5);d.Flash=std::max(0.,d.Flash-dt);d.Landed=std::max(0.,d.Landed-dt);
}
/** Touch keys: rivals use their index, walls use these. */
constexpr int LeftWall=-1,RightWall=-2;
/** A sliding panel touches in every step. True only when this is a new crash and not the same scrape. */
inline bool IsNewImpact(Motion& d,int obstacle,double time){const auto found=d.Touches.find(obstacle);const bool bNew=found==d.Touches.end()||time-found->second>.35;d.Touches[obstacle]=time;return bNew;}
/** along and across are -1..1 on the struck body; +1 along is the nose. */
inline void Impact(Motion& d,double along,double across,double forwardImpulse,double rightImpulse,double severity){
    static constexpr const char* names[3][3]={{"FRONT","FRONT LEFT","FRONT RIGHT"},{"REAR","REAR LEFT","REAR RIGHT"},{"","LEFT SIDE","RIGHT SIDE"}};
    const double strength=Clamp(severity/8,.11,1);const bool front=along>.44,rear=along<-.44;const int side=across<0?1:2;
    d.LastHit=front||rear?names[front?0:1][std::abs(across)>.35?side:0]:names[2][side];d.Flash=2.8;++d.Hits;
    d.Side=Clamp(d.Side+rightImpulse,-6,6);d.Spin=Clamp(d.Spin+.13*(across*forwardImpulse*.54-along*rightImpulse),-1.15,1.15);
    if(front){d.Front=std::min(1.,d.Front+strength);d.Pull=Clamp(d.Pull+across*strength*.18,-.16,.16);}
    else if(rear)d.Rear=std::min(1.,d.Rear+strength);
    else{d.Pull=Clamp(d.Pull+across*strength*.14,-.14,.14);d.Rear=std::min(1.,d.Rear+strength*.61);}
    d.Spring-=.92*strength;
}
/** Oriented rectangle of a car seen from above, with its velocity. */
struct Footprint {
    double X,Z,W,L,H,Y,Mass,Rx,Rz,Fx,Fz,Vx,Vz;
    double Radius(double x,double z) const {return W*std::abs(x*Rx+z*Rz)+L*std::abs(x*Fx+z*Fz);}
};
struct TouchPoint {double Along,Across;};
struct Contact {bool bHit=false;double Depth=0,Nx=0,Nz=0,X=0,Z=0,Closing=0,Rub=0,Share=0;TouchPoint A{},B{};};
/** Separating-axis test. The normal points from a to b. A jump can clear a lower car. */
inline Contact Touching(const Footprint& A,const Footprint& B){
    Contact c;if(A.Y+A.H<B.Y||B.Y+B.H<A.Y)return c;
    const double dx=B.X-A.X,dz=B.Z-A.Z;double depth=std::numeric_limits<double>::infinity(),nx=0,nz=0;const double axes[4][2]={{A.Rx,A.Rz},{A.Fx,A.Fz},{B.Rx,B.Rz},{B.Fx,B.Fz}};
    for(const auto& a:axes){const double x=a[0],z=a[1],dot=dx*x+dz*z,overlap=A.Radius(x,z)+B.Radius(x,z)-std::abs(dot);if(overlap<=0)return c;if(overlap<depth){depth=overlap;nx=dot>=0?x:-x;nz=dot>=0?z:-z;}}
    const double tangent=-dx*nz+dz*nx,ra=A.Radius(-nz,nx),rb=B.Radius(-nz,nx),t=(std::max(-ra,tangent-rb)+std::min(ra,tangent+rb))*.5,advance=A.Radius(nx,nz)-depth*.5;
    const auto local=[&](const Footprint& b){const double x=c.X-b.X,z=c.Z-b.Z;return TouchPoint{Clamp((x*b.Fx+z*b.Fz)/b.L,-1,1),Clamp((x*b.Rx+z*b.Rz)/b.W,-1,1)};};
    c.bHit=true;c.Depth=depth;c.Nx=nx;c.Nz=nz;c.X=A.X+advance*nx-t*nz;c.Z=A.Z+advance*nz+t*nx;
    c.Closing=std::max(0.,(A.Vx-B.Vx)*nx+(A.Vz-B.Vz)*nz);c.Rub=std::abs((A.Vz-B.Vz)*nx-(A.Vx-B.Vx)*nz);c.Share=B.Mass/(A.Mass+B.Mass);c.A=local(A);c.B=local(B);return c;
}
}
