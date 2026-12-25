// Drives full laps on one circuit with every car and mode and checks surfaces and barriers. Usage: circuit-test <Circuit.bin> [car]
#include "../Source/OctaneNative/Simcade/Circuit.h"
#include "../Source/OctaneNative/Simcade/Presets.h"
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
using namespace Simcade;
static int Failures=0;
static void Require(bool ok,const char* what){if(!ok){std::fprintf(stderr,"FAILED: %s\n",what);std::exit(1);}}

/** Two laps: a standing start, then a flying lap. */
static void Laps(const Circuit& track,const char* key,AssistMode mode,bool bWet){
    CircuitGround ground;RouteDriver driver;ground.Track=driver.Track=&track;ground.bWet=driver.bWet=bWet;ground.Hint=1;
    Vehicle car(PresetFor(key,"",track.Road));car.Mode=mode;car.ResetOnSurface(track.Point(1),track.Rotation(1),ground);
    double travel=0,previous=track.Step,lateral=0,top=0,lap=0,airborne=0,g=0,slip=0,sliding=0;int walls=0,station=1,i=0;const int limit=120*1500;
    for(;i<limit&&travel<2*track.Length;++i){
        car.Step(driver.Drive(car),ground);Require(car.IsHealthy(),"finite state");
        walls+=ResolveBarrier(track,car,station).bHit;const Vec3 p=car.Chassis.Position();const TrackPosition t=track.Locate(-p.Z,p.X,station);station=t.Index;
        double d=t.Along-previous;d-=track.Length*std::round(d/track.Length);travel+=d;previous=t.Along;
        lateral=std::max(lateral,std::abs(t.Lateral));top=std::max(top,car.SpeedKmh());airborne=std::max(airborne,car.AirborneSeconds);g=std::max(g,std::abs(car.LateralG()));
        slip=std::max(slip,std::abs(car.SideslipDeg()));sliding+=std::abs(car.SideslipDeg())>10?StepSeconds:0;if(travel>=track.Length&&lap==0)lap=i/120.;
    }
    const bool finished=i<limit,clean=finished&&walls==0&&lateral<track.RoadHalf+1;Failures+=!clean;
    std::printf("%-8s %-10s%s first %.1f s, flying %.1f s, top %.0f km/h, lateral %.2f of %.2f m, %.1f g, airborne %.2f s, slip %.0f deg, sliding %.0f s, walls %d%s\n",key,ProfileOf(mode).Label,bWet?" wet":"",lap,i/120.-lap,top,lateral,track.RoadHalf,g,airborne,slip,sliding,walls,clean?"":finished?"  NOT CLEAN":"  STOPPED");
}
int main(int argc,char** argv){
    Require(argc>=2,"usage: circuit-test <Circuit.bin> [car]");std::ifstream file(argv[1],std::ios::binary);const std::vector<char> bytes{std::istreambuf_iterator<char>(file),{}};
    Circuit track;Require(Circuit::Parse(bytes.data(),bytes.size(),track),"circuit data");Circuit damaged;Require(!Circuit::Parse(bytes.data(),bytes.size()-4,damaged),"damaged data is refused");
    const bool asphalt=track.Road==RoadKind::Asphalt;
    for(const char* key:{"mclaren","puma","skoda","polo","mazda6","polo2009"}){
        if(argc>2&&std::strcmp(key,argv[2]))continue;
        if(!asphalt&&!std::strcmp(key,"mclaren"))continue;       // the game keeps a Formula car in the Fun model on gravel and snow
        for(int mode=0;mode<3;++mode)Laps(track,key,AssistMode(mode),false);
        if(asphalt)Laps(track,key,AssistMode::Sport,true);
    }
    // Full throttle straight into the outside of every tenth station: the barrier must always hold.
    CircuitGround ground;ground.Track=&track;double hardest=0;
    for(const char* key:{"mclaren","puma"})for(int s=0;s<track.Count();s+=10)for(int side=-1;side<=1;side+=2){
        Vehicle car(PresetFor(key,"",track.Road));ground.Hint=s;car.ResetOnSurface(track.Point(s),track.Rotation(s)*Quat::FromAxisAngle({0,1,0},side*.5),ground,60);int station=s;
        for(int i=0;i<240;++i){
            Controls in;in.Throttle=1;car.Step(in,ground);Require(car.IsHealthy(),"finite after impact");const BarrierHit hit=ResolveBarrier(track,car,station);hardest=std::max(hardest,hit.ImpactSpeed);
            const Vec3 p=car.Chassis.Position();const TrackPosition t=track.Locate(-p.Z,p.X,station);station=t.Index;const auto& q=track.At(t.Index);
            Require(std::abs(t.Lateral)<(t.Lateral<0?q.BarrierLeft:q.BarrierRight)+.3,"barrier holds");
        }
    }
    std::printf("Barriers: %d impacts up to %.0f km/h held\n",4*((track.Count()+9)/10),hardest*3.6);
    // The road, its edges and the weather.
    const double half=track.RoadHalf;const SurfaceId road=asphalt?SurfaceId::Asphalt:track.Road==RoadKind::Gravel?SurfaceId::Gravel:SurfaceId::SnowPacked;
    Require(track.SurfaceAt(1,0)==road,"road surface");Require(track.SurfaceAt(1,0,true)==(asphalt?SurfaceId::Wet:road),"rain only changes asphalt");
    if(track.Road==RoadKind::Snow){
        Require(track.SurfaceAt(1,half-1)==SurfaceId::SnowLoose&&track.SurfaceAt(1,half+2)==SurfaceId::SnowLoose,"loose snow at the edges");
        int left=0,right=0;for(int i=0;i<track.Count();++i){left+=track.SurfaceAt(i,-half+2)==SurfaceId::Ice;right+=track.SurfaceAt(i,half-2)==SurfaceId::Ice;Require(track.SurfaceAt(i,0)==road,"no ice on the racing line");}
        Require(left>25&&left<40&&right>25&&right<40,"one ice strip on each side");
    }
    std::printf(Failures?"%d runs were not clean\n":"Every run was clean\n",Failures);return Failures?1:0;
}
