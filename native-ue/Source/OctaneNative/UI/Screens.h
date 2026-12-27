#pragma once
// Everything the screens read, and the menu entries they expose. Drawing never changes game state.
#include "Vehicle/OctaneCatalog.h"
#include "Core/OctaneSettings.h"
#include "Painter.h"
class AOctaneCar;
class UTexture;

namespace OctaneUI {
class FTrackPreviewCache;
struct FMenuItem {FString Label,Value,Note;bool bFixed=false;};
struct FResultRow {FString Driver,Car;double Time=0,Best=0;bool bPlayer=false;};
struct FView {
    const AOctaneCar* Car=nullptr;const FOctaneSettings* Settings=nullptr;
    /** The circuit shown on the circuit page. It can differ from the one being driven. */
    const Simcade::Circuit* Course=nullptr;
    EOctaneScreen Screen=EOctaneScreen::Title;TArray<FMenuItem> Items;int32 Selected=0;
    EOptionPage Page=EOptionPage::Driving;TArray<FResultRow> Results;
    float ScreenAge=0,SelectionAge=0,Cover=0;   // seconds since the last change; black cover 0..1
    int32 Lights=0,Position=1,Racers=1;float SinceGo=1e9f;bool bGamepad=false,bFromPause=false,bCourseReady=true;
    double PersonalBest=0;
    bool bLoading=false;float LoadingProgress=0;FString LoadingLabel;bool bPreviewLoading=false,bSetupFlow=false;float CarReveal=0;int32 CourseSelection=INDEX_NONE;
    /** Short message over the road, for example why a power did not work. */
    FString Notice;float NoticeAge=1e9f,NoticeDuration=1.6f;
    /** Picture to the rear for the strip at the top of the cockpit view. Null when the car has its own mirror. */
    UTexture* Rear=nullptr;
};
/** Clickable entries in 1080-unit space, for the mouse. */
FBox2f ItemBounds(const FView& View,int32 Index,float Width);
/** Colour chips on the car page, for the mouse. */
FBox2f PaintBounds(int32 Index);
/** The car and circuit pages choose sideways from a strip; the others are lists. */
inline bool IsStrip(EOctaneScreen s){return s==EOctaneScreen::Car||s==EOctaneScreen::Track;}
FString FormatTime(double Seconds);
void DrawMenus(FPainter& P,const FView& View,const FTrackPreviewCache& Previews);
void DrawHud(FPainter& P,const FView& View);
void DrawTelemetry(FPainter& P,const FView& View);
void DrawTrackMap(FPainter& P,const Simcade::Circuit& Course,FVector2f Center,FVector2f Size,float Thickness,const FLinearColor& Color,float Progress=1);
FVector2f TrackMapPoint(const Simcade::Circuit& Course,FVector2f Center,FVector2f Size,double X,double Y);
}
