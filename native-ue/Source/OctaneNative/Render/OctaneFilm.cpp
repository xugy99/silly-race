#include "OctaneFilm.h"
#include "Vehicle/OctaneCar.h"

namespace {
/** Ride: Eye and Target move with the car, in cm, from the first to the second value. Roadside: a tripod that turns with the car. */
enum class EShot : uint8 {Ride,Roadside,Cockpit};
struct FShot {EShot Kind;double Seconds;FVector From,To,Target;float Fov;bool bLead=false;};
// Roadside shots read From as: metres ahead of the car, side of the road, height in metres.
const FShot Film[]={
    {EShot::Roadside,3.4,{82,-1,1.0},{},{0,0,60},30,true},
    {EShot::Ride,1.9,{330,-290,48},{390,-250,60},{110,-50,42},36},
    {EShot::Roadside,3.2,{85,1,1.3},{},{0,0,50},17},
    {EShot::Cockpit,2.4},
    {EShot::Ride,2.6,{980,150,95},{820,40,70},{0,0,55},33},
    {EShot::Roadside,3.4,{70,-1,11},{},{0,0,40},30},
    {EShot::Ride,2.2,{120,-760,85},{-60,-700,70},{20,0,55},38},
    {EShot::Ride,2.6,{640,-300,58},{760,-120,80},{-60,0,60},36,true},
    {EShot::Ride,4.2,{-620,-300,170},{-1500,-520,760},{500,0,20},50},
};
constexpr double FadeSeconds=.6;
}

int32 FOctaneFilm::Shots(){return UE_ARRAY_COUNT(Film);}
double FOctaneFilm::Length() const {return Film[FMath::Min(Shot,Shots()-1)].Seconds;}
float FOctaneFilm::Cover() const {
    const double In=Shot==0?1-Clock/FadeSeconds:0,Out=Shot==Shots()-1?1-(Length()-Clock)/FadeSeconds:0;return float(FMath::Clamp(FMath::Max(In,Out),0.,1.));
}
/** A camera stand just inside the edge of the road. */
FVector FOctaneFilm::Roadside(double MetresAhead,double Side,double Height) const {
    const auto& Track=Car.GetTrack();const int32 Station=Car.GetStation()+int32(MetresAhead/Track.Step);const auto& s=Track.At(Station);
    const double Lateral=Side*(Track.RoadHalf-.4);return FVector(s.X+s.RightX*Lateral,s.Y+s.RightY*Lateral,s.Z+Height)*100;
}
/** The garage camera takes positions relative to the car. */
void FOctaneFilm::Look(const FVector& Eye,const FVector& Target,float FieldOfView){
    const FTransform& Root=Car.GetActorTransform();Car.SetBeautyShot(Root.InverseTransformPositionNoScale(Eye),Root.InverseTransformPositionNoScale(Target),FieldOfView,true);
}
bool FOctaneFilm::Update(double DeltaSeconds,const AActor* Lead){
    Clock+=DeltaSeconds;if(Clock>=Length()){Clock=0;++Shot;bPlaced=false;}if(Shot>=Shots())return false;
    const FShot& s=Film[Shot];const EOctaneCamera Wanted=s.Kind==EShot::Cockpit?EOctaneCamera::Cockpit:EOctaneCamera::Beauty;if(Car.GetCamera()!=Wanted)Car.SetCamera(Wanted);
    if(s.Kind==EShot::Cockpit)return true;
    const FTransform Star=s.bLead&&Lead?Lead->GetActorTransform():Car.GetActorTransform();const FVector Target=Star.TransformPositionNoScale(s.Target);
    if(s.Kind==EShot::Ride){Look(Star.TransformPositionNoScale(FMath::Lerp(s.From,s.To,FMath::SmoothStep(0.,1.,Clock/s.Seconds))),Target,s.Fov);return true;}
    if(!bPlaced){Stand=Roadside(s.From.X,s.From.Y,s.From.Z);bPlaced=true;}Look(Stand,Target,s.Fov);return true;
}
