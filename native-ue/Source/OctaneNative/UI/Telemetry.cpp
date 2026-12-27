#include "Screens.h"
#include "Vehicle/OctaneCar.h"

namespace OctaneUI {
namespace {
constexpr float HistorySeconds=30,SpeedScale=360,GScale=5;
const TCHAR* const WheelLabels[]={TEXT("FL"),TEXT("FR"),TEXT("RL"),TEXT("RR")};

/** Same bands as the web panel: skid intensity is slip beyond the tyre's own grip limit. */
FLinearColor GripColor(const Simcade::Wheel& w){return !w.bGrounded||w.Load<=0?Theme::Muted:w.Skid>=.6?Theme::Stop:w.Skid>=.15?Theme::Amber:Theme::Go;}
void Section(FPainter& P,float X,float Y,float Width,const TCHAR* Title){P.Text(Title,X,Y,20,Theme::Muted,EFace::SemiBold,EAlign::Left,80);P.Rect(X,Y+27,Width,1,Theme::Fade(Theme::Paper,.2f));}
void Bar(FPainter& P,float X,float Y,float Width,const TCHAR* Label,float Value,const FLinearColor& Color){
    P.Text(Label,X,Y-3,20,Theme::Paper,EFace::Medium);P.Rect(X+88,Y+6,Width-148,10,Theme::Fade(Theme::Paper,.13f));P.Rect(X+88,Y+6,(Width-148)*FMath::Clamp(Value,0.f,1.f),10,Color);
    P.Digits(FString::FromInt(FMath::RoundToInt(Value*100)),X+Width,Y-3,20,Theme::Paper,EFace::SemiBold,EAlign::Right);
}
void SteerBar(FPainter& P,float X,float Y,float Width,float Value){
    const float w=Width-148,Mid=X+88+w*.5f,End=Mid+w*.5f*Value;P.Text(TEXT("Steering"),X,Y-3,20,Theme::Paper,EFace::Medium);P.Rect(X+88,Y+6,w,10,Theme::Fade(Theme::Paper,.13f));
    P.Rect(FMath::Min(Mid,End),Y+6,FMath::Abs(End-Mid),10,Theme::Steer);P.Rect(Mid-1,Y+2,2,18,Theme::Paper);P.Digits(FString::FromInt(FMath::RoundToInt(Value*100)),X+Width,Y-3,20,Theme::Paper,EFace::SemiBold,EAlign::Right);
}
void GripCircle(FPainter& P,const FView& v,FVector2f c,float r){
    for(int32 g=1;g<=2;++g)P.Arc(c,r*g*.5f,1.5f,0,360,Theme::Fade(Theme::Paper,.22f));
    P.Rect(c.X-r,c.Y-.75f,2*r,1.5f,Theme::Fade(Theme::Paper,.16f));P.Rect(c.X-.75f,c.Y-r,1.5f,2*r,Theme::Fade(Theme::Paper,.16f));
    const auto At=[&](double Lat,double Long){FVector2f p(float(Lat)/GScale,-float(Long)/GScale);if(p.Size()>1)p.Normalize();return c+p*r;};
    TArray<FVector2f> Trail;const auto& h=v.Car->History;for(int32 i=FMath::Max(0,h.Num()-75);i<h.Num();++i)Trail.Add(At(h[i].LateralG,h[i].LongitudinalG));
    P.Line(Trail,Theme::Fade(Theme::Papaya,.55f),2);P.Raise();const auto& s=v.Car->Sim;P.Disc(At(s.LateralG(),s.LongitudinalG()),7,Theme::Papaya);
    P.Digits(FString::Printf(TEXT("%.1f g"),FMath::Sqrt(FMath::Square(s.LateralG())+FMath::Square(s.LongitudinalG()))),c.X+r,c.Y+r+10,22,Theme::Paper,EFace::SemiBold,EAlign::Right);
}
void Tyres(FPainter& P,const FView& v,float X,float Y,float Width,bool bDetail){
    const float Cell=Width*.5f-8,Row=bDetail?112:84;
    for(int32 i=0;i<4;++i){
        const auto& w=v.Car->Sim.Tyres[i];const float x=X+(i%2)*(Cell+16),y=Y+(i/2)*(Row+10);const FLinearColor c=GripColor(w);const float Load=FMath::Clamp(float(w.Load)/9000,0.f,1.f);
        P.Rect(x,y,Cell,Row,Theme::Fade(Theme::Paper,.06f));P.Rect(x,y,5,Row,c);P.Raise();
        P.Text(WheelLabels[i],x+16,y+4,28,Theme::Paper,EFace::BoldItalic);P.Text(Simcade::SurfaceOf(w.Ground).Label,x+Cell-10,y+9,18,w.bGrounded?Theme::Muted:Theme::Stop,EFace::SemiBold,EAlign::Right,40);
        P.Rect(x+16,y+42,Cell-26,7,Theme::Fade(Theme::Paper,.13f));P.Rect(x+16,y+42,(Cell-26)*Load,7,c);
        P.Digits(FString::Printf(TEXT("%.1f kN"),w.Load/1000),x+16,y+53,20,Theme::Paper);P.Digits(FString::Printf(TEXT("%.1f\u00b0"),w.SlipAngle*Simcade::RadToDeg),x+Cell-10,y+53,20,Theme::Paper,EFace::SemiBold,EAlign::Right);
        if(!bDetail)continue;
        P.Digits(FString::Printf(TEXT("slip %d%%"),FMath::RoundToInt32(w.SlipRatio*100)),x+16,y+76,20,Theme::Muted);P.Digits(FString::Printf(TEXT("%d mm"),FMath::RoundToInt32(w.Compression*1000)),x+Cell-10,y+76,20,Theme::Muted,EFace::SemiBold,EAlign::Right);
        P.Rect(x+16,y+102,Cell-26,5,Theme::Fade(Theme::Paper,.13f));P.Rect(x+16,y+102,(Cell-26)*float(w.CompressionRatio),5,Theme::Steer);
    }
}
void Aids(FPainter& P,const FView& v,float X,float Y,float Width){
    const auto& a=v.Car->Sim.Aids;struct FAid {const TCHAR* Label;FString Value;bool bOn;};
    const FAid List[]={{TEXT("Traction"),FString::Printf(TEXT("%d%%"),FMath::RoundToInt32(a.Tc*100)),a.Tc>.005},{TEXT("ABS"),FString::Printf(TEXT("%d%%"),FMath::RoundToInt32(a.Abs*100)),a.Abs>.005},
        {TEXT("Stability"),FString::Printf(TEXT("%.1f kNm"),FMath::Abs(a.YawTorque)/1000),FMath::Abs(a.YawTorque)>.5},{TEXT("Counter-steer"),FString::Printf(TEXT("%.1f\u00b0"),a.CounterSteerDeg),FMath::Abs(a.CounterSteerDeg)>.05}};
    for(int32 i=0;i<4;++i){
        const float x=X+(i%2)*(Width*.5f+8),y=Y+(i/2)*30,w=Width*.5f-8;P.Disc({x+6,y+13},5,List[i].bOn?Theme::Amber:Theme::Fade(Theme::Paper,.22f));
        P.Text(List[i].Label,x+20,y,20,List[i].bOn?Theme::Paper:Theme::Muted,EFace::Medium);P.Digits(List[i].Value,x+w,y,20,List[i].bOn?Theme::Paper:Theme::Muted,EFace::SemiBold,EAlign::Right);
    }
}
struct FTrace {const TCHAR* Label;FLinearColor Color;float (*Read)(const FTelemetrySample&);float FullScale=1;};
void Chart(FPainter& P,const FView& v,float X,float Y,float Width,float Height,std::initializer_list<FTrace> Traces){
    for(int32 i=0;i<=4;++i)P.Rect(X,Y+Height*i*.25f,Width,1,Theme::Fade(Theme::Paper,i==4?.3f:.1f));for(int32 i=1;i<6;++i)P.Rect(X+Width*i/6,Y,1,Height,Theme::Fade(Theme::Paper,.07f));
    P.Raise();const auto& h=v.Car->History;float Key=X;
    for(const FTrace& t:Traces){
        P.Rect(Key,Y-20,14,5,t.Color);Key+=20;Key+=P.Text(t.Label,Key,Y-31,20,Theme::Paper,EFace::Medium)+22;
        if(h.Num()<2)continue;const float Now=h[h.Num()-1].Time;TArray<FVector2f> Line;
        for(int32 i=0;i<h.Num();i+=2){const auto& s=h[i];const float Age=Now-s.Time;if(Age<=HistorySeconds)Line.Add({X+Width*(1-Age/HistorySeconds),Y+Height*(1-FMath::Clamp(t.Read(s)/t.FullScale,0.f,1.f))});}
        P.Line(Line,t.Color,2.2f);
    }
}
void Aero(FPainter& P,const FView& v,float X,float Y,float Width){
    const auto& s=v.Car->Sim;const TPair<const TCHAR*,FString> List[]={{TEXT("Front downforce"),FString::Printf(TEXT("%.1f kN"),s.Wings.DownforceFront/1000)},{TEXT("Rear downforce"),FString::Printf(TEXT("%.1f kN"),s.Wings.DownforceRear/1000)},
        {TEXT("Drag"),FString::Printf(TEXT("%.1f kN"),s.Wings.Drag/1000)},{TEXT("Ride height"),FString::Printf(TEXT("%d mm"),FMath::RoundToInt32(s.Contact.RideHeight*1000))},{TEXT("Combustion"),FString::Printf(TEXT("%d Nm"),FMath::RoundToInt32(s.Drive.IceTorque))},{TEXT("Hybrid"),FString::Printf(TEXT("%d Nm"),FMath::RoundToInt32(s.Drive.HybridTorque))}};
    for(int32 i=0;i<6;++i){const float x=X+(i%2)*(Width*.5f+8),y=Y+(i/2)*30;P.Text(List[i].Key,x,y,20,Theme::Muted,EFace::Medium);P.Digits(List[i].Value,x+Width*.5f-8,y,20,Theme::Paper,EFace::SemiBold,EAlign::Right);}
}
}
void DrawTelemetry(FPainter& P,const FView& v){
    if(v.Screen!=EOctaneScreen::Race||v.Settings->TelemetryView()==ETelemetryView::Off||v.Car->IsFun())return;   // the Fun model has no tyre forces to show
    const bool bDetail=v.Settings->TelemetryView()==ETelemetryView::Detail;const auto& in=v.Car->Sim.Input;const float w=400,x=P.W-w-56,y=v.Racers>1?164:40,TyresHeight=bDetail?234:178;
    P.Rect(x-24,y,w+48,TyresHeight+284,Theme::Fade(Theme::Ink,.72f));P.Rect(x-24,y,w+48,4,Theme::Papaya);P.Raise();
    P.Text(TEXT("TELEMETRY"),x,y+14,26,Theme::Paper,EFace::BoldItalic,EAlign::Left,30);P.Text(Simcade::ProfileOf(v.Car->Sim.Mode).Label,x+w,y+16,22,Theme::Papaya,EFace::SemiBold,EAlign::Right,60);
    const float Pedals=w-136;Bar(P,x,y+62,Pedals,TEXT("Throttle"),float(in.Throttle),Theme::Go);Bar(P,x,y+92,Pedals,TEXT("Brake"),float(in.Brake),Theme::Stop);SteerBar(P,x,y+122,Pedals,float(in.Steer));
    GripCircle(P,v,{x+w-54,y+106},54);Section(P,x,y+172,w,TEXT("TYRE LOAD AND SLIP ANGLE"));Tyres(P,v,x,y+210,w,bDetail);Aids(P,v,x,y+218+TyresHeight,w);
    if(!bDetail)return;
    const float cx=56,cw=470,cy=336;P.Rect(cx-20,cy,cw+40,398,Theme::Fade(Theme::Ink,.72f));P.Rect(cx-20,cy,cw+40,4,Theme::Papaya);P.Raise();
    Chart(P,v,cx,cy+50,cw,84,{{TEXT("Speed"),Theme::Paper,[](const FTelemetrySample& s){return s.Speed;},SpeedScale},{TEXT("RPM"),Theme::Papaya,[](const FTelemetrySample& s){return s.Rpm;},FMath::Max(1.f,float(v.Car->Dash.MaxRpm))}});
    Chart(P,v,cx,cy+180,cw,84,{{TEXT("Throttle"),Theme::Go,[](const FTelemetrySample& s){return s.Throttle;}},{TEXT("Brake"),Theme::Stop,[](const FTelemetrySample& s){return s.Brake;}},{TEXT("Steering"),Theme::Steer,[](const FTelemetrySample& s){return (s.Steer+1)*.5f;}}});
    P.Text(TEXT("30 s"),cx,cy+267,18,Theme::Muted,EFace::Medium);P.Text(TEXT("now"),cx+cw,cy+267,18,Theme::Muted,EFace::Medium,EAlign::Right);Aero(P,v,cx,cy+298,cw);
}
}
