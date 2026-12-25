#pragma once
#include "CoreMinimal.h"
class UWorld;
namespace OctaneVegetation {
/** Loads one course's baked planting and spawns it as Nanite instances. Returns the number placed. */
int32 Spawn(UWorld& World,const FString& Course);
}
