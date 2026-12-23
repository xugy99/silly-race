// FAW Mazda6 GG 2.3 automatic. See docs/mazda6.md for sources and estimates.
const massKg=1437, wheelbaseM=2.675, frontShare=.60, nominalClearanceM=.130;
const radiusM=16*.0254/2+.205*.55;
const ratio=16.1, turns=2.54;

function suspension(type,share,springRateNPerM,bump,rebound,bar,camberDeg){
  // Linear wheel rates. Set static spring sag from the load on one corner.
  const restLengthM=.29, sag=massKg*9.81*share/(2*springRateNPerM);
  return {type,mountY:radiusM+restLengthM-sag-nominalClearanceM,restLengthM,
    maxTravelM:.215,springRateNPerM,progressiveFactor:0,bumpDamperNsPerM:bump,
    reboundDamperNsPerM:rebound,highSpeedDamperRatio:.52,highSpeedThresholdMps:.7,
    antiRollBarNPerM:bar,camberDeg};
}
function tire(){
  return {radiusM,widthM:.205,massKg:19,baseMu:.94,referenceLoadN:3400,loadSensitivity:.11,
    pacejkaLat:{B:10,C:1.36,D:1,E:-.45},pacejkaLong:{B:11,C:1.48,D:1,E:-.3},
    peakSlipAngleDeg:9,simcadePlateauFloor:.78};
}

export const mazda6 = {
  id:'mazda6_gg_23',name:'2008 Mazda6 2.3 5AT',category:'ROAD',
  chassis:{massKg,dimensions:{lengthM:4.670,widthM:1.780,heightM:1.435,wheelbaseM,
    trackFrontM:1.540,trackRearM:1.540,nominalClearanceM},
    frontWeightDistribution:frontShare,comLocal:{x:0,y:.40,z:(.5-frontShare)*wheelbaseM},
    inertiaScale:{pitch:1,yaw:1,roll:1},bottomingDragCoeff:2900},
  steering:{ratio,turns,maxSteerAngleDeg:180*turns/ratio,ackermannFactor:.72,steerRateDegPerSec:105},
  suspension:{
    front:suspension('double wishbone',frontShare,34000,2300,3300,11500,-.5),
    rear:suspension('E-type multilink',1-frontShare,24500,1800,2700,6300,-.9)
  },
  tires:{compoundName:'205/55R16 road',front:tire(),rear:tire()},
  aerodynamics:{airDensity:1.225,frontalAreaM2:2.12,zMode:{cd:.31,clFront:0,clRear:0},
    activeAeroSupported:false,groundEffect:{enabled:false}},
  drivetrain:{
    layout:'FWD',displacementCc:2261,cylinders:4,aspiration:'natural',
    idleRpm:750,maxRpm:6500,shiftUpRpm:6300,shiftDownRpm:2450,engineBrakingNm:43,
    // China L3X: 204 Nm at 4000, 120 kW at 6500. Other knots are estimates.
    torqueCurveIceNm:[[750,102],[1500,155],[2500,187],[4000,204],[5000,199],
      [6000,188],[6500,120000/(6500*2*Math.PI/60)]],
    hybridSystem:{enabled:false},differentials:{}, // Open front differential
    gearbox:{gearRatios:[3.620,1.925,1.285,.933,.692],reverseRatio:-3.405,finalDrive:3.863,shiftTimeSec:.29}
  },
  brakes:{frontDiscM:11.1*.0254,rearDiscM:11*.0254,
    maxBrakeTorqueFrontNm:1710,maxBrakeTorqueRearNm:780,
    handbrakeTorqueRearNm:1250,handbrakeDisconnectsRear:false},
  naturalDriftWindowDeg:9
};
