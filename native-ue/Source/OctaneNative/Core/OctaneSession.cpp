#include "OctaneSession.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Vehicle/OctaneCatalog.h"

namespace {constexpr const TCHAR* Records=TEXT("OctaneGP.Records");}
void UOctaneSession::Init(){Super::Init();OctaneCatalog::PrepareMetadata();Settings.Load();}
void UOctaneSession::Shutdown(){OctaneSettingsPersistence::FlushPending();Super::Shutdown();}
FString UOctaneSession::BestKey() const {return FString::Printf(TEXT("%s.%s.%d"),OctaneCatalog::Courses()[Settings.Course].Key,OctaneCatalog::Cars()[Settings.Car].Key,OctaneCatalog::HasSimcade(Settings.Car,Settings.Course)?Settings.Mode:0);}
double UOctaneSession::PersonalBest() const {double Best=0;GConfig->GetDouble(Records,*BestKey(),Best,GGameUserSettingsIni);return Best;}
void UOctaneSession::SetPersonalBest(double Seconds) const {check(IsInGameThread());FString CheckMode;if(FParse::Param(FCommandLine::Get(),TEXT("RenderOffScreen"))&&FParse::Value(FCommandLine::Get(),TEXT("OctaneCheck="),CheckMode))return;const FString Key=BestKey();double Existing=0;
    if(GConfig->GetDouble(Records,*Key,Existing,GGameUserSettingsIni)&&FMath::IsNearlyEqual(Existing,Seconds,1.e-6))return;
    GConfig->SetDouble(Records,*Key,Seconds,GGameUserSettingsIni);OctaneSettingsPersistence::RequestFlush();}
