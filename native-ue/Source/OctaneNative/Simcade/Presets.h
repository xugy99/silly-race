#pragma once
// The six Simcade cars. Sources and estimates of each number: docs/rally.md, docs/mazda6.md and src/simcade/presets/ in the web game.
#include "Config.h"
#include <cctype>
#include <string_view>
namespace Simcade {
inline Setup SetupForRoad(RoadKind road){return road==RoadKind::Snow?Setup::Snow:road==RoadKind::Gravel?Setup::Gravel:Setup::Tarmac;}

/** Everything the three rally cars share: four wheel drive and a handbrake that frees the rear axle. */
inline Config RallyBase(CarKind kind,Setup setup){
    Config c;c.Kind=kind;c.Tuning=setup;c.HighSpeedDamperRatio=.48;c.HighSpeedThreshold=.75;c.BottomingDrag=3400;c.MaxSteerDeg=34;
    c.bActiveAero=c.bGroundEffect=false;c.HybridPowerW=0;c.Drive=Layout::All;c.bHandbrakeFreesRear=true;return c;
}
/** M-Sport Ford Puma Rally1, with axles and tyre radius measured on the art. */
inline Config PumaPreset(Setup setup){
    const bool road=setup==Setup::Tarmac;Config c=RallyBase(CarKind::Puma,setup);
    c.Mass=1230;c.Wheelbase=1.295+1.305;c.TrackFront=c.TrackRear=2*.813;c.Width=1.875;c.Length=4.289;c.NominalClearance=road?.11:.2;
    c.Com={0,.295,-.104};c.InertiaScale={1.05,1.02,1.06};c.Ackermann=.55;c.SteerRateDeg=230;c.NaturalDriftDeg=27;
    const double radius=.323,mount=road?.33+radius-.33:.324+radius-.324;
    c.Front=road?Strut{mount,.155,.145,76000,.95,5900,7400,32000}:Strut{mount,.285,.27,38500,.95,4300,5400,14000};
    c.Rear=road?Strut{mount,.155,.145,68000,1.05,5400,6800,28000}:Strut{mount,.285,.27,33000,1.05,3800,4900,11500};
    const Pacejka drive{9.2,1.42,1.05,-.25};
    c.FrontTire=road?Tire{radius,21,1.44,3400,.08,{11.2,1.4,1,-.3},drive,8,.87}:Tire{radius,21,1.24,3400,.08,{7.8,1.32,1,-.55},drive,12.5,.91};
    c.RearTire=road?Tire{radius,21,1.44,3100,.08,{11,1.4,1,-.3},drive,8.2,.88}:Tire{radius,21,1.24,3100,.08,{7.6,1.32,1,-.55},drive,13,.92};
    if(setup==Setup::Snow){
        c.Front={mount,.285,.27,34000,.95,3900,4900,10000};c.Rear={mount,.285,.27,29000,1.05,3500,4500,8000};
        for(Tire* t:{&c.FrontTire,&c.RearTire}){t->BaseMu=1.12;t->PeakSlipAngleDeg=11;t->PlateauFloor=.92;}
    }
    c.FrontalArea=2.18;c.Corner=c.Straight={.54,.28,.48};
    c.CenterLock=.85;c.IdleRpm=1400;c.MaxRpm=7500;c.ShiftUpRpm=7050;c.ShiftDownRpm=4300;c.EngineBraking=115;
    c.Torque={{1200,220},{2200,345},{3200,435},{4200,445},{5200,425},{6200,395},{7000,360},{7500,315}};
    c.ShiftTime=.05;c.FinalDrive=4.1;c.ReverseRatio=-3.55;c.Gears={3.08,2.24,1.72,1.37,1.11};
    c.FrontDiff={true,90,.55,.28};c.RearDiff={true,110,.65,.35};
    c.BrakeFront=road?4200:3300;c.BrakeRear=road?2900:2600;c.HandbrakeRear=4200;return c;
}
/** Volkswagen Polo WRC (1.6 litre turbo, six gears) and Škoda Fabia R5 (smaller restrictor, five gears). */
inline Config FabiaOrPoloPreset(bool polo,Setup setup){
    const bool road=setup==Setup::Tarmac,snow=setup==Setup::Snow;Config c=RallyBase(polo?CarKind::Polo:CarKind::Skoda,setup);
    const double share=polo?.55:.57,radius=polo?.303:.322;
    c.Mass=polo?1280:1310;c.Wheelbase=polo?2.48:2.47;c.TrackFront=c.TrackRear=polo?1.61:1.572;c.Width=1.82;c.Length=polo?3.976:3.994;c.NominalClearance=road?.11:.2;
    c.Com={0,polo?.288:.303,(.5-share)*c.Wheelbase};c.InertiaScale={1.04,polo?.98:1.06,1.05};
    c.Ackermann=polo?.56:.61;c.SteerRateDeg=polo?252:218;c.NaturalDriftDeg=polo?28:24;
    const auto axle=[&](bool front){
        const double spring=road?(polo?71900:64700):snow?34000:39200;
        return Strut{radius+(road?.005:0),road?.163:.285,road?(polo?.18:.165):polo?.275:.26,spring*(front?1:polo?.88:.81),front?.92:1.08,
            (road?5650:4120)*(front?1:.87)*(polo?1:.95),(road?7100:5210)*(front?1:.89)*(polo?1:.96),(road?30600:snow?9800:13500)*(front?1:polo?.96:.77)};
    };
    const auto tyre=[&](bool front){
        return Tire{radius,polo?19:20.5,(road?1.39:snow?1.12:1.23)+(front?(polo?.035:0):(polo?0:.032)),front?3540.:2880.,.08,
            {(road?10.8:7.7)+(front&&polo?.42:0),road?1.4:1.32,1,road?-.3:-.55},{9.2,1.42,1.05,-.25},road?8.2:snow?11:12.5,road?.88:.92};
    };
    c.Front=axle(true);c.Rear=axle(false);c.FrontTire=tyre(true);c.RearTire=tyre(false);
    c.FrontalArea=polo?2.01:2.07;c.Corner=c.Straight={polo?.48:.5,polo?.20:.16,polo?.34:.29};
    c.CenterLock=polo?.91:1;c.bFrontRpmOnDisconnect=true;
    c.IdleRpm=polo?1450:1250;c.MaxRpm=polo?7500:6900;c.ShiftUpRpm=polo?6800:6250;c.ShiftDownRpm=polo?4050:3450;c.EngineBraking=polo?101:91;
    if(polo){c.Torque={{1200,164},{2100,269},{3100,370},{4100,414},{5000,430},{5500,401},{6250,357.5},{6800,317},{7500,252}};c.Gears={2.64,2.05,1.65,1.38,1.165,1};}
    else{c.Torque={{1100,157},{2000,282},{2900,379},{3700,410},{4750,420},{5250,382},{5750,347},{6250,304},{6900,232}};c.Gears={3.16,2.21,1.66,1.26,.985};}
    c.ShiftTime=polo?.045:.095;c.FinalDrive=polo?4.25:4.16;c.ReverseRatio=-3.3;
    c.FrontDiff=polo?Differential{true,73,.46,.22}:Differential{true,97,.58,.32};c.RearDiff=polo?Differential{true,115,.68,.32}:Differential{true,94,.56,.39};
    c.BrakeFront=3200;c.BrakeRear=2470;c.HandbrakeRear=polo?4150:3750;return c;
}
/** A front wheel drive road car with an automatic gearbox and an open differential. */
struct RoadCar {
    CarKind Kind;double Mass,Wheelbase,FrontShare,Clearance,Radius,ComHeight,RestLength,MaxTravel;
    struct Axle {double Spring,Bump,Rebound,AntiRoll;} Front,Rear;
    Tire Tyre;
};
inline Config RoadPreset(const RoadCar& r){
    Config c;c.Kind=r.Kind;c.Mass=r.Mass;c.Wheelbase=r.Wheelbase;c.NominalClearance=r.Clearance;c.Com={0,r.ComHeight,(.5-r.FrontShare)*r.Wheelbase};c.InertiaScale={1,1,1};
    c.HighSpeedDamperRatio=.52;c.HighSpeedThreshold=.7;c.bActiveAero=c.bGroundEffect=false;c.HybridPowerW=0;c.Drive=Layout::Front;c.FrontDiff=c.RearDiff={};
    // Linear wheel rates. The mount height gives the measured clearance once the car has settled on its springs.
    const auto axle=[&](const RoadCar::Axle& a,double share){const double sag=r.Mass*9.81*share/(2*a.Spring);return Strut{r.Radius+r.RestLength-sag-r.Clearance,r.RestLength,r.MaxTravel,a.Spring,0,a.Bump,a.Rebound,a.AntiRoll};};
    c.Front=axle(r.Front,r.FrontShare);c.Rear=axle(r.Rear,1-r.FrontShare);c.FrontTire=c.RearTire=r.Tyre;return c;
}
/** 2008 Mazda6 2.3 with a five-speed automatic. */
inline Config Mazda6Preset(){
    const double radius=16*.0254/2+.205*.55;
    Config c=RoadPreset({CarKind::Mazda6,1437,2.675,.60,.130,radius,.40,.29,.215,{34000,2300,3300,11500},{24500,1800,2700,6300},
        {radius,19,.94,3400,.11,{10,1.36,1,-.45},{11,1.48,1,-.3},9,.78}});
    c.TrackFront=c.TrackRear=1.54;c.Width=1.78;c.Length=4.67;c.Height=1.435;c.BottomingDrag=2900;
    c.MaxSteerDeg=180*2.54/16.1;c.Ackermann=.72;c.SteerRateDeg=105;c.NaturalDriftDeg=9;c.FrontalArea=2.12;c.Corner=c.Straight={.31,0,0};
    c.IdleRpm=750;c.MaxRpm=6500;c.ShiftUpRpm=6300;c.ShiftDownRpm=2450;c.EngineBraking=43;
    c.Torque={{750,102},{1500,155},{2500,187},{4000,204},{5000,199},{6000,188},{6500,120000/(6500*2*Pi/60)}};
    c.Gears={3.620,1.925,1.285,.933,.692};c.ReverseRatio=-3.405;c.FinalDrive=3.863;c.ShiftTime=.29;
    c.BrakeFront=1710;c.BrakeRear=780;c.HandbrakeRear=1250;return c;
}
/** 2009 Volkswagen Polo 1.4 with a six-speed automatic. */
inline Config Polo2009Preset(){
    const double radius=15*.0254/2+.195*.55;
    Config c=RoadPreset({CarKind::Polo2009,1168,2.460,.62,.120,radius,.43,.27,.19,{26500,1750,2600,8400},{19200,1450,2250,4900},
        {radius,16,.91,2860,.11,{9.8,1.36,1,-.45},{10.5,1.48,1,-.3},9.5,.78}});
    c.TrackFront=1.435;c.TrackRear=1.425;c.Width=1.65;c.Length=3.916;c.Height=1.465;c.BottomingDrag=2400;
    c.MaxSteerDeg=180*2.8/16.5;c.Ackermann=.77;c.SteerRateDeg=100;c.NaturalDriftDeg=8;c.FrontalArea=1.98;c.Corner=c.Straight={.32,0,0};
    c.IdleRpm=750;c.MaxRpm=6250;c.ShiftUpRpm=5600;c.ShiftDownRpm=2200;c.EngineBraking=33;
    c.Torque={{750,65},{1500,96},{2500,119},{3750,130},{5000,63000/(5000*2*Pi/60)},{5600,103},{6250,89}};
    c.Gears={4.148,2.370,1.556,1.155,.859,.686};c.ReverseRatio=-3.394;c.FinalDrive=4.067;c.ShiftTime=.33;
    c.BrakeFront=1300;c.BrakeRear=475;c.HandbrakeRear=950;return c;
}
inline bool HasPreset(std::string_view car){for(const char* k:{"mclaren","puma","skoda","polo","mazda6","polo2009"})if(car==k)return true;return false;}
/** The car on the springs and tyres of `setup`: tarmac, gravel, snow, or anything else for the best one on this road.
    Only rally cars have setups. Cars without a Simcade preset get the F1 car; ask HasPreset first. */
inline Config PresetFor(std::string_view car,std::string_view setup,RoadKind road){
    const auto named=[&](std::string_view name){return setup.size()==name.size()&&std::equal(name.begin(),name.end(),setup.begin(),[](char a,char b){return a==std::tolower(static_cast<unsigned char>(b));});};
    const Setup tuning=named("tarmac")?Setup::Tarmac:named("gravel")?Setup::Gravel:named("snow")?Setup::Snow:SetupForRoad(road);
    if(car=="puma")return PumaPreset(tuning);
    if(car=="polo"||car=="skoda")return FabiaOrPoloPreset(car=="polo",tuning);
    if(car=="mazda6")return Mazda6Preset();
    if(car=="polo2009")return Polo2009Preset();
    return {};
}
}
