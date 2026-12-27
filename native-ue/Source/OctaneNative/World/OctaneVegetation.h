#pragma once

#include "CoreMinimal.h"

class UWorld;

namespace OctaneVegetation
{
    enum class EState : uint8 { Loading, Ready, Failed };

    // Tick on the game thread. Destroying an incomplete preparation cancels it;
    // destroying a completed handle leaves its vegetation owned by the world.
    class FPreparation
    {
    public:
        FPreparation(UWorld& World, const FString& Course);
        ~FPreparation();

        EState Tick(float BudgetMS = 2.f);
        float GetProgress() const;
        int32 GetPlaced() const;
        void Cancel();

    private:
        struct FImpl;
        TUniquePtr<FImpl> Impl;
    };

    void ApplyQuality(UWorld& World,int32 Level);
    int32 Spawn(UWorld& World, const FString& Course);
}
