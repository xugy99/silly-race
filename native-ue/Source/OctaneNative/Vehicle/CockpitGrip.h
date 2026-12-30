#pragma once
#include <cmath>
namespace OctaneCockpit {
struct Pose {double Angle,Release;};
constexpr double FormulaLockDegrees=1.65*180./3.141592653589793;
inline double FormulaAngle(double roadRadians,double roadLock){
    const double fraction=roadLock>0.?roadRadians/roadLock:0.;
    return FormulaLockDegrees*(fraction>1.?1.:fraction< -1.?-1.:fraction);
}
// Match the browser's shuffle steering: planted through small corrections,
// then alternating 50-degree hand strokes. Road-wheel angle is authoritative.
inline Pose Grip(double wheel,int side,bool regrip){
    if(!std::isfinite(wheel))wheel=0.;
    if(!regrip)return {wheel,0};
    constexpr double Step=50.,First=35.,Rest=-35.,Pi=3.141592653589793;
    const double sign=wheel<0.?-1.:1.,a=std::abs(wheel);
    const double start=First+(side*sign>0.?Step:0.);
    if(a<=start)return {sign*a,0.};
    const double distance=a-start,cycle=std::floor(distance/(2.*Step)),p=distance-cycle*2.*Step;
    if(p<Step){
        const double from=cycle==0.?start:Rest+Step,t=p/Step,e=t*t*(3.-2.*t),r=std::sin(Pi*t);
        return {sign*(from+(Rest-from)*e),r*r};
    }
    return {sign*(Rest+p-Step),0.};
}
}
