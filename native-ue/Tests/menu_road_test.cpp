// CPU-only road/camera contract. Optional argument: existing generated Data
// directory, read-only. No Unreal, renderer, imports or asset generation.
#include "../Source/OctaneNative/Render/MenuFrame.h"
#include "../Source/OctaneNative/Simcade/Circuit.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
using namespace OctaneMenuFrame;
static Point Add(Point A,Point B){return {A.X+B.X,A.Y+B.Y,A.Z+B.Z};}
static Point Mul(Point A,double S){return {A.X*S,A.Y*S,A.Z*S};}
static double Dot(Point A,Point B){return A.X*B.X+A.Y*B.Y+A.Z*B.Z;}
static Point EyeFor(Point Size,double Yaw,double Pitch,double Aspect,int Page){
 const double A=Yaw*.0174532925199433,B=Pitch*.0174532925199433;
 const Point F{-cos(A)*cos(B),-sin(A)*cos(B),-sin(B)},R{sin(A),-cos(A),0},U{-cos(A)*sin(B),-sin(A)*sin(B),cos(B)};
 std::array<Point,8> Corners;
 for(int i=0;i<8;i++){const Point P{Size.X*((i&1)?.5:-.5),Size.Y*((i&2)?.5:-.5),Size.Z*((i&4)?.5:-.5)};Corners[i]={Dot(P,R),Dot(P,U),Dot(P,F)};}
 const double Width=1080*Aspect;Rect Safe{.22,.28,.96,.78};double CX=.60,CY=.53;
 if(Page==2){Safe={.07,.40,std::max(.45,1-490/Width),.78};CX=(Safe.Left+Safe.Right)*.5;CY=.59;}
 if(Page==3){Safe={std::min(.70,790/Width),.30,.96,.80};CX=(Safe.Left+Safe.Right)*.5;CY=.55;}
 const auto Fit=Solve(Corners,tan(39*.0174532925199433*.5),Aspect,Safe,CX,CY);
 for(const auto P:Corners){const double D=Fit.Distance+P.Z,X=.5+(P.X+Fit.Horizontal)/(2*D*tan(39*.0174532925199433*.5)),Y=.5-(P.Y+Fit.Vertical)/(2*D*tan(39*.0174532925199433*.5)/Aspect);assert(X>=Safe.Left&&X<=Safe.Right&&Y>=Safe.Top&&Y<=Safe.Bottom);}
 return Add({0,0,Size.Z*.5},Add(Mul(R,-Fit.Horizontal),Add(Mul(U,-Fit.Vertical),Mul(F,-Fit.Distance))));
}
int main(int argc,char** argv){
 const std::vector<Point> Straight{{-10000,0,0},{10000,0,0}};
 assert(RoadSafe(Straight,{1000,639,100},700));assert(!RoadSafe(Straight,{1000,641,100},700));
 assert(!RoadSafe(Straight,{0,0,29},700));assert(!RoadSafe({}, {0,0,100},700));
 // A long camera can leave a curved road even when local lateral offset is 0.
 const std::vector<Point> Bend{{0,0,0},{500,0,0},{500,500,0},{0,500,0}};
 assert(!RoadSafe(Bend,{1200,0,200},200));
 assert(!RoadSightSafe(Bend,{0,250,200},{500,250,80},200));
 const Point F1{620,235,125};
 assert(!RoadSafe(Straight,EyeFor(F1,38.5,10,16./9,1),500));
 bool Fallback=false;
 for(double Yaw:{30.,-30.,20.,-20.,10.,-10.,0.})if(RoadSafe(Straight,EyeFor(F1,Yaw,10,16./9,1),500)){Fallback=true;break;}
 assert(Fallback);
 std::cout<<"Road edge, height, curved corridor and long-F1 front-quarter fallback passed\n";
 if(argc<2)return 0;
 int Cases=0,Quarter=0;
 for(const char* Key:{"lake","city","cape","blossom","orbit","forest","mesa","alpine","neon"}){
  std::ifstream Input(std::string(argv[1])+"/"+Key+"/Circuit.bin",std::ios::binary);assert(Input);
  const std::vector<char> Bytes((std::istreambuf_iterator<char>(Input)),{});Simcade::Circuit Track;assert(Simcade::Circuit::Parse(Bytes.data(),Bytes.size(),Track));
  std::vector<Point> Road;for(const auto& S:Track.Stations)Road.push_back({S.X*100.,S.Y*100.,S.Z*100.});
  for(Point Size:std::array<Point,6>{{F1,{550,210,113},{420,190,185},{390,170,150},{520,225,220},{180,60,170}}})
  for(double Aspect:{4./3,16./9,21./9})for(int Page:{1,2,3}){
   bool Found=false;
   for(double Metres:{90.,160.,260.,380.}){
    const int Station=int(Metres/Track.Step);const auto Q=Track.Rotation(Station);const auto Origin=Track.Point(Station);
    const auto World=[&](Point P){const auto V=Q.Rotate({P.Y/100,P.Z/100,-P.X/100})+Origin;return Point{-V.Z*100,V.X*100,V.Y*100};};
    for(double Pitch:{10.,16.,22.}){
     for(double Yaw:{38.5,-38.5,30.,-30.,20.,-20.,10.,-10.,0.,180.,160.,-160.}){
      const auto Eye=World(EyeFor(Size,Yaw,Pitch,Aspect,Page));
      if(RoadSightSafe(Road,Eye,World({0,0,Size.Z*.5}),Track.RoadHalf*100)){
       assert(ProjectRoad(Road,Eye).Distance<=Track.RoadHalf*100-60);Found=true;if(std::abs(Yaw)>1&&std::abs(Yaw)<90)Quarter++;break;
      }
     }if(Found)break;
    }if(Found)break;
   }
   if(!Found)std::cerr<<"NO SAFE VIEW "<<Key<<" size="<<Size.X<<" aspect="<<Aspect<<" page="<<Page<<"\n";
   assert(Found);Cases++;
  }
 }
 std::cout<<Cases<<" real-course road-safe envelope cases, "<<Quarter<<" front-quarter candidates (no scenery/render acceptance)\n";
}
