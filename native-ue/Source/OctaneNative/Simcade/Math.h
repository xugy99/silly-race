#pragma once
// Native port of src/simcade/math/math3d.js. Metres, Y up, -Z forward, +X right.
#include <algorithm>
#include <cmath>
namespace Simcade {
constexpr double Pi=3.14159265358979323846, Epsilon=1e-6, DegToRad=Pi/180., RadToDeg=180./Pi;
inline double Clamp(double v,double lo,double hi){return v<lo?lo:v>hi?hi:v;}
inline double Lerp(double a,double b,double t){return a+(b-a)*t;}
inline double Sign(double v){return v>0?1.:v<0?-1.:0.;}
inline double Smoothstep(double a,double b,double x){const double t=Clamp((x-a)/std::max(Epsilon,b-a),0,1);return t*t*(3-2*t);}
struct Vec3 {
    double X=0,Y=0,Z=0;
    Vec3 operator+(const Vec3& v) const {return {X+v.X,Y+v.Y,Z+v.Z};}
    Vec3 operator-(const Vec3& v) const {return {X-v.X,Y-v.Y,Z-v.Z};}
    Vec3 operator*(double s) const {return {X*s,Y*s,Z*s};}
    double Dot(const Vec3& v) const {return X*v.X+Y*v.Y+Z*v.Z;}
    Vec3 Cross(const Vec3& v) const {return {Y*v.Z-Z*v.Y,Z*v.X-X*v.Z,X*v.Y-Y*v.X};}
    double Length() const {return std::sqrt(Dot(*this));}
    Vec3 Normalized(const Vec3& fallback={0,1,0}) const {const double n=Length();return n<Epsilon?fallback:*this*(1/n);}
    bool IsFinite() const {return std::isfinite(X)&&std::isfinite(Y)&&std::isfinite(Z);}
};
struct Quat {
    double X=0,Y=0,Z=0,W=1;
    static Quat FromAxisAngle(const Vec3& axis,double angle){const double s=std::sin(angle*.5);const Vec3 n=axis.Normalized();return {n.X*s,n.Y*s,n.Z*s,std::cos(angle*.5)};}
    double Length() const {return std::sqrt(X*X+Y*Y+Z*Z+W*W);}
    Quat Normalized() const {const double n=Length();if(n<Epsilon)return {};const double i=1/n;return {X*i,Y*i,Z*i,W*i};}
    Quat operator*(const Quat& q) const {return {X*q.W+W*q.X+Y*q.Z-Z*q.Y,Y*q.W+W*q.Y+Z*q.X-X*q.Z,Z*q.W+W*q.Z+X*q.Y-Y*q.X,W*q.W-X*q.X-Y*q.Y-Z*q.Z};}
    Vec3 Rotate(const Vec3& v) const {
        const double tx=2*(Y*v.Z-Z*v.Y),ty=2*(Z*v.X-X*v.Z),tz=2*(X*v.Y-Y*v.X);
        return {v.X+W*tx+(Y*tz-Z*ty),v.Y+W*ty+(Z*tx-X*tz),v.Z+W*tz+(X*ty-Y*tx)};
    }
    Vec3 Unrotate(const Vec3& v) const {return Quat{-X,-Y,-Z,W}.Rotate(v);}
    Quat Integrated(const Vec3& omega,double dt) const {
        const double x=omega.X*.5*dt,y=omega.Y*.5*dt,z=omega.Z*.5*dt;
        return Quat{X+(x*W+y*Z-z*Y),Y+(y*W+z*X-x*Z),Z+(z*W+x*Y-y*X),W+(-x*X-y*Y-z*Z)}.Normalized();
    }
};
inline double SurfaceBump(double x,double z,double frequency,double amplitude){
    if(amplitude<=0||frequency<=0)return 0;
    const double fx=x*frequency,fz=z*frequency;
    return amplitude*(std::sin(fx*1.37+fz*.91)+std::cos(fx*.73-fz*1.53)*.6+std::sin((fx+fz)*2.41)*.35)*(1/1.95);
}
}
