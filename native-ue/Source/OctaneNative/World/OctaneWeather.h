#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "OctaneWeather.generated.h"

class AOctaneCar;
class AOctaneEffects;
class AOctaneFloods;
class AVolumetricCloud;
class UDirectionalLightComponent;
class UExponentialHeightFogComponent;
class UMaterialInstanceDynamic;
class USkyAtmosphereComponent;
class USkyLightComponent;
class UStaticMeshComponent;
struct FOctaneSettings;

/** Time of day, rain and snow on any circuit. It starts from the light the map was made with and never saves anything. */
UCLASS()
class AOctaneWeather : public AActor {
    GENERATED_BODY()
public:
    AOctaneWeather();
    void Setup(AOctaneCar* InCar,AOctaneEffects* InEffects,int32 Course);
    /** Poll on the game thread before Apply; builds hidden weather geometry in stages. */
    bool Prepare(const FOctaneSettings& Settings);
    /** Safe to call again whenever an option changes. */
    void Apply(const FOctaneSettings& Settings);
    virtual void Tick(float DeltaSeconds) override;
private:
    UPROPERTY() TObjectPtr<AOctaneCar> Car;
    UPROPERTY() TObjectPtr<AOctaneEffects> Effects;
    UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sun;
    UPROPERTY() TObjectPtr<USkyLightComponent> Sky;
    UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> Fog;
    UPROPERTY() TObjectPtr<USkyAtmosphereComponent> Air;
    UPROPERTY() TObjectPtr<AVolumetricCloud> Clouds;
    UPROPERTY() TObjectPtr<AOctaneFloods> Floods;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> Dome;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Stars;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> Drops;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Film;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> RainLook;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SnowLook;
    /** The light as it was baked. */
    struct FMade {FRotator Angle=FRotator(-24,-128,0);float Lux=92000,Kelvin=6100,Sky=1.35f,Fog=.0055f,Source=.6f;FLinearColor Color=FLinearColor::White;float Start=0,Blue=.0331f,Haze=.004f,Forward=.8f,Depth=1.2f,Ozone=1;FLinearColor Bright=FLinearColor::White,Glow=FLinearColor::Black;} Made;
    bool bNightMap=false,bSnow=false;int32 Applied=INDEX_NONE;

    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Roads;
    bool bRoadsFound=false;
    bool PrepareRoad();
    bool PrepareNight(double White);
    void CoverRoad();
    void SetAir(bool bOvercast);
    void SetNight(bool bOn,double White,bool bOvercast);
};
