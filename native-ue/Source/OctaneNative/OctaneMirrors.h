#pragma once
#include "Components/SceneCaptureComponent2D.h"
#include "CoreMinimal.h"
#include "OctaneMirrors.generated.h"

class AOctaneCar;
class UMaterialInstanceDynamic;

/** Live picture for the mirrors in the cockpit view: a small camera behind the car that looks back. */
UCLASS()
class UOctaneMirrors : public USceneCaptureComponent2D {
    GENERATED_BODY()
public:
    UOctaneMirrors();
    static UOctaneMirrors* Attach(AOctaneCar& Car);
    /** Off costs nothing: the glass then only shows the normal reflections. */
    void Enable(bool bOn){bWanted=bOn;}
    /** The same picture for a strip at the top of the screen, for cars without a mirror inside the cabin; otherwise null. */
    UTextureRenderTarget2D* Strip() const {return bShown&&bStrip?TextureTarget.Get():nullptr;}
    virtual void TickComponent(float DeltaSeconds,ELevelTick Kind,FActorComponentTickFunction* Function) override;
private:
    UPROPERTY() TObjectPtr<AOctaneCar> Car;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Glass;
    bool bWanted=false,bShown=false,bStrip=false;int32 ShownCar=INDEX_NONE;uint32 Frame=0;
    void Fit(bool bShow);
};
