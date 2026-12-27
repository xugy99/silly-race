#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "OctaneCatalog.h"
#include "OctaneRival.generated.h"

class AOctaneCar;
class UMaterialInstanceDynamic;
class UStaticMeshComponent;
namespace Race {struct Racer;}

/** Lamp surfaces of a car body whose glow changes while driving. */
USTRUCT()
struct FCarLamps {
    GENERATED_BODY()
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Brake;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Head;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> LowBeams;
    int32 BeamState=INDEX_NONE;
    /** Finds the lamps by slot name. Call again after the body mesh changed. */
    void Find(UStaticMeshComponent& Body);
    void Set(double Braking,double Night,bool bLightsOn);
};
namespace OctaneRig {
UStaticMesh* PartMesh(const FString& Path);
/** Small roll and pitch of the body on its springs, for cars without a suspension model. */
FTransform LeanOf(const Race::Racer& Racer,double SizeZ);
void PlaceWheel(USceneComponent& Upright,USceneComponent& Wheel,const FCarRig::FWheel& Spec,const Race::Racer& Racer);
}

/** Another car in the race. It only shows what the race model calculated. */
UCLASS()
class AOctaneRival : public AActor {
    GENERATED_BODY()
public:
    AOctaneRival();
    bool Setup(AOctaneCar& InPlayer,int32 Racer,int32 Car);
    virtual void Tick(float DeltaSeconds) override;
    int32 GetCarIndex() const {return CarIndex;}
    UStaticMeshComponent* GetBody() const {return Body;}
    const FCarRig& GetRig() const {return Rig;}
private:
    UPROPERTY() TObjectPtr<AOctaneCar> Player;
    UPROPERTY() TObjectPtr<UStaticMeshComponent> Body;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> Uprights;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Wheels;
    UPROPERTY() FCarLamps Lamps;
    FCarRig Rig;int32 RacerIndex=0,CarIndex=INDEX_NONE;
};
