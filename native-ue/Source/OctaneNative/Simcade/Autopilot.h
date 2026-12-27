#pragma once
// Drivers for the silent checks, the demo and self driving. They only produce pedals and steering.
#include "Circuit.h"
#include <optional>
namespace Simcade {
/** Rally driving in Sport on snow: a handbrake flick into the corner, then a slide held on the throttle.
    Same decisions as src/race/rally-autopilot.mjs, on samples about four metres apart as in the web game. */
class RallyDriver {
public:
    struct Sample {Vec3 At,Right;double Curvature;}; // curvature is positive in left bends, as on the web
    /** What the driver knows about the car. */
    struct View {Vec3 At;int Index=0,Grounded=4;double Along=0,Lateral=0,Yaw=0,Speed=0,Slip=0;Vec3 Velocity;};
    const Circuit* Track=nullptr;std::vector<Sample> Samples;double Spacing=4;

    void Reset(){State=Phase::Grip;Elapsed=0;Side=0;Entry.reset();Exit.reset();}
    void Prepare(const Circuit& track){
        constexpr double wanted=4;constexpr int blur=8;
        Track=&track;const int n=int(std::lround(track.Length/wanted));Spacing=track.Length/n;Samples.resize(n);
        const auto at=[&](int i){return Samples[(i%n+n)%n].At;};
        for(int i=0;i<n;++i){const double f=i*Spacing/track.Step;const int k=int(f);const Vec3 a=track.Point(k),b=track.Point(k+1);Samples[i].At=a+(b-a)*(f-k);}
        std::vector<Vec3> along(n);std::vector<double> turn(n);
        for(int i=0;i<n;++i){along[i]=(at(i+1)-at(i-1)).Normalized();Samples[i].Right=along[i].Cross({0,1,0}).Normalized();}
        for(int i=0;i<n;++i){const Vec3 &a=along[(i-1+n)%n],&b=along[(i+1)%n];turn[i]=(a.Z*b.X-a.X*b.Z)/(2*Spacing);}
        for(int i=0;i<n;++i){double sum=0;for(int j=-blur;j<=blur;++j)sum+=turn[((i+j)%n+n)%n];Samples[i].Curvature=sum/(2*blur+1);}
        Reset();
    }
    /** Reads the car as the web race loop does. */
    View Look(const Vehicle& car,int& hint) const {
        View v;v.At=car.Chassis.Position();const TrackPosition p=Track->Locate(-v.At.Z,v.At.X,hint);hint=p.Index;const Quat& q=car.Chassis.Rotation;
        v.Index=int(std::lround(p.Along/Spacing))%int(Samples.size());v.Along=p.Along;v.Lateral=p.Lateral;v.Grounded=car.Contact.Grounded;v.Velocity=car.Chassis.Velocity;
        v.Yaw=std::atan2(2*(q.X*q.Z+q.W*q.Y),1-2*(q.X*q.X+q.Y*q.Y));v.Speed=car.ForwardSpeed();v.Slip=car.SideslipDeg()*DegToRad;return v;
    }
    Controls Drive(const View& v,const Config& c,double dt=StepSeconds){
        const bool wrongTyres=c.Tuning!=Setup::Snow,bold=!wrongTyres;
        const double maxSpeed=38,lateral=c.Kind==CarKind::Polo?2.8:c.Kind==CarKind::Skoda?2.91:2.85,braking=c.Kind==CarKind::Polo?3.05:3.2,gain=2.1;
        const double half=Track->RoadHalf,speed=std::max(0.,v.Speed),beta=v.Slip,look=6+speed*.36;
        const Sample& aim=Samples[IndexAt(v.Along+look)];const double here=Samples[v.Index].Curvature,upcoming=Samples[IndexAt(v.Along+look+16)].Curvature;
        // Come from the outside, then use a small inside offset that leaves room for the slide.
        const double apex=-Clamp(here*26,-.65,.65),approach=Clamp(upcoming*16,-.35,.35)*(1-Clamp(std::abs(here)/.009,0,1));
        const double offset=bold&&State==Phase::Power?-Side*.9:apex+approach;
        const double dx=aim.At.X+aim.Right.X*offset-v.At.X,dz=aim.At.Z+aim.Right.Z*offset-v.At.Z,travelYaw=v.Yaw-beta;
        const double error=Wrap(std::atan2(-dx,-dz)-v.Yaw),travelError=Wrap(std::atan2(-dx,-dz)-travelYaw);
        const double steering=std::abs(error)>Pi/2?-Sign(error):Clamp(-std::atan(2*c.Wheelbase*std::sin(error)/std::max(3.,std::hypot(dx,dz)))/(c.MaxSteerDeg*Pi/180)*gain,-1,1);
        double target=maxSpeed*(wrongTyres?.88:1),peak=0,bend=0;
        for(int n=0;n<20;++n){
            const double k=CurvatureAt(v.Index+n),curve=std::max(.0001,std::abs(k)),grip=bold?1+.34*Clamp((curve-.010)/.009,0,1):1,late=bold&&curve>.014?1.02:1;
            target=std::min(target,std::sqrt((wrongTyres?.70:1)*(lateral*grip/curve+2*braking*late*n*Spacing)));
            if(n<=5&&std::abs(k)>peak){peak=std::abs(k);bend=k;}
        }
        const Vec3& right=Samples[v.Index].Right;const double edge=std::abs(v.Lateral),drift=v.Velocity.X*right.X+v.Velocity.Z*right.Z,ahead=std::abs(v.Lateral+drift*.35);
        const bool unsafe=v.Grounded<3||edge>half-(bold?2.3:2.1)||ahead>half-(bold?2.1:1.5)||std::abs(travelError)>.65||std::abs(beta)>(bold?.70:.55);
        if(std::abs(error)>Pi/2)target=std::min(target,6.);
        // Slow down before the sideways speed carries the car off the road, not when it has arrived there.
        const double margin=half-std::max(edge,ahead);
        if(bold&&margin<3.15)target=std::min(target,std::max(9.,maxSpeed*Clamp((margin-.6)/2.55,.28,1)));
        else if(edge>half-1.1)target=std::min(target,9.);
        Controls in;in.Steer=steering;in.Brake=Clamp((v.Speed-target)*.25,0,1);in.Throttle=in.Brake>.05?0:Clamp((target-v.Speed)*.24+.14,0,1);
        Elapsed+=dt;
        const int direction=-int(Sign(bend));const Bend candidate=RemainingBend(v.Index,direction);
        const bool rested=!Entry||std::fmod(v.Along-*Entry+Track->Length,Track->Length)>38,passed=!Exit||Ahead(*Exit,v.Along)>-3;
        if(State==Phase::Grip&&rested&&passed&&!unsafe&&!wrongTyres&&edge<half-3.5&&peak>=(bold?(c.Kind==CarKind::Puma?.014:.013):.016)&&std::abs(here)>.009&&Sign(here)==Sign(bend)
            &&candidate.Distance>18&&candidate.Turn>(bold?.24:.22)&&speed>9.5&&speed<target+(bold?2.8:1.4)&&speed<(bold?24:21)&&std::abs(beta)<(bold?.12:.10)&&direction*steering>.035){
            State=Phase::Flick;Elapsed=0;Side=direction;Entry=v.Along;Exit=std::fmod(v.Along+candidate.Distance,Track->Length);
        }
        const double tooFast=target+(bold?3.9:2.7);
        if((State==Phase::Flick||State==Phase::Power)&&(unsafe||speed>tooFast||speed<6)){State=Phase::Recover;Elapsed=0;}
        if(State==Phase::Flick){
            if(std::abs(beta)<=(bold?.24:.17)&&Elapsed<(bold?.40:.34)){Controls pull;pull.Steer=Side*Clamp(std::abs(steering)+.55,.55,.85);pull.Throttle=.42;pull.Handbrake=1;return pull;}
            State=Phase::Power;Elapsed=0;
        }
        if(State==Phase::Power){
            const Bend rest=RemainingBend(v.Index,Side);
            if(rest.Distance>std::max(4.,speed*(bold?.48:.55))&&rest.Turn>.10&&!unsafe&&speed<=tooFast){
                const double wanted=bold?Clamp(31*Pi/180-.05+3*rest.Peak,.17,31*Pi/180):Clamp(.15+3*rest.Peak,.17,.23),limit=bold?.60:.40;
                Controls slide;slide.Steer=Clamp(steering+(beta+Side*wanted)*(bold?.62:.55),-limit,limit);slide.Throttle=Clamp(in.Throttle,bold?.30:.21,bold?.80:.62);
                // Ask for more angle only with room beside the car, and less towards the exit.
                if(bold)slide.SlipTargetDeg=20+15*Clamp(rest.Turn/1.4,0,1)*Clamp((margin-1.9)/2.6,0,1)*Clamp(1-.12*std::max(0.,Side*drift-.5),.2,1);
                return slide;
            }
            State=Phase::Recover;Elapsed=0;
        }
        if(State==Phase::Recover){
            if((std::abs(beta)<.07&&Elapsed>.22)||Elapsed>1.5){State=Phase::Grip;Elapsed=0;}
            else{
                const double limit=bold?.75:.55,edgeBrake=bold&&margin<2.5?Clamp((2.5-margin)*.5,0,.65):0;
                in.Steer=Clamp(steering,-limit,limit);in.Throttle=0;in.Brake=std::max(std::min(in.Brake,.3),edgeBrake);
            }
        }
        return in;
    }
private:
    enum class Phase {Grip,Flick,Power,Recover} State=Phase::Grip;
    double Elapsed=0;int Side=0;std::optional<double> Entry,Exit;
    struct Bend {double Distance=0,Turn=0,Peak=0;};
    static double Wrap(double a){return std::atan2(std::sin(a),std::cos(a));}
    double Ahead(double from,double to) const {return std::fmod(to-from+Track->Length*1.5,Track->Length)-Track->Length*.5;}
    int IndexAt(double along) const {const int n=int(Samples.size());return ((int(std::floor(along/Spacing))%n)+n)%n;}
    double CurvatureAt(int i) const {return Samples[i%int(Samples.size())].Curvature;}
    /** Follows a bend to its exit, so a hairpin and a kink get slides of different length. */
    Bend RemainingBend(int index,int direction) const {
        Bend b;const int most=std::min(int(Samples.size()),int(std::ceil(180/Spacing)));
        for(int n=0;n<most;++n){
            const double k=CurvatureAt(index+n);if(-Sign(k)!=direction||std::abs(k)<.0048)break;
            b.Distance+=Spacing;b.Turn+=std::abs(k)*Spacing;b.Peak=std::max(b.Peak,std::abs(k));
        }
        return b;
    }
};
/** Follows the racing line with a speed plan made from the grip of this car on this road and the crests in it.
    Rally cars in Sport slide through the snow instead. */
class RouteDriver {
public:
    const Circuit* Track=nullptr;bool bWet=false;
    /** 1 is as fast as the car can go without mistakes. */
    double Pace=1;
    Controls Drive(const Vehicle& car){
        const Plan wanted{Track,car.Car.Kind,car.Car.Tuning,car.Mode,bWet,Pace};if(!(wanted==Made)){Made=wanted;Prepare(car);}
        if(car.Car.IsRally()&&car.Mode==AssistMode::Sport&&Track->Road==RoadKind::Snow){
            if(Rally.Track!=Track)Rally.Prepare(*Track);
            // The web driver does not look at crests. The baked jumps throw the car, so arrive a little slower.
            Controls in=Rally.Drive(Rally.Look(car,Hint),car.Car);const double over=car.ForwardSpeed()-Takeoff[Hint];
            if(over>0){in.Throttle=0;in.Brake=std::max(in.Brake,Clamp(over*.2,0,.6));}
            return in;
        }
        Rally.Reset();
        const Config& c=car.Car;const Body& body=car.Chassis;const Vec3 at=body.Position();const TrackPosition p=Track->Locate(-at.Z,at.X,Hint);Hint=p.Index;
        const double speed=std::max(0.,car.ForwardSpeed()),target=Goal[(p.Index+int(speed*.12/Track->Step))%Track->Count()];
        const auto& s=Track->At(p.Index+int(std::lround((5+speed*.36)/Track->Step)));
        const double dx=s.X+s.RightX*s.Line*.8+at.Z,dy=s.Y+s.RightY*s.Line*.8-at.X;
        // Aim the travel direction, not the nose, at the line. Then turn the front tyres to the slip angle that gives the needed force.
        const Vec3 f=body.DirToWorld({0,0,-1});const double heading=std::atan2(f.X,-f.Z),beta=speed>3?car.SideslipDeg()*DegToRad:0;
        const double error=Wrap(std::atan2(dy,dx)-heading-beta),bend=2*std::sin(error)/std::max(4.,std::hypot(dx,dy));
        const Vec3 front=body.DirToLocal(body.VelocityAt(body.ToWorld({0,0,-.5*c.Wheelbase})));const double flow=std::atan2(front.X,std::max(1.,-front.Z));
        const double needed=bend*speed*speed/Grip,turning=-body.DirToLocal(body.Omega).Y;
        // Also stop the car from turning faster than the road asks, or it swings from one slide into the next.
        const double use=Clamp(needed-(turning-bend*speed)*.65,-1,1),slip=Sign(use)*TyreAngle(std::abs(use),car),rolling=std::atan(c.Wheelbase*bend);
        const double wheel=Lerp(rolling,flow+slip,Smoothstep(4,10,speed));
        Controls in;in.Steer=Clamp(wheel/(c.MaxSteerDeg*DegToRad),-1,1);
        // Facing the wrong way: full lock, slowly. Stuck against a barrier: back off and turn.
        if(std::abs(error)>Pi/2)in.Steer=Sign(error);
        Stuck=std::abs(car.ForwardSpeed())<.7&&target>3?Stuck+StepSeconds:Stuck>2?Stuck+StepSeconds:0;if(Stuck>4.5)Stuck=0;
        if(Stuck>2){in.Steer=-Sign(error);in.Brake=1;return in;}
        if(car.Contact.Grounded==0){in.Steer=Clamp(flow/(c.MaxSteerDeg*DegToRad),-1,1);in.Throttle=.25;return in;}
        in.Throttle=speed<target?Clamp((target-speed)*.28+.12,0,1):0;
        const int now=p.Index+int(speed*.12/Track->Step),later=now+std::max(1,int(5/Track->Step));const double end=Goal[later%Track->Count()],slowing=std::max(0.,(target*target-end*end)/(2*(later-now)*Track->Step));
        in.Brake=speed>target-.3&&slowing+speed-target>.4?Clamp(slowing/FullBraking+(speed-target)*.2,0,1):0;if(in.Brake>.02)in.Throttle=0;
        in.bStraightAero=std::abs(wheel)<.02&&target>speed+4&&speed>50;
        // Ease the pedals like a driver who feels the wheels spin or lock.
        double spin=0,lock=0;for(const Wheel& w:car.Tyres)if(w.bGrounded){spin=std::max(spin,w.SlipRatio);lock=std::max(lock,-w.SlipRatio);}
        const double slide=std::max(0.,std::abs(beta)-PeakAngle*1.1)/PeakAngle;
        const auto ease=[](double& pedal,double slip){pedal+=(Clamp((1.5-slip)/.7,0,1)-pedal)*.25;};
        ease(Traction,std::max(spin/PeakRatio,.8+slide));ease(Bite,lock/PeakRatio+.1);
        const double left=std::sqrt(std::max(.02,1-use*use));
        in.Throttle*=Traction*(speed>6?std::max(.25,left):1);in.Brake*=Bite*std::max(.2,left);return in;
    }
    void Reset(){Hint=0;Traction=Bite=1;Stuck=0;Rally.Reset();}
private:
    struct Plan {const Circuit* Track=nullptr;CarKind Kind{};Setup Tuning{};AssistMode Mode{};bool bWet=false;double Pace=1;bool operator==(const Plan&) const=default;} Made;
    int Hint=0;std::vector<double> Goal,Takeoff;RallyDriver Rally;double Grip=10,PeakAngle=.1,Usable=1,FullBraking=10,PeakRatio=.14,Traction=1,Bite=1,Stuck=0;
    static constexpr double Flight=1.2; // how many times its weight a crest can ask from the car; above 1 it flies
    static double Wrap(double a){return std::atan2(std::sin(a),std::cos(a));}
    /** Slip angle at which the front tyres give this share of their grip. */
    double TyreAngle(double share,const Vehicle& car) const {
        const Tire& t=car.Car.FrontTire;const Surface& road=car.Surfaces()[int(Track->SurfaceAt(1,0,bWet))];const double B=t.Lat.B*road.LateralStiffnessScale/road.PeakSlipAngleScale;
        double low=0,high=PeakAngle;for(int i=0;i<12;++i){const double middle=(low+high)/2;(MagicFormula(middle,t.Lat,B,9,0)<share?low:high)=middle;}
        return high;
    }
    void Prepare(const Vehicle& car){
        const Surface& road=car.Surfaces()[int(Track->SurfaceAt(1,0,bWet))];const Config& c=car.Car;
        const double tyre=std::min(c.FrontTire.BaseMu,c.RearTire.BaseMu),mu=tyre*road.FrictionMu;const bool formula=c.Kind==CarKind::McLaren;
        // Stability control resists a sideways car, so the rear tyres never reach their best slip angle in the assisted modes on loose ground.
        const double stiffness=c.RearTire.Lat.B*road.LateralStiffnessScale/road.PeakSlipAngleScale;
        const double held=ProfileOf(car.Mode).YawStability>0?c.NaturalDriftDeg*DegToRad*.85:1;
        Usable=MagicFormula(std::min(held,c.RearTire.PeakSlipAngleDeg*DegToRad*road.PeakSlipAngleScale),c.RearTire.Lat,stiffness,9,0);
        FullBraking=2*(c.BrakeFront+c.BrakeRear)/(c.FrontTire.Radius*c.Mass);
        Grip=9.81*mu*(formula&&Track->Road!=RoadKind::Asphalt?.6:1);PeakAngle=std::min(c.FrontTire.PeakSlipAngleDeg,c.RearTire.PeakSlipAngleDeg)*DegToRad*road.PeakSlipAngleScale;PeakRatio=.14*road.PeakSlipAngleScale;
        // Part of the grip that the plan uses, and what the wings of the single seater add with speed.
        const double use=(Track->Road==RoadKind::Asphalt?(formula?.88:.80):(car.Mode==AssistMode::Simulation?.6:.72))*Pace,lateral=Grip*use*Usable,wings=formula?.00312*road.FrictionMu:0,braking=Grip*use*(formula?1.5:.8);
        // The single seater has no suspension travel for rough roads.
        const double ceiling=(Track->Road==RoadKind::Asphalt?88:formula?13:Track->Road==RoadKind::Gravel?34:c.IsRally()?30:19)*Pace;
        const int count=Track->Count(),reach=std::max(1,int(std::lround(6/Track->Step))),crest=std::max(1,int(std::lround(10/Track->Step)));Goal.resize(count);Takeoff.resize(count);
        // Curvature of the driven line and of the crests, then a backwards pass for braking distance.
        const auto at=[this](int i){const auto& s=Track->At(i);return Vec3{s.X+s.RightX*s.Line*.8,s.Y+s.RightY*s.Line*.8,0};};
        for(int i=0;i<count;++i){
            const Vec3 a=at(i-reach),b=at(i),d=at(i+reach),u=b-a,v=d-b;const double turn=std::abs(std::atan2(u.X*v.Y-u.Y*v.X,u.Dot(v)))/std::max(1.,.5*(u.Length()+v.Length()));
            const double span=crest*Track->Step,over=std::max(0.,(2.*Track->At(i).Z-Track->At(i-crest).Z-Track->At(i+crest).Z)/(span*span));
            // Over a crest the car gets light: keep the wheels on the road, and turn with the weight that is left.
            Goal[i]=std::min({ceiling,std::sqrt(lateral/std::max(turn-wings+lateral/9.81*over,1e-4)),std::sqrt(9.81*1.1/std::max(over,1e-4))});Takeoff[i]=std::sqrt(9.81*Flight/std::max(over,1e-4));
        }
        for(int i=2*count;i-->0;){double& t=Takeoff[i%count];t=std::min(t,std::sqrt(Takeoff[(i+1)%count]*Takeoff[(i+1)%count]+2*2.5*Track->Step));}
        for(int i=2*count;i-->0;){
            const double next=Goal[(i+1)%count],grade=(Track->At(i+1).Z-Track->At(i).Z)/Track->Step;double& g=Goal[i%count];
            g=std::min(g,std::sqrt(next*next+2*std::max(.4,braking+9.81*grade)*Track->Step));
        }
        Traction=Bite=1;
    }
};
}
