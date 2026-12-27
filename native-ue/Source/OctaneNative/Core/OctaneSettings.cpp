#include "OctaneSettings.h"
#include "Containers/Ticker.h"
#include "Misc/CommandLine.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Parse.h"
#include "Vehicle/OctaneCatalog.h"

const TArray<FOctaneOption>& OctaneOptions(){
    using S=FOctaneSettings;
    static const TArray<FString> PercentText=[](){TArray<FString> Values;for(int32 i=0;i<=100;++i)Values.Add(FString::FromInt(i));return Values;}();
    static const TArray<const TCHAR*> Percents=[](){TArray<const TCHAR*> Values;for(const auto& Value:PercentText)Values.Add(*Value);return Values;}();
    static const TArray<const TCHAR*> Levels={TEXT("Auto"),TEXT("Low"),TEXT("Medium"),TEXT("High"),TEXT("Epic"),TEXT("Cinematic")};
    static const TArray<FOctaneOption> Options={
        {TEXT("mode"),TEXT("Driving"),TEXT("Fun: arcade grip, items and drifting. Sport: strong help. Pro: light help near the limit. Simulation: no help at all."),EOptionPage::Event,&S::Mode,{TEXT("Fun"),TEXT("Sport"),TEXT("Pro"),TEXT("Simulation")}},
        {TEXT("laps"),TEXT("Laps"),TEXT("The number of laps in the race."),EOptionPage::Event,&S::Laps,{TEXT("1"),TEXT("2"),TEXT("3"),TEXT("4"),TEXT("5"),TEXT("8"),TEXT("10")}},
        {TEXT("grid"),TEXT("Cars on the grid"),TEXT("All cars, you included. One car gives you the track to yourself."),EOptionPage::Event,&S::Grid,{TEXT("1"),TEXT("2"),TEXT("3"),TEXT("4"),TEXT("5"),TEXT("6"),TEXT("7"),TEXT("8"),TEXT("9"),TEXT("10"),TEXT("11")}},
        {TEXT("difficulty"),TEXT("Rivals"),TEXT("How fast and how sharp the other drivers are."),EOptionPage::Event,&S::Difficulty,{TEXT("Easy"),TEXT("Normal"),TEXT("Hard"),TEXT("Expert")}},
        {TEXT("items"),TEXT("Items"),TEXT("Item boxes and special powers. They work in Fun driving."),EOptionPage::Event,&S::Items,{TEXT("Off"),TEXT("On")}},
        {TEXT("time"),TEXT("Time of day"),TEXT("Automatic uses the light each circuit was made for."),EOptionPage::Event,&S::Time,{TEXT("Automatic"),TEXT("Day"),TEXT("Dusk"),TEXT("Night")}},
        {TEXT("weather"),TEXT("Weather"),TEXT("Rain lowers grip. On Alpine Pass it falls as snow."),EOptionPage::Event,&S::Weather,{TEXT("Clear"),TEXT("Rain"),TEXT("Snow")}},
        {TEXT("setup"),TEXT("Car setup"),TEXT("Springs and tyres of the rally cars. Automatic picks the best one for the road."),EOptionPage::Event,&S::Setup,{TEXT("Automatic"),TEXT("Tarmac"),TEXT("Gravel"),TEXT("Snow")}},
        {TEXT("assist"),TEXT("Self driving"),TEXT("The car follows the road on its own. B toggles it on track."),EOptionPage::Driving,&S::DriveAssist,{TEXT("Off"),TEXT("On")}},
        {TEXT("view"),TEXT("Driving view"),TEXT("The camera at the start of a race. C changes it on track."),EOptionPage::Driving,&S::View,{TEXT("Cockpit"),TEXT("Chase"),TEXT("Close")}},
        {TEXT("motion-smooth"),TEXT("Motion smoothing"),TEXT("Stabilizes the Simcade driving camera. 0 is direct, 100 is smooth."),EOptionPage::Driving,&S::MotionSmooth,Percents},
        {TEXT("camera-shake"),TEXT("Camera shake"),TEXT("Force and impact movement in Simcade, from 0 to 100."),EOptionPage::Driving,&S::CameraShake,Percents},
        {TEXT("mirrors"),TEXT("Mirrors"),TEXT("Live mirrors in the cockpit view. M toggles them on track."),EOptionPage::Driving,&S::Mirrors,{TEXT("Off"),TEXT("On")}},
        {TEXT("telemetry"),TEXT("Telemetry"),TEXT("Live data from the physics engine. T and Y change it on track."),EOptionPage::Driving,&S::Telemetry,{TEXT("Off"),TEXT("Compact"),TEXT("Detail")}},
        {TEXT("units"),TEXT("Speed"),TEXT("The unit on every speed display."),EOptionPage::Driving,&S::Units,{TEXT("km/h"),TEXT("mph")}},
        {TEXT("volume"),TEXT("Sound"),TEXT("Overall volume. 0 is silent."),EOptionPage::Driving,&S::Volume,{TEXT("0"),TEXT("1"),TEXT("2"),TEXT("3"),TEXT("4"),TEXT("5"),TEXT("6"),TEXT("7"),TEXT("8"),TEXT("9"),TEXT("10")}},
        {TEXT("graphics"),TEXT("Graphics"),TEXT("Higher levels sharpen shadows, reflections and textures. They need more GPU time."),EOptionPage::Graphics,&S::Quality,{TEXT("Balanced"),TEXT("Maximum"),TEXT("Cinematic")}},
        {TEXT("render-scale"),TEXT("Render scale (%)"),TEXT("Auto follows the graphics preset. 100 is native viewport resolution; 125 supersamples for extra clarity at higher GPU cost."),EOptionPage::Graphics,&S::RenderScale,{TEXT("Auto"),TEXT("60"),TEXT("75"),TEXT("90"),TEXT("100"),TEXT("125")}},
        {TEXT("geometry"),TEXT("Geometry detail"),TEXT("Nanite triangle detail, including baked terrain and scenery. Auto inherits the graphics preset."),EOptionPage::Graphics,&S::Geometry,Levels},
        {TEXT("view-distance"),TEXT("View distance"),TEXT("How far detailed scenery remains visible. Higher settings cost more rendering work."),EOptionPage::Graphics,&S::ViewDistance,Levels},
        {TEXT("textures"),TEXT("Textures"),TEXT("Texture mip detail and the texture streaming memory budget."),EOptionPage::Graphics,&S::Textures,Levels},
        {TEXT("shadows"),TEXT("Shadows"),TEXT("Virtual shadow map detail, page budget and soft shadow sampling."),EOptionPage::Graphics,&S::Shadows,Levels},
        {TEXT("gi"),TEXT("Global illumination"),TEXT("Lumen indirect lighting quality and sampling."),EOptionPage::Graphics,&S::GlobalIllumination,Levels},
        {TEXT("reflections"),TEXT("Reflections"),TEXT("Lumen and screen-space reflection detail, including wet roads and vehicle paint."),EOptionPage::Graphics,&S::Reflections,Levels},
        {TEXT("aa"),TEXT("Anti-aliasing"),TEXT("Temporal anti-aliasing and TSR quality. Higher settings reduce shimmer and jagged edges."),EOptionPage::Graphics,&S::AntiAliasing,Levels},
        {TEXT("foliage"),TEXT("Foliage"),TEXT("Vegetation cull distance and Unreal foliage quality. Higher settings keep vegetation visible farther away."),EOptionPage::Graphics,&S::Foliage,Levels},
        {TEXT("effects"),TEXT("Effects"),TEXT("Visual effects and particle quality, including weather and race effects."),EOptionPage::Graphics,&S::Effects,Levels},
        {TEXT("post"),TEXT("Post-processing"),TEXT("Post-processing quality, including bloom and camera effects."),EOptionPage::Graphics,&S::PostProcessing,Levels},
        {TEXT("shading"),TEXT("Shading"),TEXT("Material and shading detail in the native renderer."),EOptionPage::Graphics,&S::Shading,Levels},
        {TEXT("screen"),TEXT("Screen"),TEXT("Full screen, or a window of 1600 by 900."),EOptionPage::Graphics,&S::Screen,{TEXT("Window"),TEXT("Full screen")}},
        {TEXT("blur"),TEXT("Motion blur"),TEXT("Blurs fast movement like a film camera."),EOptionPage::Graphics,&S::MotionBlur,{TEXT("Off"),TEXT("On")}},
        {TEXT("sharp"),TEXT("Sharpness"),TEXT("Extra edge contrast after the image is scaled up."),EOptionPage::Graphics,&S::Sharpness,{TEXT("Soft"),TEXT("Normal"),TEXT("Sharp")}},
        {TEXT("vsync"),TEXT("VSync"),TEXT("Synchronize rendering to the display refresh; may reduce tearing but can limit frame rate."),EOptionPage::Graphics,&S::VSync,{TEXT("Off"),TEXT("On")}},
        {TEXT("fps-limit"),TEXT("FPS limit"),TEXT("Optional frame rate cap. Unlimited leaves performance uncapped."),EOptionPage::Graphics,&S::FrameLimit,{TEXT("Unlimited"),TEXT("60"),TEXT("90"),TEXT("100"),TEXT("120")}},
        {TEXT("demo"),TEXT("Opening film"),TEXT("Plays a short film before the title screen."),EOptionPage::Graphics,&S::Demo,{TEXT("Off"),TEXT("On")}},
    };return Options;
}
namespace {
constexpr const TCHAR* Section=TEXT("OctaneGP");
FString PaintKey(int32 Car){return FString::Printf(TEXT("paint.%s"),OctaneCatalog::Cars()[Car].Key);}
}
namespace {
FTSTicker::FDelegateHandle PendingConfigFlush;
}
void OctaneSettingsPersistence::RequestFlush(){
    check(IsInGameThread());
    if(PendingConfigFlush.IsValid())return;
    PendingConfigFlush=FTSTicker::GetCoreTicker().AddTicker(TEXT("OctaneConfigFlush"),.75f,[](float){
        PendingConfigFlush.Reset();
        if(GConfig)GConfig->Flush(false,GGameUserSettingsIni);
        return false;
    });
}
void OctaneSettingsPersistence::FlushPending(){
    check(IsInGameThread());
    if(!PendingConfigFlush.IsValid())return;
    FTSTicker::RemoveTicker(PendingConfigFlush);PendingConfigFlush.Reset();
    if(GConfig)GConfig->Flush(false,GGameUserSettingsIni);
}
int32 FOctaneSettings::LapCount() const {return FCString::Atoi(OctaneOptions()[1].Values[Laps]);}
void FOctaneSettings::Load(){
    for(const FOctaneOption& o:OctaneOptions()){
        FString Text;const bool bLine=FParse::Value(FCommandLine::Get(),*FString::Printf(TEXT("-%s="),o.Key),Text);
        if(!bLine&&!GConfig->GetString(Section,o.Key,Text,GGameUserSettingsIni))continue;
        const int32 Found=o.Values.IndexOfByPredicate([&](const TCHAR* v){return Text.Equals(v,ESearchCase::IgnoreCase);});
        if(Found!=INDEX_NONE){this->*o.Field=Found;if(bLine)FromLine.Add(o.Key,Found);}else UE_LOG(LogTemp,Warning,TEXT("Unknown value %s for option %s"),*Text,o.Key);
    }
    FString Text;
    if(FParse::Value(FCommandLine::Get(),TEXT("-car="),Text)||GConfig->GetString(Section,TEXT("car"),Text,GGameUserSettingsIni))Car=FMath::Max(0,OctaneCatalog::FindCar(Text));
    if(FParse::Value(FCommandLine::Get(),TEXT("-car="),Text))FromLine.Add(TEXT("car"),Car);
    if(FParse::Value(FCommandLine::Get(),TEXT("-track="),Text)||GConfig->GetString(Section,TEXT("track"),Text,GGameUserSettingsIni))Course=FMath::Max(0,OctaneCatalog::FindCourse(Text));
    if(FParse::Value(FCommandLine::Get(),TEXT("-track="),Text))FromLine.Add(TEXT("track"),Course);
    const auto PaintOf=[](const FString& Name){return FMath::Max(0,OctaneCatalog::Paints().IndexOfByPredicate([&](const FPaint& p){return Name.Equals(p.Name,ESearchCase::IgnoreCase);}));};
    Paints.Init(0,OctaneCatalog::Cars().Num());for(int32 i=0;i<Paints.Num();++i)if(GConfig->GetString(Section,*PaintKey(i),Text,GGameUserSettingsIni))Paints[i]=PaintOf(Text);
    if(FParse::Value(FCommandLine::Get(),TEXT("-paint="),Text)){Paints[Car]=PaintOf(Text);FromLine.Add(PaintKey(Car),Paints[Car]);}
    CameraPreferences.Init(FIntPoint(55,65),OctaneCatalog::Cars().Num());
    for(int32 i=0;i<CameraPreferences.Num();++i){
        const FString Key=OctaneCatalog::Cars()[i].Key;
        int32 Value;if(GConfig->GetInt(Section,*(TEXT("motion-smooth.")+Key),Value,GGameUserSettingsIni)&&Value>=0&&Value<=100)CameraPreferences[i].X=Value;
        if(GConfig->GetInt(Section,*(TEXT("camera-shake.")+Key),Value,GGameUserSettingsIni)&&Value>=0&&Value<=100)CameraPreferences[i].Y=Value;
    }
    if(!FromLine.Contains(TEXT("motion-smooth")))MotionSmooth=CameraPreferences[Car].X;
    if(!FromLine.Contains(TEXT("camera-shake")))CameraShake=CameraPreferences[Car].Y;
}
void FOctaneSettings::SelectCar(int32 Index){
    if(!CameraPreferences.IsValidIndex(Index))return;
    if(CameraPreferences.IsValidIndex(Car)){
        const int32* GivenSmooth=FromLine.Find(TEXT("motion-smooth"));const int32* GivenShake=FromLine.Find(TEXT("camera-shake"));
        if(!GivenSmooth||*GivenSmooth!=MotionSmooth)CameraPreferences[Car].X=MotionSmooth;
        if(!GivenShake||*GivenShake!=CameraShake)CameraPreferences[Car].Y=CameraShake;
    }
    FromLine.Remove(TEXT("motion-smooth"));FromLine.Remove(TEXT("camera-shake"));
    Car=Index;MotionSmooth=CameraPreferences[Car].X;CameraShake=CameraPreferences[Car].Y;
}
void FOctaneSettings::Save() const {
    FString CheckMode;if(FParse::Param(FCommandLine::Get(),TEXT("RenderOffScreen"))&&FParse::Value(FCommandLine::Get(),TEXT("OctaneCheck="),CheckMode))return;
    // A value given for one launch only is not kept, unless the player changed it since.
    bool bChanged=false;
    const auto Keep=[this,&bChanged](const FString& Key,int32 Value,const TCHAR* Text){
        if(const int32* Given=FromLine.Find(Key);Given&&*Given==Value)return;
        FString Existing;if(!GConfig->GetString(Section,*Key,Existing,GGameUserSettingsIni)||!Existing.Equals(Text,ESearchCase::CaseSensitive)){
            GConfig->SetString(Section,*Key,Text,GGameUserSettingsIni);bChanged=true;
        }
    };
    const auto KeepInt=[&bChanged](const FString& Key,int32 Value){
        int32 Existing;if(!GConfig->GetInt(Section,*Key,Existing,GGameUserSettingsIni)||Existing!=Value){
            GConfig->SetInt(Section,*Key,Value,GGameUserSettingsIni);bChanged=true;
        }
    };
    for(const FOctaneOption& o:OctaneOptions())if(o.Field!=&FOctaneSettings::MotionSmooth&&o.Field!=&FOctaneSettings::CameraShake)Keep(o.Key,this->*o.Field,o.Values[this->*o.Field]);
    for(int32 i=0;i<CameraPreferences.Num();++i){
        const FString Key=OctaneCatalog::Cars()[i].Key;
        const FIntPoint Value=i==Car?FIntPoint(MotionSmooth,CameraShake):CameraPreferences[i];
        if(i!=Car||!FromLine.Contains(TEXT("motion-smooth"))||MotionSmooth!=FromLine[TEXT("motion-smooth")])KeepInt(TEXT("motion-smooth.")+Key,Value.X);
        if(i!=Car||!FromLine.Contains(TEXT("camera-shake"))||CameraShake!=FromLine[TEXT("camera-shake")])KeepInt(TEXT("camera-shake.")+Key,Value.Y);
    }
    Keep(TEXT("car"),Car,OctaneCatalog::Cars()[Car].Key);Keep(TEXT("track"),Course,OctaneCatalog::Courses()[Course].Key);
    for(int32 i=0;i<Paints.Num();++i)Keep(PaintKey(i),Paints[i],OctaneCatalog::Paints()[Paints[i]].Name);
    if(bChanged)OctaneSettingsPersistence::RequestFlush();
}
