#pragma once
#include "CoreMinimal.h"
#include "Containers/Queue.h"
#include "Engine/Texture2D.h"
#include "UObject/StrongObjectPtr.h"

namespace OctaneUI {
/** A screen-owned cache. Decode the track photos off-thread and upload at most one each tick. */
class FTrackPreviewCache {
public:
    void Tick();
    UTexture2D* Find(int32 Course) const;
    bool IsComplete() const;
private:
    struct FDecoded {int32 Index=0,Width=0,Height=0;TArray64<uint8> Pixels;};
    struct FBatch {
        TQueue<FDecoded,EQueueMode::Spsc> Decoded;
        TAtomic<bool> bComplete{false};
    };
    TSharedPtr<FBatch,ESPMode::ThreadSafe> Batch;
    TMap<int32,TStrongObjectPtr<UTexture2D>> Textures;
};
}
