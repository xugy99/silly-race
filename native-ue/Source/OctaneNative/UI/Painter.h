#pragma once
// Small vector-drawing layer over Slate. Every screen is laid out in a 1080-unit-high space.
#include "CoreMinimal.h"
#include "Fonts/SlateFontInfo.h"
#include "Rendering/DrawElements.h"

class UTexture;

namespace OctaneUI {
enum class EFace : uint8 {Light,Medium,SemiBold,BoldItalic};
enum class EAlign : uint8 {Left,Center,Right};

namespace Theme {
inline FLinearColor Srgb(uint32 Hex,float Alpha=1){FLinearColor c=FLinearColor::FromSRGBColor(FColor(Hex>>16&255,Hex>>8&255,Hex&255));c.A=Alpha;return c;}
inline const FLinearColor Ink=Srgb(0x090c10),Paper=Srgb(0xf4f1ea),Muted=Srgb(0xa9b0b8),Papaya=Srgb(0xff8000),Go=Srgb(0x58d7ac),Stop=Srgb(0xff5a4a),Steer=Srgb(0x70b6ff),Amber=Srgb(0xffc04d),Purple=Srgb(0xb98cff);
inline FLinearColor Fade(FLinearColor c,float Alpha){c.A*=Alpha;return c;}
}

class FPainter {
public:
    const float H=1080;float W=1920,Alpha=1;
    FPainter(FSlateWindowElementList& Out,const FGeometry& Geometry,int32 FirstLayer);
    int32 GetLayer() const {return Layer;}
    /** Start a new layer when shapes must cover earlier ones. */
    void Raise(){++Layer;}
    void Rect(float X,float Y,float Width,float Height,const FLinearColor& Color);
    /** Bar with slanted ends; `Lean` is the horizontal shift between top and bottom. */
    void Slant(float X,float Y,float Width,float Height,float Lean,const FLinearColor& Color);
    /** Mirrored picture with round corners. `Crop` is the part of its height that is left out, half at the top and half below. */
    void Picture(UTexture& Texture,float X,float Y,float Width,float Height,FVector2f UVMin=FVector2f::ZeroVector,FVector2f UVMax=FVector2f(1,1),bool bUseAlpha=false);
    void PictureAlpha(UTexture& Texture,float X,float Y,float Width,float Height){Picture(Texture,X,Y,Width,Height,FVector2f::ZeroVector,FVector2f(1,1),true);}
    void Mirror(UTexture& Picture,float X,float Y,float Width,float Height,float Radius,float Crop);
    void RoundRect(float X,float Y,float Width,float Height,float Radius,const FLinearColor& Color);
    void Fade(float X,float Y,float Width,float Height,const FLinearColor& From,const FLinearColor& To,bool bVertical=false);
    /** Shade in a top corner of the screen that fades to the side and downwards. */
    void Corner(bool bRight,float Width,float Height,const FLinearColor& Color);
    void Line(const TArray<FVector2f>& Points,const FLinearColor& Color,float Thickness=2);
    /** Ring segment; degrees run clockwise from twelve o'clock. */
    void Arc(FVector2f Center,float Radius,float Thickness,float From,float To,const FLinearColor& Color);
    void Disc(FVector2f Center,float Radius,const FLinearColor& Color){Arc(Center,Radius*.5f,Radius,0,360,Color);}
    float Text(const FString& Value,float X,float Y,float Size,const FLinearColor& Color,EFace Face=EFace::Medium,EAlign Align=EAlign::Left,float Tracking=0);
    /** Fixed-width digits, so changing times and speeds do not shake. */
    float Digits(const FString& Value,float X,float Y,float Size,const FLinearColor& Color,EFace Face=EFace::SemiBold,EAlign Align=EAlign::Left);
    float Measure(const FString& Value,float Size,EFace Face,float Tracking=0) const;
private:
    FSlateWindowElementList& Out;const FGeometry& Geometry;int32 Layer;float Scale;
    void Fill(const TArray<FVector2f>& Points,const TArray<FLinearColor>& Colors,const TArray<SlateIndex>& Indices);
    void Quad(FVector2f A,FVector2f B,FVector2f C,FVector2f D,const FLinearColor& Color);
};
}
