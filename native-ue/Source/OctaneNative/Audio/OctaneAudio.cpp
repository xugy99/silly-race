#include "OctaneAudio.h"
#include "Audio.h"
#include "Async/Async.h"
#include "AudioDecompress.h"
#include "AudioDevice.h"
#include "Camera/PlayerCameraManager.h"
#include "Dom/JsonObject.h"
#include "Engine/AssetManager.h"
#include "Engine/StreamableManager.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/WorldSettings.h"
#include "Interfaces/IAudioFormat.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Misc/ScopeTryLock.h"
#include "Modules/ModuleManager.h"
#include "Vehicle/OctaneCar.h"
#include "Core/OctaneGameMode.h"
#include "Core/OctaneSession.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Sound/SoundWave.h"

namespace {
using namespace Sound;
constexpr double ShiftSeconds=.14,ScrapeSeconds=.12,HitGap=.12,SpeedOfSound=343,LogSeconds=5;
TMap<FString,int32> BankIndex,PlaceIndex;

TSharedPtr<const Sound::Library> LoadedLibrary;

/** Decode only an already-loaded wave, on the game thread. The streamable handle
 * pins it until its samples are copied; the mixer never references UObjects. */
bool ReadWave(const FSoftObjectPath& Path,Clip& Out){
    USoundWave* Wave=Cast<USoundWave>(Path.ResolveObject());const FName Format(TEXT("PCM"));
    TUniquePtr<ICompressedAudioInfo> Decoder(IAudioInfoFactoryRegistry::Get().Create(Format));FSoundQualityInfo Info{};
    bool bInitialized=Wave&&Decoder&&Wave->InitAudioResource(Format);
    const bool bGood=bInitialized&&Decoder->ReadCompressedInfo(Wave->GetResourceData(),uint32(Wave->GetResourceSize()),&Info)&&Info.NumChannels==1&&Info.SampleRate>0&&Info.SampleDataSize>0;
    if(bGood){
        Out.Samples.resize(Info.SampleDataSize/sizeof(int16));Out.Rate=Info.SampleRate;
        Decoder->ReadCompressedData(reinterpret_cast<uint8*>(Out.Samples.data()),false,uint32(Out.Samples.size()*sizeof(int16))); // ExpandFile gives only zeros for a sound that is not streamed.
    }else UE_LOG(LogTemp,Error,TEXT("Cannot read sound %s; run Tools/ue.py sounds"),*Path.ToString());
    if(bInitialized)Wave->RemoveAudioResource();
    return bGood;
}
}

/** A per-world, polled staging operation. Only the small manifest read runs on a
 * worker. Asset package I/O is delegated to Unreal; resource extraction/decoding
 * stays on the game thread, no more than two clips per tick. Publication is
 * atomic with respect to starting a synth: no partially populated bank plays. */
class FOctaneAudioLoader {
    struct FJob {FSoftObjectPath Path;Clip* Target;};
    static constexpr int32 BatchSize=12,DecodePerTick=2;
    static constexpr double DecodeBudgetSeconds=.002;
    TFuture<FString> Manifest;
    TSharedPtr<Sound::Library> Staging;
    TMap<FString,int32> StagedBanks,StagedPlaces;
    TArray<FJob> Jobs;
    TSharedPtr<FStreamableHandle> Handle;
    int32 Completed=0,BatchEnd=0;
    double Started=0;
    bool bFailed=false,bBatchPrepared=false;
    void Fail(){
        bFailed=true;
        if(Handle){Handle->CancelHandle();Handle.Reset();}
        Jobs.Reset();Staging.Reset();
        UE_LOG(LogTemp,Error,TEXT("OCTANE_SOUND_FAILED; run Tools/ue.py sounds"));
    }
    void Add(const FString& Name,Clip& Target){
        Jobs.Add({FSoftObjectPath(FString::Printf(TEXT("/Game/Generated/Sounds/%s.%s"),*Name,*Name)),&Target});
    }
    bool Prepare(FString Text){
        using namespace Sound;
        TSharedPtr<FJsonObject> Root;
        if(!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Root)||!Root||
           !Root->HasTypedField<EJson::Object>(TEXT("banks"))||!Root->HasTypedField<EJson::Array>(TEXT("beds"))||
           !Root->HasTypedField<EJson::Array>(TEXT("shots")))return false;
        FModuleManager::Get().LoadModule(TEXT("AdpcmAudioDecoder"));
        Staging=MakeShared<Sound::Library>();
        const auto Find=[](const auto& Names,const FString& Kind){for(int32 i=0;i<int32(std::size(Names));++i)if(Kind==Names[i])return i;return int32(INDEX_NONE);};
        // Put short menu/start cues first, followed by environmental beds.
        // Reserve all variable-sized arrays before storing clip addresses.
        Staging->Places.reserve(Root->GetArrayField(TEXT("beds")).Num());
        for(const auto& Row:Root->GetArrayField(TEXT("shots"))){
            const auto& o=*Row->AsObject();
            const int32 i=Find(ShotNames,o.GetStringField(TEXT("kind")));
            if(i!=INDEX_NONE)Add(o.GetStringField(TEXT("name")),Staging->Shots[i]);
        }
        for(const auto& Row:Root->GetArrayField(TEXT("beds"))){
            const auto& o=*Row->AsObject();const FString Kind=o.GetStringField(TEXT("kind"));
            if(const int32 i=Find(BedNames,Kind);i!=INDEX_NONE)Add(o.GetStringField(TEXT("name")),Staging->Beds[i]);
            else{StagedPlaces.Add(Kind,int32(Staging->Places.size()));Staging->Places.emplace_back();Add(o.GetStringField(TEXT("name")),Staging->Places.back());}
        }
        const auto& Banks=Root->GetObjectField(TEXT("banks"))->Values;
        Staging->Banks.reserve(Banks.Num());
        for(const auto& Pair:Banks){
            StagedBanks.Add(FString(Pair.Key),int32(Staging->Banks.size()));Staging->Banks.emplace_back();
            auto& Bank=Staging->Banks.back();Bank.reserve(Pair.Value->AsArray().Num());
            for(const auto& Row:Pair.Value->AsArray()){
                const auto& o=*Row->AsObject();Loop l;l.Rpm=o.GetNumberField(TEXT("rpm"));l.NativeRpm=o.GetNumberField(TEXT("nativeRpm"));l.Load=o.GetNumberField(TEXT("load"));l.Gain=o.GetNumberField(TEXT("gain"));
                Bank.push_back(MoveTemp(l));Add(o.GetStringField(TEXT("name")),Bank.back().Sound);
            }
        }
        return Jobs.Num()>0;
    }
public:
    FOctaneAudioLoader(){
        Started=FPlatformTime::Seconds();
        if(!LoadedLibrary){
            const FString Path=FPaths::ProjectContentDir()/TEXT("Generated/Data/sounds.json");
            Manifest=Async(EAsyncExecution::ThreadPool,[Path](){FString Text;FFileHelper::LoadFileToString(Text,*Path);return Text;});
        }
    }
    ~FOctaneAudioLoader(){if(Handle)Handle->CancelHandle();}
    bool HasFailed() const{return bFailed&&!LoadedLibrary;}
    float Progress() const{return LoadedLibrary?1.f:Jobs.IsEmpty()?0.f:float(Completed)/Jobs.Num();}
    void Pump(){
        check(IsInGameThread());
        if(LoadedLibrary||bFailed)return;
        if(!Staging){
            if(!Manifest.IsReady())return;
            if(!Prepare(Manifest.Get())){Fail();return;}
        }
        if(!Handle){
            bBatchPrepared=false;BatchEnd=FMath::Min(Completed+BatchSize,Jobs.Num());
            TArray<FSoftObjectPath> Paths;
            for(int32 i=Completed;i<BatchEnd;++i)Paths.Add(Jobs[i].Path);
            Handle=UAssetManager::GetStreamableManager().RequestAsyncLoad(MoveTemp(Paths));
            if(!Handle)Fail();
            return;
        }
        if(!Handle->HasLoadCompleted())return;
        // In editor/game runs an uncached PCM format can otherwise block
        // InitAudioResource on a DDC miss (especially after cache cleanup).
        if(!bBatchPrepared){
            for(int32 i=Completed;i<BatchEnd;++i){
                USoundWave* Wave=Cast<USoundWave>(Jobs[i].Path.ResolveObject());
                if(!Wave){Fail();return;}
#if WITH_EDITOR
                Wave->BeginGetCompressedData(FName(TEXT("PCM")),USoundWave::GetPlatformCompressionOverridesForCurrentPlatform(),USoundWave::GetRunningPlatform());
#endif
            }
            bBatchPrepared=true;return;
        }
        const double End=FPlatformTime::Seconds()+DecodeBudgetSeconds;
        for(int32 Count=0;Completed<BatchEnd&&Count<DecodePerTick;++Count){
#if WITH_EDITOR
            USoundWave* Wave=Cast<USoundWave>(Jobs[Completed].Path.ResolveObject());
            if(!Wave){Fail();return;}
            if(!Wave->IsCompressedDataReady(FName(TEXT("PCM")),USoundWave::GetPlatformCompressionOverridesForCurrentPlatform()))break;
#endif
            if(!ReadWave(Jobs[Completed].Path,*Jobs[Completed].Target)){Fail();return;}
            ++Completed;
            if(FPlatformTime::Seconds()>=End)break;
        }
        if(Completed==BatchEnd){Handle->ReleaseHandle();Handle.Reset();}
        if(Completed==Jobs.Num()){
            BankIndex=MoveTemp(StagedBanks);PlaceIndex=MoveTemp(StagedPlaces);
            LoadedLibrary=Staging;
            UE_LOG(LogTemp,Display,TEXT("OCTANE_SOUND_LOADED %d sounds in %.2f s"),Completed,FPlatformTime::Seconds()-Started);
            Jobs.Reset();Staging.Reset();
        }
    }
};

namespace {
using namespace Sound;
Character CharacterOf(int32 Car){
    const FString Key=OctaneCatalog::Cars()[Car].Key;
    for(const CarSound& s:CarSounds)if(Key==FString(int32(s.Car.size()),s.Car.data())){Character c=s.How;const int32* Bank=BankIndex.Find(FString(int32(s.Bank.size()),s.Bank.data()));c.Bank=Bank?*Bank:-1;return c;}
    UE_LOG(LogTemp,Warning,TEXT("No sound for car %s"),*Key);return {};
}
/** Engine speed of a car without a Simcade engine, without the steps of the dashboard number. */
double FunRpm(const Race::Racer& p,double Load,const Character& c){
    const double Rev=FMath::Max(Race::EngineRev(p.V,p.Speed),FMath::Abs(p.Speed)<.45?Load*.2:0.),Idle=c.MaxRpm*.14;return Idle+Rev*(c.MaxRpm-Idle);
}
Ground GroundOf(const Simcade::Wheel& w){
    if(!w.bGrounded)return Ground::Air;if(w.Ground==Simcade::SurfaceId::Kerb)return Ground::Kerb;
    return Simcade::IsSnow(w.Ground)?Ground::Snow:Simcade::IsLowGrip(w.Ground)?Ground::Rough:Ground::Asphalt;
}
}

UOctaneAudio::UOctaneAudio(const FObjectInitializer& Initializer):Super(Initializer){
    NumChannels=2;bIsUISound=true;bAllowSpatialization=false;bAlwaysPlay=true;PrimaryComponentTick.bCanEverTick=true;PrimaryComponentTick.bTickEvenWhenPaused=true;
}
bool UOctaneAudio::Init(int32& SampleRate){MixRate=SampleRate;return true;}
int32 UOctaneAudio::OnGenerateAudio(float* Out,int32 Samples){
    if(!Mixer){FMemory::Memzero(Out,Samples*sizeof(float));return Samples;}
    TakeOver();Mixer->Render(Out,Samples/2,MixRate);return Samples;
}
/** Mixing side: takes the newest state and starts the waiting sounds. */
void UOctaneAudio::TakeOver(){
    FScopeTryLock Lock(&Gate);if(!Lock.IsLocked())return;Mixer->Update(Shared,SharedRivals);for(const FCue& c:Cues)Mixer->Play(c.What,c.Gain,c.Pitch,c.Pan);Cues.Reset();
}
void UOctaneAudio::BeginLibraryRequest(){Loader=MakeShared<FOctaneAudioLoader>();}
bool UOctaneAudio::IsReady() const{return bStarted;}
bool UOctaneAudio::HasFailed() const{return Loader&&Loader->HasFailed();}
float UOctaneAudio::GetLoadProgress() const{return IsReady()?1.f:Loader?Loader->Progress():0.f;}
void UOctaneAudio::TickComponent(float DeltaTime,ELevelTick TickType,FActorComponentTickFunction* Function){
    Super::TickComponent(DeltaTime,TickType,Function);
    auto* Game=GetWorld()->GetAuthGameMode<AOctaneGameMode>();AOctaneCar* Car=Game?Game->GetCar():nullptr;
    if(!Loader)BeginLibraryRequest();
    if(!bStarted){
        Loader->Pump();
        if(!LoadedLibrary||!Game)return;
        Library=LoadedLibrary;
        Mixer=MakeUnique<Sound::Mixer>(*Library);bSilent=!GetWorld()->GetAudioDeviceRaw();bLog=FParse::Param(FCommandLine::Get(),TEXT("OctaneSoundLog"));FParse::Value(FCommandLine::Get(),TEXT("-OctaneSoundWav="),WavPath);
        Screen=Game->GetView().Screen;Selected=Game->GetView().Selected;
        bStarted=true;
        if(!bSilent)Start();
    }
    if(!Car||Car->GetCarIndex()==INDEX_NONE)return;
    // Run after car movement and before the game mode clears its events.
    if(!bBoundToCar){bBoundToCar=true;AddTickPrerequisiteActor(Car);Game->AddTickPrerequisiteComponent(this);}
    ReadCar(*Car,DeltaTime);ReadRivals(*Car);ReadEvents(*Car);ReadMenu(*Game);
    {FScopeLock Lock(&Gate);Shared=State;SharedRivals=Rivals;Cues.Append(Pending);}Pending.Reset();
    if(bSilent&&(bLog||!WavPath.IsEmpty()))RenderSilently(DeltaTime);
}
void UOctaneAudio::ReadCar(AOctaneCar& Car,double DeltaTime){
    const auto& Sim=Car.Sim;const FDash& Dash=Car.Dash;const Race::Racer& Me=Car.Field.Player();const FCarInfo& Info=OctaneCatalog::Cars()[Car.GetCarIndex()];const bool bFun=Car.IsFun();
    State.Car=CharacterOf(Car.GetCarIndex());State.bRunning=Car.bRunning&&Screen==EOctaneScreen::Race;State.bInside=Car.GetCamera()==EOctaneCamera::Cockpit;State.Speed=Dash.Speed;State.TopSpeed=Info.TopKmh/3.6;
    if(bFun){
        // The Fun model has no gearbox: a new gear cuts the engine for a moment, as on the web.
        if(Dash.Gear!=Gear&&Dash.Gear>0&&Gear>0&&State.bRunning)ShiftLeft=ShiftSeconds;Gear=Dash.Gear;ShiftLeft=FMath::Max(0.,ShiftLeft-DeltaTime);
        State.Load=Unit(Dash.Throttle);State.Rpm=FunRpm(Me,State.Load,State.Car);State.bShifting=ShiftLeft>0;
        const auto Road=Car.GetTrack().Road;const Ground On=Me.Body.bAir?Ground::Air:Road==Simcade::RoadKind::Gravel?Ground::Rough:Road==Simcade::RoadKind::Snow?Ground::Snow:Ground::Asphalt;
        const double Skid=Unit(FMath::Abs(Me.Drift())/.45);for(auto& t:State.Tyres)t={On,Skid};
    }else{
        // Combustion torque against the best the engine can give is its real load.
        double Best=1;for(const auto& t:Sim.Car.Torque)Best=FMath::Max(Best,t[1]);
        State.Load=Unit(Sim.Drive.IceTorque/Best);State.Rpm=Sim.Drive.Rpm*State.Car.MaxRpm/Sim.Car.MaxRpm;State.bShifting=Sim.Drive.ShiftTimer>0;
        for(int32 i=0;i<4;++i)State.Tyres[i]={GroundOf(Sim.Tyres[i]),Sim.Tyres[i].Skid};
        // A landing is as loud as the jump was long.
        const bool bAir=Sim.AirborneSeconds>0;if(!bAir&&Airborne>.12)Cue(Shot::Land,FMath::Min(1.,.25+Airborne));Airborne=bAir?Sim.AirborneSeconds:0;
    }
    if(Car.bLocked)State.Speed=0;
    ScrapeLeft=Me.bScraping?ScrapeSeconds:FMath::Max(0.,ScrapeLeft-DeltaTime);State.bScraping=ScrapeLeft>0;State.bJet=Me.Item.Active>0;HitWait=FMath::Max(0.,HitWait-DeltaTime);
}
void UOctaneAudio::ReadRivals(const AOctaneCar& Car){
    Rivals.clear();if(!State.bRunning)return;
    const auto* Player=GetWorld()->GetFirstPlayerController();if(!Player||!Player->PlayerCameraManager)return;
    const FVector Ear=Player->PlayerCameraManager->GetCameraLocation(),Right=Player->PlayerCameraManager->GetCameraRotation().RotateVector(FVector::RightVector);
    const auto& Racers=Car.Field.Sim.Racers;const auto Moving=[](const Race::Racer& p){return FVector(FMath::Cos(p.Yaw),-FMath::Sin(p.Yaw),0)*p.Speed;};const FVector Mine=Car.GetActorForwardVector()*Car.Dash.Speed;
    for(int32 i=1;i<int32(Racers.size())&&i<Car.Field.Cars.Num();++i){
        const auto& p=Racers[i];const FVector To=(Car.Field.Drawn(i,Car.GetAlpha()).Location-Ear)*.01;const double Distance=FMath::Max(1.,To.Size());if(Distance>230)continue;
        Rival r;r.Id=i;r.Car=CharacterOf(Car.Field.Cars[i]);r.Distance=Distance;r.Pan=FVector::DotProduct(To,Right)/Distance;
        // Rivals have no pedals, only speed: they are on the throttle unless they slow down.
        r.Load=p.Braking>.02||p.bFinished?.1:1;r.Rpm=FunRpm(p,r.Load,r.Car);
        r.Doppler=SpeedOfSound/FMath::Max(SpeedOfSound*.5,SpeedOfSound+FVector::DotProduct(Moving(p)-Mine,To/Distance));Rivals.push_back(r);
    }
}
void UOctaneAudio::ReadEvents(const AOctaneCar& Car){
    using EKind=Race::Event::Type;const auto& Racers=Car.Field.Sim.Racers;if(Screen!=EOctaneScreen::Race&&Screen!=EOctaneScreen::Results)return;
    for(const auto& e:Car.Field.Sim.Events){
        const bool bMine=!e.A||!e.B;const double Away=(e.At-Racers[0].Pos).Length(),Near=bMine?1:1/(1+Away/14);if(!bMine&&Away>120)continue;
        switch(e.What){
        case EKind::Crash:if(HitWait<=0||e.Force>8){const double Hard=Unit(e.Force/14);Cue(e.B<0&&Hard>.2?Shot::Metal:Shot::Thud,(.25+.75*Hard)*Near,1.15-.3*Hard);if(Hard>.3)Cue(Shot::Thud,Hard*Near,.85);HitWait=HitGap;}break;
        case EKind::Land:if(Car.IsFun()||!bMine)Cue(Shot::Land,Near*(.3+.7*Unit(e.Force/8)));break;
        case EKind::ItemFired:Cue(Shot::Fire,.8*Near);break;case EKind::EggDropped:case EKind::EggHit:Cue(Shot::Egg,.9*Near);break;case EKind::JetHit:Cue(Shot::Fire,Near,.7);break;
        case EKind::PowerCast:case EKind::Arc:Cue(Shot::Zap,.7*Near);break;case EKind::PowerHit:Cue(Shot::Ice,.9*Near);break;case EKind::PowerBlocked:case EKind::MissileMissed:Cue(Shot::Thud,.6*Near,1.4);break;
        case EKind::MissileWarning:if(!e.A)Cue(Shot::Warning);break;case EKind::BoxTaken:if(!e.A)Cue(Shot::Box);break;
        case EKind::Lap:if(!e.A)Cue(Shot::Lap);break;case EKind::Finished:if(!e.A)Cue(Shot::Finish);break;case EKind::Rescue:if(!e.A)Cue(Shot::Rescue);break;
        default:break;
        }
    }
}
/** Clicks when the page, the marked entry or a value changes, beeps with the start lights, and the sound of the place. */
void UOctaneAudio::ReadMenu(AOctaneGameMode& Game){
    const OctaneUI::FView& View=Game.GetView();const FOctaneSettings& Settings=Game.GetSession().Settings;
    if(View.Screen!=Screen)Cue(View.Screen==EOctaneScreen::Results?Shot::Finish:View.Screen<Screen?Shot::Back:Shot::Accept,.8);
    else if(View.Screen!=EOctaneScreen::Race&&View.Selected!=Selected)Cue(Shot::Click);
    else if(View.Screen!=EOctaneScreen::Race&&View.Items.IsValidIndex(View.Selected)&&View.Items[View.Selected].Value!=Values)Cue(Shot::Click,.8,1.25);
    Screen=View.Screen;Selected=View.Selected;Values=View.Items.IsValidIndex(Selected)?View.Items[Selected].Value:FString();
    const bool bLocked=Game.GetCar()->bLocked;if(Screen==EOctaneScreen::Race){if(View.Lights>Lights&&bLocked)Cue(Shot::Light);if(bWasLocked&&!bLocked)Cue(Shot::Go);}Lights=View.Lights;bWasLocked=bLocked;
    const FString Map=GetWorld()->GetMapName();State.Place=-1;
    for(const PlaceSound& p:PlaceSounds)if(Map.EndsWith(FString(int32(p.Course.size()),p.Course.data()),ESearchCase::IgnoreCase))if(const int32* i=PlaceIndex.Find(FString(int32(p.Loop.size()),p.Loop.data())))State.Place=*i;
    // Snow makes no sound when it falls.
    const bool bSnow=Game.GetCar()->GetTrack().Road==Simcade::RoadKind::Snow;State.bRain=Settings.Weather!=0&&!bSnow;State.Volume=Settings.Volume/10.;State.PlaceGain=Screen==EOctaneScreen::Paused?.4:1;
}
/** Without a sound device: runs the same mixer at game speed, logs it and can write it to a file. */
void UOctaneAudio::RenderSilently(double DeltaTime){
    TakeOver();Behind+=FMath::Min(DeltaTime,.25)*MixRate;const int32 Frames=int32(Behind);Behind-=Frames;TArray<float> Out;Out.SetNumZeroed(Frames*2);Mixer->Render(Out.GetData(),Frames,MixRate);
    for(const float v:Out)Peak=FMath::Max(Peak,double(FMath::Abs(v)));if(!WavPath.IsEmpty())for(const float v:Out)Recorded.Add(int16(FMath::RoundToInt32(v*32767)));
    LogWait-=DeltaTime;if(LogWait>0)return;LogWait=LogSeconds;const Levels& l=Mixer->GetLevels();FString Beds;
    for(int32 b=0;b<BedCount;++b)if(l.Gain[b]>.002)Beds+=FString::Printf(TEXT(" %s %.2f"),b==int32(Bed::Place)?TEXT("place"):ANSI_TO_TCHAR(BedNames[b]),l.Gain[b]);
    UE_LOG(LogTemp,Display,TEXT("OCTANE_SOUND %s %s: %.0f km/h, engine %.2f at %.0f rpm, load %.2f, spool %.2f, pops %d, rivals %d,%s, cabin filter %.0f Hz, master %.2f, peak %.2f"),OctaneCatalog::Cars()[GetWorld()->GetAuthGameMode<AOctaneGameMode>()->GetCar()->GetCarIndex()].Key,
        State.bInside?TEXT("inside"):TEXT("outside"),State.Speed*3.6,l.Engine,State.Rpm,State.Load,Mixer->GetSpool(),Mixer->GetPops(),int32(Rivals.size()),*Beds,l.Muffle,l.Master,Peak);Peak=0;
}
void UOctaneAudio::EndPlay(const EEndPlayReason::Type Reason){
    Loader.Reset();
    if(bStarted&&!bSilent)Stop();
    if(!Recorded.IsEmpty()){TArray<uint8> Bytes;SerializeWaveFile(Bytes,reinterpret_cast<const uint8*>(Recorded.GetData()),Recorded.Num()*sizeof(int16),2,int32(MixRate));if(FFileHelper::SaveArrayToFile(Bytes,*WavPath))UE_LOG(LogTemp,Display,TEXT("OCTANE_SOUND_WAV %s"),*WavPath);Recorded.Reset();}
    Super::EndPlay(Reason);
}
void UOctaneAudioWorld::OnWorldBeginPlay(UWorld& World){
    Super::OnWorldBeginPlay(World);if(!World.GetAuthGameMode<AOctaneGameMode>())return;
    Audio=NewObject<UOctaneAudio>(World.GetWorldSettings(),TEXT("OctaneAudio"));Audio->BeginLibraryRequest();Audio->RegisterComponent();
}
bool UOctaneAudioWorld::IsReady() const{return Audio&&Audio->IsReady();}
bool UOctaneAudioWorld::HasFailed() const{return Audio&&Audio->HasFailed();}
float UOctaneAudioWorld::GetLoadProgress() const{return Audio?Audio->GetLoadProgress():0.f;}
