#include "OctaneSession.h"
#include "Misc/ConfigCacheIni.h"
#include "OctaneCatalog.h"

namespace {constexpr const TCHAR* Records=TEXT("OctaneGP.Records");}
void UOctaneSession::Init(){Super::Init();Settings.Load();}
FString UOctaneSession::BestKey() const {return FString::Printf(TEXT("%s.%s.%d"),OctaneCatalog::Courses()[Settings.Course].Key,OctaneCatalog::Cars()[Settings.Car].Key,OctaneCatalog::HasSimcade(Settings.Car,Settings.Course)?Settings.Mode:0);}
double UOctaneSession::PersonalBest() const {double Best=0;GConfig->GetDouble(Records,*BestKey(),Best,GGameUserSettingsIni);return Best;}
void UOctaneSession::SetPersonalBest(double Seconds) const {GConfig->SetDouble(Records,*BestKey(),Seconds,GGameUserSettingsIni);GConfig->Flush(false,GGameUserSettingsIni);}
