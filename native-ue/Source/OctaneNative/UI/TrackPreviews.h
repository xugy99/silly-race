#pragma once
#include "CoreMinimal.h"
#include "Async/Future.h"
#include "Containers/Queue.h"
#include "Engine/Texture2D.h"
#include "UObject/StrongObjectPtr.h"

namespace OctaneUI {
/** A screen-owned cache. Read and decode on the worker pool; upload at most one image each tick. */
class FTrackPreviewCache {
public:
    void Tick(int32 Car,int32 Course);
    static bool HasRoadPhoto(int32 Car);
    UTexture2D* FindRoadPhoto(int32 Car,int32 Course) const;
    UTexture2D* Find(int32 Course) const;
    UTexture2D* FindScene(int32 Course) const;
    UTexture2D* FindHero(int32 Car,bool bNight=false) const;
    bool IsComplete() const;
private:
    enum class EKind:uint8 {Track,Scene,Hero,HeroNight};
    struct FDecoded {int32 Index=0,Width=0,Height=0;EKind Kind=EKind::Track;TArray64<uint8> Pixels;};
    struct FBatch {
        TQueue<FDecoded,EQueueMode::Spsc> Decoded;
        TAtomic<bool> bComplete{false};
    };
    // A single pending read coalesces rapid menu changes. Never upload
    // the entire car-by-track matrix or wait for it on the game thread.
    TFuture<FDecoded> PendingPhoto;
    TMap<int32,TStrongObjectPtr<UTexture2D>> Photos;
    TArray<int32> Recent;
    TSet<int32> Missing;
    TSharedPtr<FBatch,ESPMode::ThreadSafe> Batch;
    TMap<int32,TStrongObjectPtr<UTexture2D>> Textures,Scenes,Heroes,HeroesNight;
};
}
