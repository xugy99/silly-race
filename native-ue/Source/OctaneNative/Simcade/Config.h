#pragma once
// What a car, a surface and a driving mode are made of. The default Config is the F1 2026 preset fitted
// to the McLaren art; Presets.h builds the other cars. All values equal the web Simcade engine.
#include "Math.h"
#include <array>
#include <vector>
namespace Simcade {
enum class SurfaceId {Asphalt,Kerb,Grass,Gravel,Wet,Mud,SnowIce,SnowPacked,SnowLoose,Ice};
constexpr int SurfaceCount=10;
enum class RoadKind : int {Asphalt,Gravel,Snow};
/** Springs and tyres of the rally cars. The other cars have one setup, Stock. */
enum class Setup {Stock,Tarmac,Gravel,Snow};
enum class CarKind {McLaren,Puma,Skoda,Polo,Mazda6,Polo2009};
enum class Layout {Rear,Front,All};
enum class AssistMode {Sport,Pro,Simulation};
struct Surface {
    const char* Label;double FrictionMu,RollingResistance,RoughnessAmplitude,RoughnessFrequency,LateralStiffnessScale,PeakSlipAngleScale,PlateauBoost,TcSlipTarget,CorneringDrag;
};
using SurfaceTable=std::array<Surface,SurfaceCount>;
inline constexpr SurfaceTable BaseSurfaces{{
    {"DRY",1.,.012,.002,1.8,1.,1.,0.,.16,0.},
    {"KERB",.86,.02,.018,11.5,.92,1.1,.05,.18,0.},
    {"GRASS",.55,.035,.025,3.2,.62,1.4,.1,.34,.02},
    {"GRAVEL",.64,.038,.038,4.2,.58,1.85,.18,.45,.015},
    {"WET",.72,.016,.003,2.,.88,1.15,.04,.14,0.},
    {"MUD",.48,.065,.052,3.1,.48,2.1,.2,.55,.03},
    {"SNOW ICE",.34,.028,.014,2.6,.42,2.25,.22,.38,.01},
    {"SNOW",.43,.025,.012,2.6,.5,1.9,.18,.32,.01},
    {"DEEP SNOW",.29,.055,.035,3.1,.39,2.4,.22,.45,.025},
    {"ICE",.19,.013,.003,2.1,.31,2.1,.13,.2,.003}}};
inline const Surface& SurfaceOf(SurfaceId id){return BaseSurfaces[int(id)];}
inline bool IsSnow(SurfaceId id){return id>=SurfaceId::SnowIce;}
inline bool IsLowGrip(SurfaceId id){return id==SurfaceId::Grass||id==SurfaceId::Gravel||id==SurfaceId::Mud||IsSnow(id);}
/** Grip as this car feels it: snow tyres bite into snow, and Sport is kinder there than the other modes. */
inline const SurfaceTable& SurfacesFor(Setup setup,AssistMode mode){
    static const auto tables=[]{
        std::array<std::array<SurfaceTable,2>,2> all;
        for(int snowTyres=0;snowTyres<2;++snowTyres)for(int sport=0;sport<2;++sport){
            SurfaceTable t=BaseSurfaces;const auto tune=[&](SurfaceId id,double tyre,double grip,double stiffness){
                Surface& s=t[int(id)];if(snowTyres)s.FrictionMu*=tyre;
                if(sport){s.FrictionMu*=grip;s.LateralStiffnessScale=std::min(1.,s.LateralStiffnessScale*stiffness);}
            };
            tune(SurfaceId::SnowPacked,1.6,1.25,1.16);tune(SurfaceId::SnowLoose,1.6,1.45,1.23);tune(SurfaceId::SnowIce,1.5,1.35,1.2);tune(SurfaceId::Ice,1.5,1.7,1.3);
            all[snowTyres][sport]=t;
        }
        return all;
    }();
    return tables[setup==Setup::Snow][mode==AssistMode::Sport];
}
/** What a Sport rally driver asks of the rear tyres: a handbrake flick, or a slide held on the throttle. */
enum class RallySlide {None,Entry,Hold};
struct AssistProfile {
    const char* Label;double SpeedSteering,SlipHeadroom,CounterSteer,YawStability,Abs,Tc,AirborneLeveling;
};
inline const AssistProfile& ProfileOf(AssistMode mode){
    static constexpr AssistProfile table[]={
        {"SPORT",.92,1.3,.68,.78,.95,.82,.75},
        {"PRO",.65,1.65,.36,.38,.65,.45,.35},
        {"SIMULATION",0.,3.,0.,0.,0.,0.,0.}};
    return table[int(mode)];
}
struct Pacejka {double B,C,D,E;};
struct Strut {double MountY,RestLength,MaxTravel,SpringRate,Progressive,Bump,Rebound,AntiRoll;};
struct Tire {double Radius,Mass,BaseMu,ReferenceLoad,LoadSensitivity;Pacejka Lat,Long;double PeakSlipAngleDeg,PlateauFloor;};
struct AeroMode {double Cd,ClFront,ClRear;};
/** Limited-slip differential. An open one splits the torque in half. */
struct Differential {bool bLimitedSlip=false;double Preload=0,PowerLock=0,CoastLock=0;};
struct Config {
    CarKind Kind=CarKind::McLaren;Setup Tuning=Setup::Stock;
    double Mass=798,Wheelbase=3.6,TrackFront=1.50418,TrackRear=1.526,Width=2.,Length=5.498,Height=1.15,NominalClearance=.043;
    Vec3 Com{0,.25,.153*3.6/3.4};
    Vec3 InertiaScale{1.,1.08,1.05};
    double BottomingDrag=9500;
    double MaxSteerDeg=22,Ackermann=.35,SteerRateDeg=185,NaturalDriftDeg=9.5;
    // Mount height follows the art's rolling radius so static clearance is unchanged.
    Strut Front{.347+.36318-.345,.06,.055,122000,1.85,6200,7800,48000};
    Strut Rear{.35+.36318-.345,.065,.06,138000,1.95,6800,8600,36000};
    double HighSpeedDamperRatio=.55,HighSpeedThreshold=.35;
    Tire FrontTire{.36318,17.5,1.68,3200,.11,{13.5,1.45,1.,-.25},{15.,1.55,1.04,.1},6.2,.82};
    Tire RearTire{.36318,19.5,1.74,3600,.10,{13.,1.45,1.,-.2},{15.5,1.55,1.06,.1},6.5,.83};
    double AirDensity=1.225,FrontalArea=1.5;
    AeroMode Corner{1.04,1.42,1.78},Straight{.6,.78,.96};
    bool bActiveAero=true,bGroundEffect=true;
    double GroundOptimal=.032,GroundStall=.085,GroundBonus=1.15,GroundStallFactor=.58;
    Layout Drive=Layout::Rear;
    double CenterSplitFront=.5,CenterLock=.8;
    bool bFrontRpmOnDisconnect=false; // the engine follows the front wheels while the handbrake frees the rear axle
    double IdleRpm=3800,MaxRpm=12200,ShiftUpRpm=11750,ShiftDownRpm=8600,EngineBraking=95;
    std::vector<std::array<double,2>> Torque{{3500,210},{5500,310},{7500,375},{9500,405},{10500,400},{11500,365},{12200,330}};
    double HybridPowerW=350000,HybridTorque=360,TaperStartKmh=290,TaperEndKmh=345; // no power: no hybrid
    double ShiftTime=.015,FinalDrive=3.85,ReverseRatio=-3.4;
    std::vector<double> Gears{3.18,2.48,2.02,1.7,1.47,1.31,1.2,1.12};
    Differential FrontDiff,RearDiff{true,120,.42,.55};
    double BrakeFront=5600,BrakeRear=4100,HandbrakeRear=1800;
    bool bHandbrakeFreesRear=false;
    bool IsRally() const {return Kind==CarKind::Puma||Kind==CarKind::Skoda||Kind==CarKind::Polo;}
    bool IsRoadCar() const {return Kind==CarKind::Mazda6||Kind==CarKind::Polo2009;}
};
struct Controls {
    double Throttle=0,Brake=0,Steer=0,Handbrake=0;bool bStraightAero=false;bool bAllowReverse=true;
    double SlipTargetDeg=0; // Sport rally: how far the driver wants to slide; 0 leaves it to the steering
};
struct GroundHit {bool bHit=false;double Distance=0;Vec3 Point,Normal{0,1,0};SurfaceId Surface=SurfaceId::Asphalt;};
}
