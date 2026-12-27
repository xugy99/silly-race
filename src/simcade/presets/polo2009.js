// Shanghai Volkswagen 1.4 AT Highline (MY2008, sold into 2009); road car.
const massKg=1168, wheelbaseM=2.460, frontShare=.62, nominalClearanceM=.120;
const radiusM=15*.0254/2+.195*.55;
const ratio=16.5, turns=2.8;
function suspension(type,share,springRateNPerM,bump,rebound,bar,camberDeg){
  const restLengthM=.27,sag=massKg*9.81*share/(2*springRateNPerM);
  return {type,mountY:radiusM+restLengthM-sag-nominalClearanceM,restLengthM,
    maxTravelM:.19,springRateNPerM,progressiveFactor:0,bumpDamperNsPerM:bump,
    reboundDamperNsPerM:rebound,highSpeedDamperRatio:.52,highSpeedThresholdMps:.7,
    antiRollBarNPerM:bar,camberDeg};
}
function tire(){
  return {radiusM,widthM:.195,massKg:16,baseMu:.91,referenceLoadN:2860,loadSensitivity:.11,
    pacejkaLat:{B:9.8,C:1.36,D:1,E:-.45},pacejkaLong:{B:10.5,C:1.48,D:1,E:-.3},
    peakSlipAngleDeg:9.5,simcadePlateauFloor:.78};
}
export const polo2009={
  id:'vw_polo_9n3_14at',name:'Shanghai Volkswagen Polo 1.4 Highline 6AT',category:'ROAD',
  chassis:{massKg,dimensions:{lengthM:3.916,widthM:1.650,heightM:1.465,wheelbaseM,
    trackFrontM:1.435,trackRearM:1.425,nominalClearanceM},frontWeightDistribution:frontShare,
    comLocal:{x:0,y:.43,z:(.5-frontShare)*wheelbaseM},inertiaScale:{pitch:1,yaw:1,roll:1},bottomingDragCoeff:2400},
  steering:{ratio,turns,maxSteerAngleDeg:180*turns/ratio,ackermannFactor:.77,steerRateDegPerSec:100},
  suspension:{front:suspension('MacPherson strut',frontShare,26500,1750,2600,8400,-.5),
    rear:suspension('torsion beam',1-frontShare,19200,1450,2250,4900,-1)},
  tires:{compoundName:'195/55R15 road',front:tire(),rear:tire()},
  aerodynamics:{airDensity:1.225,frontalAreaM2:1.98,zMode:{cd:.32,clFront:0,clRear:0},activeAeroSupported:false,groundEffect:{enabled:false}},
  drivetrain:{layout:'FWD',displacementCc:1390,cylinders:4,aspiration:'natural',idleRpm:750,maxRpm:6250,
    shiftUpRpm:5600,shiftDownRpm:2200,engineBrakingNm:33,
    torqueCurveIceNm:[[750,65],[1500,96],[2500,119],[3750,130],[5000,63000/(5000*2*Math.PI/60)],[5600,103],[6250,89]],
    hybridSystem:{enabled:false},differentials:{},gearbox:{gearRatios:[4.148,2.370,1.556,1.155,.859,.686],reverseRatio:-3.394,finalDrive:4.067,shiftTimeSec:.33}},
  brakes:{frontDiscM:.256,rearDiscM:.23,maxBrakeTorqueFrontNm:1300,maxBrakeTorqueRearNm:475,
    handbrakeTorqueRearNm:950,handbrakeDisconnectsRear:false},naturalDriftWindowDeg:8
};
