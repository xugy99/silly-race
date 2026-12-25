#pragma once
// Keyboard smoothing from the web Sport and Pro modes. Analogue pads pass straight through.
#include "Vehicle.h"
namespace Simcade {
struct AnalogSources {bool bSteer=false,bThrottle=false,bBrake=false,bHandbrake=false;};
class InputFilter {
public:
    Controls Update(Controls in,const Vehicle& car,AnalogSources analog,double dt){
        if(car.Mode!=LastMode){*this={};LastMode=car.Mode;}
        const double speed=std::abs(car.ForwardSpeed()),slide=car.SideslipDeg();
        if(car.Mode==AssistMode::Sport)Sport(in,car,analog,speed,slide,dt);else Direct(in,car,analog,speed,slide,dt);
        in.Steer=Steer;in.Throttle=Throttle;in.Brake=Pedal;return in;
    }
private:
    AssistMode LastMode=AssistMode::Sport;
    double Steer=0,Throttle=0,Pedal=0,Traction=1,FlickSeconds=0;bool bPulled=false;
    static constexpr double FlickHold=.34; // a short tap still pulls the handbrake long enough to turn a rally car
    static double Approach(double v,double target,double dt,double tau){return v+(target-v)*(1-std::exp(-dt/tau));}
    /** Grip limit of digital steering: the car's natural turn falls with the square of speed. */
    static double TurnLimit(double speed,double knee,double least){return std::max(least,1/(1+std::pow(speed/knee,2)));}
    void Sport(Controls& in,const Vehicle& car,AnalogSources analog,double speed,double slide,double dt){
        const bool rally=car.Car.IsRally(),formula=car.Car.Drive==Layout::Rear,drifting=rally&&car.Aids.bDrifting;
        int first=formula?2:0,last=car.Car.Drive==Layout::Front?2:4; // the driven wheels, or whichever wheels still touch
        const auto touches=[&](int a,int b){for(int i=a;i<b;++i)if(car.Tyres[i].bGrounded)return true;return false;};
        if(!touches(first,last)){first=0;last=4;}
        double mu=0,slip=0,target=0;int n=0;
        for(int i=first;i<last;++i)if(car.Tyres[i].bGrounded){
            const Surface& s=car.Surfaces()[int(car.Tyres[i].Ground)];mu+=s.FrictionMu;target+=s.TcSlipTarget;++n;
            if(!drifting||i<2)slip=std::max(slip,car.Tyres[i].SlipRatio);
        }
        const bool pulled=in.Handbrake>.1,tapped=pulled&&!bPulled;bPulled=pulled;
        if(rally&&!analog.bHandbrake&&tapped&&speed>5&&std::abs(in.Steer)>.1)FlickSeconds=FlickHold;
        if(FlickSeconds>0)in.Handbrake=1;
        FlickSeconds=std::max(0.,FlickSeconds-dt);const bool hand=in.Handbrake>.1;
        mu=Clamp(n?mu/n:1,.15,1.2);
        const bool counter=std::abs(slide)>5&&in.Steer*slide>0,holding=drifting&&!hand&&in.Throttle>.1;
        const double turn=formula?TurnLimit(speed,14,.055):TurnLimit(speed,16,.20),grip=Clamp(.64+.36*mu,.68,1);
        const double limit=holding?(counter?Clamp(.10+.08*mu,.10,.20):std::min(turn*grip,.23+.08*mu)):counter?Clamp(std::abs(slide)/30,.14,.85):rally&&hand?std::max(turn,.90):turn*grip;
        Steer=analog.bSteer?in.Steer:Approach(Steer,in.Steer*limit,dt,in.Steer==0?.10:hand?.065:counter?.09:.14);
        if(analog.bThrottle){Throttle=in.Throttle;Traction=1;}
        else{
            const bool loose=rally&&(hand||drifting||std::abs(slide)>9);
            target=Clamp((n?target/n:.16)*.72,.12,.28)+(loose?.07:0);
            if(in.Throttle>.1&&speed>1.1){const double excess=std::max(0.,slip-target);Traction=Clamp(Traction+(excess>0?-excess*3.4:(target-slip)*1.8)*dt,.10,1);}
            else Traction=Approach(Traction,1,dt,.6);
            const double cap=Clamp(mu*(.72+speed/45)+.12+(drifting?.12:loose&&mu>.8?.2:0),.16,1)*(1-std::min(.30,std::abs(Steer)*.36)*(loose?.35:1));
            const double demand=in.Brake>.1?0:in.Throttle*std::min(cap,Traction);Throttle=Approach(Throttle,demand,dt,demand>Throttle?.22:.045);
        }
        Pedal=analog.bBrake?in.Brake:Approach(Pedal,in.Brake*(speed<1?1:Clamp(mu*.7+.32,.4,1)),dt,in.Brake>Pedal?.10:.045);
    }
    void Direct(const Controls& in,const Vehicle& car,AnalogSources analog,double speed,double slide,double dt){
        const bool formula=car.Car.Drive==Layout::Rear,counter=std::abs(slide)>3&&in.Steer*slide>0;int loose=0;
        for(const Wheel& w:car.Tyres)loose+=w.bGrounded&&IsLowGrip(w.Ground);
        // Full opposite lock in a small slide starts the next slide on a loose road.
        const double rescue=formula||loose>=2?std::min(1.,std::abs(slide)/40):1,target=in.Steer*(counter?rescue:formula?TurnLimit(speed,17,.055):TurnLimit(speed,18,.18));
        Steer=analog.bSteer?in.Steer:Approach(Steer,target,dt,target==0||counter?.04:.075);
        Throttle=analog.bThrottle?in.Throttle:Approach(Throttle,in.Throttle,dt,in.Throttle>Throttle?.045:.025);Pedal=in.Brake;
    }
};
}
