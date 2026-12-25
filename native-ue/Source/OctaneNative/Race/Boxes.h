#pragma once
// Solid contact between a Simcade car and the rivals: oriented boxes, swept over one step, and one impulse with friction.
// Port of src/race/obb-contact.mjs and src/race/contact-impulse.mjs.
#include "Vehicles.h"
#include <array>
#include <vector>
namespace Race {
/** Everything the contact needs from either driving model. */
struct RigidState {Vec3 Position;Quat Rotation;Vec3 Velocity,Omega,Com;double Mass=1;Vec3 Inertia{1,1,1};double Width=2,Height=1,Length=4;};
struct Box {Vec3 Center;std::array<Vec3,3> Axes;std::array<double,3> Half;Quat Rotation;double Radius;};
struct PairHit {bool bHit=false;Vec3 Normal,Point,PointA,PointB,Impulse;double Depth=0,ImpactSpeed=0,Separation=0;bool bSwept=false;};

inline double At(const Vec3& v,int i){return i==0?v.X:i==1?v.Y:v.Z;}
inline double RadiusOn(const Box& b,const Vec3& axis){double r=0;for(int i=0;i<3;++i)r+=std::abs(b.Axes[i].Dot(axis))*b.Half[i];return r;}
inline Box BoxOf(const RigidState& s){
    Box b;b.Rotation=s.Rotation;b.Axes={s.Rotation.Rotate({1,0,0}),s.Rotation.Rotate({0,1,0}),s.Rotation.Rotate({0,0,1})};b.Half={s.Width/2,s.Height/2,s.Length/2};
    b.Center=s.Position+b.Axes[1]*b.Half[1];b.Radius=std::sqrt(b.Half[0]*b.Half[0]+b.Half[1]*b.Half[1]+b.Half[2]*b.Half[2]);return b;
}
inline Quat Slerp(const Quat& a,Quat b,double t){
    double c=a.X*b.X+a.Y*b.Y+a.Z*b.Z+a.W*b.W;if(c<0){b={-b.X,-b.Y,-b.Z,-b.W};c=-c;}
    double p=1-t,q=t;if(c<1-1e-12){const double angle=std::acos(std::min(1.,c)),s=std::sin(angle);p=std::sin((1-t)*angle)/s;q=std::sin(t*angle)/s;}
    return Quat{a.X*p+b.X*q,a.Y*p+b.Y*q,a.Z*p+b.Z*q,a.W*p+b.W*q}.Normalized();
}
namespace Detail {
inline void SeparatingAxes(const Box& a,const Box& b,std::vector<Vec3>& out){
    for(const Vec3& x:a.Axes)out.push_back(x);for(const Vec3& y:b.Axes)out.push_back(y);
    for(const Vec3& x:a.Axes)for(const Vec3& y:b.Axes){const Vec3 c=x.Cross(y);if(c.Dot(c)>1e-7)out.push_back(c.Normalized());}
}
inline Vec3 SupportFace(const Box& box,const Box& other,const Vec3& direction){
    Vec3 p=box.Center;const Vec3 relative=other.Center-box.Center;
    for(int i=0;i<3;++i){const double dot=box.Axes[i].Dot(direction),half=box.Half[i];p=p+box.Axes[i]*(std::abs(dot)>1e-5?Sign(dot)*half:Clamp(relative.Dot(box.Axes[i]),-half,half));}return p;
}
inline Vec3 PointBetween(const Box& a,const Box& b,const Vec3& n){return (SupportFace(a,b,n*-1)+SupportFace(b,a,n))*.5;}
inline Box Between(const Box& from,const Box& to,double t){Box b=to;b.Center=from.Center+(to.Center-from.Center)*t;b.Rotation=Slerp(from.Rotation,to.Rotation,t);b.Axes={b.Rotation.Rotate({1,0,0}),b.Rotation.Rotate({0,1,0}),b.Rotation.Rotate({0,0,1})};return b;}
inline PairHit Swept(const Box& a0,const Box& a1,const Box& b0,const Box& b1,const Vec3& n,double time){
    const Box a=Between(a0,a1,time),b=Between(b0,b1,time);PairHit h;h.bHit=h.bSwept=true;h.Normal=n;h.Point=PointBetween(a,b,n);h.Depth=std::max(0.,RadiusOn(a1,n)+RadiusOn(b1,n)-(a1.Center-b1.Center).Dot(n));h.PointA=h.Point+a1.Center-a.Center;h.PointB=h.Point+b1.Center-b.Center;return h;
}
}
/** The normal points from b to a. */
inline PairHit Overlap(const Box& a,const Box& b){
    PairHit h;const Vec3 delta=a.Center-b.Center;const double reach=a.Radius+b.Radius;if(delta.Dot(delta)>reach*reach)return h;
    std::vector<Vec3> axes;Detail::SeparatingAxes(a,b,axes);double depth=std::numeric_limits<double>::infinity();
    for(const Vec3& axis:axes){const double p=delta.Dot(axis),overlap=RadiusOn(a,axis)+RadiusOn(b,axis)-std::abs(p);if(overlap<=0)return PairHit();if(overlap<depth){depth=overlap;h.Normal=axis*(p<0?-1:1);}}
    h.bHit=true;h.Depth=depth;h.Point=h.PointA=h.PointB=Detail::PointBetween(a,b,h.Normal);return h;
}
inline PairHit Sweep(const Box& a0,const Box& a1,const Box& b0,const Box& b1){
    const PairHit current=Overlap(a1,b1),previous=Overlap(a0,b0);
    if(previous.bHit)return (a1.Center-b1.Center).Dot(previous.Normal)<0?Detail::Swept(a0,a1,b0,b1,previous.Normal,0):current;
    const Vec3 relative=a0.Center-b0.Center,travel=(a1.Center-a0.Center)-(b1.Center-b0.Center),nearest=relative+travel*Clamp(-relative.Dot(travel)/std::max(1e-7,travel.Dot(travel)),0,1);
    const double reach=a1.Radius+b1.Radius;if(nearest.Dot(nearest)>reach*reach)return current;
    std::vector<Vec3> axes;Detail::SeparatingAxes(a0,b0,axes);Detail::SeparatingAxes(a1,b1,axes);double enter=0,exit=1;Vec3 normal;bool bFound=false;
    for(const Vec3& axis:axes){
        const double radius=std::max(RadiusOn(a0,axis),RadiusOn(a1,axis))+std::max(RadiusOn(b0,axis),RadiusOn(b1,axis)),start=relative.Dot(axis),speed=travel.Dot(axis);
        if(std::abs(speed)<1e-7){if(std::abs(start)>radius)return current;continue;}
        const double t0=(-radius-start)/speed,t1=(radius-start)/speed,near=std::min(t0,t1);if(near>enter){enter=near;normal=axis*(speed>0?-1:1);bFound=true;}
        exit=std::min(exit,std::max(t0,t1));if(enter>exit)return current;
    }
    return !bFound||enter>1||exit<0?current:Detail::Swept(a0,a1,b0,b1,normal,enter);
}
/** Finds the contact between two moving cars and the impulse on a. The impulse on b is its opposite. */
inline PairHit CollidePair(const RigidState& a0,const RigidState& a1,const RigidState& b0,const RigidState& b1){
    PairHit h=Sweep(BoxOf(a0),BoxOf(a1),BoxOf(b0),BoxOf(b1));if(!h.bHit)return h;
    const auto velocity=[](const RigidState& s,const Vec3& p){return s.Omega.Cross(p-s.Com)+s.Velocity;};
    const auto inverseMass=[](const RigidState& s,const Vec3& p,const Vec3& axis){const Vec3 r=p-s.Com,m=s.Rotation.Unrotate(r.Cross(axis));return 1/s.Mass+axis.Dot(s.Rotation.Rotate({m.X/s.Inertia.X,m.Y/s.Inertia.Y,m.Z/s.Inertia.Z}).Cross(r));};
    const auto both=[&](const Vec3& axis){return inverseMass(a1,h.PointA,axis)+inverseMass(b1,h.PointB,axis);};
    const Vec3 v=velocity(a1,h.PointA)-velocity(b1,h.PointB),n=h.Normal.Normalized();const double speed=v.Dot(n);h.ImpactSpeed=std::max(0.,-speed);
    const double push=std::min(std::min(a1.Mass,b1.Mass)*30,1.12*h.ImpactSpeed/both(n));h.Impulse=n*push;Vec3 slide=v-n*speed;const double rub=slide.Length();
    if(rub>1e-5&&push>0){slide=slide*(1/rub);h.Impulse=h.Impulse-slide*std::min(.25*push,rub/both(slide));}
    h.Separation=std::min(h.bSwept?3:.25,std::max(0.,h.Depth-.001)+.002);return h;
}
}
