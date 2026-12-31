#pragma once
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

namespace OctaneGameModeDetail {
inline constexpr double LightInterval=1.,LightHold=.7;inline constexpr float CoverSpeed=4.5f,ResultsHold=1;inline constexpr int32 StartLamps=5;inline constexpr float FilmAfterIdle=60;
inline bool Pressed(APlayerController& p,std::initializer_list<FKey> Keys){for(const FKey& k:Keys)if(p.WasInputKeyJustPressed(k))return true;return false;}
inline void SetVariable(const TCHAR* Name,float Value){if(auto* v=IConsoleManager::Get().FindConsoleVariable(Name))v->Set(Value,ECVF_SetByGameSetting);}
inline bool IsOffscreen(){return FParse::Param(FCommandLine::Get(),TEXT("RenderOffScreen"));}
}
