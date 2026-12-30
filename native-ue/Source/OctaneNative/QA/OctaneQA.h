#pragma once
#include "CoreMinimal.h"
class AOctaneGameMode;

/** Silent off-screen checks: fixed views, car portraits, a page tour, items and powers in action, or a driven lap with a report. Command line: -OctaneCheck=stills|car|tour|drive|items -OctaneOut=<folder>. */
class FOctaneQA {
public:
    static TUniquePtr<FOctaneQA> Create(AOctaneGameMode& Game);
    void Tick(float DeltaSeconds);
private:
    struct FStep {FString Name;TFunction<void()> Set;double Settle=2.5;int32 ExpectedCar=INDEX_NONE,ExpectedCourse=INDEX_NONE;};
    explicit FOctaneQA(AOctaneGameMode& InGame):Game(InGame){}
    AOctaneGameMode& Game;FString Folder,Mode,Pending;TArray<FStep> Steps;int32 Step=INDEX_NONE,Settled=0;double Deadline=0;
    TArray<double> FrameMs,GpuMs;
    /** GPU time with the lamps along the road on and off, in turn within one drive. Only with -LampCost=1. */
    TArray<double> LampMs[2];int32 LampTurn=INDEX_NONE;
    void CompareLamps(double Seconds,double Gpu);
double DriveStart=0,LastFrame=0;int32 DriveShot=0;
    struct FAct {FString Name;double After;TFunction<void()> Stage,Start;};
    TArray<FAct> Acts;int32 Phase=0;double Began=0,Stage=.155;bool bRehearsal=true;
    void PlanItems();void TickItems();void TickFilm();
    void PlanStills();void PlanCar();void PlanTour();void PlanCamera();void PlanControls();void PlanCockpitGrip();void PlanSetup();void PlanPauseGraphics();
    void Next();
    void TickDrive();
    void TickGarage();
    void TickTracks();void TickScenic();void TickRoadGallery();
    void TickTravel();
    double PeakMemory=0,GarageAdvanceAfter=0;bool bGarageReady=false,bPortraitFramed=false;
    bool IsBusy();
    void Finish(bool bOk);
};
