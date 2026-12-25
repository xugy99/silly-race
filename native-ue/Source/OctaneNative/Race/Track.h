#pragma once
// The road as the Fun model and the rivals see it: evenly spaced samples. Port of src/tracks/track-data.js.
#include "../Simcade/Config.h"
#include "Dynamics.h"
#include <vector>
namespace Race {
struct Jump {double At,Rise,Half;};          // centre along the lap, height, half length; metres
/** Share of the dry grip on a wet road, the same as the Simcade surface. */
inline constexpr double WetGrip=Simcade::BaseSurfaces[int(Simcade::SurfaceId::Wet)].FrictionMu;
/** Course constants from src/race/config.js. */
struct Rules {
    int Laps=3,Sectors=8;bool bGravel=false,bSnow=false,bWet=false;
    double HalfWidth=7,WallLimit=6.2,VMax=95,LateralGrip=26,Accel=13,Brake=30,BankGain=12,BankMax=.2;
    static Rules For(double halfWidth,bool gravel,bool snow){Rules r;r.bGravel=gravel;r.bSnow=snow;r.HalfWidth=halfWidth;r.WallLimit=halfWidth-.8;r.LateralGrip=snow?7:gravel?9:26;r.Brake=snow?6:gravel?8:30;r.Accel=gravel?7:13;return r;}
    /** Rain on asphalt; the web's Fun model has no rain. Loose roads stay as they are. */
    Rules In(bool rain) const {
        Rules r=For(HalfWidth,bGravel,bSnow);r.Laps=Laps;r.Sectors=Sectors;r.bWet=rain&&!bGravel;if(r.bWet){r.LateralGrip*=WetGrip;r.Brake*=WetGrip;}return r;
    }
};
inline double AngleLerp(double a,double b,double t){double d=std::fmod(b-a,Pi*2);if(d>Pi)d-=Pi*2;if(d<-Pi)d+=Pi*2;return a+d*t;}
class Track {
public:
    int N=0;double Length=0,Ds=1;std::vector<Vec3> Pos,Tan,Right;std::vector<double> Yaw,Curvature,Bank,Along,BaseHeight;std::vector<float> Safe;std::vector<Jump> Jumps;
    /** Optional distance from the centre to a barrier on each side. Empty: the web's fixed limit. */
    std::vector<float> WallLeft,WallRight;

    /** points include the jumps in their height, like the visible road. */
    void Build(std::vector<Vec3> points,double length,std::vector<Jump> jumps,const Rules& rules){
        Pos=std::move(points);Jumps=std::move(jumps);N=int(Pos.size());Length=length;Ds=length/N;BaseHeight.resize(N);Tan.resize(N);Right.resize(N);Yaw.resize(N);Curvature.resize(N);Bank.resize(N);Along.assign(N,0);Safe.resize(N);
        for(int i=0;i<N;++i){double y=Pos[i].Y;for(const Jump& j:Jumps)y-=Crest(i*Ds-j.At,j.Rise,j.Half).Height;BaseHeight[i]=y;}
        const auto at=[this](int i){return (i%N+N)%N;};
        for(int i=0;i<N;++i){Tan[i]=(Pos[at(i+1)]-Pos[at(i-1)]).Normalized();Yaw[i]=std::atan2(-Tan[i].X,-Tan[i].Z);Right[i]=Vec3{-Tan[i].Z,0,Tan[i].X}.Normalized();}
        std::vector<double> raw(N);for(int i=0;i<N;++i){const Vec3 &a=Tan[at(i-1)],&b=Tan[at(i+1)];raw[i]=(a.Z*b.X-a.X*b.Z)/(2*Ds);}
        constexpr int R=8;for(int i=0;i<N;++i){double s=0;for(int j=-R;j<=R;++j)s+=raw[at(i+j)];Curvature[i]=s/(2*R+1);Bank[i]=Clamp(-rules.BankGain*Curvature[i],-rules.BankMax,rules.BankMax);}
        for(int i=1;i<N;++i)Along[i]=Along[i-1]+std::hypot(Pos[i].X-Pos[i-1].X,Pos[i].Z-Pos[i-1].Z,BaseHeight[i]-BaseHeight[i-1]);
        PlanSpeed(rules);
    }
    int Locate(const Vec3& p,int hint) const {
        int best=hint;double nearest=std::numeric_limits<double>::infinity();
        const auto look=[&](int i){const double dx=p.X-Pos[i].X,dz=p.Z-Pos[i].Z,d=dx*dx+dz*dz;if(d<nearest){nearest=d;best=i;}};
        for(int j=-40;j<=40;++j)look(((hint+j)%N+N)%N);
        if(nearest>3600)for(int i=0;i<N;++i)look(i);
        return best;
    }
    int IndexAt(double s) const {return (int(std::floor(s/Ds))%N+N)%N;}
    struct Pose {Vec3 Pos;double Yaw,Roll;};
    /** Smooth pose between two samples. */
    Pose At(double s,double lateral) const {
        const double f=s/Ds,whole=std::floor(f),t=f-whole;const int i=(int(whole)%N+N)%N,j=(i+1)%N;const Vec3 right=(Right[i]+(Right[j]-Right[i])*t).Normalized();
        return {Pos[i]+(Pos[j]-Pos[i])*t+right*lateral,AngleLerp(Yaw[i],Yaw[j],t),(Bank[i]+(Bank[j]-Bank[i])*t)*.35};
    }
    double WallAt(int index,double side,const Rules& rules) const {return WallLeft.empty()?rules.WallLimit:side<0?WallLeft[index]:WallRight[index];}
    /** Distance along the lap from a position next to sample `index`; not wrapped. */
    double Project(const Vec3& relative,int index) const {const Vec3& t=Tan[index];return Along[index]+(relative.X*t.X+relative.Z*t.Z)/std::max(.8,t.X*t.X+t.Z*t.Z);}
    struct Road {double Height,Grade,Curvature;};
    Road RoadAt(double s) const {
        const double f=s/Ds,whole=std::floor(f);const int i=(int(whole)%N+N)%N,j=(i+1)%N;Road r{Lerp(BaseHeight[i],BaseHeight[j],f-whole),(BaseHeight[j]-BaseHeight[i])/Ds,0};
        for(const Jump& jump:Jumps){const double offset=s-jump.At;if(std::abs(offset)>=jump.Half)continue;const CrestShape c=Crest(offset,jump.Rise,jump.Half);r.Height+=c.Height;r.Grade+=c.Grade;r.Curvature=c.Curvature;}
        return r;
    }
    /** Fastest speed at each sample: corner speed, then braking distance, then acceleration. Single precision like the web's arrays. */
    void PlanSpeed(const Rules& r){
        for(int i=0;i<N;++i)Safe[i]=float(std::min(r.VMax,std::sqrt(r.LateralGrip/std::max(std::abs(Curvature[i]),1e-4))));
        const auto limit=[this](int i,int from,double rate){Safe[i]=float(std::min(double(Safe[i]),std::sqrt(double(Safe[from])*double(Safe[from])+2*rate*Ds)));};
        for(int i=N-2;i>=0;--i)limit(i,i+1,r.Brake);for(int i=1;i<N;++i)limit(i,i-1,r.Accel);for(int i=N-2;i>=0;--i)limit(i,i+1,r.Accel);
    }
};
}
