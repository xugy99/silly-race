#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Race/Racer.h"
#include "OctaneItems.generated.h"

class AOctaneCar;
class AOctaneEffects;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class USpotLightComponent;
class UStaticMeshComponent;

/** What one racer can wear: jets, shield, ice, and lamps at night. */
USTRUCT()
struct FRacerGear {
    GENERATED_BODY()
    UPROPERTY() TObjectPtr<USceneComponent> Root;
    /** Mantle and core for each exhaust pipe. */
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Plumes;
    UPROPERTY() TObjectPtr<UPointLightComponent> JetLight;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> Shield;
    UPROPERTY() TObjectPtr<UPointLightComponent> AuraLight;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> Ice;
    UPROPERTY() TArray<TObjectPtr<USpotLightComponent>> HeadLamps;
    float ShieldPower=0,JetPower=0,IcePower=0;double SparkDebt=0,FlameDebt=0,SmokeDebt=0,ArcWait=0;
};

/** Everything the player sees of items and special powers. It reads the race and never changes it. */
UCLASS()
class AOctaneItems : public AActor {
    GENERATED_BODY()
public:
    AOctaneItems();
    void Setup(AOctaneCar* InCar,AOctaneEffects* InEffects,bool bIncremental=false);
    bool PreparePools();
    /** Prepare one hidden racer gear pool per poll, including headlights. */
    bool PrepareGrid(int32 Count);
    /** Call after the grid changed. */
    void Reset();
    /** Pictures for what happened in the race since the last frame. */
    void Show(const std::vector<Race::Event>& Events);
    virtual void Tick(float DeltaSeconds) override;
private:
    UPROPERTY() TObjectPtr<AOctaneCar> Car;
    UPROPERTY() TObjectPtr<AOctaneEffects> Effects;
    UPROPERTY() TArray<FRacerGear> Gear;
    UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Boxes;
    UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Eggs;
    UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Spikes;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Missiles;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> MissileFlames;
    UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> MissileLights;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Bolts;
    struct FArc {int32 From=0,To=0;FVector A=FVector::ZeroVector,B=FVector::ZeroVector;double Start=-1e9;float Seconds=.5f,Width=9;bool bCars=true;};
    bool bPoolsReady=false;
    TArray<FArc> Arcs;TArray<FVector> MissileAt;TArray<double> SmokeOwed;int32 NextArc=0,NextSpike=0;FRandomStream Dice{11};

    FTransform PoseOf(int32 Racer) const;
    double Now() const;
    UMaterialInstanceDynamic* Look(UStaticMeshComponent& Part) const;
    void MakeGear(FRacerGear& g);
    void Strike(const FArc& Arc);
    void IceWave(int32 Racer);
    void Explosion(int32 Target);
    void DrawBoxes();
    void DrawEggs();
    void DrawMissiles(double DeltaSeconds);
    void DrawBolts();
    void DrawGear(int32 Racer,double DeltaSeconds);
    void DrawLamps(FRacerGear& g,int32 Racer);
};
