#pragma once
// Raycast struts: progressive springs, dual-rate dampers, anti-roll bars and soft bump stops.
#include "Body.h"
namespace Simcade {
struct Wheel {
    bool bFront=true;double Side=-1;Vec3 Mount;Strut S{};Tire T{};
    bool bInitialized=false,bGrounded=false;SurfaceId Ground=SurfaceId::Asphalt;
    double Compression=0,CompressionRatio=0,StrutLength=0,Spring=0,Damper=0,AntiRoll=0,Load=0,Bottoming=0,ContactQuality=1;
    Vec3 Contact,Normal{0,1,0};
    double Steer=0,Omega=0,Spin=0,SlipRatio=0,SlipAngle=0,LongForce=0,LatForce=0,Skid=0;
};
using Wheels=std::array<Wheel,4>; // FL, FR, RL, RR
struct SuspensionReport {int Grounded=0;double Bottoming=0,RideHeight=0;};
inline Wheels MakeWheels(const Config& c){
    Wheels w;
    for(int i=0;i<4;++i){
        const bool front=i<2;const double side=i%2?1:-1;
        w[i].bFront=front;w[i].Side=side;w[i].S=front?c.Front:c.Rear;w[i].T=front?c.FrontTire:c.RearTire;w[i].StrutLength=w[i].S.RestLength;
        w[i].Mount={side*(front?c.TrackFront:c.TrackRear)*.5,w[i].S.MountY,(front?-.5:.5)*c.Wheelbase};
    }
    return w;
}
inline void SetAirborne(Wheel& w,const Vec3& mount,const Vec3& down){
    w.bGrounded=false;w.Compression=w.CompressionRatio=w.Spring=w.Damper=w.AntiRoll=w.Load=w.Bottoming=w.Skid=0;
    w.StrutLength=w.S.RestLength;w.ContactQuality=1;w.Contact=mount+down*(w.StrutLength+w.T.Radius);
}
template<class RaycastFn> SuspensionReport StepSuspension(Wheels& wheels,Body& body,const RaycastFn& raycast,const Config& c,const SurfaceTable& surfaces,double dt){
    constexpr double backoff=.25;
    const Vec3 up=body.DirToWorld({0,1,0}),down=up*-1.;const double cap=body.Mass*9.81*4.2;
    SuspensionReport report;
    for(Wheel& w:wheels){
        const Vec3 mount=body.ToWorld(w.Mount),origin=mount+up*backoff;const double reach=backoff+w.S.RestLength+w.T.Radius;
        const GroundHit hit=raycast(origin,down,reach);const double previous=w.Compression;
        double bump=0,raw=1e9;
        if(hit.bHit&&hit.Distance<=reach){
            w.Ground=hit.Surface;const Surface& s=surfaces[int(hit.Surface)];
            bump=SurfaceBump(hit.Point.X,hit.Point.Z,s.RoughnessFrequency,s.RoughnessAmplitude);raw=hit.Distance-backoff-bump-w.T.Radius;
        }
        if(raw>w.S.RestLength){SetAirborne(w,mount,down);w.bInitialized=true;continue;}
        w.bGrounded=true;++report.Grounded;
        const double minimum=w.S.RestLength-w.S.MaxTravel,over=std::max(0.,minimum-raw);
        w.StrutLength=std::max(minimum,raw);w.Compression=Clamp(w.S.RestLength-w.StrutLength,0,w.S.MaxTravel);w.CompressionRatio=w.Compression/w.S.MaxTravel;
        const double v=Clamp(w.bInitialized?(w.Compression-previous)/std::max(dt,1e-4):0,-12,12);
        w.Spring=w.S.SpringRate*w.Compression*(1+w.S.Progressive*w.CompressionRatio*w.CompressionRatio);
        w.Bottoming=0;w.ContactQuality=1;
        if(w.CompressionRatio>.92||over>0){
            w.Bottoming=Clamp(std::max(0.,(w.CompressionRatio-.92)/.08)*.5+Clamp(over/.025,0,1.5),0,1);
            w.Spring+=w.S.SpringRate*w.S.MaxTravel*1.35*w.Bottoming;w.ContactQuality=1-.38*w.Bottoming;
        }
        const double rate=v>=0?w.S.Bump:w.S.Rebound,speed=std::abs(v),knee=c.HighSpeedThreshold;
        w.Damper=speed<=knee?rate*v:Sign(v)*(rate*knee+rate*c.HighSpeedDamperRatio*(speed-knee));
        w.Normal=hit.Normal;w.Contact=hit.Point+hit.Normal*bump;w.bInitialized=true;
    }
    for(int axle=0;axle<4;axle+=2){
        Wheel &l=wheels[axle],&r=wheels[axle+1];const double force=l.S.AntiRoll*(l.Compression-r.Compression);
        l.AntiRoll=l.bGrounded?force:0;r.AntiRoll=r.bGrounded?-force:0;
    }
    double ride=0;
    for(Wheel& w:wheels){
        if(!w.bGrounded)continue;
        w.Load=Clamp((w.Spring+w.Damper+w.AntiRoll)*Clamp(up.Dot(w.Normal),.25,1),0,cap);
        if(w.Load>0)body.AddForceAt(w.Normal*w.Load,w.Contact);
        if(w.Bottoming>.01){
            report.Bottoming=std::max(report.Bottoming,w.Bottoming);
            const Vec3 v=body.VelocityAt(w.Contact),planar=v-w.Normal*v.Dot(w.Normal);const double speed=planar.Length();
            if(speed>.2)body.AddForceAt(planar*(-c.BottomingDrag*w.Bottoming*.25*Clamp(speed/8,.2,1.5)/speed),w.Contact);
        }
        ride+=std::max(0.,w.T.Radius+w.StrutLength-w.S.MountY);
    }
    report.RideHeight=report.Grounded?ride/report.Grounded:c.NominalClearance;
    return report;
}
}
