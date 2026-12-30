#include "OctaneCatalog.h"
#include "Async/Async.h"
#include "Dom/JsonObject.h"
#include "Misc/FileHelper.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

namespace {
FString DataFile(const FString& Name){return FPaths::ProjectContentDir()/TEXT("Generated/Data")/Name;}
FVector ReadVector(const FJsonObject& o,const TCHAR* Key,const FVector& Default){
    const TArray<TSharedPtr<FJsonValue>>* v;return o.TryGetArrayField(Key,v)&&v->Num()==3?FVector((*v)[0]->AsNumber(),(*v)[1]->AsNumber(),(*v)[2]->AsNumber()):Default;
}
}
const TArray<FCarInfo>& OctaneCatalog::Cars(){
    static const TArray<FCarInfo> List={
        {TEXT("mclaren"),TEXT("McLaren"),TEXT("F1 Concept"),TEXT("Formula"),TEXT("Rear wheel drive"),TEXT("Hybrid single seater with straight-line aero."),735,798,346,8,true},
        {TEXT("f1"),TEXT("Octane"),TEXT("F1 Prototype"),TEXT("Formula"),TEXT("Rear wheel drive"),TEXT("The house test car, built for downforce."),735,798,346,8,false},
        {TEXT("ferrari"),TEXT("Ferrari"),TEXT("GT"),TEXT("Supercar"),TEXT("Rear wheel drive"),TEXT("A mid-engined road car with race-track manners."),610,1570,331,8,false},
        {TEXT("puma"),TEXT("Ford"),TEXT("Puma Rally1"),TEXT("Rally"),TEXT("Four wheel drive"),TEXT("A works rally car with long-travel suspension."),235,1260,212,5,true},
        {TEXT("skoda"),TEXT("Škoda"),TEXT("Fabia R5"),TEXT("Rally"),TEXT("Four wheel drive"),TEXT("A customer rally car that is easy to trust."),210,1310,198,5,true},
        {TEXT("polo"),TEXT("Volkswagen"),TEXT("Polo WRC"),TEXT("Rally"),TEXT("Four wheel drive"),TEXT("A short, sharp championship car."),234,1280,200,6,true},
        {TEXT("mazda6"),TEXT("Mazda"),TEXT("Mazda6 2.3 5AT"),TEXT("Road"),TEXT("Front wheel drive"),TEXT("A 2008 family saloon with an automatic gearbox."),120,1430,201,5,true},
        {TEXT("polo2009"),TEXT("Volkswagen"),TEXT("Polo 1.4 Highline"),TEXT("Road"),TEXT("Front wheel drive"),TEXT("A 2009 city car. Momentum is everything."),63,1168,172,6,true},
        {TEXT("golf"),TEXT("Volkswagen"),TEXT("Golf GTI"),TEXT("Road"),TEXT("Front wheel drive"),TEXT("The hot hatch that does everything."),180,1430,250,7,false},
        {TEXT("comet"),TEXT("Pig Racers"),TEXT("Comet 36"),TEXT("Hero"),TEXT("Rear wheel drive"),TEXT("The red racer of the pig team."),328,690,295,6,false},
        {TEXT("manta"),TEXT("Pig Racers"),TEXT("Manta 82"),TEXT("Hero"),TEXT("Rear wheel drive"),TEXT("The blue jet of the pig team."),410,810,317,7,false},
        {TEXT("duck"),TEXT("Octane"),TEXT("Duck Kart"),TEXT("Silly"),TEXT("Rear wheel drive"),TEXT("Formula speed in a rubber duck."),735,798,346,8,false},
        {TEXT("pelican"),TEXT("Octane"),TEXT("Pelican Sprint"),TEXT("Silly"),TEXT("Pedal power"),TEXT("A racing bicycle and a very fit bird."),61,157,331,8,false},
    };return List;
}
const TArray<FPaint>& OctaneCatalog::Paints(){
    static const TArray<FPaint> List={
        {TEXT("Factory"),FLinearColor(0,0,0,0)},{TEXT("Racing Red"),FLinearColor(.45f,.006f,.008f)},{TEXT("Papaya"),FLinearColor(.95f,.19f,.004f)},{TEXT("Solar Yellow"),FLinearColor(.86f,.50f,.008f)},
        {TEXT("British Green"),FLinearColor(.004f,.075f,.032f)},{TEXT("Riviera Blue"),FLinearColor(.010f,.22f,.52f)},{TEXT("Midnight Blue"),FLinearColor(.006f,.018f,.10f)},{TEXT("Violet"),FLinearColor(.12f,.016f,.32f)},
        {TEXT("Pearl White"),FLinearColor(.78f,.78f,.76f)},{TEXT("Graphite"),FLinearColor(.045f,.048f,.054f)},
    };return List;
}
const TArray<FCourseInfo>& OctaneCatalog::Courses(){
    static const TArray<FCourseInfo> List={
        {TEXT("lake"),TEXT("Lakeside GP"),TEXT("Alpine lake"),TEXT("Asphalt"),TEXT("Two cable-stayed bridges over clear water, below snow-topped mountains."),false},
        {TEXT("cape"),TEXT("Cape Zephyr"),TEXT("Atlantic coast"),TEXT("Asphalt"),TEXT("Cliff roads, sea wind and a lighthouse on the point."),false},
        {TEXT("blossom"),TEXT("Blossom Pass"),TEXT("Spring hills"),TEXT("Gravel"),TEXT("Four jumps through cherry trees in full bloom."),false},
        {TEXT("orbit"),TEXT("Orbital Run"),TEXT("Spaceport"),TEXT("Asphalt"),TEXT("A night race between rockets and launch towers."),true},
        {TEXT("forest"),TEXT("Pine Ridge Rally"),TEXT("Pine forest"),TEXT("Gravel"),TEXT("A narrow morning stage with three jumps."),false},
        {TEXT("city"),TEXT("Midnight Heights"),TEXT("Downtown"),TEXT("Asphalt"),TEXT("Right-angle corners between glass towers."),true},
        {TEXT("mesa"),TEXT("Red Mesa Rally"),TEXT("Red desert"),TEXT("Gravel"),TEXT("Five jumps in the last light of the canyon."),false},
        {TEXT("alpine"),TEXT("Alpine Pass"),TEXT("High mountains"),TEXT("Snow"),TEXT("Nearly eight kilometres of packed snow, a viaduct and a village."),false},
        {TEXT("neon"),TEXT("Neon Loop"),TEXT("Neon district"),TEXT("Asphalt"),TEXT("Three tunnels and a city that never turns off its lights."),true},
    };return List;
}
int32 OctaneCatalog::FindCar(const FString& Key){return Cars().IndexOfByPredicate([&](const FCarInfo& c){return Key.Equals(c.Key,ESearchCase::IgnoreCase);});}
int32 OctaneCatalog::FindCourse(const FString& Key){return Courses().IndexOfByPredicate([&](const FCourseInfo& c){return Key.Equals(c.Key,ESearchCase::IgnoreCase);});}
bool OctaneCatalog::HasSimcade(int32 Car,int32 Course){
    // A Formula car rides on its floor over a rough stage: on snow its wheels leave the ground and it crawls.
    const FCarInfo& c=Cars()[Car];const FStringView Surface=Courses()[Course].Surface;const bool bRough=Surface==TEXT("Gravel")||Surface==TEXT("Snow");
    return c.bSimcade&&!(bRough&&FCString::Strcmp(c.Class,TEXT("Formula"))==0);
}
FString OctaneCatalog::MapPath(int32 Course){FString Name=Courses()[Course].Key;Name[0]=FChar::ToUpper(Name[0]);return TEXT("/Game/Maps/")+Name;}
namespace {
FString CircuitPath(int32 Course){return DataFile(FString(OctaneCatalog::Courses()[Course].Key)/TEXT("Circuit.bin"));}
FString RigPath(int32 Car){return DataFile(FString::Printf(TEXT("cars/%s.json"),OctaneCatalog::Cars()[Car].Key));}
TUniquePtr<Simcade::Circuit> ParseCircuit(const FString& Path){
    TUniquePtr<Simcade::Circuit> Next=MakeUnique<Simcade::Circuit>();TArray<uint8> Bytes;
    if(!FPaths::FileExists(Path))Next.Reset();
    else if(!FFileHelper::LoadFileToArray(Bytes,*Path)||!Simcade::Circuit::Parse(Bytes.GetData(),Bytes.Num(),*Next)){UE_LOG(LogTemp,Error,TEXT("Damaged circuit data %s; run Tools/bake_track.py"),*Path);Next.Reset();}
    return Next;
}
bool ParseRig(const FString& Path,FCarRig& Out){
    FString Text;TSharedPtr<FJsonObject> o;
    if(!FFileHelper::LoadFileToString(Text,*Path)||!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),o)||!o){UE_LOG(LogTemp,Error,TEXT("Missing or damaged car rig %s"),*Path);return false;}
    FCarRig r;o->TryGetStringField(TEXT("body"),r.Body);o->TryGetStringField(TEXT("cockpit"),r.Cockpit);o->TryGetStringField(TEXT("steering_wheel"),r.SteeringWheel);
    const TArray<TSharedPtr<FJsonValue>>* List;
    if(o->TryGetArrayField(TEXT("wheels"),List))for(const auto& v:*List){const auto& w=*v->AsObject();r.Wheels.Add({w.GetStringField(TEXT("mesh")),ReadVector(w,TEXT("at"),FVector::ZeroVector),w.GetBoolField(TEXT("front"))});w.TryGetNumberField(TEXT("lean"),r.Wheels.Last().Lean);}
    o->TryGetStringArrayField(TEXT("hidden_in_cockpit"),r.HiddenInCockpit);
    o->TryGetBoolField(TEXT("driver_regrip"),r.bDriverRegrip);
    if(o->TryGetArrayField(TEXT("driver_parts"),List))for(const auto& v:*List){
        const auto& d=*v->AsObject();FCarRig::FDriverPart Part;Part.Mesh=d.GetStringField(TEXT("mesh"));Part.Kind=d.GetStringField(TEXT("kind"));
        Part.Side=int32(d.GetNumberField(TEXT("side")));d.TryGetBoolField(TEXT("wheel_space"),Part.bWheelSpace);d.TryGetBoolField(TEXT("longitudinal"),Part.bLongitudinal);
        Part.Wrist=ReadVector(d,TEXT("wrist"),FVector::ZeroVector);Part.Shoulder=ReadVector(d,TEXT("shoulder"),FVector::ZeroVector);r.DriverParts.Add(MoveTemp(Part));
    }
    r.Eye=ReadVector(*o,TEXT("eye"),r.Eye);r.SteeringWheelAt=ReadVector(*o,TEXT("steering_wheel_at"),r.SteeringWheelAt);r.Size=ReadVector(*o,TEXT("size"),r.Size);
    o->TryGetNumberField(TEXT("eye_pitch"),r.EyePitch);o->TryGetNumberField(TEXT("eye_fov"),r.EyeFov);o->TryGetNumberField(TEXT("steering_wheel_ratio"),r.SteeringWheelRatio);o->TryGetNumberField(TEXT("steering_wheel_tilt"),r.SteeringWheelTilt);
    o->TryGetNumberField(TEXT("axle_midpoint"),r.AxleMidpoint);o->TryGetBoolField(TEXT("wheel_display"),r.bWheelDisplay);
    if(o->TryGetArrayField(TEXT("readouts"),List))for(const auto& v:*List){
        const auto& d=*v->AsObject();FCarRig::FReadout Next;Next.Shows=d.GetStringField(TEXT("shows"));Next.At=ReadVector(d,TEXT("at"),FVector::ZeroVector);
        d.TryGetNumberField(TEXT("pitch"),Next.Pitch);d.TryGetNumberField(TEXT("yaw"),Next.Yaw);d.TryGetNumberField(TEXT("size"),Next.Size);d.TryGetBoolField(TEXT("on_wheel"),Next.bOnWheel);r.Readouts.Add(MoveTemp(Next));
    }
    if(o->TryGetArrayField(TEXT("needles"),List))for(const auto& v:*List){
        const auto& d=*v->AsObject();r.Needles.Add({d.GetStringField(TEXT("mesh")),d.GetStringField(TEXT("shows")),ReadVector(d,TEXT("at"),FVector::ZeroVector),ReadVector(d,TEXT("axis"),-FVector::ForwardVector).GetSafeNormal(),d.GetNumberField(TEXT("sweep")),FMath::Max(1.,d.GetNumberField(TEXT("max")))});
    }
    if(o->TryGetArrayField(TEXT("mirror_panes"),List))for(int32 i=0;i<FMath::Min(3,List->Num());++i){const auto& p=(*List)[i]->AsArray();if(p.Num()==4)r.MirrorPanes[i]=FVector4f(p[0]->AsNumber(),p[1]->AsNumber(),p[2]->AsNumber(),p[3]->AsNumber());}
    o->TryGetStringArrayField(TEXT("mirror_slots"),r.MirrorSlots);
    if(r.Body.IsEmpty()||r.Wheels.Num()<2){UE_LOG(LogTemp,Error,TEXT("Car rig %s needs a body and wheels"),*Path);return false;}
    Out=MoveTemp(r);return true;
}
/** Futures own their parsed data until the game thread publishes it. Worker code never accesses these maps or UObjects. */
template<class T> struct TMetadataCache {
    TMap<int32,TUniquePtr<T>> Loaded;
    TMap<int32,TFuture<TUniquePtr<T>>> Pending;
    template<class Parse> void Start(int32 Index,FString Path,Parse Read){
        if(Loaded.Contains(Index)||Pending.Contains(Index))return;
        Pending.Add(Index,Async(EAsyncExecution::ThreadPool,[Path=MoveTemp(Path),Read]() mutable {return Read(Path);}));
    }
    const T* Read(int32 Index,bool bWait){
        if(const auto* Found=Loaded.Find(Index))return Found->Get();
        auto* Job=Pending.Find(Index);
        if(!Job||(!bWait&&!Job->IsReady()))return nullptr;
        TUniquePtr<T> Result=Job->Consume();
        Pending.Remove(Index);return Loaded.Add(Index,MoveTemp(Result)).Get();
    }
};
TMetadataCache<Simcade::Circuit>& CircuitCache(){static TMetadataCache<Simcade::Circuit> Cache;return Cache;}
TMetadataCache<FCarRig>& RigCache(){static TMetadataCache<FCarRig> Cache;return Cache;}
void StartCircuit(int32 Course){CircuitCache().Start(Course,CircuitPath(Course),ParseCircuit);}
void StartRig(int32 Car){
    RigCache().Start(Car,RigPath(Car),[](const FString& Path){auto Rig=MakeUnique<FCarRig>();if(!ParseRig(Path,*Rig))Rig.Reset();return Rig;});
}
}
void OctaneCatalog::PrepareMetadata(){
    check(IsInGameThread());
    for(int32 i=0;i<Courses().Num();++i)StartCircuit(i);
    for(int32 i=0;i<Cars().Num();++i)StartRig(i);
}
bool OctaneCatalog::HasMap(int32 Course){
    check(IsInGameThread());
    if(!Courses().IsValidIndex(Course))return false;
    const auto& Loaded=CircuitCache().Loaded;
    if(const auto* Entry=Loaded.Find(Course);Entry&&!Entry->IsValid())return false;
    // A menu listing only needs availability; parsing happens in the worker.
    return FPackageName::DoesPackageExist(MapPath(Course))&&FPaths::FileExists(CircuitPath(Course));
}
const Simcade::Circuit* OctaneCatalog::ReadyCircuit(int32 Course){
    check(IsInGameThread());
    if(!Courses().IsValidIndex(Course))return nullptr;
    StartCircuit(Course);return CircuitCache().Read(Course,false);
}
bool OctaneCatalog::IsCircuitPending(int32 Course){
    ReadyCircuit(Course);return CircuitCache().Pending.Contains(Course);
}
bool OctaneCatalog::ReadyRig(int32 Car,FCarRig& Out){
    check(IsInGameThread());
    if(!Cars().IsValidIndex(Car))return false;
    StartRig(Car);
    if(const auto* Rig=RigCache().Read(Car,false)){Out=*Rig;return true;}return false;
}
bool OctaneCatalog::IsRigPending(int32 Car){
    check(IsInGameThread());
    if(!Cars().IsValidIndex(Car))return false;
    StartRig(Car);RigCache().Read(Car,false);return RigCache().Pending.Contains(Car);
}
const Simcade::Circuit* OctaneCatalog::Circuit(int32 Course){
    check(IsInGameThread());
    if(!Courses().IsValidIndex(Course))return nullptr;
    StartCircuit(Course);return CircuitCache().Read(Course,true);
}
bool OctaneCatalog::LoadRig(int32 Car,FCarRig& Out){
    check(IsInGameThread());
    if(!Cars().IsValidIndex(Car))return false;
    StartRig(Car);
    if(const auto* Rig=RigCache().Read(Car,true)){Out=*Rig;return true;}return false;
}
