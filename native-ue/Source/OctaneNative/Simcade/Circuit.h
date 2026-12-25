#pragma once
// Ground and barriers for the driven car, from the same stations that shape the visible track.
// Simcade space: X = Unreal Y, Y = Unreal Z, Z = -Unreal X, all in metres.
#include "Vehicle.h"
#include <cstdint>
#include <cstring>
#include <vector>
namespace Simcade {
struct CircuitStation {float X,Y,Z,RightX,RightY,Curvature,Kerb,Line,Brake,BarrierLeft,BarrierRight,GravelLeft,GravelRight,Bridge;};
struct TrackPosition {int Index=0;double Along=0,Lateral=0,RoadZ=0;double RightX=0,RightY=1,Grade=0;};

/** One course: evenly spaced stations along the lap. Read-only after loading, so every car can share it. */
class Circuit {
public:
    double Length=0,Step=1,RoadHalf=7;RoadKind Road=RoadKind::Asphalt;std::vector<CircuitStation> Stations;
    int Count() const {return int(Stations.size());}
    const CircuitStation& At(int i) const {const int n=Count();return Stations[(i%n+n)%n];}

    /** Reads the file written by Tools/export_circuit.py. Returns false on damaged data. */
    static bool Parse(const void* data,size_t bytes,Circuit& out){
        struct Header {char Magic[4];int32_t Count,Road,Reserved;double Length,Step,RoadHalf;};static_assert(sizeof(Header)==40);
        Header h;if(bytes<sizeof h)return false;std::memcpy(&h,data,sizeof h);
        if(std::memcmp(h.Magic,"OCT1",4)||h.Count<100||h.Road<0||h.Road>2||bytes!=sizeof h+size_t(h.Count)*sizeof(CircuitStation))return false;
        out.Length=h.Length;out.Step=h.Step;out.RoadHalf=h.RoadHalf;out.Road=RoadKind(h.Road);out.Stations.resize(h.Count);
        std::memcpy(out.Stations.data(),static_cast<const char*>(data)+sizeof h,size_t(h.Count)*sizeof(CircuitStation));return true;
    }
    /** Closest road point to an Unreal-plane position; searches near `hint`, or the whole lap when it is far away. */
    TrackPosition Locate(double x,double y,int hint,bool wide=false) const {
        const int n=Count();double best=1e18;int found=hint;const int reach=wide?n/2+1:25;
        for(int i=hint-reach;i<=hint+reach;++i){const auto& s=At(i);const double d=(x-s.X)*(x-s.X)+(y-s.Y)*(y-s.Y);if(d<best){best=d;found=i;}}
        if(!wide&&best>40*40)return Locate(x,y,hint,true);
        found=(found%n+n)%n;
        const auto* a=&At(found);double fx=a->RightY,fy=-a->RightX,t=((x-a->X)*fx+(y-a->Y)*fy)/Step;
        if(t<0){found=(found+n-1)%n;a=&At(found);fx=a->RightY;fy=-a->RightX;t=((x-a->X)*fx+(y-a->Y)*fy)/Step;}
        t=Clamp(t,0,1);const auto& b=At(found+1);TrackPosition p;p.Index=found;p.Along=std::fmod((found+t)*Step,Length);
        p.RightX=Lerp(a->RightX,b.RightX,t);p.RightY=Lerp(a->RightY,b.RightY,t);const double m=std::hypot(p.RightX,p.RightY);p.RightX/=m;p.RightY/=m;
        p.Lateral=(x-Lerp(a->X,b.X,t))*p.RightX+(y-Lerp(a->Y,b.Y,t))*p.RightY;p.RoadZ=Lerp(a->Z,b.Z,t);
        p.Grade=(At(found+4).Z-At(found-3).Z)/(7*Step);return p;
    }
    /** Height above the road centre, matching the kerb, verge and deck profiles in Tools/trackside.py. */
    double SurfaceOffset(const CircuitStation& s,double lateral) const {
        const double d=std::abs(lateral);if(d<=RoadHalf-.06)return 0;
        if(s.Kerb>=.02&&d<RoadHalf+1.05){
            const double at[]={RoadHalf-.06,RoadHalf+.1,RoadHalf+.5,RoadHalf+.92,RoadHalf+1.05};constexpr double height[]={0,.012,.045,.06,.035};
            for(int i=0;i<4;++i)if(d<=at[i+1])return s.Kerb*Lerp(height[i],height[i+1],(d-at[i])/(at[i+1]-at[i]));
        }
        return s.Bridge>.5?-.02:-.03-.045*Smoothstep(RoadHalf,RoadHalf+4.5,d);
    }
    /** What lies under a wheel. Rain only changes asphalt: gravel stays gravel, and on snow it falls as snow. */
    SurfaceId SurfaceAt(int station,double lateral,bool bWet=false) const {
        const auto& s=At(station);const double d=std::abs(lateral);
        if(Road==RoadKind::Snow){
            // The plough leaves loose snow along both edges and beyond.
            if(d>RoadHalf-1.6)return SurfaceId::SnowLoose;
            for(const IcePatch& p:IcePatches)if(const double lap=double((station%Count()+Count())%Count())/Count();lap>=p.From&&lap<p.To&&lateral*p.Side>=RoadHalf-3.2)return SurfaceId::Ice;
            return SurfaceId::SnowPacked;
        }
        if(d<=RoadHalf||s.Bridge>.5)return Road==RoadKind::Gravel?SurfaceId::Gravel:bWet?SurfaceId::Wet:SurfaceId::Asphalt;
        if(s.Kerb>=.02&&d<RoadHalf+1.1)return SurfaceId::Kerb;
        return (lateral<0?s.GravelLeft:s.GravelRight)>.5&&d>RoadHalf+1.8?SurfaceId::Gravel:SurfaceId::Grass;
    }
    /** Orientation that points along the lap and sits flat on the graded road. */
    Quat Rotation(int station) const {
        const auto& s=At(station);const double yaw=std::atan2(-s.RightX,s.RightY),grade=Locate(s.X,s.Y,station).Grade;
        return Quat::FromAxisAngle({0,1,0},-yaw)*Quat::FromAxisAngle({1,0,0},std::atan(grade));
    }
    Vec3 Point(int station) const {const auto& s=At(station);return {s.Y,s.Z,-s.X};}
private:
    /** Ice strips of Alpine Pass, the only snow course: inside the gallery and on the open viaduct, off the racing line. */
    struct IcePatch {double From,To;int Side;};
    static constexpr IcePatch IcePatches[]={{1022./1920,1030./1920,-1},{1460./1920,1468./1920,1}};
};
/** Ray query for the suspension. Keeps its own search hint, so use one instance per car. */
class CircuitGround {
public:
    const Circuit* Track=nullptr;mutable int Hint=0;bool bWet=false;
    GroundHit operator()(const Vec3& origin,const Vec3& direction,double reach) const {
        GroundHit hit;if(!Track)return hit;
        const TrackPosition p=Track->Locate(-origin.Z,origin.X,Hint);Hint=p.Index;const auto& s=Track->At(p.Index);
        // Unreal forward is (RightY,-RightX); the surface follows the road grade and the kerb cross slope.
        constexpr double probe=.05;const double cross=(Track->SurfaceOffset(s,p.Lateral+probe)-Track->SurfaceOffset(s,p.Lateral-probe))/(2*probe);
        const double gx=p.RightY*p.Grade+p.RightX*cross,gy=-p.RightX*p.Grade+p.RightY*cross;
        const Vec3 normal=Vec3{-gy,1,gx}.Normalized();const double height=p.RoadZ+Track->SurfaceOffset(s,p.Lateral);
        const double slope=direction.Dot(normal);if(slope>-1e-6)return hit;
        const double t=(Vec3{origin.X,height,origin.Z}-origin).Dot(normal)/slope;if(t<0||t>reach)return hit;
        hit.bHit=true;hit.Distance=t;hit.Point=origin+direction*t;hit.Normal=normal;hit.Surface=Track->SurfaceAt(p.Index,p.Lateral,bWet);return hit;
    }
};
struct BarrierHit {bool bHit=false;double ImpactSpeed=0;Vec3 Point;};
/** Pushes the deepest body corner out of the guardrail with a real impulse; the car can spin and scrape. */
inline BarrierHit ResolveBarrier(const Circuit& track,Vehicle& car,int hint){
    const Body& body=car.Chassis;double depth=0;Vec3 point,normal;
    for(int corner=0;corner<4;++corner){
        const Vec3 p=body.ToWorld({(corner%2?.5:-.5)*car.Car.Width,.3,(corner<2?-.5:.5)*car.Car.Length});
        const TrackPosition t=track.Locate(-p.Z,p.X,hint);const auto& s=track.At(t.Index);
        const double wall=t.Lateral<0?s.BarrierLeft:s.BarrierRight,padding=(t.Lateral<0?s.GravelLeft:s.GravelRight)>.75?.9:.08,over=std::abs(t.Lateral)-(wall-padding);
        if(over<=depth)continue;
        depth=over;point=p;const double side=t.Lateral<0?1:-1;normal={t.RightY*side,0,-t.RightX*side};
    }
    BarrierHit hit;if(depth<=0)return hit;
    const auto inverseMass=[&](const Vec3& axis){const Vec3 r=point-body.Com;return body.InvMass+axis.Dot(body.InverseInertia(r.Cross(axis)).Cross(r));};
    const Vec3 v=body.VelocityAt(point);const double speed=v.Dot(normal);hit={true,std::max(0.,-speed),point};
    const double push=std::min(body.Mass*18,1.12*hit.ImpactSpeed/inverseMass(normal));Vec3 impulse=normal*push;
    const Vec3 tangent=v-normal*speed;const double slide=tangent.Length();
    if(slide>1e-5&&push>0){const Vec3 t=tangent*(1/slide);impulse=impulse-t*std::min(.25*push,slide/inverseMass(t));}
    car.Chassis.ApplyImpulse(impulse,point);car.Chassis.Com=car.Chassis.Com+normal*std::min(.25,depth+.002);return hit;
}
}
#include "Autopilot.h"
