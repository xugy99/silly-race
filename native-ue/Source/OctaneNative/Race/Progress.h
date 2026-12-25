#pragma once
// Lap counting for a Simcade car: sectors must be driven in order on the road. Port of src/race/sdk-race-progress.mjs.
#include "../Simcade/Math.h"
namespace Race {
class Progress {
public:
    enum class Passed {Nothing,Lap,Reverse};
    double S=0;int Mask=0;
    void Setup(double length,int sectors,double spacing){Length=length;Sectors=sectors;Spacing=spacing;}
    void Reset(double s){Before=S=s;bLegal=true;Mask=0;}
    /** Moves the car without counting the jump, for a rescue. */
    void Relocate(double s,bool legal){Before=s;bLegal=legal;if(legal)S=std::min(S,s);}
    Passed Observe(double s,bool legal,double travel,bool hasLap){
        const double prior=Before;const bool was=bLegal;Before=s;bLegal=legal;const double raw=s-prior,delta=std::fmod(raw+Length*1.5,Length)-Length*.5;
        if(!legal||!was||std::abs(delta)>2*travel+Spacing)return Passed::Nothing;
        S=Simcade::Clamp(S+delta,0,Length-.001);
        if(delta>1e-4){
            if(Sector(prior)==0&&!Mask)Mask=1;
            if(raw<-Length/2){const bool done=Mask==(1<<Sectors)-1;Mask=1;S=s;return done?Passed::Lap:Passed::Nothing;}
            const int next=Sector(s),need=(1<<next)-1;if(next>0&&Sector(prior)==next-1&&(Mask&need)==need){Mask|=1<<next;S=s;}
        }else if(delta<-1e-4&&raw>Length/2){Mask=0;S=hasLap?s:0;return Passed::Reverse;}
        return Passed::Nothing;
    }
private:
    double Length=1,Spacing=1,Before=0;int Sectors=8;bool bLegal=false;
    int Sector(double s) const {return std::max(0,std::min(Sectors-1,int(std::floor(s/(Length/Sectors)))));}
};
}
