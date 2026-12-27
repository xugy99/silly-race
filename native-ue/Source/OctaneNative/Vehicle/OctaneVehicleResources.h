#pragma once
#include "CoreMinimal.h"
#include "OctaneCatalog.h"
#include "Engine/StreamableManager.h"

class AActor;
class UStaticMesh;
class UStaticMeshComponent;
class UTexture;
class UMaterialInterface;

enum class EOctaneVehicleLoad : uint8 { Loading, Ready, Failed };

/** Main-thread request cache. Streamable handles keep the entire visible rig alive until it is committed or evicted.
 * Package loading and texture/PSO warm-up are separate gates; the latter never blocks the game thread. */
class FOctaneVehicleResources {
public:
    EOctaneVehicleLoad Prepare(AActor& Owner,int32 Index,bool bCockpit,bool bFullMips=true);
    void Retain(const TArray<int32>& Indices);
    const FCarRig* GetRig(int32 Index,bool bCockpit) const;
    UStaticMesh* GetMesh(int32 Index,const FString& Path,bool bCockpit) const;
    void Reset(){Retain({});}
private:
    enum class EPhase : uint8 { Empty, Package, Compiling, Warming, Ready, Failed };
    struct FGroup {
        EPhase Phase=EPhase::Empty;
        TArray<FSoftObjectPath> Paths;
        TSharedPtr<FStreamableHandle> Handle;
        TArray<TWeakObjectPtr<UTexture>> Textures;
        TArray<TWeakObjectPtr<UMaterialInterface>> Materials;
        TSet<TWeakObjectPtr<UMaterialInterface>> InspectedMaterials;
        TArray<TWeakObjectPtr<UStaticMeshComponent>> Staged;
        double Started=0,LastLog=0;int32 StageIndex=0;
        void Release();
        void Fail(const TCHAR* Why);
        EOctaneVehicleLoad Poll(AActor& Owner,const TArray<FString>& Meshes,bool bFullMips);
    };
    struct FEntry {
        FCarRig Rig;
        bool bRigLoaded=false,bRigFailed=false;
        FGroup Exterior,Interior;
    };
    TMap<int32,FEntry> Entries;
};
