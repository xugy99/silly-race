#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "OctaneFloods.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class USpotLightComponent;
namespace Simcade {class Circuit;}

/** Light along a day circuit at night: masts, marshal posts, big screens and the bridge. There are far more lamps than lights;
    a fixed set of lights always sits at the lamps that matter most to the camera. */
UCLASS()
class AOctaneFloods : public AActor {
    GENERATED_BODY()
public:
    AOctaneFloods();
    /** Finds the lamps of this circuit. `White` is the brightness, in nits, that the night camera shows as white. */
    bool Prepare(const Simcade::Circuit& Track,double White);
    void Setup(const Simcade::Circuit& Track,double White);
    void Show(bool bOn);
    virtual void Tick(float DeltaSeconds) override;
private:
    static constexpr int32 WithShadows=4,Plain=24;
    struct FLamp {FVector At,Aim;FLinearColor Color;float Candela,Cone,Reach;};
    /** Something in the scene that glows by day at daylight strength, and how it looks at night. */
    struct FSwap {TWeakObjectPtr<UInstancedStaticMeshComponent> Mesh;int32 Slot;TWeakObjectPtr<UMaterialInterface> Day;TWeakObjectPtr<UMaterialInterface> Night;};
    UPROPERTY() TArray<TObjectPtr<USpotLightComponent>> Lights;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Glows;
    UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Masts;
    int32 PrepareStage=0;
    TArray<FLamp> Lamps;TArray<int32> Held;TArray<FSwap> Swaps;float Wait=0;

    void AddProps(double White);
    void AddMasts(const Simcade::Circuit& Track,double White);
    void AddBridge(const Simcade::Circuit& Track,double White);
    void AddMast(const FTransform& Pose,double White);
    /** Everything a mast could stand in: trees, people, tents and tunnels. A place and its radius in cm. */
    TArray<FSphere> Obstacles() const;
    void RefreshLights();
    void Assign(int32 First,int32 Count,const TArray<int32>& Wanted);
};
