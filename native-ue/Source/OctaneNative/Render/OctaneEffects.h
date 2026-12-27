#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "OctaneEffects.generated.h"

class AOctaneCar;
class UDecalComponent;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UPointLightComponent;
class UStaticMesh;
class UStaticMeshComponent;

enum class EParticle : uint8 {Smoke,Fire,Spark,Debris,Shell,Count};
enum class EMark : uint8 {Scorch,Frost,Yolk};

/** How one particle starts. The GPU moves it; the order of the numbers must match Tools/import_effects.py. */
struct FOctaneParticle {
    FVector At=FVector::ZeroVector,Velocity=FVector::ZeroVector;float Life=1,Gravity=0,Drag=1,Size=10,EndSize=60;FLinearColor Color=FLinearColor::White;float Strength=1;
};
enum class EOctaneFxLoad : uint8 { Loading, Ready, Failed };
namespace OctaneFx {
/** Poll on the game thread before creating FX actors. Holds shared assets resident. */
EOctaneFxLoad PrepareAssets();
UObject* Asset(const TCHAR* Path);
UStaticMesh* Mesh(const TCHAR* Name);
UMaterialInterface* Surface(const TCHAR* Name);
FLinearColor Srgb(uint32 Hex);
}

/** Particles, short lights, blast waves, decals and skid marks. Everything comes from fixed pools, so a busy race costs the same as a quiet one. */
UCLASS()
class AOctaneEffects : public AActor {
    GENERATED_BODY()
public:
    AOctaneEffects();
    virtual void BeginPlay() override;
    /** Set before BeginPlay for staged loading, then poll PreparePools. */
    bool bIncrementalSetup=false;
    bool PreparePools();
    virtual void Tick(float DeltaSeconds) override;
    void Follow(AOctaneCar* InCar);
    void Emit(EParticle Kind,const FOctaneParticle& Particle);
    /** Many particles in a cone around Direction. Spread 0..1; speeds in cm/s. */
    void Spray(EParticle Kind,int32 Count,FOctaneParticle Base,const FVector& Direction,float Spread,float MinSpeed,float MaxSpeed);
    /** Reach 1 lights asphalt two metres away to about a quarter of white; cars are brighter and closer. */
    void Flash(const FVector& At,const FLinearColor& Color,float Reach,float Radius,float Seconds,bool bShadows=false);
    /** A growing ring and a bright ball. Core is the size of the ball as a part of the ring. */
    void Blast(const FVector& At,const FLinearColor& Color,float Radius,float Seconds,bool bRing=true,float Core=.45f);
    void Mark(EMark Kind,const FVector& At,float Size,float Seconds,double Yaw=0);
    void Explode(const FVector& At,const FLinearColor& Color,float Size);
    /** Light strength in candela for the same rule as Flash. */
    float Candela(float Reach) const;
    void ClearMarks();
    double Night=0,Wet=0;
    /** The circuit has its own lamps along the road. */
    bool bLitRoad=false;
    /** Luminance in nits that the camera shows as white. */
    double White=11000;
    /** Colour of the loose ground on this course. */
    FLinearColor DustColor=FLinearColor(.42f,.33f,.24f);
private:
    UPROPERTY() TObjectPtr<AOctaneCar> Car;
    UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Pools;
    UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Skids;
    UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> Lights;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Balls;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Rings;
    UPROPERTY() TArray<TObjectPtr<UDecalComponent>> Decals;
    struct FFade {double Start=-1e9;float Seconds=1,Size=1,Peak=1;};
    bool bPoolsReady=false;
    TArray<FFade> LightFades,BallFades,RingFades,DecalFades;TArray<int32> Next;int32 NextSkid=0,NextLight=0,NextBall=0,NextRing=0,NextDecal=0;
    /** The last point of a skid mark, for each wheel of each car. */
    struct FTrail {FVector At=FVector::ZeroVector,Side=FVector::RightVector;float Strength=0;int32 Segment=INDEX_NONE;double Owed=0;};
    TArray<FTrail> Trails;TArray<double> Owed;FRandomStream Dice{5};

    double Now() const;
    void DriveOver(double DeltaSeconds);
    void Wheel(int32 Racer,int32 WheelIndex,const FVector& At,const FVector& Velocity,double Slide,bool bAir,double DeltaSeconds);
    void Lay(FTrail& Trail,const FVector& At,float Strength,float Width,const FLinearColor& Color,float Kind);
    void Scrape(int32 Racer,double DeltaSeconds);
    int32 Due(double& Debt,double PerSecond,double DeltaSeconds);
};
