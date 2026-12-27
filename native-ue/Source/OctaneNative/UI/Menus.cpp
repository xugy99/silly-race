#include "Screens.h"
#include "TrackPreviews.h"
#include "Vehicle/OctaneCar.h"

namespace OctaneUI {
namespace {
constexpr float Margin=96,RowWidth=640,StripTop=1080-196,StripHeight=74;
float Ease(float t){t=FMath::Clamp(t,0.f,1.f);return 1-FMath::Pow(1-t,3);}
FString Number(double v,int32 Decimals=0){FNumberFormattingOptions o;o.SetMinimumFractionalDigits(Decimals).SetMaximumFractionalDigits(Decimals);return FText::AsNumber(v,&o).ToString();}
FString Upper(const TCHAR* s){return FString(s).ToUpper();}
float RowHeight(EOctaneScreen s){return s==EOctaneScreen::Event?64:s==EOctaneScreen::Options||s==EOctaneScreen::PauseGraphics?66:76;}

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
    if(v.Screen==EOctaneScreen::Track||v.Screen==EOctaneScreen::Event){P.Rect(0,0,P.W,P.H,Theme::Ink);P.Raise();return;}
    if(IsStrip(v.Screen))P.Fade(0,0,P.W*.56f,P.H,Theme::Fade(Theme::Ink,.88f),Theme::Fade(Theme::Ink,0));
    else {const float Solid=Margin+RowWidth-60;P.Fade(0,0,Solid,P.H,Theme::Fade(Theme::Ink,.93f),Theme::Fade(Theme::Ink,.80f));P.Fade(Solid,0,P.W*.24f,P.H,Theme::Fade(Theme::Ink,.80f),Theme::Fade(Theme::Ink,0));}
P.Fade(0,P.H-300,P.W,300,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.74f),true);
    if(IsStrip(v.Screen))P.Fade(P.W*.62f,0,P.W*.38f,P.H,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.86f));
    if(v.Screen==EOctaneScreen::Car&&v.CarReveal>0){
        const auto Shade=Theme::Fade(Theme::Ink,.18f*FMath::Clamp(v.CarReveal,0.f,1.f));
        const auto Clear=Theme::Fade(Theme::Ink,0);
        P.Fade(P.W*.18f,0,P.W*.32f,P.H,Clear,Shade);
        P.Fade(P.W*.50f,0,P.W*.32f,P.H,Shade,Clear);
    }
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
    const FCarInfo& c=OctaneCatalog::Cars()[v.Settings->Car];Heading(P,(v.bSetupFlow?TEXT("01 / 03   CHOOSE CAR   /   "):TEXT(""))+Upper(c.Maker),Upper(c.Name),v,c.Story);Strip(P,v);const bool bPaint=v.Car&&v.Car->CanRepaint();if(bPaint)PaintChips(P,v);
    const bool bMph=v.Settings->UsesMph();
    FactColumn(P,P.W-Margin,150,{{TEXT("POWER"),Number(c.PowerKw),TEXT("kW")},{TEXT("MASS"),Number(c.MassKg),TEXT("kg")},{TEXT("POWER PER TONNE"),Number(1000.*c.PowerKw/c.MassKg),TEXT("kW")},{TEXT("TOP SPEED"),Number(c.TopKmh*(bMph?.621371:1)),bMph?TEXT("mph"):TEXT("km/h")},{TEXT("GEARS"),Number(c.Gears),TEXT("")}},v.SelectionAge);
    P.Text(Upper(c.Drive),P.W-Margin,664,24,Theme::Paper,EFace::SemiBold,EAlign::Right,60);
    P.Text(c.bSimcade?TEXT("FUN AND SIMCADE DRIVING"):TEXT("FUN DRIVING"),P.W-Margin,694,20,Theme::Muted,EFace::Medium,EAlign::Right,60);
    const FHint Choose{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Choose")},Take{TEXT("ENTER"),TEXT("A"),v.bSetupFlow?TEXT("Return to setup"):TEXT("Take this car")},Leave{TEXT("ESC"),TEXT("B"),TEXT("Back")};
    if(bPaint)Hints(P,v,{Choose,{TEXT("UP / DOWN"),TEXT("D-PAD"),TEXT("Paint")},Take,Leave});else Hints(P,v,{Choose,Take,Leave});
}
void PreviewImage(FPainter& P,const FTrackPreviewCache& Previews,int32 Course,float X,float Y,float AvailableWidth,float AvailableHeight){
    const float w=FMath::Min(AvailableWidth,AvailableHeight*16/9),h=w*9/16;
    P.Rect(X-2,Y-2,w+4,h+4,Theme::Fade(Theme::Paper,.25f));P.Raise();
    P.Rect(X,Y,w,h,Theme::Ink);P.Raise();
    if(auto* Texture=Previews.Find(Course)){
        P.Picture(*Texture,X,Y,w,h);P.Raise();
        P.Text(TEXT("NATIVE TRACK PREVIEW"),X,Y+h+10,20,Theme::Muted,EFace::SemiBold,EAlign::Left,70);
    }else{
        P.Text(Previews.IsComplete()?TEXT("PREVIEW UNAVAILABLE"):TEXT("PREPARING TRACK PREVIEW"),X+w*.5f,Y+h*.5f-13,26,Theme::Muted,EFace::Medium,EAlign::Center,35);
    }
}
void TrackPage(FPainter& P,const FView& v,const FTrackPreviewCache& Previews){
    const FCourseInfo& Info=OctaneCatalog::Courses()[v.Selected];Heading(P,(v.bSetupFlow?TEXT("02 / 03   CHOOSE TRACK   /   "):TEXT(""))+Upper(Info.Place)+TEXT("   /   ")+Upper(Info.Surface)+(Info.bNight?TEXT("   /   NIGHT"):TEXT("")),Upper(Info.Name),v,Info.Story);Strip(P,v);
    const float Available=P.W-2*Margin,LeftW=Available*.57f,RightX=Margin+LeftW+40,RightW=P.W-Margin-RightX;
    const float Top=319;
    P.Text(TEXT("CAR   /   ")+Upper(OctaneCatalog::Cars()[v.Settings->Car].Name),Margin,290,20,Theme::Paper,EFace::Medium,EAlign::Left,60);
    PreviewImage(P,Previews,v.Selected,Margin,Top,LeftW,518);
    if(v.Course){
        const auto& f=FactsOf(*v.Course);const FVector2f Center(RightX+RightW*.5f,458),Size(RightW-30,246);
        P.Rect(RightX,Top,RightW,297,Theme::Fade(Theme::Ink,.72f));P.Raise();
        DrawTrackMap(P,*v.Course,Center,Size,12,Theme::Fade(Theme::Ink,.92f));P.Raise();DrawTrackMap(P,*v.Course,Center,Size,6,Theme::Paper);
        const auto& start=v.Course->At(15);const FVector2f Line=TrackMapPoint(*v.Course,Center,Size,start.X,start.Y);P.Raise();P.Disc(Line,8,Theme::Papaya);
        P.Text(TEXT("COURSE MAP   /   START"),RightX+12,Top+266,20,Theme::Muted,EFace::Medium,EAlign::Left,40);
        const FFact Facts[]={{TEXT("LAP LENGTH"),Number(v.Course->Length/1000,2),TEXT("km")},{TEXT("CORNERS"),Number(f.Corners),TEXT("")},{TEXT("LONGEST STRAIGHT"),Number(f.Straight),TEXT("m")},{TEXT("CLIMB PER LAP"),Number(f.Climb),TEXT("m")}};
        for(int32 i=0;i<4;++i){
            const float x=RightX+(i%2)*RightW*.5f,y=630+(i/2)*72;
            P.Text(Facts[i].Label,x+12,y,20,Theme::Muted,EFace::Medium,EAlign::Left,35);
            P.Text(Facts[i].Value+TEXT(" ")+Facts[i].Unit,x+12,y+22,38,Theme::Paper,EFace::SemiBold);
        }
        Elevation(P,*v.Course,RightX+12,784,RightW-24,37);
    }
    Hints(P,v,{{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Choose")},{TEXT("ENTER"),TEXT("A"),v.bCourseReady?(v.bSetupFlow?TEXT("Configure race"):TEXT("Drive here")):TEXT("Not built yet")},{TEXT("ESC"),TEXT("B"),TEXT("Back")}});
}
constexpr float SetupEdge=46,SetupDockY=884,SetupDockH=110,SetupFloor=837;
int32 SetupCourse(const FView& V){return OctaneCatalog::Courses().IsValidIndex(V.CourseSelection)?V.CourseSelection:V.Settings->Course;}
int32 SetupNeighbor(int32 Chosen,int32 Slot,int32 Count){return (Chosen+Slot-1+Count)%Count;}
struct FSetupDock {
    float X=SetupEdge,Y=SetupDockY,W,ButtonW,ButtonX,GroupX,GroupW,Gap=20;
    explicit FSetupDock(float Width):W(Width-2*SetupEdge),ButtonW(FMath::Min(326.f,W*.20f)){
        ButtonX=X+W-22-ButtonW;GroupX=X+24;GroupW=(ButtonX-GroupX-44-Gap)*.5f;
    }
    float Left(bool bCar) const {return GroupX+(bCar?0:GroupW+Gap);}
    FBox2f Choice(bool bCar,int32 Slot) const {
        const float Fractions[]={0,.28f,.72f,1};const float x=Left(bCar);
        return FBox2f(FVector2f(x+GroupW*Fractions[Slot],Y+34),FVector2f(x+GroupW*Fractions[Slot+1],Y+100));
    }
    FBox2f Button() const {return FBox2f(FVector2f(ButtonX,Y+23),FVector2f(ButtonX+ButtonW,Y+84));}
};
void FittedText(FPainter& P,const FString& Text,float X,float Y,float Size,float Width,const FLinearColor& Color,EFace Face,EAlign Align=EAlign::Left){
    const float Fit=FMath::Min(Size,Size*Width/FMath::Max(1.f,P.Measure(Text,Size,Face)));
    P.Text(Text,X,Y,Fit,Color,Face,Align);
}
void PictureFill(FPainter& P,UTexture2D& Texture,float X,float Y,float Width,float Height,float Zoom=1,float Pan=0){
    const float Aspect=float(Texture.GetSizeX())/FMath::Max(1,Texture.GetSizeY()),Target=Width/FMath::Max(1.f,Height);
    const FVector2f Span(FMath::Min(1.f,Target/Aspect)/Zoom,FMath::Min(1.f,Aspect/Target)/Zoom);
    const FVector2f Center(.5f+.5f*(1-Span.X)*Pan,.5f);
    P.Picture(Texture,X,Y,Width,Height,Center-Span*.5f,Center+Span*.5f);
}
void SetupStrip(FPainter& P,const FView& v,const FSetupDock& Dock,bool bCar,int32 First,int32 Count,int32 Chosen,const TCHAR* Header){
    const bool bActive=v.Selected>=First&&v.Selected<First+Count;const float X=Dock.Left(bCar),Y=Dock.Y;
    P.Slant(X+12,Y+14,7,20,8,bActive?Theme::Papaya:Theme::Fade(Theme::Papaya,.75f));P.Raise();
    P.Text(Header,X+35,Y+8,27,bActive?Theme::Papaya:Theme::Muted,EFace::BoldItalic,EAlign::Left,55);
    for(int32 Slot=0;Slot<3;++Slot){
        const int32 Index=First+SetupNeighbor(Chosen,Slot,Count);if(!v.Items.IsValidIndex(Index))continue;
        const auto& Item=v.Items[Index];const FBox2f Box=Dock.Choice(bCar,Slot);
        const bool bChosen=Slot==1;const float Width=Box.Max.X-Box.Min.X;
        const float Center=(Box.Min.X+Box.Max.X)*.5f+(Slot==0?12.f:Slot==2?-12.f:0.f);
        const FLinearColor Ink=Item.bFixed?Theme::Muted:bChosen?Theme::Paper:Theme::Fade(Theme::Paper,.73f);
        const float Size=bChosen?33:26;
        FittedText(P,Item.Label.ToUpper(),Center,Box.Min.Y+11,Size,Width-(bChosen?14:42),Ink,bChosen?EFace::BoldItalic:EFace::SemiBold,EAlign::Center);
        if(bChosen){
            const float LineW=FMath::Min(Width-18,P.Measure(Item.Label.ToUpper(),Size,EFace::BoldItalic)+6);
            P.RoundRect(Center-LineW*.5f,Box.Max.Y-11,LineW,5,2,bActive?Theme::Papaya:Theme::Fade(Theme::Paper,.38f));
        }else{
            P.Text(Slot==0?TEXT("<"):TEXT(">"),Slot==0?Box.Min.X+10:Box.Max.X-10,Box.Min.Y+7,35,Theme::Paper,EFace::BoldItalic,Slot==0?EAlign::Left:EAlign::Right);
        }
        if(Slot<2)P.Line({{Box.Max.X+3,Box.Min.Y+10},{Box.Max.X-3,Box.Max.Y-16}},Theme::Fade(Theme::Paper,.31f),1);
        P.Raise();
    }
}
void SetupHints(FPainter& P,const FView& v){
    const FHint List[]={{TEXT("P"),TEXT("RB"),TEXT("3D garage / paint")},{TEXT("UP / DOWN"),TEXT("D-PAD"),TEXT("Focus")},{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Change")},{TEXT("ENTER"),TEXT("A"),TEXT("Configure")},{TEXT("ESC"),TEXT("B"),TEXT("Back")}};
    float Size=20,Gap=24,Total=0;
    for(const auto& H:List)Total+=P.Measure(v.bGamepad?H.Pad:H.Key,Size,EFace::SemiBold)+P.Measure(H.Action,Size,EFace::Medium)+36+Gap;
    const float Fit=FMath::Min(1.f,(P.W-2*SetupEdge)/Total);Size*=Fit;Gap*=Fit;Total*=Fit;
    float x=P.W-SetupEdge-Total,y=1020;
    for(const auto& H:List){
        const TCHAR* Key=v.bGamepad?H.Pad:H.Key;const float w=P.Measure(Key,Size,EFace::SemiBold)+18*Fit;
        P.RoundRect(x,y-2,w,Size+10,4,Theme::Fade(Theme::Ink,.48f));P.Raise();
        P.Text(Key,x+w*.5f,y,Size,Theme::Paper,EFace::SemiBold,EAlign::Center);
        x+=w+10*Fit;x+=P.Text(H.Action,x,y,Size,Theme::Paper,EFace::Medium)+Gap;
    }
}
FString SetupDrive(const FCarInfo& Car){
    if(FCString::Stricmp(Car.Drive,TEXT("Four wheel drive"))==0)return TEXT("AWD");
    if(FCString::Stricmp(Car.Drive,TEXT("Rear wheel drive"))==0)return TEXT("RWD");
    if(FCString::Stricmp(Car.Drive,TEXT("Front wheel drive"))==0)return TEXT("FWD");
    return Upper(Car.Drive);
}
void SetupPage(FPainter& P,const FView& v,const FTrackPreviewCache& Previews){
    const int32 Car=v.Settings->Car,Course=SetupCourse(v),CarCount=OctaneCatalog::Cars().Num(),CourseCount=OctaneCatalog::Courses().Num();
    const FCarInfo& Model=OctaneCatalog::Cars()[Car];const FCourseInfo& Track=OctaneCatalog::Courses()[Course];
    const float Right=P.W-SetupEdge;
    P.Rect(0,0,P.W,P.H,Theme::Ink);P.Raise();
    const bool Road=Previews.HasRoadPhoto(Car);
    auto* Photo=Road?Previews.FindRoadPhoto(Car,Course):Previews.FindScene(Course);
    if(Photo){
        const float Pulse=.5f+.5f*FMath::Sin(v.ScreenAge*.20f);
        // Keep both axles in view on wide displays and smaller windows.
        const float Width=Road?FMath::Min(P.W,P.H*1.94f):P.W;
        const float Height=Road?FMath::Min(P.H,Width*.677f):P.H;
        PictureFill(P,*Photo,(P.W-Width)*.5f,(P.H-Height)*.5f,Width,Height,
                    Road?1.f+.012f*Pulse:1.015f+.025f*Pulse,Road?0.f:FMath::Sin(v.ScreenAge*.11f));
        P.Raise();
    }
    P.Fade(0,0,P.W,330,Theme::Fade(Theme::Ink,.75f),Theme::Fade(Theme::Ink,0),true);
    P.Corner(false,P.W*.59f,520,Theme::Fade(Theme::Ink,.84f));
    P.Fade(0,P.H-252,P.W,252,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.96f),true);P.Raise();

    auto* Hero=Road?nullptr:Previews.FindHero(Car,Track.bNight);
    if(Hero){
        const float Aspect=float(Hero->GetSizeX())/FMath::Max(1,Hero->GetSizeY());
        const float Wide=FMath::Min(P.W*.86f,Aspect*590.f),High=Wide/Aspect;
        P.PictureAlpha(*Hero,(P.W-Wide)*.5f,SetupFloor-High,Wide,High);P.Raise();
    }else if(!Road||!Photo){
        P.Text(Previews.IsComplete()?TEXT("VEHICLE PREVIEW UNAVAILABLE"):TEXT("PREPARING VEHICLE PREVIEW"),P.W*.5f,545,25,Theme::Paper,EFace::SemiBold,EAlign::Center,45);
    }

    Brand(P,SetupEdge+20,24,47);
    P.Line({{SetupEdge+270,34},{SetupEdge+262,65}},Theme::Fade(Theme::Paper,.8f),2);
    P.Text(TEXT("RACE SETUP"),SetupEdge+295,36,22,Theme::Paper,EFace::Medium,EAlign::Left,125);
    const float CarLabelX=SetupEdge+20;
    FString Edition=Upper(Model.Maker);
    const FString Key=Model.Key;
    if(Key==TEXT("mazda6"))Edition=TEXT("FAW MAZDA   /   2008");
    if(Key==TEXT("polo2009"))Edition=TEXT("SHANGHAI VOLKSWAGEN   /   2009");
    if(Key==TEXT("golf"))Edition=TEXT("VOLKSWAGEN   /   MK8");
    P.Slant(CarLabelX,111,7,19,7,Theme::Papaya);P.Raise();
    P.Text(Edition,CarLabelX+25,105,23,Theme::Paper,EFace::SemiBold,EAlign::Left,110);
    FittedText(P,Upper(Model.Name),CarLabelX-3,128,76,P.W*.55f-90,Theme::Paper,EFace::BoldItalic);
    FittedText(P,Number(Model.PowerKw)+TEXT(" kW    /    ")+SetupDrive(Model)+TEXT("    /    ")+Number(Model.MassKg)+TEXT(" kg"),CarLabelX,211,28,P.W*.55f-90,Theme::Paper,EFace::SemiBold);

    const float MapW=FMath::Min(178.f,P.W*.13f),RouteCenter=Right-MapW*.5f,TrackLabelRight=Right-MapW-26,LabelWidth=FMath::Min(P.W*.35f,444.f);
    const float LabelSize=FMath::Min(46.f,46*LabelWidth/FMath::Max(1.f,P.Measure(Upper(Track.Name),46,EFace::BoldItalic)));
    const float TitleW=P.Measure(Upper(Track.Name),LabelSize,EFace::BoldItalic);
    P.Slant(TrackLabelRight-TitleW-25,69,9,34,14,Theme::Papaya);P.Raise();
    P.Text(Upper(Track.Name),TrackLabelRight,63,LabelSize,Theme::Paper,EFace::BoldItalic,EAlign::Right);
    FString Detail=v.Course?Number(v.Course->Length/1000,2)+TEXT(" km   /   "):FString();
    Detail+=Upper(Track.Surface);if(Track.bNight)Detail+=TEXT("   /   NIGHT");
    FittedText(P,Detail,TrackLabelRight,112,23,LabelWidth,Theme::Paper,EFace::Medium,EAlign::Right);
    if(v.Course&&v.bCourseReady){
        const FVector2f Center(RouteCenter,98),Size(MapW,117);
        DrawTrackMap(P,*v.Course,Center,Size,10,Theme::Fade(Theme::Ink,.40f));P.Raise();DrawTrackMap(P,*v.Course,Center,Size,4,Theme::Paper);P.Raise();
        const auto& Start=v.Course->At(15);P.Disc(TrackMapPoint(*v.Course,Center,Size,Start.X,Start.Y),7,Theme::Papaya);
    }

    const FSetupDock Dock(P.W);
    P.RoundRect(Dock.X-1,Dock.Y-1,Dock.W+2,SetupDockH+2,10,Theme::Fade(Theme::Paper,.28f));P.Raise();
    P.RoundRect(Dock.X,Dock.Y,Dock.W,SetupDockH,10,Theme::Srgb(0x10161d,.92f));P.Raise();
    const float Divide=Dock.Left(false)-Dock.Gap*.5f;
    P.Rect(Divide,Dock.Y+20,1,SetupDockH-40,Theme::Fade(Theme::Paper,.33f));P.Raise();
    SetupStrip(P,v,Dock,true,0,CarCount,Car,TEXT("CAR"));
    SetupStrip(P,v,Dock,false,CarCount,CourseCount,Course,TEXT("CIRCUIT"));
    const auto Button=Dock.Button();const float BW=Button.Max.X-Button.Min.X,BH=Button.Max.Y-Button.Min.Y;
    if(v.Selected==CarCount+CourseCount){P.RoundRect(Button.Min.X-3,Button.Min.Y-3,BW+6,BH+6,14,Theme::Paper);P.Raise();}
    P.RoundRect(Button.Min.X,Button.Min.Y,BW,BH,12,v.bCourseReady?Theme::Papaya:Theme::Fade(Theme::Ink,.9f));P.Raise();
    FittedText(P,v.bCourseReady?TEXT("CONFIGURE RACE   >"):TEXT("CIRCUIT NOT READY"),Button.Min.X+BW*.5f,Button.Min.Y+12,32,BW-20,v.bCourseReady?Theme::Ink:Theme::Muted,EFace::BoldItalic,EAlign::Center);
    SetupHints(P,v);
}
void GaragePreparation(FPainter& P,const FView& v){
    if(!v.bPreviewLoading)return;
    const float x=Margin,y=450,w=390;
    P.Rect(x,y,w,62,Theme::Fade(Theme::Ink,.9f));P.Raise();
    P.Arc({x+32,y+30},14,3,0,300,Theme::Fade(Theme::Paper,.32f));
    const float a=FMath::Fmod(v.ScreenAge*300,360.f);
    P.Arc({x+32,y+30},14,3,a,a+102,Theme::Papaya);
    P.Text(TEXT("PREPARING CAR"),x+57,y+17,25,Theme::Paper,EFace::SemiBold,EAlign::Left,40);
}
void LoadScreen(FPainter& P,const FView& v){
    const float w=FMath::Min(580.f,P.W-2*Margin),x=(P.W-w)*.5f,y=P.H*.73f,Progress=FMath::Clamp(v.LoadingProgress,0.f,1.f);
    P.Raise();P.Rect(0,0,P.W,P.H,Theme::Ink);P.Raise();
    Brand(P,P.W*.5f-190,y-260,76);
    P.Text(v.LoadingLabel.IsEmpty()?TEXT("PREPARING RACE"):v.LoadingLabel,P.W*.5f,y-92,35,Theme::Paper,EFace::SemiBold,EAlign::Center,40);
    P.Rect(x,y,w,6,Theme::Fade(Theme::Paper,.22f));P.Raise();
    P.Rect(x,y,w*Progress,6,Theme::Papaya);
    P.Text(FString::Printf(TEXT("%d%%"),FMath::RoundToInt(Progress*100)),P.W*.5f,y+28,25,Theme::Paper,EFace::Medium,EAlign::Center,50);
}
void PauseControls(FPainter& P,const FView& v){
    const bool bFun=v.Car?v.Car->IsFun():v.Settings->Mode==0;
    const bool bItems=bFun&&(v.Car?v.Car->Field.Sim.bItems:v.Settings->Items!=0);
    struct FControl {const TCHAR* Action;const TCHAR* Keyboard;const TCHAR* Pad;bool bActive=true;};
    TArray<FControl> Controls={
        {TEXT("Accelerate"),TEXT("W / UP"),TEXT("RT")},
        {TEXT("Brake / reverse"),TEXT("S / DOWN"),TEXT("LT")},
        {TEXT("Steering"),TEXT("A / D / LEFT / RIGHT"),TEXT("LEFT STICK")},
        {bFun?TEXT("Drift"):TEXT("Handbrake"),TEXT("SPACE"),TEXT("A")},
        {TEXT("Cycle camera"),TEXT("C"),TEXT("Y")},
        {TEXT("Self driving / assist"),TEXT("B"),TEXT("D-PAD LEFT")},
        {TEXT("Cockpit mirrors"),TEXT("M"),TEXT("D-PAD RIGHT")},
        {TEXT("Recover car"),TEXT("R"),TEXT("VIEW")},
    };
    if(bFun){
        Controls.Add({bItems?TEXT("Use item"):TEXT("Use item (disabled)"),TEXT("F"),TEXT("B"),bItems});
        Controls.Add({bItems?TEXT("Car power"):TEXT("Car power (disabled)"),TEXT("E"),TEXT("X"),bItems});
    }else{
        Controls.Add({TEXT("Straight-line wings*"),TEXT("F"),TEXT("RB"),v.Car&&v.Car->Sim.Car.bActiveAero});
    }
    Controls.Add({TEXT("Compact / detail telemetry"),TEXT("T / Y"),TEXT("D-PAD UP / DOWN"),!bFun});
    Controls.Add({TEXT("Sound on/off"),TEXT("OPTIONS"),TEXT("LB")});
    Controls.Add({TEXT("Pause"),TEXT("ESC / P"),TEXT("MENU")});

    const bool bNarrow=P.W<1280;
    const float x=bNarrow?Margin:Margin+RowWidth+48,right=P.W-Margin,width=right-x;
    const float top=bNarrow?286:145,pad=bNarrow?16:28,rowH=bNarrow?26:50;
    const float titleH=bNarrow?40:68,headerH=bNarrow?32:45,footerH=bNarrow?30:68;
    const float bottom=top+titleH+headerH+rowH*Controls.Num()+footerH;
    P.Raise();P.Rect(x,top,width,bottom-top,Theme::Fade(Theme::Ink,.92f));P.Raise();
    P.Rect(x,top,4,bottom-top,Theme::Papaya);
    P.Text(TEXT("DRIVING CONTROLS"),x+pad,top+(bNarrow?6:15),bNarrow?28:36,Theme::Paper,EFace::BoldItalic,EAlign::Left,35);
    const float actionX=x+pad,keyX=x+width*.58f,gamepadX=x+width*.835f;
    const float actionW=width*.42f-pad-8,keyW=width*.27f-12,padW=width*.325f-12;
    auto Fitted=[&](const FString& Text,float Pos,float Y,float Size,float Available,const FLinearColor& Color,EFace Face,EAlign Align){
        const float Fit=FMath::Min(Size,Size*Available/FMath::Max(1.f,P.Measure(Text,Size,Face)));
        P.Text(Text,Pos,Y,Fit,Color,Face,Align);
    };
    const float headerY=top+titleH;
    Fitted(TEXT("ACTION"),actionX,headerY,bNarrow?18:22,actionW,Theme::Muted,EFace::SemiBold,EAlign::Left);
    Fitted(TEXT("KEYBOARD"),keyX,headerY,bNarrow?18:22,keyW,Theme::Papaya,EFace::SemiBold,EAlign::Center);
    Fitted(TEXT("GAMEPAD"),gamepadX,headerY,bNarrow?18:22,padW,Theme::Papaya,EFace::SemiBold,EAlign::Center);
    float y=headerY+headerH;
    for(const FControl& c:Controls){
        const auto Ink=c.bActive?Theme::Paper:Theme::Muted;
        const float size=bNarrow?21:27;
        P.Rect(x+pad,y,width-2*pad,1,Theme::Fade(Theme::Paper,.16f));P.Raise();
        Fitted(c.Action,actionX,y+(bNarrow?3:8),size,actionW,Ink,EFace::Medium,EAlign::Left);
        Fitted(c.Keyboard,keyX,y+(bNarrow?3:8),size,keyW,Ink,EFace::SemiBold,EAlign::Center);
        Fitted(c.Pad,gamepadX,y+(bNarrow?3:8),size,padW,Ink,EFace::SemiBold,EAlign::Center);
        y+=rowH;
    }
    const FString Note=bFun?TEXT("Telemetry is available in Simcade driving."):TEXT("* On cars equipped with straight-line aero.");
    Fitted(Note,actionX,y+2,bNarrow?16:21,width-2*pad,Theme::Muted,EFace::Medium,EAlign::Left);
    if(!bNarrow)Fitted(TEXT("Mirrors are visible in cockpit view."),actionX,y+27,20,width-2*pad,Theme::Muted,EFace::Medium,EAlign::Left);
}
bool IsGraphicsPage(const FView& v){return v.Screen==EOctaneScreen::PauseGraphics||(v.Screen==EOctaneScreen::Options&&v.Page==EOptionPage::Graphics);}
struct FGraphicsLayout {
    float X,W,Column,Gap=24,Top=205,RowH,Bottom;
    int32 LeftCount,Count;
    FGraphicsLayout(const FView& v,float Width):Count(v.Items.Num()){
        W=FMath::Min(1600.f,Width-128);X=(Width-W)*.5f;Column=(W-Gap)*.5f;
        LeftCount=(Count+1)/2;RowH=FMath::Min(62.f,620.f/FMath::Max(1,LeftCount));Bottom=Top+LeftCount*RowH;
    }
    float ColumnX(bool bRight)const{return X+(bRight?Column+Gap:0);}
    FBox2f Item(int32 Index)const{
        if(Index<0||Index>=Count)return FBox2f(ForceInit);
        const bool bRight=Index>=LeftCount;const int32 Row=bRight?Index-LeftCount:Index;
        const float x=ColumnX(bRight)+13,y=Top+Row*RowH;
        return FBox2f(FVector2f(x,y),FVector2f(x+Column-26,y+RowH-4));
    }
};
void GraphicsNote(FPainter& P,const FView& v,const FGraphicsLayout& G){
    const float y=G.Bottom+17,pad=22;
    P.RoundRect(G.X,y,G.W,102,12,Theme::Fade(Theme::Ink,.82f));P.Raise();
    if(!v.Items.IsValidIndex(v.Selected))return;
    const auto& Item=v.Items[v.Selected];
    FittedText(P,Item.Label.ToUpper(),G.X+pad,y+10,23,G.W-2*pad,Theme::Papaya,EFace::SemiBold);
    if(Item.Note.IsEmpty())return;
    const float available=G.W-2*pad,size=27;
    TArray<FString> Words,Lines;Item.Note.ParseIntoArrayWS(Words);
    FString Line;
    for(const FString& Word:Words){
        const FString Next=Line.IsEmpty()?Word:Line+TEXT(" ")+Word;
        if(!Line.IsEmpty()&&P.Measure(Next,size,EFace::Medium)>available){Lines.Add(Line);Line=Word;}else Line=Next;
    }
    if(!Line.IsEmpty())Lines.Add(Line);
    if(Lines.Num()>2){FittedText(P,Item.Note,G.X+pad,y+36,size,available,Theme::Paper,EFace::Medium);return;}
    for(int32 i=0;i<Lines.Num();++i)FittedText(P,Lines[i],G.X+pad,y+36+i*29,size,available,Theme::Paper,EFace::Medium);
}
void GraphicsPage(FPainter& P,const FView& v){
    const bool bPaused=v.Screen==EOctaneScreen::PauseGraphics;
    const FGraphicsLayout G(v,P.W);
    P.Fade(0,0,P.W,194,Theme::Fade(Theme::Ink,.77f),Theme::Fade(Theme::Ink,0),true);
    P.Fade(0,P.H-180,P.W,180,Theme::Fade(Theme::Ink,0),Theme::Fade(Theme::Ink,.69f),true);P.Raise();
    P.Text(bPaused?TEXT("PAUSED   /   LIVE RACE PREVIEW"):TEXT("OPTIONS   /   GRAPHICS"),G.X,53,24,Theme::Papaya,EFace::SemiBold,EAlign::Left,80);
    P.Text(TEXT("GRAPHICS SETTINGS"),G.X,80,59,Theme::Paper,EFace::BoldItalic);
    P.Text(bPaused?TEXT("CHANGES APPLY IMMEDIATELY"):TEXT("PRESET + INDIVIDUAL OVERRIDES"),G.X+G.W,96,24,Theme::Paper,EFace::SemiBold,EAlign::Right,60);
    P.Text(bPaused?TEXT("Race remains paused"):TEXT("Adjust each setting for this display"),G.X+G.W,128,23,Theme::Muted,EFace::Medium,EAlign::Right);
    for(int32 col=0;col<2;++col){
        const float x=G.ColumnX(col==1);
        P.RoundRect(x,159,G.Column,G.Bottom-159+7,13,Theme::Fade(Theme::Ink,.80f));P.Raise();
        P.Text(col?TEXT("EFFECTS & DISPLAY"):TEXT("RENDERING & WORLD"),x+23,172,24,Theme::Paper,EFace::SemiBold,EAlign::Left,65);
        P.Text(TEXT("VALUE"),x+G.Column-24,174,20,Theme::Muted,EFace::Medium,EAlign::Right,55);P.Raise();
    }
    for(int32 i=0;i<v.Items.Num();++i){
        const auto& Item=v.Items[i];const auto Box=G.Item(i);const bool bOn=i==v.Selected,bAction=Item.Value.IsEmpty();
        const float x=Box.Min.X,y=Box.Min.Y,w=Box.Max.X-x,h=Box.Max.Y-y,ty=y+(h-34*1.16f)*.5f;
        if(bOn){P.RoundRect(x,y,w,h,7,Theme::Papaya);P.Raise();}
        else if(bAction){P.RoundRect(x,y,w,h,7,Theme::Fade(Theme::Paper,.13f));P.Raise();}
        else {P.Rect(x+7,y+h-1,w-14,1,Theme::Fade(Theme::Paper,.13f));P.Raise();}
        const auto Ink=bOn?Theme::Ink:Item.bFixed?Theme::Fade(Theme::Muted,.75f):Theme::Paper;
        FittedText(P,Item.Label,x+16,ty,bAction?30:33,bAction?w-32:w*.53f-16,Ink,bOn||bAction?EFace::BoldItalic:EFace::Medium);
        if(!bAction){
            const float vy=y+(h-30*1.16f)*.5f,right=x+w-18;
            if(bOn&&!Item.bFixed){
                const float Left=x+w*.55f;
                P.Text(TEXT("<"),Left,vy,28,Ink,EFace::BoldItalic);
                P.Text(TEXT(">"),right,vy,28,Ink,EFace::BoldItalic,EAlign::Right);
                FittedText(P,Item.Value,(Left+right)*.5f,vy,30,right-Left-40,Ink,EFace::SemiBold,EAlign::Center);
            }else FittedText(P,Item.Value,right,vy,30,w*.42f-16,Ink,EFace::SemiBold,EAlign::Right);
        }
    }
    GraphicsNote(P,v,G);
    if(bPaused)Hints(P,v,{{TEXT("UP / DOWN"),TEXT("D-PAD"),TEXT("Move")},{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Change")},{TEXT("ENTER"),TEXT("A"),TEXT("Change / select")},{TEXT("ESC"),TEXT("B"),TEXT("Back to pause")}});
    else Hints(P,v,{{TEXT("UP / DOWN"),TEXT("D-PAD"),TEXT("Move")},{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Change")},{TEXT("TAB"),TEXT("RB"),TEXT("Driving")},{TEXT("ESC"),TEXT("B"),TEXT("Back")}});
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
    if(IsGraphicsPage(v))return FGraphicsLayout(v,Width).Item(Index);
    if(v.Screen==EOctaneScreen::Setup){
        const int32 Cars=OctaneCatalog::Cars().Num(),Tracks=OctaneCatalog::Courses().Num();
        if(!v.Settings||Index<0||Index>Cars+Tracks)return FBox2f(ForceInit);
        const FSetupDock Dock(Width);if(Index==Cars+Tracks)return Dock.Button();
        const bool bCar=Index<Cars;const int32 i=bCar?Index:Index-Cars,Count=bCar?Cars:Tracks,Chosen=bCar?v.Settings->Car:SetupCourse(v);
        for(int32 Slot=0;Slot<3;++Slot)if(i==SetupNeighbor(Chosen,Slot,Count))return Dock.Choice(bCar,Slot);
        return FBox2f(ForceInit);
    }
    if(IsStrip(v.Screen)){const float w=(Width-2*Margin)/FMath::Max(1,v.Items.Num());return FBox2f(FVector2f(Margin+Index*w,StripTop),FVector2f(Margin+(Index+1)*w,StripTop+StripHeight));}
    const float Height=RowHeight(v.Screen),Top=v.Screen==EOctaneScreen::Event||v.Screen==EOctaneScreen::Options||v.Screen==EOctaneScreen::PauseGraphics?286:1080-122-v.Items.Num()*Height;
    return FBox2f(FVector2f(Margin,Top+Index*Height),FVector2f(Margin+RowWidth-40,Top+(Index+1)*Height));
}
void DrawMenus(FPainter& P,const FView& v,const FTrackPreviewCache& Previews){
    if(v.bLoading){LoadScreen(P,v);return;}
    if(v.Screen!=EOctaneScreen::Race&&v.Screen!=EOctaneScreen::Title&&v.Screen!=EOctaneScreen::Film&&v.Screen!=EOctaneScreen::Setup&&!IsGraphicsPage(v))Backdrop(P,v);
    const FHint Move{TEXT("UP / DOWN"),TEXT("D-PAD"),TEXT("Move")},Change{TEXT("LEFT / RIGHT"),TEXT("D-PAD"),TEXT("Change")},Select{TEXT("ENTER"),TEXT("A"),TEXT("Select")},Back{TEXT("ESC"),TEXT("B"),TEXT("Back")};
    switch(v.Screen){
    case EOctaneScreen::Film:FilmPage(P,v);break;
    case EOctaneScreen::Title:TitlePage(P,v);break;
    case EOctaneScreen::Menu:
        Brand(P,Margin-3,96,112);Rows(P,v);Hints(P,v,{Move,Select});
        if(v.PersonalBest>0){P.Text(TEXT("PERSONAL BEST HERE"),P.W-Margin,P.H-168,22,Theme::Muted,EFace::Medium,EAlign::Right,60);P.Digits(FormatTime(v.PersonalBest),P.W-Margin,P.H-142,62,Theme::Paper,EFace::BoldItalic,EAlign::Right);}
        break;
    case EOctaneScreen::Setup:SetupPage(P,v,Previews);break;
    case EOctaneScreen::Car:CarPage(P,v);GaragePreparation(P,v);break;
    case EOctaneScreen::Track:TrackPage(P,v,Previews);break;
    case EOctaneScreen::Event:
        Heading(P,(v.bSetupFlow?TEXT("02 / 02   CONFIGURE   /   "):TEXT(""))+Upper(OctaneCatalog::Courses()[v.Settings->Course].Name),TEXT("RACE"),v,Upper(OctaneCatalog::Cars()[v.Settings->Car].Name));
        Rows(P,v);Note(P,v);
        if(P.W>1100)PreviewImage(P,Previews,v.Settings->Course,Margin+RowWidth+26,288,P.W-2*Margin-RowWidth-26,532);
        Hints(P,v,{Move,Change,{TEXT("ENTER"),TEXT("A"),TEXT("Start")},Back});break;
    case EOctaneScreen::Options:
        if(v.Page==EOptionPage::Graphics)GraphicsPage(P,v);
        else{Heading(P,TEXT("DRIVING AND SOUND"),TEXT("OPTIONS"),v);Rows(P,v);Note(P,v);Hints(P,v,{Move,Change,{TEXT("TAB"),TEXT("RB"),TEXT("Graphics")},Back});}break;
    case EOctaneScreen::PauseGraphics:GraphicsPage(P,v);break;
    case EOctaneScreen::Paused:Heading(P,Upper(OctaneCatalog::Courses()[v.Settings->Course].Name),TEXT("PAUSED"),v);Rows(P,v);PauseControls(P,v);Hints(P,v,{Move,Select,{TEXT("ESC"),TEXT("B"),TEXT("Resume")}});break;
    case EOctaneScreen::Results:ResultPage(P,v);Rows(P,v);Hints(P,v,{Move,Select});break;
    default:break;
    }
    if(v.Cover>0){P.Raise();P.Rect(0,0,P.W,P.H,Theme::Fade(FLinearColor::Black,v.Cover));}
}
}
