#include "OctaneWeather.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetMaterialLibrary.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialParameterCollection.h"
#include "Vehicle/OctaneCar.h"
#include "Render/OctaneEffects.h"
#include "OctaneFloods.h"
#include "Core/OctaneSettings.h"

namespace {
enum ETime {Baked,Day,Dusk,Night};
/** A sun or moon, what the sky adds, and the camera that goes with it. White is what the camera shows as white, in nits. */
struct FLight {double Pitch;float Lux,Kelvin,Sky;FCameraExposure Camera;double White;};
const FLight Lights[]={{-24,92000,6100,1.35f,{false,.8f},11000},{-24,92000,6100,1.35f,{false,.8f},11000},{-5.5,98000,5200,4.5f,{false,2.3f},3900},{-38,6.5f,9500,3.2f,{true,10.6f},12.7}};
constexpr double DomeScale=60000;// 30 km, behind the furthest hills
const FLinearColor DustOf(const FString& Key){return Key==TEXT("mesa")?FLinearColor(.50f,.215f,.095f):Key==TEXT("forest")?FLinearColor(.27f,.215f,.155f):FLinearColor(.40f,.31f,.22f);}
}

AOctaneWeather::AOctaneWeather(){PrimaryActorTick.bCanEverTick=true;PrimaryActorTick.TickGroup=TG_PostUpdateWork;SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));}
void AOctaneWeather::Setup(AOctaneCar* InCar,AOctaneEffects* InEffects,int32 Course){
    Car=InCar;Effects=InEffects;const FCourseInfo& Info=OctaneCatalog::Courses()[Course];bNightMap=Info.bNight;bSnow=Car->GetTrack().Road==Simcade::RoadKind::Snow;Effects->DustColor=DustOf(Info.Key);
    for(TActorIterator<ADirectionalLight> i(GetWorld());i&&!Sun;++i)Sun=Cast<UDirectionalLightComponent>(i->GetLightComponent());
    for(TActorIterator<ASkyLight> i(GetWorld());i&&!Sky;++i)Sky=i->GetLightComponent();
    for(TActorIterator<AExponentialHeightFog> i(GetWorld());i&&!Fog;++i)Fog=i->GetComponent();
    for(TActorIterator<ASkyAtmosphere> i(GetWorld());i&&!Air;++i)Air=i->GetComponent();
    if(!Sun||!Sky||!Fog)UE_LOG(LogTemp,Warning,TEXT("This map has no complete daylight set-up; time of day changes less"));
    if(Sun)Made={Sun->GetComponentRotation(),Sun->Intensity,Sun->Temperature,Made.Sky,Made.Fog,Sun->LightSourceAngle,Sun->GetLightColor()};if(Sky)Made.Sky=Sky->Intensity;if(Fog){Made.Fog=Fog->FogDensity;Made.Start=Fog->StartDistance;Made.Glow=Fog->FogInscatteringLuminance;}for(TActorIterator<AVolumetricCloud> i(GetWorld());i&&!Clouds;++i)Clouds=*i;
    if(Air){Made.Blue=Air->RayleighScatteringScale;Made.Haze=Air->MieScatteringScale;Made.Forward=Air->MieAnisotropy;Made.Depth=Air->MieExponentialDistribution;Made.Bright=Air->SkyLuminanceFactor;Made.Ozone=Air->OtherAbsorptionScale;}
    Drops=NewObject<UStaticMeshComponent>(this);Drops->SetStaticMesh(OctaneFx::Mesh(TEXT("RainField")));Drops->SetCollisionEnabled(ECollisionEnabled::NoCollision);Drops->SetCastShadow(false);Drops->SetReceivesDecals(false);Drops->SetVisibility(false);Drops->SetBoundsScale(40);Drops->SetupAttachment(GetRootComponent());AddInstanceComponent(Drops);Drops->RegisterComponent();
    RainLook=UMaterialInstanceDynamic::Create(OctaneFx::Surface(TEXT("M_Rain")),this);SnowLook=UMaterialInstanceDynamic::Create(OctaneFx::Surface(TEXT("M_Snow")),this);
}
/** Rain clouds: no blue, a thick even haze that glows from everywhere. The sky light reads it, so shadows become soft. */
void AOctaneWeather::SetAir(bool bOvercast){
    if(!Air)return;Air->SetRayleighScatteringScale(Made.Blue*(bOvercast?.12f:1));Air->SetMieScatteringScale(bOvercast?.15f:Made.Haze);Air->SetOtherAbsorptionScale(bOvercast?0:Made.Ozone);Air->SetMieAnisotropy(bOvercast?.1f:Made.Forward);
    Air->SetMieExponentialDistribution(bOvercast?3:Made.Depth);Air->SetSkyLuminanceFactor(bOvercast?Made.Bright*4:Made.Bright);
}
/** Night on a circuit made for daylight: stars instead of the atmosphere, clouds only as dark shapes, and lamps along the road. */
bool AOctaneWeather::PrepareNight(double White){
    if(!Dome){
        Stars=UMaterialInstanceDynamic::Create(OctaneFx::Surface(TEXT("M_StarSky")),this);Dome=NewObject<UStaticMeshComponent>(this);Dome->SetStaticMesh(Cast<UStaticMesh>(OctaneFx::Asset(TEXT("/Engine/BasicShapes/Sphere.Sphere"))));Dome->SetMaterial(0,Stars);Dome->SetWorldScale3D(FVector(DomeScale));
        Dome->SetCollisionEnabled(ECollisionEnabled::NoCollision);Dome->SetCastShadow(false);Dome->SetVisibility(false);Dome->bAffectDistanceFieldLighting=false;Dome->bAffectDynamicIndirectLighting=false;Dome->SetupAttachment(GetRootComponent());AddInstanceComponent(Dome);Dome->RegisterComponent();
        Floods=GetWorld()->SpawnActor<AOctaneFloods>();Floods->SetActorHiddenInGame(true);Floods->SetActorTickEnabled(false);return false;
    }
    return Floods->Prepare(Car->GetTrack(),White);
}
void AOctaneWeather::SetNight(bool bOn,double White,bool bOvercast){
    if(bOn)while(!PrepareNight(White)){}
    if(Dome){Dome->SetVisibility(bOn);Stars->SetScalarParameterValue(TEXT("White"),float(White));Stars->SetScalarParameterValue(TEXT("Overcast"),bOvercast);if(Floods)Floods->Show(bOn);}
    if(Air)Air->SetVisibility(!bOn);if(Clouds)Clouds->SetActorHiddenInGame(bOn);if(Sun)Sun->SetAtmosphereSunLight(!bOn);
    // The same tone as the sky just above the hills, so that far hills stand as shapes in front of it.
    if(Fog)Fog->SetFogInscatteringColor(bOn?FLinearColor(.010f,.016f,.028f)*float(White):Made.Glow);
}
/** Two water layers over a copy of the road mesh. Only made when it rains for the first time. */
bool AOctaneWeather::PrepareRoad(){
    if(!bRoadsFound){
        bRoadsFound=true;
        for(TActorIterator<AStaticMeshActor> i(GetWorld());i;++i){auto* c=i->GetStaticMeshComponent();if(c&&c->GetStaticMesh()&&(c->GetStaticMesh()->GetName().StartsWith(TEXT("RaceRoad"))||c->GetStaticMesh()->GetName().StartsWith(TEXT("Kerbs"))))Roads.Add(c);}
        if(Roads.IsEmpty())UE_LOG(LogTemp,Warning,TEXT("No road mesh named RaceRoad; the wet road is not shown"));
        return Roads.IsEmpty();
    }
    if(Film.Num()>=Roads.Num()*2)return true;
    auto* Road=Roads[Film.Num()/2].Get();const TCHAR* Look=Film.Num()%2?TEXT("M_WetGloss"):TEXT("M_WetDark");
    auto* c=NewObject<UStaticMeshComponent>(this);c->SetStaticMesh(Road->GetStaticMesh());c->SetWorldTransform(Road->GetComponentTransform());c->SetCollisionEnabled(ECollisionEnabled::NoCollision);c->SetCastShadow(false);c->SetVisibility(false);c->bAffectDynamicIndirectLighting=false;c->bAffectDistanceFieldLighting=false;
    for(int32 i=0;i<Road->GetNumMaterials();++i)c->SetMaterial(i,OctaneFx::Surface(Look));c->TranslucencySortPriority=Film.Num()%2;c->SetupAttachment(GetRootComponent());AddInstanceComponent(c);c->RegisterComponent();Film.Add(c);
    return Film.Num()>=Roads.Num()*2;
}
void AOctaneWeather::CoverRoad(){while(!PrepareRoad()){}}
bool AOctaneWeather::Prepare(const FOctaneSettings& s){
    const bool bDim=s.Time==Night&&!bNightMap;
    if(bDim&&!PrepareNight(Lights[Night].White))return false;
    const bool bWet=s.Weather==1&&!bSnow&&Car->GetTrack().Road==Simcade::RoadKind::Asphalt;
    return !bWet||PrepareRoad();
}
void AOctaneWeather::Apply(const FOctaneSettings& s){
    const int32 Key=s.Time*8+s.Weather;if(Key==Applied)return;Applied=Key;
    const bool bNight=s.Time==Night||(s.Time==Baked&&bNightMap);// Night circuits carry their own lamps, made for the daylight camera. Only a day circuit at night needs the night camera.
    const bool bLit=bNightMap&&(s.Time==Baked||s.Time==Night),bDim=bNight&&!bLit;FLight l=Lights[bDim?Night:bLit?Day:s.Time];FRotator Angle=Made.Angle;FLinearColor Color=FLinearColor::White;float Source=Made.Source;
    // Each circuit keeps its own light on Automatic; other times turn the same sun, so shadows still suit the road.
    if(s.Time==Baked||bLit){l.Lux=Made.Lux;l.Kelvin=Made.Kelvin;l.Sky=Made.Sky;Color=Made.Color;}else{Angle.Pitch=l.Pitch;if(bNight)Source=4;}
    const bool bFalling=s.Weather!=0,bSnowing=s.Weather==2||(s.Weather==1&&bSnow);float Density=Made.Fog;
    if(bFalling){l.Lux*=bNight?.5f:.16f;l.Kelvin=FMath::Lerp(l.Kelvin,7200.f,.7f);l.Sky*=bNight?1.f:1.5f;Source=9;Density*=bNight?2.f:bSnowing?6.f:4.f;if(!bDim&&!bLit){l.Camera.Bias+=1.15f;l.White/=2.2;}}
    // Keep each authored sun direction. A broader disc softens the first
    // shadow edge. Retain skylight detail on the shaded side of a car.
    if(bNight){
        l.Camera.bNight=true;
        l.Camera.Bias+=bLit?-.10f:.12f;
        l.Sky*=bLit?1.17f:1.09f;
        Density*=1.12f;
    }else if(!bFalling){
        const bool LowSun=Angle.Pitch>-12.;
        l.Lux*=LowSun?.96f:.91f;
        l.Sky*=LowSun?1.04f:1.12f;
        Source=FMath::Max(Source,LowSun?1.6f:1.18f);
        l.Camera.Bias-=bSnow?.25f:.15f;
        Density*=bSnow?1.f:1.18f;
    }
    Car->bLightsOn=bNight||s.Time==Dusk||bFalling;
    if(Sun){Sun->SetWorldRotation(Angle);Sun->SetIntensity(l.Lux);Sun->SetTemperature(l.Kelvin);Sun->SetLightColor(Color);Sun->SetLightSourceAngle(Source);}
    if(Sky)Sky->SetIntensity(l.Sky);if(Fog){Fog->SetFogDensity(Density);Fog->SetStartDistance(bFalling?FMath::Max(Made.Start,bSnowing?6000.f:12000.f):Made.Start);}SetAir(bFalling&&!bNight);SetNight(bDim,l.White,bFalling);
    const double Wet=bFalling&&!bSnowing&&Car->GetTrack().Road==Simcade::RoadKind::Asphalt?1:0;Effects->Wet=Wet;Effects->Night=bNight;Effects->bLitRoad=bLit;Effects->White=l.White;Car->Night=bDim?1:s.Time==Dusk||bFalling&&!bLit?.35:0;Car->SetExposure(l.Camera);
    if(auto* c=Cast<UMaterialParameterCollection>(OctaneFx::Asset(TEXT("/Game/Generated/Effects/MPC_Weather.MPC_Weather")))){
        const auto Set=[&](const TCHAR* Name,double v){UKismetMaterialLibrary::SetScalarParameterValue(this,c,FName(Name),float(v));};Set(TEXT("Wet"),Wet);Set(TEXT("Rain"),bFalling&&!bSnowing);Set(TEXT("Night"),bDim);
    }else UE_LOG(LogTemp,Error,TEXT("Missing MPC_Weather; run Tools/ue.py effects"));
    if(Wet>0)CoverRoad();for(auto& c:Film)c->SetVisibility(Wet>0);
    // Drops take their brightness from the scene, which is dark on night circuits too.
    for(auto& m:{RainLook,SnowLook})m->SetScalarParameterValue(TEXT("Dark"),bNight?1:0);
    Drops->SetVisibility(bFalling);Drops->SetMaterial(0,bSnowing?SnowLook:RainLook);
}
void AOctaneWeather::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if(!Drops||!Drops->IsVisible())return;const auto* Eye=UGameplayStatics::GetPlayerCameraManager(this,0);if(!Eye)return;
    const FVector At=Eye->GetCameraLocation();Drops->SetWorldLocation(At);auto* m=Cast<UMaterialInstanceDynamic>(Drops->GetMaterial(0));if(!m)return;
    // Drops stay in the world while the box follows the camera. The remainder keeps the numbers small enough for the GPU.
    const FVector Box(2600,2600,1500),Anchor(FMath::Fmod(At.X,Box.X),FMath::Fmod(At.Y,Box.Y),FMath::Fmod(At.Z,Box.Z)),Travel=Car->bRunning?OctaneSpace::Point(Car->Field.Sim.RigidOf(Car->Field.Player()).Velocity):FVector::ZeroVector;
    m->SetVectorParameterValue(TEXT("Anchor"),FLinearColor(Anchor));m->SetVectorParameterValue(TEXT("Travel"),FLinearColor(Travel));m->SetVectorParameterValue(TEXT("Fall"),m==SnowLook?FLinearColor(70,45,-125):FLinearColor(90,60,-880));
}
