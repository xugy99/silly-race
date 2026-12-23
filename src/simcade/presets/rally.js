// Non-hybrid AWD. Published engine points and dimensions are separated
// from game estimates in docs/rally.md. Each call builds independent data.
export function rallyPreset(kind){
  if(kind!=='polo'&&kind!=='skoda')throw Error('Unknown rally car '+kind);
  const polo=kind==='polo',wheelbaseM=polo?2.48:2.47,track=polo?1.61:1.572;
  const frontWeightDistribution=polo?.55:.57,radiusM=polo?.303:.322;
  const drivetrain={
    layout:'AWD',centerTorqueSplitFront:.5,centerLockStiffness:polo?.91:1,
    frontRpmOnRearDisconnect:true,
    idleRpm:polo?1450:1250,maxRpm:polo?7500:6900,shiftUpRpm:polo?6800:6250,
    shiftDownRpm:polo?4050:3450,engineInertia:polo?.2:.265,engineBrakingNm:polo?101:91,
    torqueCurveIceNm:polo?
      [[1200,164],[2100,269],[3100,370],[4100,414],[5000,430],[5500,401],[6250,357.5],[6800,317],[7500,252]]:
      [[1100,157],[2000,282],[2900,379],[3700,410],[4750,420],[5250,382],[5750,347],[6250,304],[6900,232]],
    hybridSystem:{enabled:false},
    gearbox:{shiftTimeSec:polo?.045:.095,finalDrive:polo?4.25:4.16,reverseRatio:-3.3,
      gearRatios:polo?[2.64,2.05,1.65,1.38,1.165,1.0]:[3.16,2.21,1.66,1.26,.985]},
    differentials:{
      front:{type:'MECH_1_5_WAY_LSD',preloadNm:polo?73:97,powerLockRatio:polo?.46:.58,coastLockRatio:polo?.22:.32},
      rear:{type:'MECH_1_5_WAY_LSD',preloadNm:polo?115:94,powerLockRatio:polo?.68:.56,coastLockRatio:polo?.32:.39}
    }
  };
  function setup(surface){
    const road=surface==='tarmac',snow=surface==='snow';
    function axle(front){
      const spring=road?(polo?71900:64700):snow?34000:39200;
      return {
        mountY:radiusM+(road?.005:0),restLengthM:road?.163:.285,
        maxTravelM:road?(polo?.18:.165):polo?.275:.26,
        springRateNPerM:spring*(front?1:polo?.88:.81),progressiveFactor:front?.92:1.08,
        bumpDamperNsPerM:(road?5650:4120)*(front?1:.87)*(polo?1:.95),
        reboundDamperNsPerM:(road?7100:5210)*(front?1:.89)*(polo?1:.96),
        highSpeedDamperRatio:.48,highSpeedThresholdMps:.75,
        antiRollBarNPerM:(road?30600:snow?9800:13500)*(front?1:polo?.96:.77),
        camberDeg:road?(front?-2.5:-2):snow?-.95:-1.55
      };
    }
    function tire(front){
      return {
        radiusM,widthM:road?.215:snow?.185:.205,massKg:polo?19:20.5,
        baseMu:(road?1.39:snow?1.12:1.23)+(front?(polo?.035:0):(polo?0:.032)),
        referenceLoadN:front?3540:2880,loadSensitivity:.08,
        pacejkaLat:{B:(road?10.8:7.7)+(front&&polo?.42:0),C:road?1.4:1.32,D:1,E:road?-.3:-.55},
        pacejkaLong:{B:9.2,C:1.42,D:1.05,E:-.25},peakSlipAngleDeg:road?8.2:snow?11:12.5,
        simcadePlateauFloor:road?.88:.92
      };
    }
    return {chassis:{dimensions:{nominalClearanceM:road?.11:.2}},
      suspension:{front:axle(true),rear:axle(false)},
      tires:{compoundName:surface+' rally',front:tire(true),rear:tire(false)}};
  }
  const aero={cd:polo?.48:.5,clFront:polo?.20:.16,clRear:polo?.34:.29};
  const {tires,suspension}=setup('gravel');
  return {
    id:polo?'vw_polo_r_wrc':'skoda_fabia_r5',name:polo?'Volkswagen Polo WRC Edition':'Škoda Fabia R5',
    category:polo?'WRC':'R5',
    chassis:{massKg:polo?1280:1310,dryMassMinKg:polo?1200:1230,
      dimensions:{wheelbaseM,trackFrontM:track,trackRearM:track,widthM:1.82,lengthM:polo?3.976:3.994,nominalClearanceM:.2},
      comLocal:{x:0,y:polo?.288:.303,z:(.5-frontWeightDistribution)*wheelbaseM},frontWeightDistribution,
      inertiaScale:{pitch:1.04,yaw:polo?.98:1.06,roll:1.05},bottomingDragCoeff:3400},
    steering:{maxSteerAngleDeg:34,ackermannFactor:polo?.56:.61,steerRateDegPerSec:polo?252:218},
    suspension,tires,drivetrain,
    aerodynamics:{airDensity:1.225,frontalAreaM2:polo?2.01:2.07,zMode:aero,xMode:{...aero},
      activeAeroSupported:false,autoCloseOnBrake:false,groundEffect:{enabled:false}},
    brakes:{maxBrakeTorqueFrontNm:3200,maxBrakeTorqueRearNm:2470,brakeBiasFront:polo?.57:.59,
      handbrakeTorqueRearNm:polo?4150:3750,handbrakeDisconnectsRear:true},
    naturalDriftWindowDeg:polo?28:24,setupVariants:{gravel:{},tarmac:setup('tarmac'),snow:setup('snow')}
  };
}
