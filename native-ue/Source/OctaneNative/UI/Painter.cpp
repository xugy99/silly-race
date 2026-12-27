#include "Painter.h"
#include "Brushes/SlateColorBrush.h"
#include "Engine/Texture.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "Misc/Paths.h"
#include "Styling/CoreStyle.h"

namespace OctaneUI {
namespace {
constexpr float PointsPerUnit=.75f; // Slate font sizes are points at 96 dpi
FSlateFontInfo FontFor(EFace Face,float Size,float Tracking){
    static const FString Files[]={TEXT("Light"),TEXT("Medium"),TEXT("SemiBold"),TEXT("BoldItalic")};
    static TMap<uint32,FSlateFontInfo> Cache;const uint32 Key=uint32(Face)<<28|uint32(FMath::RoundToInt(Tracking)+512)<<14|uint32(FMath::RoundToInt(Size));
    if(const auto* Found=Cache.Find(Key))return *Found;
    FSlateFontInfo Font(FPaths::ProjectContentDir()/TEXT("UI/Fonts/BarlowCondensed-")+Files[int32(Face)]+TEXT(".ttf"),Size*PointsPerUnit);
    Font.LetterSpacing=FMath::RoundToInt(Tracking);return Cache.Add(Key,Font);
}
}
FPainter::FPainter(FSlateWindowElementList& InOut,const FGeometry& InGeometry,int32 FirstLayer):Out(InOut),Geometry(InGeometry),Layer(FirstLayer){
    Scale=Geometry.GetLocalSize().Y/H;W=Geometry.GetLocalSize().X/Scale;
}
void FPainter::Fill(const TArray<FVector2f>& Points,const TArray<FLinearColor>& Colors,const TArray<SlateIndex>& Indices){
    TArray<FSlateVertex> Vertices;Vertices.Reserve(Points.Num());const FSlateRenderTransform& Transform=Geometry.GetAccumulatedRenderTransform();
    for(int32 i=0;i<Points.Num();++i)Vertices.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(Transform,Points[i]*Scale,FVector2f::ZeroVector,Theme::Fade(Colors[Colors.Num()==1?0:i],Alpha).ToFColorSRGB()));
    static const FSlateColorBrush White(FLinearColor::White);
    FSlateDrawElement::MakeCustomVerts(Out,Layer,FSlateApplication::Get().GetRenderer()->GetResourceHandle(White),Vertices,Indices,nullptr,0,0);
}
void FPainter::Quad(FVector2f A,FVector2f B,FVector2f C,FVector2f D,const FLinearColor& Color){Fill({A,B,C,D},{Color},{0,1,2,0,2,3});}
void FPainter::Rect(float X,float Y,float Width,float Height,const FLinearColor& Color){Quad({X,Y},{X+Width,Y},{X+Width,Y+Height},{X,Y+Height},Color);}
void FPainter::Slant(float X,float Y,float Width,float Height,float Lean,const FLinearColor& Color){Quad({X+Lean,Y},{X+Width+Lean,Y},{X+Width,Y+Height},{X,Y+Height},Color);}
namespace {
/** Outline of a box with round corners, clockwise from the top left. */
TArray<FVector2f> RoundOutline(float X,float Y,float Width,float Height,float Radius){
    constexpr int32 Steps=8;const FVector2f Centers[]={{X+Radius,Y+Radius},{X+Width-Radius,Y+Radius},{X+Width-Radius,Y+Height-Radius},{X+Radius,Y+Height-Radius}};TArray<FVector2f> Points;
    for(int32 c=0;c<4;++c)for(int32 i=0;i<=Steps;++i){const float a=PI*(1+.5f*(c+float(i)/Steps));Points.Add(Centers[c]+FVector2f(FMath::Cos(a),FMath::Sin(a))*Radius);}
    return Points;
}
TArray<SlateIndex> Fan(int32 Count){TArray<SlateIndex> Indices;for(int32 i=1;i+1<Count;++i)Indices.Append({0,SlateIndex(i),SlateIndex(i+1)});return Indices;}
}
void FPainter::RoundRect(float X,float Y,float Width,float Height,float Radius,const FLinearColor& Color){const auto Points=RoundOutline(X,Y,Width,Height,Radius);Fill(Points,{Color},Fan(Points.Num()));}
void FPainter::Picture(UTexture& Texture,float X,float Y,float Width,float Height,FVector2f UVMin,FVector2f UVMax,bool bUseAlpha){
    const FSlateRenderTransform& Transform=Geometry.GetAccumulatedRenderTransform();const FColor Tint=FLinearColor(1,1,1,Alpha).ToFColorSRGB();
    const FVector2f Points[]={{X,Y},{X+Width,Y},{X+Width,Y+Height},{X,Y+Height}};
    const FVector2f Uvs[]={{UVMin.X,UVMin.Y},{UVMax.X,UVMin.Y},{UVMax.X,UVMax.Y},{UVMin.X,UVMax.Y}};
    TArray<FSlateVertex> Vertices;
    for(int32 i=0;i<4;++i)Vertices.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(Transform,Points[i]*Scale,Uvs[i],Tint));
    FSlateBrush Brush;Brush.SetResourceObject(&Texture);
    FSlateDrawElement::MakeCustomVerts(Out,Layer,FSlateApplication::Get().GetRenderer()->GetResourceHandle(Brush),Vertices,{0,1,2,0,2,3},nullptr,0,0,bUseAlpha?ESlateDrawEffect::None:ESlateDrawEffect::IgnoreTextureAlpha);
}
void FPainter::Mirror(UTexture& Picture,float X,float Y,float Width,float Height,float Radius,float Crop){
    const auto Points=RoundOutline(X,Y,Width,Height,Radius);TArray<FSlateVertex> Vertices;const FSlateRenderTransform& Transform=Geometry.GetAccumulatedRenderTransform();const FColor Tint=FLinearColor(1,1,1,Alpha).ToFColorSRGB();
    for(const FVector2f& p:Points)Vertices.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(Transform,p*Scale,FVector2f(1-(p.X-X)/Width,Crop*.5f+(1-Crop)*(p.Y-Y)/Height),Tint));
    FSlateBrush Brush;Brush.SetResourceObject(&Picture);
    FSlateDrawElement::MakeCustomVerts(Out,Layer,FSlateApplication::Get().GetRenderer()->GetResourceHandle(Brush),Vertices,Fan(Points.Num()),nullptr,0,0,ESlateDrawEffect::IgnoreTextureAlpha);
}
void FPainter::Fade(float X,float Y,float Width,float Height,const FLinearColor& From,const FLinearColor& To,bool bVertical){
    // Eased in eight steps, because a straight alpha ramp shows a hard edge.
    constexpr int32 Steps=8;TArray<FVector2f> Points;TArray<FLinearColor> Colors;TArray<SlateIndex> Indices;
    for(int32 i=0;i<=Steps;++i){
        const float t=float(i)/Steps,e=t*t*(3-2*t);const FLinearColor c=FMath::Lerp(From,To,e);
        Points.Add(bVertical?FVector2f(X,Y+Height*t):FVector2f(X+Width*t,Y));Points.Add(bVertical?FVector2f(X+Width,Y+Height*t):FVector2f(X+Width*t,Y+Height));Colors.Add(c);Colors.Add(c);
        if(i<Steps){const SlateIndex b=i*2;Indices.Append({b,SlateIndex(b+1),SlateIndex(b+3),b,SlateIndex(b+3),SlateIndex(b+2)});}
    }
    Fill(Points,Colors,Indices);
}
void FPainter::Corner(bool bRight,float Width,float Height,const FLinearColor& Color){
    // One joined grid: separate strips would show a line wherever two of them meet.
    constexpr int32 Columns=12,Rows=16;TArray<FVector2f> Points;TArray<FLinearColor> Colors;TArray<SlateIndex> Indices;const auto Ease=[](float t){return 1-t*t*(3-2*t);};
    for(int32 r=0;r<=Rows;++r)for(int32 c=0;c<=Columns;++c){
        const float u=float(c)/Columns,v=float(r)/Rows;Points.Add({bRight?W-Width*u:Width*u,Height*v});Colors.Add(Theme::Fade(Color,Ease(u)*Ease(v)));
        if(r<Rows&&c<Columns){const int32 b=r*(Columns+1)+c;Indices.Append({SlateIndex(b),SlateIndex(b+1),SlateIndex(b+Columns+2),SlateIndex(b),SlateIndex(b+Columns+2),SlateIndex(b+Columns+1)});}
    }
    Fill(Points,Colors,Indices);
}
void FPainter::Line(const TArray<FVector2f>& Points,const FLinearColor& Color,float Thickness){
    if(Points.Num()<2)return;TArray<FVector2f> Scaled;Scaled.Reserve(Points.Num());for(const FVector2f& p:Points)Scaled.Add(p*Scale);
    FSlateDrawElement::MakeLines(Out,Layer,Geometry.ToPaintGeometry(),MoveTemp(Scaled),ESlateDrawEffect::None,Theme::Fade(Color,Alpha),true,FMath::Max(1.f,Thickness*Scale));
}
void FPainter::Arc(FVector2f Center,float Radius,float Thickness,float From,float To,const FLinearColor& Color){
    if(To<=From)return;
    // A one-pixel transparent rim on each side keeps curved edges smooth.
    const int32 Steps=FMath::Max(2,FMath::CeilToInt((To-From)/3));const float Rim=.8f/Scale,Inner=FMath::Max(0.f,Radius-Thickness*.5f),Outer=Radius+Thickness*.5f;
    const float Radii[]={FMath::Max(0.f,Inner-Rim),Inner,Outer,Outer+Rim};const FLinearColor Clear=Theme::Fade(Color,0);
    TArray<FVector2f> Points;TArray<FLinearColor> Colors;TArray<SlateIndex> Indices;
    for(int32 i=0;i<=Steps;++i){
        const float a=FMath::DegreesToRadians(FMath::Lerp(From,To,float(i)/Steps));const FVector2f d(FMath::Sin(a),-FMath::Cos(a));
        for(int32 r=0;r<4;++r){Points.Add(Center+d*Radii[r]);Colors.Add(r==1||r==2||Inner<=0&&r==0?Color:Clear);}
        if(i<Steps)for(int32 r=0;r<3;++r){const SlateIndex b=i*4+r;Indices.Append({b,SlateIndex(b+1),SlateIndex(b+5),b,SlateIndex(b+5),SlateIndex(b+4)});}
    }
    Fill(Points,Colors,Indices);
}
float FPainter::Measure(const FString& Value,float Size,EFace Face,float Tracking) const {
    // Measure at the actual display scale. Asking Slate to rasterize at four times the 1080-unit size causes oversized glyph textures and repeated global cache flushes.
    const float FontScale=FMath::Max(.25f,Scale);
    return FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(Value,FontFor(Face,Size,Tracking),FontScale).X/FontScale;
}
float FPainter::Text(const FString& Value,float X,float Y,float Size,const FLinearColor& Color,EFace Face,EAlign Align,float Tracking){
    const float Width=Measure(Value,Size,Face,Tracking);X-=Align==EAlign::Right?Width:Align==EAlign::Center?Width*.5f:0;
    FSlateDrawElement::MakeText(Out,Layer,Geometry.ToPaintGeometry(FVector2f(Width+Size,Size*1.3f),FSlateLayoutTransform(Scale,FVector2f(X,Y)*Scale)),Value,FontFor(Face,Size,Tracking),ESlateDrawEffect::None,Theme::Fade(Color,Alpha));
    return Width;
}
float FPainter::Digits(const FString& Value,float X,float Y,float Size,const FLinearColor& Color,EFace Face,EAlign Align){
    const float Cell=Measure(TEXT("0"),Size,Face);TArray<float> Widths;float Total=0;
    for(const TCHAR c:Value){const float w=FChar::IsDigit(c)?Cell:Measure(FString::Chr(c),Size,Face);Widths.Add(w);Total+=w;}
    X-=Align==EAlign::Right?Total:Align==EAlign::Center?Total*.5f:0;
    for(int32 i=0;i<Value.Len();++i){Text(FString::Chr(Value[i]),X+Widths[i]*.5f,Y,Size,Color,Face,EAlign::Center);X+=Widths[i];}
    return Total;
}
}
