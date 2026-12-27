#pragma once
#include "Screens.h"
#include "TrackPreviews.h"
#include "Widgets/SLeafWidget.h"

/** Full-screen canvas for every menu, the driving display and telemetry. */
class SOctaneOverlay : public SLeafWidget {
public:
    SLATE_BEGIN_ARGS(SOctaneOverlay){}SLATE_END_ARGS()
    void Construct(const FArguments&){SetVisibility(EVisibility::HitTestInvisible);SetCanTick(false);ForceVolatile(true);}
    /** Copied each frame, so drawing never reads game state that is changing. */
    OctaneUI::FView View;
    mutable OctaneUI::FTrackPreviewCache TrackPreviews;
    virtual int32 OnPaint(const FPaintArgs&,const FGeometry& Geometry,const FSlateRect&,FSlateWindowElementList& Out,int32 Layer,const FWidgetStyle&,bool) const override {
        if(!View.Settings||Geometry.GetLocalSize().Y<1)return Layer;
        TrackPreviews.Tick(View.Screen==EOctaneScreen::Setup?View.Settings->Car:INDEX_NONE,
                           View.CourseSelection==INDEX_NONE?View.Settings->Course:View.CourseSelection);
        OctaneUI::FPainter P(Out,Geometry,Layer);if(View.Car&&!View.bLoading){OctaneUI::DrawHud(P,View);OctaneUI::DrawTelemetry(P,View);}OctaneUI::DrawMenus(P,View,TrackPreviews);return P.GetLayer()+1;
    }
    virtual FVector2D ComputeDesiredSize(float) const override {return FVector2D(1920,1080);}
};
