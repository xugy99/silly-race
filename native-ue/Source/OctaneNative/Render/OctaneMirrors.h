#pragma once
#include "Components/SceneCaptureComponent2D.h"
#include "CoreMinimal.h"
#include "OctaneMirrors.generated.h"

class AOctaneCar;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UStaticMeshComponent;

/** Live picture for the mirrors in the cockpit view: a small camera behind the car that looks back. */
UCLASS()
class UOctaneMirrors : public USceneCaptureComponent2D {
    GENERATED_BODY()
public:
    UOctaneMirrors();
    static UOctaneMirrors* Attach(AOctaneCar& Car);
    /** Off costs nothing: the glass then only shows the normal reflections. */
    void Enable(bool bOn);
    /** Remove only our own material overrides before the car replaces any mesh or camera cut-out. */
    void ResetBinding();
    /** Reconcile the current setting with the currently mounted rig and camera immediately. */
    void Refresh();
    /** The same picture for a strip at the top of the screen, for cars without a mirror inside the cabin; otherwise null. */
    UTextureRenderTarget2D* Strip() const;
    virtual void TickComponent(float DeltaSeconds,ELevelTick Kind,FActorComponentTickFunction* Function) override;
private:
    UPROPERTY() TObjectPtr<AOctaneCar> Car;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Glass;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> BoundParts;
    UPROPERTY() TArray<TObjectPtr<UMaterialInterface>> SavedMaterials;
    TArray<int32> BoundSlots;
    bool bWanted=false,bShown=false,bStrip=false;uint32 Frame=0;
    void Fit();
    void CapturePicture();
};
