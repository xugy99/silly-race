#pragma once
// Every option of the game. One table drives the menus, the saved file and the command line.
#include "CoreMinimal.h"
#include "OctaneTypes.h"

/** Values are positions in the option's list, so a setting is always a legal choice. */
struct FOctaneSettings {
    // Event
    int32 Mode=1,Laps=2,Grid=7,Difficulty=1,Items=1,Time=0,Weather=0,Setup=0,DriveAssist=0;
    // Options
    int32 Quality=0,Screen=1,View=0,MotionBlur=1,Sharpness=1,Mirrors=1,MotionSmooth=55,CameraShake=65,Telemetry=0,Units=0,Volume=8,Demo=1;
    // Garage and circuit; positions in the catalog
    int32 Car=0,Course=0;
    /** Chosen paint of each car, by catalog position. */
    TArray<int32> Paints;
    TArray<FIntPoint> CameraPreferences;
    void SelectCar(int32 Index);
    /** Options given on the command line, for this launch only. */
    TMap<FString,int32> FromLine;

    EDrivingMode DrivingMode() const {return EDrivingMode(Mode);}
    ETelemetryView TelemetryView() const {return ETelemetryView(Telemetry);}
    bool UsesMph() const {return Units==1;}
    int32 LapCount() const;
    /** Total cars in the race, including the player. */
    int32 GridSize() const {return Grid+1;}
    int32 Paint() const {return Paints.IsValidIndex(Car)?Paints[Car]:0;}
    void Load();
    void Save() const;
};
enum class EOptionPage : uint8 {Event,Graphics,Driving};
struct FOctaneOption {
    const TCHAR* Key;const TCHAR* Label;const TCHAR* Note;EOptionPage Page;int32 FOctaneSettings::*Field;TArray<const TCHAR*> Values;
};
const TArray<FOctaneOption>& OctaneOptions();
