#include "../Source/OctaneNative/Render/MenuFrame.h"
#include <cassert>
#include <iostream>
using namespace OctaneMenuFrame;
int main(){
    int Cases=0;
    for(const auto Size:std::array<Point,6>{{{550,210,113},{420,190,185},{390,170,150},{250,150,100},{520,225,220},{180,60,170}}})
    for(double Aspect:{4./3,16./9,21./9,32./9})
    for(double Yaw:{-65.,-42.,-38.5,35.,38.5,42.,65.,145.})
    for(double Pitch:{10.,16.,24.,35.})
    for(int Page:{1,2,3}){
        const double A=Yaw*.0174532925199433,B=Pitch*.0174532925199433;
        const Point Forward{-std::cos(A)*std::cos(B),-std::sin(A)*std::cos(B),-std::sin(B)};
        const Point Right{std::sin(A),-std::cos(A),0};
        const Point Up{-std::cos(A)*std::sin(B),-std::sin(A)*std::sin(B),std::cos(B)};
        auto Dot=[](Point P,Point Q){return P.X*Q.X+P.Y*Q.Y+P.Z*Q.Z;};
        std::array<Point,8> Points;
        for(int i=0;i<8;++i){Point P{Size.X*((i&1)?.5:-.5),Size.Y*((i&2)?.5:-.5),Size.Z*((i&4)?.5:-.5)};Points[i]={Dot(P,Right),Dot(P,Up),Dot(P,Forward)};}
        const double W=1080*Aspect,T=std::tan(39*.0174532925199433*.5);
        Rect Safe{.22,.28,.96,.78};double CX=.60,CY=.53;
        if(Page==2){Safe={.07,.40,std::max(.45,1-490/W),.78};CX=(Safe.Left+Safe.Right)*.5;CY=.59;}
        if(Page==3){Safe={std::min(.70,790/W),.30,.96,.80};CX=(Safe.Left+Safe.Right)*.5;CY=.55;}
        const auto F=Solve(Points,T,Aspect,Safe,CX,CY);
        double XMin=1,XMax=0;
        for(const auto P:Points){
            const double Z=F.Distance+P.Z;
            const double X=.5+(P.X+F.Horizontal)/(2*Z*T),Y=.5-(P.Y+F.Vertical)/(2*Z*T/Aspect);
            assert(std::isfinite(X)&&std::isfinite(Y)&&Z>=25);
            assert(X>=Safe.Left-1e-9&&X<=Safe.Right+1e-9);
            assert(Y>=Safe.Top-1e-9&&Y<=Safe.Bottom+1e-9);
            XMin=std::min(XMin,X);XMax=std::max(XMax,X);
        }
        if(Page==1){assert((XMin+XMax)*.5>=.55);assert((XMin+XMax)*.5<=.65);}
        ++Cases;
    }
    std::cout<<Cases<<" projected-bound fits passed (Setup, Car, Event)\n";
}
