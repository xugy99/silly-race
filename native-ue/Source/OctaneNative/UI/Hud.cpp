#include "Screens.h"
#include "Vehicle/OctaneCar.h"

namespace OctaneUI {
namespace {
constexpr float DialFrom=-130,DialTo=130,GoShown=1.3f,GoRoom=60; // seconds of the word GO, and the space below it
FLinearColor DeltaColor(double d){return d<=0?Theme::Go:Theme::Stop;}
FString SignedTime(double d){return FString::Printf(TEXT("%c%.3f"),d<0?TEXT('-'):TEXT('+'),FMath::Abs(d));}

void Dial(FPainter& P,const FView& v){
    const FDash& d=v.Car->Dash;const FVector2f c(P.W-222,P.H-214);const float r=146;
    const float Rpm=FMath::Clamp(float((d.Rpm-d.MaxRpm*.25)/(d.MaxRpm*.75)),0.f,1.f);constexpr int32 Cells=26;constexpr float Gap=2.4f;
    P.Disc(c,r+34,Theme::Fade(Theme::Ink,.55f));P.Raise();
    for(int32 i=0;i<Cells;++i){
        const float a=FMath::Lerp(DialFrom,DialTo,float(i)/Cells),b=FMath::Lerp(DialFrom,DialTo,float(i+1)/Cells);const float t=float(i)/(Cells-1);
        const FLinearColor Hot=t>.86f?Theme::Stop:t>.66f?Theme::Papaya:Theme::Paper;
        P.Arc(c,r,t>.86f?20:15,a,b-Gap,(i+.5f)/Cells<=Rpm?Hot:Theme::Fade(Theme::Paper,.16f));
    }
    const bool bShift=d.Rpm>d.ShiftRpm*.98&&d.Gear>0&&d.Gear<d.Gears;
    P.Text(d.Gear<0?TEXT("R"):FString::FromInt(d.Gear),c.X-4,c.Y-122,138,bShift?Theme::Stop:Theme::Paper,EFace::BoldItalic,EAlign::Center);
    const double Speed=d.SpeedKmh()*(v.Settings->UsesMph()?.621371:1);
    P.Digits(FString::FromInt(FMath::RoundToInt32(Speed)),c.X,c.Y+22,82,Theme::Paper,EFace::SemiBold,EAlign::Center);
    P.Text(v.Settings->UsesMph()?TEXT("MPH"):TEXT("KM/H"),c.X,c.Y+104,22,Theme::Muted,EFace::Medium,EAlign::Center,80);
    // Pedals hug the dial: brake on the left foot, throttle on the right.
    const float Sweep=100;
    P.Arc(c,r+22,7,-120,-120+Sweep,Theme::Fade(Theme::Paper,.14f));P.Arc(c,r+22,7,-120,-120+Sweep*float(d.Brake),Theme::Stop);
    P.Arc(c,r+22,7,120-Sweep,120,Theme::Fade(Theme::Paper,.14f));P.Arc(c,r+22,7,120-Sweep*float(d.Throttle),120,Theme::Go);
    if(v.Car->IsFun())return;
    const auto& s=v.Car->Sim;struct FLamp {const TCHAR* Label;bool bOn;FLinearColor Color;};
    const FLamp Lamps[]={{TEXT("TC"),s.Aids.Tc>.02,Theme::Amber},{TEXT("ABS"),s.Aids.Abs>.02,Theme::Amber},{TEXT("AERO"),s.Wings.bStraight,Theme::Go}};
    float x=c.X-112;for(const FLamp& l:Lamps){P.Slant(x,c.Y+150,68,26,6,l.bOn?l.Color:Theme::Fade(Theme::Ink,.6f));P.Raise();P.Text(l.Label,x+37,c.Y+151,19,l.bOn?Theme::Ink:Theme::Muted,EFace::SemiBold,EAlign::Center,40);x+=76;}
}
/** Shade behind text in a top corner. It fades to the side and downwards, so it has no edge. */
void Corner(FPainter& P,bool bRight,float Width,float Height,float Strength){P.Corner(bRight,Width,Height,Theme::Fade(Theme::Ink,Strength));P.Raise();}
void LapPanel(FPainter& P,const FView& v,float Top){
    const auto& l=v.Car->Lap;const float x=56,y=48;Corner(P,false,600,400,.72f);
    P.Text(FString::Printf(TEXT("LAP %d / %d"),FMath::Min(l.Lap,v.Settings->LapCount()),v.Settings->LapCount()),x,y,26,Theme::Papaya,EFace::SemiBold,EAlign::Left,60);
    if(!l.bClean)P.Text(TEXT("NOT COUNTED"),x+140,y,26,Theme::Stop,EFace::SemiBold,EAlign::Left,40);
    P.Digits(FormatTime(FMath::Max(.001,l.Current)),x,y+24,76,Theme::Paper,EFace::BoldItalic);
    for(int32 i=0;i<FLapBoard::Sectors;++i){
        const bool bDone=i<l.Sector;const bool bBest=bDone&&l.SectorTime[i]<=l.BestSector[i]+1e-9;const float sx=x+i*98;
        P.Slant(sx,y+118,90,8,3,bDone?(bBest?Theme::Purple:Theme::Amber):i==l.Sector?Theme::Fade(Theme::Paper,.7f):Theme::Fade(Theme::Paper,.2f));
        if(bDone)P.Digits(FString::Printf(TEXT("%.3f"),l.SectorTime[i]),sx+2,y+130,22,Theme::Paper);
    }
    const auto Row=[&](const TCHAR* Label,double Time,float Dy){P.Text(Label,x,y+Dy,24,Theme::Muted,EFace::Medium,EAlign::Left,60);P.Digits(FormatTime(Time),x+84,y+Dy,24,Theme::Paper);};
    Row(TEXT("LAST"),l.Last,168);Row(TEXT("BEST"),l.Best,198);
    if(l.bHasDelta){
        const float cx=P.W*.5f,Bar=FMath::Clamp(float(l.Delta)/1.5f,-1.f,1.f)*150;P.Rect(cx-154,Top+54,308,52,Theme::Fade(Theme::Ink,.6f));P.Rect(FMath::Min(cx,cx+Bar),Top+108,FMath::Abs(Bar),5,DeltaColor(l.Delta));
        P.Raise();P.Digits(SignedTime(l.Delta),cx,Top+56,40,DeltaColor(l.Delta),EFace::SemiBold,EAlign::Center);
    }
}
void Place(FPainter& P,const FView& v){
    if(v.Racers<2)return;const float x=P.W-56;const FString Of=FString::Printf(TEXT("/ %d"),v.Racers);
    Corner(P,true,460,280,.66f);const float w=P.Text(Of,x,84,40,Theme::Muted,EFace::Medium,EAlign::Right);
    P.Text(FString::FromInt(v.Position),x-w-12,34,96,v.Position==1?Theme::Papaya:Theme::Paper,EFace::BoldItalic,EAlign::Right);P.Text(TEXT("POSITION"),x,30,22,Theme::Muted,EFace::Medium,EAlign::Right,60);
}
void MiniMap(FPainter& P,const FView& v){
    const FVector2f c(206,P.H-196);const FVector2f Size(250,250);const auto& Track=v.Car->GetTrack();const FVector At=v.Car->GetActorLocation()/100.;
    DrawTrackMap(P,Track,c,Size,11,Theme::Fade(Theme::Ink,.65f));P.Raise();DrawTrackMap(P,Track,c,Size,4.5f,Theme::Paper);P.Raise();
    const auto& Racers=v.Car->Field.Sim.Racers;
    for(size_t i=1;i<Racers.size();++i){const FVector q=OctaneSpace::Direction(Racers[i].Pos);const FVector2f o=TrackMapPoint(Track,c,Size,q.X,q.Y);P.Disc(o,9,Theme::Ink);P.Disc(o,6.5f,Theme::Steer);}
    P.Raise();const FVector2f p=TrackMapPoint(Track,c,Size,At.X,At.Y);P.Disc(p,13,Theme::Ink);P.Raise();P.Disc(p,9,Theme::Papaya);
}
void StartLights(FPainter& P,const FView& v){
    const float cx=P.W*.5f,y=58;
    if(v.Car->bLocked){
        if(v.Lights<1)return;
        P.Rect(cx-142,y-27,284,54,Theme::Fade(Theme::Ink,.8f));P.Raise();
        for(int32 i=0;i<5;++i){const FVector2f c(cx+(i-2)*52,y);const bool bOn=i<v.Lights;if(bOn)P.Disc(c,23,Theme::Fade(Theme::Stop,.25f));P.Disc(c,17,bOn?Theme::Srgb(0xff2a1c):Theme::Srgb(0x3a4048));}
    }else if(v.SinceGo<GoShown){P.Alpha=1-FMath::Clamp((v.SinceGo-.7f)/.6f,0.f,1.f);P.Text(TEXT("GO"),cx,y-30,120,Theme::Go,EFace::BoldItalic,EAlign::Center);P.Alpha=1;}
}
void LapBanner(FPainter& P,const FView& v,float Top){
    const auto& l=v.Car->Lap;if(l.Lap<2||l.SincePassedLine>4.5)return;
    const float In=FMath::Clamp(float(l.SincePassedLine)*4,0.f,1.f)*FMath::Clamp(float(4.5-l.SincePassedLine)*3,0.f,1.f);const float cx=P.W*.5f;P.Alpha=In;
    P.Slant(cx-250,Top+196,500,112,16,Theme::Fade(Theme::Ink,.84f));P.Slant(cx-250,Top+196,10,112,16,l.bNewBest?Theme::Purple:Theme::Papaya);P.Raise();
    P.Text(FString::Printf(TEXT("LAP %d%s"),l.Lap-1,l.bNewBest?TEXT("   PERSONAL BEST"):TEXT("")),cx+8,Top+204,26,l.bNewBest?Theme::Purple:Theme::Muted,EFace::SemiBold,EAlign::Center,60);
    P.Digits(FormatTime(l.Last),cx+8,Top+228,66,Theme::Paper,EFace::BoldItalic,EAlign::Center);P.Alpha=1;
}
// ------------------------------------------------------------------ items
/** Small line drawings, so every item and power is known at a glance. Unit size -1..1. */
void Glyph(FPainter& P,FVector2f c,float r,int32 Shape,const FLinearColor& Color){
    const auto Path=[&](std::initializer_list<FVector2f> Points,float Thickness=4){TArray<FVector2f> l;for(const FVector2f& p:Points)l.Add(c+p*r);P.Line(l,Color,Thickness);};
    switch(Shape){
    case 0:Path({{-.05f,-.85f},{.42f,-.2f},{.5f,.3f},{.24f,.72f},{-.24f,.72f},{-.5f,.3f},{-.36f,-.12f},{-.14f,.08f},{-.05f,-.85f}});Path({{0,.05f},{.2f,.38f},{0,.66f},{-.2f,.38f},{0,.05f}},3);break;   // jet
    case 1:{TArray<FVector2f> l;for(int32 i=0;i<=28;++i){const float a=2*PI*i/28;l.Add(c+FVector2f(FMath::Sin(a)*.52f*(1+.16f*FMath::Cos(a)),FMath::Cos(a)*.74f)*r);}P.Line(l,Color,4);Path({{-.44f,.1f},{-.22f,-.08f},{0,.12f},{.22f,-.08f},{.44f,.1f}},3);break;}   // egg
    case 2:Path({{.18f,-.85f},{-.42f,.1f},{-.02f,.1f},{-.2f,.85f},{.44f,-.16f},{.04f,-.16f},{.18f,-.85f}});break;   // bolt
    case 3:Path({{.72f,-.72f},{.3f,-.62f},{-.42f,.1f},{-.1f,.42f},{.62f,-.3f},{.72f,-.72f}});Path({{-.42f,.1f},{-.78f,.16f},{-.5f,-.14f},{-.2f,-.12f}});Path({{-.1f,.42f},{-.16f,.78f},{.14f,.5f},{.12f,.2f}});Path({{-.36f,.36f},{-.74f,.74f}},3);break;   // missile
    case 4:for(int32 i=0;i<3;++i){const float a=PI*i/3+PI/2;const FVector2f d(FMath::Cos(a),FMath::Sin(a)),n(-d.Y,d.X);Path({d*-.82f,d*.82f},3.5f);for(const float s:{-1.f,1.f})Path({d*(.8f*s)+n*.24f-d*(.0f),d*(.52f*s),d*(.8f*s)-n*.24f},3);}break;   // ice
    default:Path({{0,-.84f},{.64f,-.56f},{.58f,.18f},{0,.84f},{-.58f,.18f},{-.64f,-.56f},{0,-.84f}});break;   // shield
    }
}
void Slot(FPainter& P,FVector2f c,int32 Shape,const FString& Name,const TCHAR* Key,double Wait,double Reload,double Active,double Seconds,const FLinearColor& Color,bool bBlocked){
    const float r=50;const bool bReady=Wait<=0&&!bBlocked;const float Pulse=.5f+.5f*FMath::Sin(float(FPlatformTime::Seconds())*5);
    P.Disc(c,r+13,Theme::Fade(Theme::Ink,.72f));if(bReady)P.Disc(c,r+13,Theme::Fade(Color,.10f+.08f*Pulse));P.Raise();
    P.Arc(c,r+8,6,0,360,Theme::Fade(Theme::Paper,.14f));
    if(Active>0)P.Arc(c,r+8,6,0,360*float(FMath::Clamp(Active/FMath::Max(.01,Seconds),0.,1.)),Theme::Paper);else P.Arc(c,r+8,6,0,360*float(FMath::Clamp(1-Wait/FMath::Max(.01,Reload),0.,1.)),bReady?Color:Theme::Fade(Color,.55f));
    P.Raise();Glyph(P,c,30,Shape,bReady||Active>0?Color:Theme::Fade(Theme::Paper,.35f));
    if(!bReady&&Active<=0&&Wait>0)P.Digits(FString::FromInt(FMath::CeilToInt32(Wait)),c.X,c.Y-20,40,Theme::Paper,EFace::BoldItalic,EAlign::Center);
    P.Slant(c.X-19,c.Y+r+2,38,27,5,bReady?Color:Theme::Fade(Theme::Ink,.9f));P.Raise();P.Text(Key,c.X,c.Y+r+2,22,bReady?Theme::Ink:Theme::Muted,EFace::SemiBold,EAlign::Center);
    P.Text(Name.ToUpper(),c.X,c.Y-r-46,21,bReady?Theme::Paper:Theme::Fade(Theme::Paper,.7f),EFace::SemiBold,EAlign::Center,50);
}
void Items(FPainter& P,const FView& v,float Top){
    const auto& Race=v.Car->Field.Sim;if(!v.Car->IsFun()||!Race.bItems||v.Car->bLocked)return;
    const Race::Racer& p=v.Car->Field.Player();const auto& Held=Race::SpecOf(p.Item.Held);const auto& Power=Race::PowerOf(p.Model);const float cx=P.W*.5f,y=P.H-150;
    static const FLinearColor PowerColor[]={Theme::Srgb(0x8fb4ff),Theme::Srgb(0xff7a3c),Theme::Srgb(0x8fe3ff),Theme::Srgb(0x3fa9ff)};static constexpr int32 PowerShape[]={2,3,4,5};
    Slot(P,{P.W-628,y},Held.bEgg?1:0,UTF8_TO_TCHAR(Held.Name),v.bGamepad?TEXT("B"):TEXT("F"),p.Item.Wait,Held.Reload,p.Item.Active,Race::SpecOf(p.Item.Firing).Seconds,Theme::Srgb(Held.Color),p.Item.Stun>0);
    Slot(P,{P.W-480,y},PowerShape[int32(Power.Type)],UTF8_TO_TCHAR(Power.Name),v.bGamepad?TEXT("X"):TEXT("E"),p.Power.Wait,Power.Reload,p.Power.Shield,Power.Duration,PowerColor[int32(Power.Type)],p.Item.Stun>0);
    if(p.Power.Incoming>0){P.Alpha=.45f+.55f*FMath::Abs(FMath::Sin(float(FPlatformTime::Seconds())*9));P.Slant(cx-160,Top+176,320,46,11,Theme::Stop);P.Raise();P.Text(TEXT("MISSILE INCOMING"),cx,Top+183,28,Theme::Ink,EFace::BoldItalic,EAlign::Center,40);P.Alpha=1;}
}
void Notice(FPainter& P,const FView& v,float Top){
    if(v.NoticeAge>v.NoticeDuration||v.Notice.IsEmpty())return;P.Alpha=FMath::Clamp(v.NoticeAge*9,0.f,1.f)*FMath::Clamp((v.NoticeDuration-v.NoticeAge)*3,0.f,1.f);const float w=P.Measure(v.Notice,36,EFace::BoldItalic,30)+76,cx=P.W*.5f;
    P.Slant(cx-w*.5f,Top+112,w,52,12,Theme::Fade(Theme::Ink,.8f));P.Raise();P.Text(v.Notice,cx,Top+118,36,Theme::Paper,EFace::BoldItalic,EAlign::Center,30);P.Alpha=1;
}
/** Mirror strip at the top of the cockpit view. An orange bar warns of a car beside the player. Returns the room it takes. */
float RearStrip(FPainter& P,const FView& v){
    constexpr float Width=420,Height=105,y=14,Edge=5,Crop=.25f;
    if(!v.Rear||v.Car->bLocked||v.SinceGo<GoShown)return 0;
    const float x=(P.W-Width)*.5f;const auto& Car=*v.Car;const FVector At=Car.GetActorLocation()/100.;bool bBeside[2]={false,false};
    for(size_t i=1;i<Car.Field.Sim.Racers.size();++i){
        const FVector d=OctaneSpace::Direction(Car.Field.Sim.Racers[i].Pos)-At;const double Back=-(d|Car.GetActorForwardVector()),Side=d|Car.GetActorRightVector();
        if(Back>-2&&Back<9&&FMath::Abs(Side)>1.25&&FMath::Abs(Side)<5)bBeside[Side>0]=true;
    }
    P.RoundRect(x-Edge-1.5f,y-Edge-1.5f,Width+2*Edge+3,Height+2*Edge+3,24,Theme::Srgb(0x4a5056));P.Raise();P.RoundRect(x-Edge,y-Edge,Width+2*Edge,Height+2*Edge,23,Theme::Srgb(0x07090c));P.Raise();
    P.Mirror(*v.Rear,x,y,Width,Height,18,Crop);P.Raise();
    for(int32 i=0;i<2;++i)if(bBeside[i])P.RoundRect(i?x+Width-12:x+4,y+22,8,Height-44,4,Theme::Srgb(0xff8a1c));
    return y+Height;
}
void AssistStatus(FPainter& P,const FView& v){
    if(!v.Car->bAutopilot)return;
    const float cx=P.W*.5f,y=P.H-100;
    P.Slant(cx-130,y,260,34,8,Theme::Fade(Theme::Ink,.74f));P.Raise();
    P.Text(v.bGamepad?TEXT("ASSIST ON  /  D-PAD LEFT OFF"):TEXT("ASSIST ON  /  B OFF"),cx,y+3,23,Theme::Go,EFace::SemiBold,EAlign::Center,30);
}
void DriveHints(FPainter& P,const FView& v){
    const float Age=v.Car->bLocked?0:v.SinceGo;if(Age>7)return;P.Alpha=FMath::Clamp(7-Age,0.f,1.f);
    if(v.Car->IsFun())P.Text(v.bGamepad?TEXT("LEFT STICK steer     A handbrake     B item     X power     Y camera     VIEW recover     START pause"):TEXT("WASD drive     SPACE drift     F item     E power     C camera     R recover     ESC pause"),P.W*.5f,P.H-34,22,Theme::Paper,EFace::Medium,EAlign::Center,20);
    else P.Text(v.bGamepad?TEXT("LEFT STICK steer     TRIGGERS drive and brake     Y camera     RB straight aero     START pause"):TEXT("WASD drive     SPACE handbrake     F straight aero     C camera     T telemetry     R recover     ESC pause"),P.W*.5f,P.H-58,24,Theme::Paper,EFace::Medium,EAlign::Center,20);P.Alpha=1;
}
}
void DrawHud(FPainter& P,const FView& v){
    if(v.Screen!=EOctaneScreen::Race)return;
    P.Fade(0,P.H-420,P.W,420,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.42f),true);P.Raise();
    const float Top=RearStrip(P,v);LapPanel(P,v,Top);Place(P,v);MiniMap(P,v);Dial(P,v);StartLights(P,v);LapBanner(P,v,Top);Items(P,v,Top);Notice(P,v,v.SinceGo<GoShown?GoRoom:Top);AssistStatus(P,v);DriveHints(P,v);
}
}
