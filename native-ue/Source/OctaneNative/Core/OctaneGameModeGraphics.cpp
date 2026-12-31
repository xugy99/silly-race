#include "OctaneGameMode.h"
#include "Engine/Engine.h"
#include "Engine/AssetManager.h"
#include "Engine/StreamableManager.h"
#include "Engine/World.h"
#include "Misc/PackageName.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Vehicle/OctaneCar.h"
#include "Audio/OctaneAudio.h"
#include "Render/OctaneEffects.h"
#include "Render/OctaneFilm.h"
#include "Race/OctaneItems.h"
#include "Render/OctaneMirrors.h"
#include "Engine/TextureRenderTarget2D.h"
#include "QA/OctaneQA.h"
#include "Vehicle/OctaneRival.h"
#include "OctaneSession.h"
#include "World/OctaneVegetation.h"
#include "World/OctaneWeather.h"
#include "UI/SOctaneOverlay.h"

#include "OctaneGameModeDetail.h"

using namespace OctaneGameModeDetail;

/** Moves between a window and the whole screen. Checks run without a screen, so they skip it. */
void AOctaneGameMode::ApplyScreen(){
    auto* User=GEngine->GetGameUserSettings();const auto Window=GEngine->GameViewport?GEngine->GameViewport->GetWindow():nullptr;if(IsOffscreen()||!User||!Window)return;
    const bool bFull=Session->Settings.Screen!=0,bIsFull=Window->GetWindowMode()!=EWindowMode::Windowed;
    // When the option did not change, the player may have used a key such as F11: the option then follows the window.
    if(Session->Settings.Screen==ScreenAsked){Session->Settings.Screen=ScreenAsked=bIsFull;return;}
    ScreenAsked=Session->Settings.Screen;if(bIsFull==bFull)return;
    User->SetFullscreenMode(bFull?EWindowMode::WindowedFullscreen:EWindowMode::Windowed);User->SetScreenResolution(bFull?User->GetDesktopResolution():FIntPoint(1600,900));User->ApplyResolutionSettings(false);User->SaveSettings();
}
/** Each level draws a set number of lines and the engine scales them up, so a big screen costs little more than a window. */
void AOctaneGameMode::FitResolution(bool bForce){
    static constexpr float Lines[]={600,680,900};FVector2D Size(0);if(GEngine->GameViewport)GEngine->GameViewport->GetViewportSize(Size);
    const auto& s=Session->Settings;static constexpr float Percent[]={0,60,75,90,100,125};
    if(Size.Y<1||(!bForce&&ScreenLines==int32(Size.Y)&&LastRenderScale==s.RenderScale))return;
    ScreenLines=int32(Size.Y);LastRenderScale=s.RenderScale;
    const float Scale=s.RenderScale?Percent[s.RenderScale]:FMath::Clamp(100*Lines[s.Quality]/ScreenLines,33.f,100.f);
    SetVariable(TEXT("r.ScreenPercentage"),Scale);
}
void AOctaneGameMode::ApplyGraphicsSettings(){
    ApplyScreen();const auto& s=Session->Settings;const int32 Preset=s.Quality+2;
    const auto Level=[Preset](int32 Choice){return Choice?FMath::Clamp(Choice-1,0,4):Preset;};
    const TArray<int32> Levels{Level(s.Geometry),Level(s.ViewDistance),Level(s.Textures),Level(s.Shadows),Level(s.GlobalIllumination),Level(s.Reflections),Level(s.AntiAliasing),Level(s.Foliage),Level(s.Effects),Level(s.PostProcessing),Level(s.Shading)};
    const bool bQuality=LastQuality!=s.Quality||LastGraphicsLevels!=Levels;
    const bool bDisplay=LastVSync!=s.VSync||LastFrameLimit!=s.FrameLimit;
    const bool bReapply=bQuality||bDisplay;
    if(bReapply){
        if(auto* User=GEngine->GetGameUserSettings()){
            if(bQuality){
                User->SetOverallScalabilityLevel(Preset);
                User->SetViewDistanceQuality(Levels[1]);User->SetTextureQuality(Levels[2]);User->SetShadowQuality(Levels[3]);
                User->SetGlobalIlluminationQuality(Levels[4]);User->SetReflectionQuality(Levels[5]);User->SetAntiAliasingQuality(Levels[6]);
                User->SetFoliageQuality(Levels[7]);User->SetVisualEffectQuality(Levels[8]);User->SetPostProcessingQuality(Levels[9]);User->SetShadingQuality(Levels[10]);
            }
            static constexpr float Limits[]={0,60,90,100,120};
            User->SetVSyncEnabled(!IsOffscreen()&&s.VSync!=0);
            User->SetFrameRateLimit(IsOffscreen()?GEngine->GetMaxFPS():Limits[s.FrameLimit]);User->ApplyNonResolutionSettings();
        }
        static constexpr float Pool[]={768,1024,2048,3072,4096},Pages[]={512,768,1024,2048,4096};
        static constexpr float Edge[]={5.5f,3.8f,2.6f,2.4f,1},ShadowBias[]={2.5f,1.8f,1,.5f,-.5f},ShadowRays[]={1,1,2,4,8},ProbeStep[]={64,48,32,32,16};
        SetVariable(TEXT("r.Nanite.MaxPixelsPerEdge"),Edge[Levels[0]]);
        SetVariable(TEXT("r.Streaming.PoolSize"),Pool[Levels[2]]);
        SetVariable(TEXT("r.Shadow.Virtual.ResolutionLodBiasDirectional"),ShadowBias[Levels[3]]);
        SetVariable(TEXT("r.Shadow.Virtual.SMRT.RayCountDirectional"),ShadowRays[Levels[3]]);
        SetVariable(TEXT("r.Shadow.Virtual.MaxPhysicalPages"),Pages[Levels[3]]);
        SetVariable(TEXT("r.Lumen.ScreenProbeGather.DownsampleFactor"),ProbeStep[Levels[4]]);
        OctaneVegetation::ApplyQuality(*GetWorld(),Levels[7]);
        LastQuality=s.Quality;LastGraphicsLevels=Levels;LastVSync=s.VSync;LastFrameLimit=s.FrameLimit;
    }
    FitResolution(bReapply);
    static constexpr float Sharp[]={0,.35f,.8f};
    if(bReapply||LastSharpness!=s.Sharpness){LastSharpness=s.Sharpness;SetVariable(TEXT("r.Tonemapper.Sharpen"),Sharp[s.Sharpness]);}
    if(bReapply||LastBlur!=s.MotionBlur){LastBlur=s.MotionBlur;SetVariable(TEXT("r.MotionBlurQuality"),s.MotionBlur?4:0);}
}
void AOctaneGameMode::ApplySettings(){
    ApplyGraphicsSettings();const auto& s=Session->Settings;
    Car->Sim.Mode=Simcade::AssistMode(FMath::Max(0,s.Mode-1));Car->SetFun(s.Mode==0);Car->bAutopilot=s.DriveAssist!=0;Car->bMph=s.UsesMph();Car->SetCameraSettings(s.MotionSmooth/100.,s.CameraShake/100.);if(Mirrors)Mirrors->Enable(s.Mirrors!=0);if(Weather){bWeatherPending=!Weather->Prepare(s);if(!bWeatherPending)Weather->Apply(s);}
}
