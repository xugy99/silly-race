#include "Screens.h"
#include "../OctaneCar.h"

namespace OctaneUI {
namespace {
constexpr float Margin=96,RowWidth=640,StripTop=1080-196,StripHeight=74;
float Ease(float t){t=FMath::Clamp(t,0.f,1.f);return 1-FMath::Pow(1-t,3);}
FString Number(double v,int32 Decimals=0){FNumberFormattingOptions o;o.SetMinimumFractionalDigits(Decimals).SetMaximumFractionalDigits(Decimals);return FText::AsNumber(v,&o).ToString();}
FString Upper(const TCHAR* s){return FString(s).ToUpper();}
float RowHeight(EOctaneScreen s){return s==EOctaneScreen::Event?64:s==EOctaneScreen::Options?66:76;}

struct FCircuitFacts {double Climb=0,Straight=0,MinZ=1e9,MaxZ=-1e9;int32 Corners=0;FVector2f Low{1e9f,1e9f},High{-1e9f,-1e9f};};
const FCircuitFacts& FactsOf(const Simcade::Circuit& c){
    static TMap<const Simcade::Circuit*,FCircuitFacts> Known;if(const auto* Found=Known.Find(&c))return *Found;
    FCircuitFacts f;constexpr double Bend=.006;double Run=0;int32 Clear=0;bool bInside=false;const int32 n=c.Count();
    for(int32 i=0;i<n*2;++i){
        const auto& s=c.At(i);const bool bBend=FMath::Abs(s.Curvature)>Bend;
        if(i<n){
            f.Low=FVector2f::Min(f.Low,FVector2f(s.X,s.Y));f.High=FVector2f::Max(f.High,FVector2f(s.X,s.Y));f.MinZ=FMath::Min(f.MinZ,double(s.Z));f.MaxZ=FMath::Max(f.MaxZ,double(s.Z));f.Climb+=FMath::Max(0.f,c.At(i+1).Z-s.Z);
            if(bBend){if(!bInside&&Clear>12)++f.Corners;bInside=true;Clear=0;}else{bInside=false;++Clear;}
        }
        Run=bBend?0:Run+c.Step;f.Straight=FMath::Max(f.Straight,Run);
    }
    return Known.Add(&c,f);
}
void Brand(FPainter& P,float X,float Y,float Size){
    const float w=P.Text(TEXT("OCTANE"),X,Y,Size,Theme::Paper,EFace::BoldItalic,EAlign::Left,10);P.Text(TEXT("GP"),X+w+Size*.14f,Y,Size,Theme::Papaya,EFace::BoldItalic,EAlign::Left,10);
}
struct FHint {const TCHAR* Key;const TCHAR* Pad;const TCHAR* Action;};
void Hints(FPainter& P,const FView& v,std::initializer_list<FHint> List){
    float x=Margin;const float y=P.H-68;
    for(const FHint& h:List){
        const FString Key=v.bGamepad?h.Pad:h.Key;const float w=P.Measure(Key,20,EFace::SemiBold,40)+22;P.Rect(x,y-2,w,30,Theme::Fade(Theme::Paper,.13f));
        P.Text(Key,x+w*.5f,y,20,Theme::Paper,EFace::SemiBold,EAlign::Center,40);x+=w+12;x+=P.Text(h.Action,x,y,20,Theme::Muted,EFace::Medium,EAlign::Left,30)+34;
    }
}
void Rows(FPainter& P,const FView& v){
    const float Height=RowHeight(v.Screen);const bool bSmall=Height<70;
    for(int32 i=0;i<v.Items.Num();++i){
        const FMenuItem& Item=v.Items[i];const FBox2f Box=ItemBounds(v,i,P.W);const bool bOn=i==v.Selected;
        const float In=Ease(v.ScreenAge*3.4f-i*.09f),x=Box.Min.X-40*(1-In),y=Box.Min.Y,Size=bSmall?34:42,Before=P.Alpha;P.Alpha*=In;
        if(bOn){P.Slant(x-26,y+4,RowWidth*Ease(v.SelectionAge*6),Height-8,14,Theme::Papaya);P.Raise();}else P.Rect(x,y+Height-1,RowWidth-40,1,Theme::Fade(Theme::Paper,.12f));
        const FLinearColor Ink=bOn?Theme::Ink:Item.bFixed?Theme::Muted:Theme::Paper;const float ty=y+(Height-Size*1.2f)*.5f;
        P.Text(Item.Label,x+(bOn?14:0),ty,Size,Ink,bOn?EFace::BoldItalic:EFace::Medium,EAlign::Left,20);
        if(!Item.Value.IsEmpty()){
            const float Right=x+RowWidth-66,ValueSize=bSmall?30:32,vy=y+(Height-ValueSize*1.2f)*.5f;const bool bArrows=bOn&&!Item.bFixed&&v.Screen!=EOctaneScreen::Menu;
            const float w=P.Text(Item.Value,Right,vy,ValueSize,bOn?Theme::Ink:Item.bFixed?Theme::Muted:Theme::Paper,EFace::SemiBold,EAlign::Right,20);
            if(bArrows){P.Text(TEXT("<"),Right-w-26,vy,ValueSize,Theme::Ink,EFace::SemiBold);P.Text(TEXT(">"),Right+12,vy,ValueSize,Theme::Ink,EFace::SemiBold);}
        }
        P.Alpha=Before;
    }
}
void Note(FPainter& P,const FView& v){
    if(!v.Items.IsValidIndex(v.Selected)||v.Items[v.Selected].Note.IsEmpty())return;
    P.Alpha=Ease(v.SelectionAge*4);P.Text(v.Items[v.Selected].Note,Margin,ItemBounds(v,v.Items.Num()-1,P.W).Max.Y+22,25,Theme::Paper,EFace::Medium);P.Alpha=1;
}
/** One cell per car or circuit. Shows the whole choice at a glance and where you are in it. */
void Strip(FPainter& P,const FView& v){
    for(int32 i=0;i<v.Items.Num();++i){
        const FBox2f Box=ItemBounds(v,i,P.W);const bool bOn=i==v.Selected;const float w=Box.Max.X-Box.Min.X,x=Box.Min.X,y=Box.Min.Y;
        P.Slant(x,y,w-6,StripHeight,12,bOn?Theme::Papaya:Theme::Fade(Theme::Ink,.62f));if(!bOn)P.Rect(x,y+StripHeight,w-6,2,Theme::Fade(Theme::Paper,.22f));P.Raise();
        const FLinearColor Ink=bOn?Theme::Ink:v.Items[i].bFixed?Theme::Fade(Theme::Muted,.6f):Theme::Paper;const float Fit=FMath::Min(24.f,24*(w-26)/FMath::Max(1.f,P.Measure(v.Items[i].Label,24,EFace::SemiBold,20)));
        P.Text(v.Items[i].Label,x+w*.5f+2,y+12,Fit,Ink,EFace::SemiBold,EAlign::Center,20);P.Text(v.Items[i].Value,x+w*.5f-2,y+42,17,bOn?Theme::Ink:Theme::Muted,EFace::Medium,EAlign::Center,40);
    }
}
struct FFact {const TCHAR* Label;FString Value;const TCHAR* Unit;};
void FactColumn(FPainter& P,float Right,float Y,std::initializer_list<FFact> Facts,float Age){
    int32 i=0;
    for(const FFact& f:Facts){
        const float In=Ease(Age*2.6f-i++*.1f),Before=P.Alpha,Dx=30*(1-In);P.Alpha*=In;
        P.Text(f.Label,Right+Dx,Y,20,Theme::Muted,EFace::Medium,EAlign::Right,60);const float u=P.Text(f.Unit,Right+Dx,Y+43,24,Theme::Muted,EFace::Medium,EAlign::Right);
        P.Digits(f.Value,Right+Dx-u-8,Y+17,54,Theme::Paper,EFace::SemiBold,EAlign::Right);P.Alpha=Before;Y+=100;
    }
}
void Elevation(FPainter& P,const Simcade::Circuit& c,float X,float Y,float Width,float Height){
    const auto& f=FactsOf(c);const double Span=FMath::Max(1.,f.MaxZ-f.MinZ);TArray<FVector2f> Points;
    for(int32 i=0;i<=200;++i)Points.Add({X+Width*i/200.f,Y+Height*float(1-(c.At(i*(c.Count()-1)/200).Z-f.MinZ)/Span)});
    P.Rect(X,Y+Height+10,Width,1,Theme::Fade(Theme::Paper,.25f));P.Line(Points,Theme::Papaya,3);P.Text(TEXT("ELEVATION"),X,Y+Height+18,20,Theme::Muted,EFace::Medium,EAlign::Left,60);P.Text(Number(f.MaxZ-f.MinZ,1)+TEXT(" m"),X+Width,Y+Height+18,20,Theme::Paper,EFace::SemiBold,EAlign::Right,20);
}
void Heading(FPainter& P,const FString& Over,const FString& Title,const FView& v,const FString& Under=FString()){
    const float In=Ease((IsStrip(v.Screen)?v.SelectionAge:v.ScreenAge)*3);P.Rect(Margin,104,54*In,5,Theme::Papaya);
    P.Text(Over,Margin,120,24,Theme::Muted,EFace::Medium,EAlign::Left,80);P.Text(Title,Margin,144,92,Theme::Paper,EFace::BoldItalic);
    if(!Under.IsEmpty())P.Text(Under,Margin,256,28,Theme::Paper,EFace::Medium);
}
void Backdrop(FPainter& P,const FView& v){
    if(IsStrip(v.Screen))P.Fade(0,0,P.W*.56f,P.H,Theme::Fade(Theme::Ink,.88f),Theme::Fade(Theme::Ink,0));
    else {const float Solid=Margin+RowWidth-60;P.Fade(0,0,Solid,P.H,Theme::Fade(Theme::Ink,.93f),Theme::Fade(Theme::Ink,.80f));P.Fade(Solid,0,P.W*.24f,P.H,Theme::Fade(Theme::Ink,.80f),Theme::Fade(Theme::Ink,0));}
P.Fade(0,P.H-300,P.W,300,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.74f),true);
    if(IsStrip(v.Screen))P.Fade(P.W*.62f,0,P.W*.38f,P.H,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.86f));
    P.Raise();
}
/** Cinema bars, and the name of the circuit in the first seconds. */
void FilmPage(FPainter& P,const FView& v){
    const float Bar=P.H*.115f;P.Rect(0,0,P.W,Bar,FLinearColor::Black);P.Rect(0,P.H-Bar,P.W,Bar,FLinearColor::Black);P.Raise();
    const FCourseInfo& c=OctaneCatalog::Courses()[v.Settings->Course];P.Alpha=Ease((v.ScreenAge-.9f)*1.6f)*Ease((5.2f-v.ScreenAge)*1.6f);
    if(P.Alpha>0){P.Rect(Margin,P.H-Bar-128,54,5,Theme::Papaya);P.Text(Upper(c.Name),Margin,P.H-Bar-116,64,Theme::Paper,EFace::BoldItalic);P.Text(Upper(c.Place),Margin,P.H-Bar-42,24,Theme::Paper,EFace::Medium,EAlign::Left,120);}
    P.Alpha=.55f;P.Text(v.bGamepad?TEXT("A   SKIP"):TEXT("ENTER   SKIP"),P.W-Margin,P.H-Bar*.5f-13,20,Theme::Paper,EFace::Medium,EAlign::Right,80);P.Alpha=1;
}
void TitlePage(FPainter& P,const FView& v){
    P.Fade(0,P.H*.45f,P.W,P.H*.55f,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.88f),true);P.Raise();
    const float In=Ease(v.ScreenAge*.9f-.25f);P.Alpha=In;Brand(P,Margin-6,P.H-350+26*(1-In),190);P.Rect(Margin,P.H-142,FMath::Max(0.f,430*In),4,Theme::Papaya);
    P.Text(Upper(OctaneCatalog::Courses()[v.Settings->Course].Name),Margin,P.H-126,30,Theme::Paper,EFace::Medium,EAlign::Left,140);
    P.Alpha=In*(.55f+.45f*FMath::Cos(v.ScreenAge*2.4f));P.Text(v.bGamepad?TEXT("PRESS A TO START"):TEXT("PRESS ENTER TO START"),P.W-Margin,P.H-126,30,Theme::Paper,EFace::SemiBold,EAlign::Right,80);P.Alpha=1;
}
void PaintChips(FPainter& P,const FView& v){
    const auto& Paints=OctaneCatalog::Paints();const int32 Chosen=v.Settings->Paint();const FBox2f First=PaintBounds(0);
    const float w=P.Text(TEXT("PAINT"),First.Min.X,First.Min.Y-38,20,Theme::Muted,EFace::Medium,EAlign::Left,60);P.Text(Paints[Chosen].Name,First.Min.X+w+16,First.Min.Y-41,24,Theme::Paper,EFace::SemiBold,EAlign::Left,20);
    for(int32 i=0;i<Paints.Num();++i){
        const FBox2f Box=PaintBounds(i);const float x=Box.Min.X,y=Box.Min.Y,Wide=Box.Max.X-x-8,High=Box.Max.Y-y;
        if(i==Chosen){P.Slant(x-4,y-4,Wide+8,High+8,8,Theme::Papaya);P.Raise();}
        const FLinearColor c=Paints[i].Color;P.Slant(x,y,Wide,High,7,i?FLinearColor(c.R,c.G,c.B,1):Theme::Fade(Theme::Paper,.22f));P.Raise();
        if(!i)P.Text(TEXT("F"),x+Wide*.5f,y+3,20,Theme::Paper,EFace::BoldItalic,EAlign::Center);
    }
}
void CarPage(FPainter& P,const FView& v){
    const FCarInfo& c=OctaneCatalog::Cars()[v.Settings->Car];Heading(P,Upper(c.Maker),Upper(c.Name),v,c.Story);Strip(P,v);const bool bPaint=v.Car&&v.Car->CanRepaint();if(bPaint)PaintChips(P,v);
    const bool bMph=v.Settings->UsesMph();
    FactColumn(P,P.W-Margin,150,{{TEXT("POWER"),Number(c.PowerKw),TEXT("kW")},{TEXT("MASS"),Number(c.MassKg),TEXT("kg")},{TEXT("POWER PER TONNE"),Number(1000.*c.PowerKw/c.MassKg),TEXT("kW")},{TEXT("TOP SPEED"),Number(c.TopKmh*(bMph?.621371:1)),bMph?TEXT("mph"):TEXT("km/h")},{TEXT("GEARS"),Number(c.Gears),TEXT("")}},v.SelectionAge);
    P.Text(Upper(c.Drive),P.W-Margin,664,24,Theme::Paper,EFace::SemiBold,EAlign::Right,60);
    P.Text(c.bSimcade?TEXT("FUN AND SIMCADE DRIVING"):TEXT("FUN DRIVING"),P.W-Margin,694,20,Theme::Muted,EFace::Medium,EAlign::Right,60);
    const FHint Choose{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Choose")},Take{TEXT("ENTER"),TEXT("A"),TEXT("Take this car")},Leave{TEXT("ESC"),TEXT("B"),TEXT("Back")};
    if(bPaint)Hints(P,v,{Choose,{TEXT("UP / DOWN"),TEXT("D-PAD"),TEXT("Paint")},Take,Leave});else Hints(P,v,{Choose,Take,Leave});
}
void TrackPage(FPainter& P,const FView& v){
    const FCourseInfo& Info=OctaneCatalog::Courses()[v.Selected];Heading(P,Upper(Info.Place)+TEXT("   /   ")+Upper(Info.Surface)+(Info.bNight?TEXT("   /   NIGHT"):TEXT("")),Upper(Info.Name),v,Info.Story);Strip(P,v);
    if(v.Course){
        const auto& f=FactsOf(*v.Course);const FVector2f Center(P.W*.47f,582),Size(820,480);const float Draw=Ease(v.SelectionAge*.9f);
        DrawTrackMap(P,*v.Course,Center,Size,16,Theme::Fade(Theme::Ink,.78f));P.Raise();DrawTrackMap(P,*v.Course,Center,Size,7,Theme::Paper,Draw);
        const auto& s=v.Course->At(15);const FVector2f Line=TrackMapPoint(*v.Course,Center,Size,s.X,s.Y);P.Raise();P.Disc(Line,9,Theme::Papaya);P.Text(TEXT("START"),Line.X+18,Line.Y-15,22,Theme::Papaya,EFace::SemiBold,EAlign::Left,60);
        FactColumn(P,P.W-Margin,150,{{TEXT("LAP LENGTH"),Number(v.Course->Length/1000,2),TEXT("km")},{TEXT("CORNERS"),Number(f.Corners),TEXT("")},{TEXT("LONGEST STRAIGHT"),Number(f.Straight),TEXT("m")},{TEXT("CLIMB PER LAP"),Number(f.Climb),TEXT("m")}},v.SelectionAge);Elevation(P,*v.Course,P.W-Margin-400,600,400,90);
    }
    Hints(P,v,{{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Choose")},{TEXT("ENTER"),TEXT("A"),v.bCourseReady?TEXT("Drive here"):TEXT("Not built yet")},{TEXT("ESC"),TEXT("B"),TEXT("Back")}});
}
void ResultPage(FPainter& P,const FView& v){
    Heading(P,Upper(OctaneCatalog::Courses()[v.Settings->Course].Name),v.Position==1&&v.Racers>1?TEXT("YOU WON"):v.Racers>1?FString::Printf(TEXT("YOU FINISHED %d OF %d"),v.Position,v.Racers):TEXT("SESSION COMPLETE"),v);
    const float x=P.W-Margin-820;float y=250;P.Rect(x-24,y-54,868,60+v.Results.Num()*50.f,Theme::Fade(Theme::Ink,.72f));P.Raise();
    P.Text(TEXT("DRIVER"),x+60,y-42,20,Theme::Muted,EFace::Medium,EAlign::Left,60);P.Text(TEXT("BEST LAP"),x+610,y-42,20,Theme::Muted,EFace::Medium,EAlign::Right,60);P.Text(TEXT("TIME"),x+800,y-42,20,Theme::Muted,EFace::Medium,EAlign::Right,60);
    for(int32 i=0;i<v.Results.Num();++i,y+=50){
        const FResultRow& r=v.Results[i];P.Alpha=Ease(v.ScreenAge*3-i*.12f);if(r.bPlayer){P.Slant(x-14,y,846,46,8,Theme::Papaya);P.Raise();}
        const FLinearColor Ink=r.bPlayer?Theme::Ink:Theme::Paper;P.Text(FString::FromInt(i+1),x+18,y+6,28,Ink,EFace::BoldItalic,EAlign::Center);P.Text(r.Driver,x+60,y+6,28,Ink,EFace::SemiBold);P.Text(r.Car,x+290,y+10,22,r.bPlayer?Theme::Ink:Theme::Muted,EFace::Medium);
        P.Digits(FormatTime(r.Best),x+610,y+6,28,Ink,EFace::Medium,EAlign::Right);P.Digits(r.Time>0?FormatTime(r.Time):FString(TEXT("--")),x+800,y+6,28,Ink,EFace::SemiBold,EAlign::Right);P.Alpha=1;
    }
}
}
FString FormatTime(double Seconds){
    if(Seconds<=0)return TEXT("-:--.---");const int64 ms=FMath::RoundToInt64(Seconds*1000);return FString::Printf(TEXT("%lld:%02lld.%03lld"),ms/60000,ms/1000%60,ms%1000);
}
FVector2f TrackMapPoint(const Simcade::Circuit& c,FVector2f Center,FVector2f Size,double X,double Y){
    const auto& f=FactsOf(c);const FVector2f Mid=(f.Low+f.High)*.5f,Span=f.High-f.Low;const float k=FMath::Min(Size.X/Span.Y,Size.Y/Span.X);
    return Center+FVector2f(float(Y)-Mid.Y,Mid.X-float(X))*k; // north up: Unreal X points up the screen
}
void DrawTrackMap(FPainter& P,const Simcade::Circuit& c,FVector2f Center,FVector2f Size,float Thickness,const FLinearColor& Color,float Progress){
    TArray<FVector2f> Points;const int32 Step=FMath::Max(6,c.Count()/360),Last=int32(c.Count()*FMath::Clamp(Progress,0.f,1.f));
    for(int32 i=0;i<=Last;i+=Step){const auto& s=c.At(i);Points.Add(TrackMapPoint(c,Center,Size,s.X,s.Y));}
    if(Progress>=1){const auto& s=c.At(0);Points.Add(TrackMapPoint(c,Center,Size,s.X,s.Y));}
    P.Line(Points,Color,Thickness);
}
FBox2f PaintBounds(int32 Index){return FBox2f(FVector2f(Margin+Index*58,366),FVector2f(Margin+Index*58+58,396));}
FBox2f ItemBounds(const FView& v,int32 Index,float Width){
    if(IsStrip(v.Screen)){const float w=(Width-2*Margin)/FMath::Max(1,v.Items.Num());return FBox2f(FVector2f(Margin+Index*w,StripTop),FVector2f(Margin+(Index+1)*w,StripTop+StripHeight));}
    const float Height=RowHeight(v.Screen),Top=v.Screen==EOctaneScreen::Event||v.Screen==EOctaneScreen::Options?286:1080-122-v.Items.Num()*Height;
    return FBox2f(FVector2f(Margin,Top+Index*Height),FVector2f(Margin+RowWidth-40,Top+(Index+1)*Height));
}
void DrawMenus(FPainter& P,const FView& v){
    if(v.Screen!=EOctaneScreen::Race&&v.Screen!=EOctaneScreen::Title&&v.Screen!=EOctaneScreen::Film)Backdrop(P,v);
    const FHint Move{TEXT("UP / DOWN"),TEXT("D-PAD"),TEXT("Move")},Change{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Change")},Select{TEXT("ENTER"),TEXT("A"),TEXT("Select")},Back{TEXT("ESC"),TEXT("B"),TEXT("Back")};
    switch(v.Screen){
    case EOctaneScreen::Film:FilmPage(P,v);break;
    case EOctaneScreen::Title:TitlePage(P,v);break;
    case EOctaneScreen::Menu:
        Brand(P,Margin-3,96,112);Rows(P,v);Hints(P,v,{Move,Select});
        if(v.PersonalBest>0){P.Text(TEXT("PERSONAL BEST HERE"),P.W-Margin,P.H-168,22,Theme::Muted,EFace::Medium,EAlign::Right,60);P.Digits(FormatTime(v.PersonalBest),P.W-Margin,P.H-142,62,Theme::Paper,EFace::BoldItalic,EAlign::Right);}
        break;
    case EOctaneScreen::Car:CarPage(P,v);break;
    case EOctaneScreen::Track:TrackPage(P,v);break;
    case EOctaneScreen::Event:Heading(P,Upper(OctaneCatalog::Courses()[v.Settings->Course].Name),TEXT("RACE"),v);Rows(P,v);Note(P,v);Hints(P,v,{Move,Change,{TEXT("ENTER"),TEXT("A"),TEXT("Start")},Back});break;
    case EOctaneScreen::Options:Heading(P,v.Page==EOptionPage::Driving?TEXT("DRIVING AND SOUND"):TEXT("GRAPHICS"),TEXT("OPTIONS"),v);Rows(P,v);Note(P,v);Hints(P,v,{Move,Change,{TEXT("TAB"),TEXT("RB"),v.Page==EOptionPage::Driving?TEXT("Graphics"):TEXT("Driving")},Back});break;
    case EOctaneScreen::Paused:Heading(P,Upper(OctaneCatalog::Courses()[v.Settings->Course].Name),TEXT("PAUSED"),v);Rows(P,v);Hints(P,v,{Move,Select,{TEXT("ESC"),TEXT("B"),TEXT("Resume")}});break;
    case EOctaneScreen::Results:ResultPage(P,v);Rows(P,v);Hints(P,v,{Move,Select});break;
    default:break;
    }
    if(v.Cover>0){P.Raise();P.Rect(0,0,P.W,P.H,Theme::Fade(FLinearColor::Black,v.Cover));}
}
}
