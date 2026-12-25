#pragma once
// Combustion torque curve, tapered hybrid boost, automatic gearbox, and rear, front or four wheel drive with limited-slip differentials.
#include "Assists.h"
namespace Simcade {
struct WheelTorques {std::array<double,4> Drive{},Brake{};};
class Drivetrain {
public:
    int Gear=1;double Rpm=0,ShiftTimer=0,IceTorque=0,HybridTorque=0,NetTorque=0;
    explicit Drivetrain(const Config& c):Rpm(c.IdleRpm){}
    WheelTorques Step(const Controls& in,const AssistOutput& a,const Wheels& w,const Config& c,double forward,double dt){
        if(ShiftTimer>0){ShiftTimer-=dt;if(ShiftTimer<=0){Gear=Pending;ShiftTimer=0;}}
        const double front=.5*(w[0].Omega+w[1].Omega),rear=.5*(w[2].Omega+w[3].Omega),hand=Clamp(in.Handbrake,0,1);
        const bool freeRear=hand>.12&&c.bHandbrakeFreesRear;double driven=rear;
        if(c.Drive==Layout::Front)driven=front;
        else if(c.Drive==Layout::All){
            // A locked, disconnected axle must not trigger a false downshift.
            const double split=freeRear&&c.bFrontRpmOnDisconnect?1:c.CenterSplitFront;driven=front*split+rear*(1-split);
        }
        double throttle=Clamp(in.Throttle,0,1),brake=Clamp(in.Brake,0,1);
        const bool reversing=SelectGear(in,w,c,forward,dt);
        if(Gear==-1&&reversing){brake=Clamp(in.Throttle,0,1);throttle=brake>.05?0:Clamp(in.Brake,0,1);}
        const double ratio=(Gear==-1?c.ReverseRatio:Gear==0?0:c.Gears[Gear-1])*c.FinalDrive,span=c.MaxRpm-c.IdleRpm;
        const double coupled=std::abs(driven*ratio)*(60/(2*Pi)),launch=c.IdleRpm+span*.36*throttle;
        const double targetRpm=ratio==0?Lerp(c.IdleRpm,c.MaxRpm*.92,throttle):std::max({c.IdleRpm,coupled,launch});
        Rpm=Clamp(Lerp(Rpm,targetRpm,Clamp(dt*28,0,1)),c.IdleRpm,c.MaxRpm*1.02);
        const double ice=SampleIce(c),hybrid=SampleHybrid(c,std::abs(forward)*3.6,throttle);
        const double limiter=Rpm>c.MaxRpm*.985?Clamp(1-(Rpm-c.MaxRpm*.985)/(c.MaxRpm*.02),0,1):1;
        const double positive=(ice*throttle+hybrid)*limiter*(ShiftTimer>0?.05:1)*a.TcScale;
        IceTorque=ice*throttle*limiter;HybridTorque=hybrid*limiter;
        NetTorque=positive-(1-throttle)*c.EngineBraking*Clamp((Rpm-c.IdleRpm)/std::max(1.,span),0,1);
        const double total=ratio!=0?NetTorque*ratio*.91:0;WheelTorques out;auto& d=out.Drive;
        const auto split=[&](int left,double torque,const Differential& diff){
            const double transfer=diff.bLimitedSlip?Clamp((w[left].Omega-w[left+1].Omega)*.14,-1,1)*(diff.Preload+(torque>=0?diff.PowerLock:diff.CoastLock)*std::abs(torque))*.5:0;
            d[left]=torque*.5-transfer;d[left+1]=torque*.5+transfer;
        };
        if(c.Drive==Layout::Rear)split(2,freeRear?0:total,c.RearDiff);
        else if(c.Drive==Layout::Front)split(0,total,c.FrontDiff);
        else if(freeRear)split(0,total*.65,c.FrontDiff); // the front wheels keep pulling while the rear ones lock
        else{
            // The centre lock moves torque away from the axle that spins faster.
            const double shift=Clamp((front-rear)*.08*c.CenterLock,-.32,.32)*(total<0?-1:1);
            const double share=a.Slide==RallySlide::Hold&&total>0?Clamp(c.CenterSplitFront-.15-shift*.3,.22,.55):Clamp(c.CenterSplitFront-shift,.15,.85);
            split(0,total*share,c.FrontDiff);split(2,total*(1-share),c.RearDiff);
        }
        for(int i=0;i<4;++i)out.Brake[i]=brake*(i<2?c.BrakeFront:c.BrakeRear)*a.AbsScale[i]+(i<2?0:hand*c.HandbrakeRear);
        return out;
    }
private:
    int Pending=1;double ReverseHold=0;
    void Shift(int gear,const Config& c){Pending=gear;ShiftTimer=std::max(.005,c.ShiftTime);}
    double SampleIce(const Config& c) const {
        const auto& t=c.Torque;if(Rpm<=t.front()[0])return t.front()[1];
        for(std::size_t i=0;i+1<t.size();++i)if(Rpm<=t[i+1][0])return Lerp(t[i][1],t[i+1][1],(Rpm-t[i][0])/(t[i+1][0]-t[i][0]));
        return t.back()[1];
    }
    double SampleHybrid(const Config& c,double kmh,double throttle) const {
        if(c.HybridPowerW<=0||throttle<=.02||Gear<=0)return 0;
        const double scale=kmh>c.TaperStartKmh?Clamp(1-(kmh-c.TaperStartKmh)/(c.TaperEndKmh-c.TaperStartKmh),0,1):1;
        return std::min(c.HybridTorque,c.HybridPowerW*scale/std::max(160.,Rpm*2*Pi/60))*throttle;
    }
    /** Returns true while the brake pedal acts as reverse throttle. */
    bool SelectGear(const Controls& in,const Wheels& w,const Config& c,double forward,double dt){
        const bool stopped=std::abs(forward)<.25;
        if(in.bAllowReverse){
            if(Gear>0&&stopped&&in.Brake>.55&&in.Throttle<.05){
                ReverseHold+=dt;if(ReverseHold>.32){Gear=-1;ShiftTimer=ReverseHold=0;return true;}
            }else ReverseHold=0;
            if(Gear==-1){if(in.Throttle>.15&&stopped){Gear=1;ShiftTimer=0;return false;}return true;}
        }
        if(ShiftTimer>0||Gear<=0)return false;
        int grounded=0;double slip=0;for(const Wheel& q:w){grounded+=q.bGrounded;slip=std::max(slip,std::abs(q.SlipRatio));}
        if(Gear<int(c.Gears.size())&&Rpm>=c.ShiftUpRpm&&grounded>=2&&slip<.38)Shift(Gear+1,c);
        else if(Gear>1&&Rpm<=c.ShiftDownRpm){
            // Locked front wheels can read idle at speed. A front wheel drive car then keeps its gear.
            if(c.Drive==Layout::Front&&std::abs(forward)*c.FinalDrive*c.Gears[Gear-1]*30/(Pi*c.FrontTire.Radius)>c.ShiftDownRpm)return false;
            Shift(Gear-1,c);
        }
        return false;
    }
};
}
