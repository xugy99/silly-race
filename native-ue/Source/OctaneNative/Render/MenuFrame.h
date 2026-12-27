#pragma once
#include <array>
#include <algorithm>
#include <cmath>
#include <vector>
#include <limits>

namespace OctaneMenuFrame {
// Corners in camera axes relative to the model centre: right, up, forward.
struct Point {double X,Y,Z;};
struct Rect {double Left,Top,Right,Bottom;};
struct Fit {double Distance,Horizontal,Vertical;};
// Real road centreline in world centimetres. Segment projection includes the
// full camera distance around curves, unlike checking local car-space Y.
struct RoadPoint {Point Centre;double Distance;};
inline RoadPoint ProjectRoad(const std::vector<Point>& Road,Point Eye){
    RoadPoint Best{{0,0,0},std::numeric_limits<double>::infinity()};
    for(size_t i=0;i<Road.size();++i){
        const Point A=Road[i],B=Road[(i+1)%Road.size()];
        const double X=B.X-A.X,Y=B.Y-A.Y,D=X*X+Y*Y;
        const double T=D>1e-9?std::clamp(((Eye.X-A.X)*X+(Eye.Y-A.Y)*Y)/D,0.,1.):0;
        const Point P{A.X+T*X,A.Y+T*Y,A.Z+T*(B.Z-A.Z)};
        const double Distance=std::hypot(Eye.X-P.X,Eye.Y-P.Y);
        if(Distance<Best.Distance)Best={P,Distance};
    }
    return Best;
}
inline bool RoadSafe(const std::vector<Point>& Road,Point Eye,double HalfWidth,double Margin=60){
    const auto P=ProjectRoad(Road,Eye);
    return std::isfinite(P.Distance)&&P.Distance<=HalfWidth-Margin&&Eye.Z>=P.Centre.Z+30;
}
inline bool RoadSightSafe(const std::vector<Point>& Road,Point Eye,Point Centre,double HalfWidth){
    if(!RoadSafe(Road,Eye,HalfWidth))return false;
    // Keep the view corridor on the road too: a camera across the inside of
    // a hairpin can be over asphalt yet look through the intervening scenery.
    const int Steps=std::max(1,int(std::ceil(std::hypot(Eye.X-Centre.X,Eye.Y-Centre.Y)/100)));
    for(int i=1;i<=Steps;++i){
        const double T=double(i)/Steps;
        const Point P{Eye.X+(Centre.X-Eye.X)*T,Eye.Y+(Centre.Y-Eye.Y)*T,Eye.Z+(Centre.Z-Eye.Z)*T};
        if(ProjectRoad(Road,P).Distance>HalfWidth-60)return false;
    }
    return true;
}
inline Fit Solve(const std::array<Point,8>& Points,double TanHorizontal,double Aspect,
                 Rect Safe,double CentreX,double CentreY){
    const double TanVertical=TanHorizontal/Aspect;
    const double Left=2*Safe.Left-1,Right=2*Safe.Right-1;
    const double Bottom=1-2*Safe.Bottom,Top=1-2*Safe.Top;
    double Near=1;
    for(const auto& P:Points)Near=std::max(Near,25-P.Z);
    const auto At=[&](double D,Fit& Out,bool Centre=false){
        double XL=-1e30,XH=1e30,YL=-1e30,YH=1e30;
        for(const auto& P:Points){
            const double Depth=D+P.Z;
            XL=std::max(XL,Left*Depth*TanHorizontal-P.X);
            XH=std::min(XH,Right*Depth*TanHorizontal-P.X);
            YL=std::max(YL,Bottom*Depth*TanVertical-P.Y);
            YH=std::min(YH,Top*Depth*TanVertical-P.Y);
        }
        if(XL>XH||YL>YH)return false;
        Out={D,std::clamp((2*CentreX-1)*D*TanHorizontal,XL,XH),
               std::clamp((1-2*CentreY)*D*TanVertical,YL,YH)};
        if(Centre){
            const auto Shift=[&](double Lo,double Hi,bool Horizontal,double Wanted){
                for(int i=0;i<28;++i){
                    const double S=(Lo+Hi)*.5;double Min=1e30,Max=-1e30;
                    for(const auto& P:Points){const double V=((Horizontal?P.X:P.Y)+S)/((D+P.Z)*(Horizontal?TanHorizontal:TanVertical));Min=std::min(Min,V);Max=std::max(Max,V);}
                    if((Min+Max)*.5<Wanted)Lo=S;else Hi=S;
                }
                return (Lo+Hi)*.5;
            };
            Out.Horizontal=Shift(XL,XH,true,2*CentreX-1);
            Out.Vertical=Shift(YL,YH,false,1-2*CentreY);
        }
        return true;
    };
    Fit Result{};double High=Near;
    while(!At(High,Result))High*=2;
    for(int i=0;i<36;++i){const double Mid=(Near+High)*.5;if(At(Mid,Result))High=Mid;else Near=Mid;}
    At(High*1.06,Result,true); // breathing room beyond the UI-safe rectangle
    return Result;
}
}
