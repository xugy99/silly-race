#pragma once
// Driver aids. They shape steering, torque and yaw moment, never the car's position or speed.
#include "Suspension.h"
namespace Simcade {
struct AssistOutput {double TcScale=1;std::array<double,4> AbsScale{1,1,1,1};RallySlide Slide=RallySlide::None;};
class Assists {
public:
    double SteerDeg=0,CounterSteerDeg=0,YawTorque=0,Tc=0,Abs=0;
    bool bDrifting=false,bRecovering=false; // a slide the driver asked for with the handbrake, in a rally car in Sport
    AssistOutput Step(const Controls& in,Body& body,Wheels& wheels,const Config& c,const SurfaceTable& surfaces,AssistMode mode,double dt){
        const AssistProfile& p=ProfileOf(mode);
        const double maxSteer=c.MaxSteerDeg*DegToRad,rate=c.SteerRateDeg*DegToRad/std::max(.1,maxSteer),target=Clamp(in.Steer,-1,1);
        const double maxDelta=rate*dt*(std::abs(target)<std::abs(Steer)?1.45:1);Steer+=Clamp(target-Steer,-maxDelta,maxDelta);
        const Vec3 local=body.DirToLocal(body.Velocity);const double forward=-local.Z,right=local.X,planar=std::hypot(forward,right);
        const double beta=planar>2&&forward>.5?std::atan2(right,std::max(1.5,forward)):0,betaRate=(beta-PreviousBeta)/std::max(dt,1e-4);PreviousBeta=beta;
        AssistOutput out;out.Slide=ReadSlide(in,target,forward,mode==AssistMode::Sport&&c.IsRally(),dt);
        int grounded=0;double mu=0,slipScale=0,tcTarget=0;
        for(const Wheel& w:wheels)if(w.bGrounded){++grounded;const Surface& s=surfaces[int(w.Ground)];mu+=s.FrictionMu;slipScale+=s.PeakSlipAngleScale;tcTarget+=s.TcSlipTarget;}
        if(grounded){mu/=grounded;slipScale/=grounded;tcTarget/=grounded;}else{mu=slipScale=1;tcTarget=.2;}
        const double ratio=grounded/4.;double player=Steer*maxSteer;
        if(p.SpeedSteering>0&&forward>8&&out.Slide!=RallySlide::Entry&&!(beta*player>0&&std::abs(beta)>3*DegToRad)){
            const double kinematic=std::atan(c.Wheelbase*mu*9.81*1.35/std::max(64.,forward*forward));
            const double optimal=Clamp(kinematic+c.FrontTire.PeakSlipAngleDeg*DegToRad*slipScale*p.SlipHeadroom,maxSteer*.18,maxSteer);
            const double limit=Lerp(maxSteer,optimal,Smoothstep(10,58,forward)*p.SpeedSteering);player=Clamp(player,-limit,limit);
        }
        double counter=0;
        if(p.CounterSteer>0&&forward>4.5&&ratio>=.5){
            const double sliding=bDrifting?Smoothstep(19*DegToRad,36*DegToRad,std::abs(beta)):Smoothstep(2.2*DegToRad,9*DegToRad,std::abs(beta));
            counter=Clamp((beta+betaRate*.055)*p.CounterSteer*1.15*sliding,-maxSteer*.65,maxSteer*.65);
        }
        const double center=Clamp(player+counter,-maxSteer,maxSteer);SteerWheels(wheels,center,c.Ackermann);
        YawTorque=0;
        if(p.YawStability>0&&grounded&&forward>5){
            const double full=body.Mass*9.81*mu*ratio,window=c.NaturalDriftDeg*DegToRad*(bDrifting?1.1:1+Clamp(in.Handbrake,0,1)*.85);
            if(out.Slide==RallySlide::Hold&&grounded>=3){
                // Hold the slide the driver asked for. Opposite lock asks for a smaller angle.
                const double manual=std::abs(target)<.04?15+3*mu:target*DriftSide>0?14+3*mu:16+6*mu,wanted=in.SlipTargetDeg>0?Clamp(in.SlipTargetDeg,16,34):manual;
                const double limit=full*c.Wheelbase*.42,control=(DriftSide*wanted*DegToRad-beta)*4.2-betaRate*.36;
                YawTorque=Clamp(control*limit*p.YawStability,-limit*.75,limit*.75);
            }else if(bRecovering&&grounded>=3){
                const double limit=full*c.Wheelbase*.42,control=-beta*3.0-betaRate*.85;YawTorque=Clamp(control*limit*p.YawStability,-limit*.65,limit*.65);
            }else if(std::abs(beta)>window*.72&&beta*betaRate>-.05){
                const double excess=Smoothstep(window*.72,window*1.65,std::abs(beta)),limit=full*(c.Wheelbase*.42);
                const double moment=(-Sign(beta)*excess*.85-body.DirToLocal(body.Omega).Y*.35*excess)*limit*p.YawStability;YawTorque=Clamp(moment,-limit*.75,limit*.75);
            }
            if(YawTorque!=0)body.AddTorque(body.DirToWorld({0,1,0})*YawTorque);
        }
        if(!grounded&&p.AirborneLeveling>0){
            const Vec3 o=body.DirToLocal(body.Omega);const double k=p.AirborneLeveling;
            const Vec3 damp{-o.X*body.Inertia.X*1.4*k,-o.Y*body.Inertia.Y*.25*k,-o.Z*body.Inertia.Z*1.6*k};
            body.AddTorque(body.DirToWorld({0,1,0}).Cross({0,1,0})*(body.Mass*4.2*k)+body.DirToWorld(damp));
        }
        Tc=Abs=0;
        if(p.Tc>0&&in.Throttle>.1&&forward>1.5){
            const auto slipOf=[&](int first){double s=0;for(int i=first;i<first+2;++i)if(wheels[i].bGrounded)s=std::max(s,wheels[i].SlipRatio);return s;};
            const double front=slipOf(0),rear=slipOf(2);
            // A held slide needs rear wheelspin; there the front axle decides.
            const double excess=out.Slide==RallySlide::Hold?std::max(front-tcTarget,(rear-tcTarget-.45)*.4):(c.Drive==Layout::Front?front:std::max(front,rear))-tcTarget;
            if(excess>0){Tc=Clamp(excess/.65,0,1)*p.Tc;out.TcScale=Clamp(1-Tc*.78,.22,1);}
        }
        if(p.Abs>0&&in.Brake>.08&&planar>2.2){
            const double lock=-.18*slipScale;
            for(int i=0;i<4;++i)if(wheels[i].bGrounded&&wheels[i].SlipRatio<lock){
                const double cut=Clamp((lock-wheels[i].SlipRatio)/.55,0,1)*p.Abs;out.AbsScale[i]=Clamp(1-cut*.85,.15,1);Abs=std::max(Abs,cut);
            }
        }
        SteerDeg=center*RadToDeg;CounterSteerDeg=counter*RadToDeg;return out;
    }
private:
    double Steer=0,PreviousBeta=0,Intent=0,DriftSide=0,Recovery=0;
    /** Follows a deliberate slide: a handbrake flick starts it, the throttle holds it, lifting or braking ends it. */
    RallySlide ReadSlide(const Controls& in,double steer,double forward,bool sport,double dt){
        const bool was=DriftSide!=0,asked=sport&&forward>5&&in.Brake<.18;
        if(asked&&in.Handbrake>.12&&std::abs(steer)>.07){if(!was)DriftSide=-Sign(steer);Intent=.65;}
        else if(asked&&was&&in.Throttle>.16)Intent=.28;
        else if(!asked||in.Throttle<.08)Intent=0;
        else Intent=std::max(0.,Intent-dt);
        if(Intent<=0)DriftSide=0;
        bDrifting=asked&&Intent>0;
        Recovery=sport&&was&&!bDrifting?2:std::max(0.,Recovery-dt);bRecovering=sport&&!bDrifting&&Recovery>0;
        return !bDrifting?RallySlide::None:in.Handbrake>.12?RallySlide::Entry:in.Throttle>.16?RallySlide::Hold:RallySlide::None;
    }
    static void SteerWheels(Wheels& w,double angle,double ackermann){
        const double inside=1+ackermann*.16,outside=1-ackermann*.12;if(std::abs(angle)<1e-5)angle=0;
        w[0].Steer=angle*(angle>0?outside:inside);w[1].Steer=angle*(angle>0?inside:outside);
    }
};
}
