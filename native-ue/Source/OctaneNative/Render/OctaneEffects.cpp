#include "OctaneEffects.h"
#include "Components/DecalComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Engine/AssetManager.h"
#include "Engine/StreamableManager.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Vehicle/OctaneCar.h"

namespace {
constexpr int32 PoolSize[]={1400,420,900,260,60},Floats=14,SkidCount=3600,SkidFloats=12;
const TCHAR* const PoolMesh[]={TEXT("Card"),TEXT("Card"),TEXT("Card"),TEXT("Chunk"),TEXT("EggShell")};
const TCHAR* const PoolSurface[]={TEXT("M_Smoke"),TEXT("M_Fire"),TEXT("M_Spark"),TEXT("M_Debris"),TEXT("M_Debris")};
constexpr double SkidStep=32,LongestSkid=260;const FName FadeName(TEXT("Fade")),EffectColorParameter(TEXT("Color")),HeatName(TEXT("Heat"));
}
namespace {
TSharedPtr<FStreamableHandle> FxAssets;
TArray<FSoftObjectPath> FxPaths;
FString FxPath(const TCHAR* Folder,const TCHAR* Name){return FString::Printf(TEXT("%s/%s.%s"),Folder,Name,Name);}
}
EOctaneFxLoad OctaneFx::PrepareAssets(){
    check(IsInGameThread());
    if(!FxAssets.IsValid()){
        const auto Add=[&](const TCHAR* Folder,const TCHAR* Name){FxPaths.Emplace(FxPath(Folder,Name));};
        for(const TCHAR* Name:{TEXT("Ball"),TEXT("Bolt"),TEXT("Bubble"),TEXT("Card"),TEXT("Chunk"),TEXT("Egg"),TEXT("EggShell"),TEXT("IceShell"),TEXT("IceSpike"),TEXT("ItemBox"),TEXT("Mark"),TEXT("Missile"),TEXT("Plume"),TEXT("RainField"),TEXT("Ring")})
            Add(TEXT("/Game/Generated/Effects"),Name);
        for(const TCHAR* Name:{TEXT("M_Bolt"),TEXT("M_Debris"),TEXT("M_Fire"),TEXT("M_Flash"),TEXT("M_Frost"),TEXT("M_NightGlow"),TEXT("M_Plume"),TEXT("M_Rain"),TEXT("M_Ring"),TEXT("M_Scorch"),TEXT("M_Shield"),TEXT("M_Skid"),TEXT("M_Smoke"),TEXT("M_Snow"),TEXT("M_Spark"),TEXT("M_StarSky"),TEXT("M_WetDark"),TEXT("M_WetGloss"),TEXT("M_Yolk")})
            Add(TEXT("/Game/Generated/NativeMaterials/effects"),Name);
        Add(TEXT("/Game/Generated/Effects"),TEXT("MPC_Weather"));Add(TEXT("/Game/Generated/Props"),TEXT("LightMast"));Add(TEXT("/Engine/BasicShapes"),TEXT("Sphere"));
        FxAssets=UAssetManager::GetStreamableManager().RequestAsyncLoad(FxPaths);
        if(!FxAssets.IsValid()){FxPaths.Reset();return EOctaneFxLoad::Failed;}
    }
    if(!FxAssets->HasLoadCompleted())return EOctaneFxLoad::Loading;
    for(const auto& Path:FxPaths)if(!Path.ResolveObject())return EOctaneFxLoad::Failed;
    return EOctaneFxLoad::Ready;
}
UObject* OctaneFx::Asset(const TCHAR* Path){
    if(UObject* Resident=FSoftObjectPath(Path).ResolveObject())return Resident;
    return StaticLoadObject(UObject::StaticClass(),nullptr,Path);
}
UStaticMesh* OctaneFx::Mesh(const TCHAR* Name){
    UStaticMesh* m=Cast<UStaticMesh>(Asset(*FxPath(TEXT("/Game/Generated/Effects"),Name)));if(!m)UE_LOG(LogTemp,Error,TEXT("Missing effect mesh %s; run Tools/ue.py effects"),Name);return m;
}
UMaterialInterface* OctaneFx::Surface(const TCHAR* Name){
    UMaterialInterface* m=Cast<UMaterialInterface>(Asset(*FxPath(TEXT("/Game/Generated/NativeMaterials/effects"),Name)));if(!m)UE_LOG(LogTemp,Error,TEXT("Missing effect surface %s; run Tools/ue.py effects"),Name);return m;
}
FLinearColor OctaneFx::Srgb(uint32 Hex){return FLinearColor::FromSRGBColor(FColor(Hex>>16&255,Hex>>8&255,Hex&255));}

AOctaneEffects::AOctaneEffects(){PrimaryActorTick.bCanEverTick=true;SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));}
double AOctaneEffects::Now() const {return GetWorld()->GetTimeSeconds();}
void AOctaneEffects::BeginPlay(){
    Super::BeginPlay();if(!bIncrementalSetup)while(!PreparePools()){}
}
bool AOctaneEffects::PreparePools(){
    if(bPoolsReady)return true;
    const auto Start=[this](UPrimitiveComponent* c){c->SetupAttachment(GetRootComponent());c->SetCollisionEnabled(ECollisionEnabled::NoCollision);c->SetCastShadow(false);c->bAffectDynamicIndirectLighting=false;c->SetReceivesDecals(false);AddInstanceComponent(c);};
    const auto MakePool=[&](const TCHAR* Shape,const TCHAR* Look,int32 Count,int32 Data){
        auto* p=NewObject<UInstancedStaticMeshComponent>(this);Start(p);p->SetStaticMesh(OctaneFx::Mesh(Shape));p->SetMaterial(0,OctaneFx::Surface(Look));p->SetNumCustomDataFloats(Data);p->RegisterComponent();
        // Below the world until first used; the material hides everything that has not started.
        TArray<FTransform> Idle;Idle.Init(FTransform(FVector(0,0,-100000)),Count);p->AddInstances(Idle,false,true);return p;
    };
    if(Pools.Num()<int32(EParticle::Count)){
        const int32 i=Pools.Num();Pools.Add(MakePool(PoolMesh[i],PoolSurface[i],PoolSize[i],Floats));Next.Add(0);
        if(i==int32(EParticle::Debris))Pools[i]->SetCastShadow(true);return false;
    }
    if(!Skids){Skids=MakePool(TEXT("Mark"),TEXT("M_Skid"),SkidCount,SkidFloats);return false;}
    if(Lights.Num()<8){const int32 i=Lights.Num();auto* l=NewObject<UPointLightComponent>(this);l->SetupAttachment(GetRootComponent());l->SetMobility(EComponentMobility::Movable);l->IntensityUnits=ELightUnits::Candelas;l->SetCastShadows(i<2);l->SetVolumetricScatteringIntensity(.04f);l->SetSourceRadius(12);l->SetVisibility(false);AddInstanceComponent(l);l->RegisterComponent();Lights.Add(l);return false;}
    const auto MakeShape=[&](const TCHAR* Shape,const TCHAR* Look){auto* c=NewObject<UStaticMeshComponent>(this);Start(c);c->SetStaticMesh(OctaneFx::Mesh(Shape));c->SetMaterial(0,UMaterialInstanceDynamic::Create(OctaneFx::Surface(Look),this));c->SetVisibility(false);c->RegisterComponent();return c;};
    if(Balls.Num()<5){Balls.Add(MakeShape(TEXT("Ball"),TEXT("M_Flash")));Rings.Add(MakeShape(TEXT("Ring"),TEXT("M_Ring")));return false;}
    if(Decals.Num()<18){for(int32 j=0;j<6&&Decals.Num()<18;++j){auto* d=NewObject<UDecalComponent>(this);d->SetupAttachment(GetRootComponent());d->SetVisibility(false);AddInstanceComponent(d);d->RegisterComponent();Decals.Add(d);}return false;}
    LightFades.SetNum(Lights.Num());BallFades.SetNum(Balls.Num());RingFades.SetNum(Rings.Num());DecalFades.SetNum(Decals.Num());bPoolsReady=true;return true;
}
void AOctaneEffects::Follow(AOctaneCar* InCar){Car=InCar;AddTickPrerequisiteActor(InCar);}
float AOctaneEffects::Candela(float Reach) const {return float(Reach*White*32);}

void AOctaneEffects::Emit(EParticle Kind,const FOctaneParticle& p){
    if(!bPoolsReady)return;
    const int32 k=int32(Kind),i=Next[k];Next[k]=(i+1)%PoolSize[k];auto* Pool=Pools[k].Get();if(!Pool)return;
    const float Data[Floats]={float(Now()),p.Life,float(p.Velocity.X),float(p.Velocity.Y),float(p.Velocity.Z),p.Gravity,p.Drag,p.Size,p.EndSize,p.Color.R,p.Color.G,p.Color.B,p.Strength,Dice.FRand()};
    Pool->SetCustomData(i,MakeArrayView(Data));Pool->UpdateInstanceTransform(i,FTransform(p.At),true,true,true);
}
void AOctaneEffects::Spray(EParticle Kind,int32 Count,FOctaneParticle p,const FVector& Direction,float Spread,float MinSpeed,float MaxSpeed){
    const FVector Base=p.Velocity,At=p.At;const float Life=p.Life,Size=p.Size;
    for(int32 i=0;i<Count;++i){const FVector d=(Direction+Dice.VRand()*Spread*2*Dice.FRand()).GetSafeNormal();p.Velocity=Base+d*Dice.FRandRange(MinSpeed,MaxSpeed);p.At=At+d*Dice.FRand()*Size*.5f;p.Life=Life*Dice.FRandRange(.55f,1.15f);p.Size=Size*Dice.FRandRange(.7f,1.3f);Emit(Kind,p);}
}
void AOctaneEffects::Flash(const FVector& At,const FLinearColor& Color,float Reach,float Radius,float Seconds,bool bShadows){
    if(!bPoolsReady)return;
    // The first two lights cast shadows; they are kept for the big moments.
    int32 i;if(bShadows)i=LightFades[0].Start<LightFades[1].Start?0:1;else{NextLight=(NextLight+1)%(Lights.Num()-2);i=NextLight+2;}
    auto* l=Lights[i].Get();l->SetWorldLocation(At);l->SetLightColor(Color);l->SetAttenuationRadius(Radius);l->SetIntensity(Candela(Reach));l->SetVisibility(true);LightFades[i]={Now(),Seconds,Radius,Candela(Reach)};
}
void AOctaneEffects::Blast(const FVector& At,const FLinearColor& Color,float Radius,float Seconds,bool bRing,float Core){
    if(!bPoolsReady)return;
    const auto Fire=[&](TArray<TObjectPtr<UStaticMeshComponent>>& List,TArray<FFade>& Fades,int32& Index,float Size){
        Index=(Index+1)%List.Num();auto* c=List[Index].Get();c->SetWorldLocation(At);c->SetWorldScale3D(FVector(.01));c->SetVisibility(true);CastChecked<UMaterialInstanceDynamic>(c->GetMaterial(0))->SetVectorParameterValue(EffectColorParameter,Color);Fades[Index]={Now(),Seconds,Size,1};
    };
    Fire(Balls,BallFades,NextBall,Radius*Core);if(bRing)Fire(Rings,RingFades,NextRing,Radius);
}
void AOctaneEffects::Mark(EMark Kind,const FVector& At,float Size,float Seconds,double Yaw){
    if(!bPoolsReady)return;
    static const TCHAR* const Look[]={TEXT("M_Scorch"),TEXT("M_Frost"),TEXT("M_Yolk")};NextDecal=(NextDecal+1)%Decals.Num();auto* d=Decals[NextDecal].Get();
    auto* m=UMaterialInstanceDynamic::Create(OctaneFx::Surface(Look[int32(Kind)]),this);d->SetDecalMaterial(m);d->DecalSize=FVector(60,Size,Size);d->SetWorldLocationAndRotation(At,FRotator(-90,Yaw,0));d->SetVisibility(true);d->MarkRenderStateDirty();DecalFades[NextDecal]={Now(),Seconds,Size,1};
}
void AOctaneEffects::Explode(const FVector& At,const FLinearColor& Color,float k){
    const FVector Up=FVector::UpVector;FOctaneParticle p;p.At=At;
    Flash(At+Up*90,FLinearColor(1,.55f,.22f),2.6f*k,2600*k,.55f,true);Blast(At,Color,520*k,.42f);Mark(EMark::Scorch,At,210*k,60,Dice.FRand()*360);
    p.Life=.62f;p.Drag=3.4f;p.Size=60*k;p.EndSize=330*k;p.Color=FLinearColor(1,.30f,.05f);p.Strength=1.05f;Spray(EParticle::Fire,int32(20*k),p,Up,.75f,120*k,1050*k);
    p.Life=1.45f;p.Drag=1.7f;p.Gravity=420;p.Size=90*k;p.EndSize=440*k;p.Color=FLinearColor(.055f,.05f,.048f);p.Strength=.7f;Spray(EParticle::Smoke,int32(14*k),p,Up,.8f,90*k,720*k);
    p.Life=1.1f;p.Drag=.9f;p.Gravity=-980;p.Size=3.2f;p.EndSize=16;p.Color=FLinearColor(1,.42f,.08f);p.Strength=7;Spray(EParticle::Spark,int32(80*k),p,Up,.8f,500,2100*k);
    p.Life=1.6f;p.Drag=.4f;p.Size=9;p.EndSize=55;p.Color=FLinearColor(.018f,.018f,.02f);p.Strength=1;Spray(EParticle::Debris,int32(20*k),p,Up,.75f,350,1250*k);
}
void AOctaneEffects::ClearMarks(){
    if(!bPoolsReady)return;
    for(auto& f:DecalFades)f.Start=-1e9;for(auto& d:Decals)d->SetVisibility(false);Trails.Reset();NextSkid=0;
    const TArray<FTransform> Idle=[]{TArray<FTransform> t;t.Init(FTransform(FVector(0,0,-100000)),SkidCount);return t;}();Skids->BatchUpdateInstancesTransforms(0,Idle,true,true,true);
}
void AOctaneEffects::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if(!bPoolsReady)return;const double t=Now();
    for(int32 i=0;i<Lights.Num();++i)if(Lights[i]->IsVisible()){const float a=float((t-LightFades[i].Start)/LightFades[i].Seconds);if(a>=1)Lights[i]->SetVisibility(false);else Lights[i]->SetIntensity(LightFades[i].Peak*FMath::Square(1-a)*(.85f+.15f*FMath::Sin(a*60)));}
    const auto Grow=[t](TArray<TObjectPtr<UStaticMeshComponent>>& List,TArray<FFade>& Fades,float Power){
        for(int32 i=0;i<List.Num();++i)if(List[i]->IsVisible()){const float a=float((t-Fades[i].Start)/Fades[i].Seconds);if(a>=1){List[i]->SetVisibility(false);continue;}List[i]->SetWorldScale3D(FVector(FMath::Max(.01f,Fades[i].Size/100*(1-FMath::Pow(1-a,Power)))));CastChecked<UMaterialInstanceDynamic>(List[i]->GetMaterial(0))->SetScalarParameterValue(FadeName,1-a);}
    };
    Grow(Balls,BallFades,5);Grow(Rings,RingFades,2.4f);
    for(int32 i=0;i<Decals.Num();++i)if(Decals[i]->IsVisible()){
        const double Age=t-DecalFades[i].Start;if(Age>=DecalFades[i].Seconds){Decals[i]->SetVisibility(false);continue;}
        if(auto* m=Cast<UMaterialInstanceDynamic>(Decals[i]->GetDecalMaterial())){m->SetScalarParameterValue(FadeName,float(FMath::Min(Age*8,1.)*FMath::Min(1.,(DecalFades[i].Seconds-Age)/3)));m->SetScalarParameterValue(HeatName,float(FMath::Exp(-Age*1.1)));}
    }
    if(Car&&Car->bRunning)DriveOver(FMath::Min(double(DeltaSeconds),.1));
}
int32 AOctaneEffects::Due(double& Debt,double PerSecond,double DeltaSeconds){Debt=FMath::Min(Debt+PerSecond*DeltaSeconds,12.);const int32 n=int32(Debt);Debt-=n;return n;}

/** What every wheel of every car does to the road it stands on. */
void AOctaneEffects::DriveOver(double DeltaSeconds){
    const auto& Racers=Car->Field.Sim.Racers;const int32 Count=int32(Racers.size());if(Trails.Num()!=Count*4){Trails.Reset();Trails.SetNum(Count*4);Owed.Init(0,Count*4);}
    for(int32 r=0;r<Count;++r){
        const Race::Racer& p=Racers[r];FTransform Pose;if(r)Pose=FTransform(Car->Field.Drawn(r,Car->GetAlpha()).Rotation,Car->Field.Drawn(r,Car->GetAlpha()).Location);else Pose=Car->GetActorTransform();
        const FVector Velocity=OctaneSpace::Point(Car->Field.Sim.RigidOf(p).Velocity);const bool bOwn=r==0&&!Car->IsFun();
        for(int32 w=0;w<4;++w){
            const FVector At=Pose.TransformPosition(FVector(-(w<2?p.V.WheelFront:p.V.WheelRear)*100,(w%2?1:-1)*p.V.WheelX*100,0));double Slide;bool bAir=p.Body.bAir;
            if(bOwn){const auto& Tyre=Car->Sim.Tyres[w];Slide=Tyre.Skid;bAir=!Tyre.bGrounded;}
            else{
                // The race model has no tyres: a slide, a locked rear axle, a hard launch or an egg makes them slip.
                Slide=FMath::Clamp((FMath::Abs(p.Drift())-.08)*2.6,0.,1.);if(w>1)Slide=FMath::Max(Slide,FMath::Max(p.Slip.Lock,p.Item.Active>0&&p.Speed<34?.75:0.));
                Slide=FMath::Max(Slide,FMath::Clamp((p.Braking-.72)*2.2,0.,.75)*(p.Speed>14));Slide=FMath::Max(Slide,FMath::Clamp(FMath::Abs(p.Body.Spin)*1.2,0.,1.));if(w>1&&p.Speed>.5&&p.Speed<11&&p.Body.Load>.3)Slide=FMath::Max(Slide,.55);
            }
            Wheel(r,w,At,r==0&&!Car->IsFun()?OctaneSpace::Point(Car->Sim.Chassis.Velocity):Velocity,p.Speed<1.5?0:Slide,bAir,DeltaSeconds);
        }
        Scrape(r,DeltaSeconds);
    }
}
void AOctaneEffects::Wheel(int32 Racer,int32 w,const FVector& At,const FVector& Velocity,double Slide,bool bAir,double DeltaSeconds){
    FTrail& Trail=Trails[Racer*4+w];if(bAir){Trail.Segment=INDEX_NONE;Trail.Strength=0;return;}
    const auto& Track=Car->GetTrack();const Race::Racer& p=Car->Field.Sim.Racers[Racer];const auto Road=Track.Locate(At.X/100,At.Y/100,int32(Car->Field.Along(p)/Track.Step));const auto& s=Track.At(Road.Index);
    const auto Kind=Track.SurfaceAt(Road.Index,Road.Lateral);const bool bLoose=Kind==Simcade::SurfaceId::Gravel||Track.Road!=Simcade::RoadKind::Asphalt,bGrass=!bLoose&&Kind==Simcade::SurfaceId::Grass,bSnow=Track.Road==Simcade::RoadKind::Snow;
    const FVector Ground(At.X,At.Y,(Road.RoadZ+Track.SurfaceOffset(s,Road.Lateral))*100);const double Speed=Velocity.Size2D(),Fast=FMath::Clamp(Speed/3500,0.,1.);
    const FVector Back=-Velocity.GetSafeNormal2D();const bool bNear=FVector::DistSquared(Ground,Car->GetActorLocation())<FMath::Square(22000.);
    FOctaneParticle q;q.At=Ground+FVector(0,0,16)+Back*12;double& Debt=Owed[Racer*4+w];
    if(bLoose||bGrass){
        const FLinearColor Dust=bSnow?FLinearColor(.80f,.84f,.90f):bGrass?FLinearColor(.20f,.16f,.09f):DustColor;
        Lay(Trail,Ground,float(FMath::Clamp(.42+Slide*.5,0.,.95)),bSnow?25:22,bSnow?FLinearColor(.42f,.48f,.56f):Dust*.42f,1);
        if(!bNear||Speed<350)return;
        // Low and quick to clear, so the car behind keeps the road in view. Fine dust in the air is paler than the ground it comes from.
        const FLinearColor Haze=bSnow?Dust:FMath::Lerp(Dust,FLinearColor(.62f,.50f,.36f),.45f);
        const int32 n=Due(Debt,(w>1?26:9)*Fast*(.55+Slide*1.4)*(bGrass?.4:1),DeltaSeconds);
        q.Life=bSnow?.9f:1.15f;q.Drag=bSnow?1.8f:2.6f;q.Gravity=bSnow?-240:-35;q.Size=34;q.EndSize=float(bSnow?190:190+140*Fast);q.Color=Haze;q.Strength=float((bSnow?.45:.24)+.16*Slide);q.Velocity=Velocity*.32;
        Spray(EParticle::Smoke,n,q,(Back+FVector(0,0,bSnow?.5:.34)).GetSafeNormal(),.25f,150,float(380+400*Fast));
        if(n&&Dice.FRand()<.35f){q.Life=.8f;q.Drag=.3f;q.Gravity=-980;q.Size=bSnow?5.f:4.5f;q.EndSize=14;q.Color=Dust*.55f;q.Strength=1;q.Velocity=Velocity*.45;Spray(EParticle::Debris,2,q,(Back+FVector(0,0,.8)).GetSafeNormal(),.35f,200,700);}
        return;
    }
    Lay(Trail,Ground,Slide>.14?float(FMath::Clamp(Slide*(1-Wet*.85),0.,.9)):0,w>1?30:26,FLinearColor(.007f,.007f,.008f),0);if(!bNear)return;
    if(Wet>.2&&Speed>700){
        const int32 n=Due(Debt,(w>1?24:7)*Fast*Wet,DeltaSeconds);q.Life=.95f;q.Drag=1.9f;q.Gravity=-90;q.Size=30;q.EndSize=float(170+170*Fast);q.Color=FLinearColor(.50f,.53f,.56f);q.Velocity=Velocity*.42;
        // A low tail that hides the car ahead, but not the view of the player from behind the own car.
        q.Strength=float((Racer?.30:.10)*Wet);
        Spray(EParticle::Smoke,n,q,(Back+FVector(0,0,.45)).GetSafeNormal(),.2f,180,float(400+450*Fast));return;
    }
    if(Slide>.24){
        const int32 n=Due(Debt,34*(Slide-.14)*FMath::Clamp(Speed/900,.45,1.),DeltaSeconds);q.Life=2.f;q.Drag=2.2f;q.Gravity=42;q.Size=30;q.EndSize=float(230+190*Slide);q.Color=FLinearColor(.74f,.75f,.77f);q.Strength=float(.20+.34*Slide);q.Velocity=Velocity*.24;
        Spray(EParticle::Smoke,n,q,(Back+FVector(0,0,.35)).GetSafeNormal(),.4f,40,220);
    }
}
/** Adds one strip from the last point to this one and bends the joint so both ends meet. */
void AOctaneEffects::Lay(FTrail& Trail,const FVector& At,float Strength,float Width,const FLinearColor& Color,float Kind){
    const FVector Move=At-Trail.At;const double Length=Move.Size();if(Strength<=.03f){if(Trail.Strength<=0||Length>SkidStep){Trail.At=At;Trail.Segment=INDEX_NONE;Trail.Strength=0;}if(Trail.Strength<=0)return;}
    if(Length>LongestSkid){Trail.At=At;Trail.Segment=INDEX_NONE;Trail.Strength=Strength;return;}
    if(Length<SkidStep)return;
    const FVector Along=Move/Length;const int32 i=NextSkid;NextSkid=(i+1)%SkidCount;float Bend=0;
    if(Trail.Segment!=INDEX_NONE){Bend=float(FMath::Clamp(FMath::Tan(FMath::Asin(FMath::Clamp(FVector::CrossProduct(Trail.Side,Along).Z,-1.,1.))*.5),-1.,1.)*Width*.5);Skids->SetCustomDataValue(Trail.Segment,4,Bend,true);}
    const float Data[SkidFloats]={float(Along.X),float(Along.Y),float(Along.Z),-Bend,0,Trail.Strength,Strength,float(Now()),Kind,Color.R,Color.G,Color.B};Skids->SetCustomData(i,MakeArrayView(Data));
    Skids->UpdateInstanceTransform(i,FTransform(FRotationMatrix::MakeFromXZ(Along,FVector::UpVector).ToQuat(),Trail.At,FVector(Length/100,Width/100,1)),true,true,true);
    Trail.At=At;Trail.Side=Along;Trail.Strength=Strength;Trail.Segment=Strength>.03f?i:INDEX_NONE;
}
/** Sparks and paint dust while a car slides along a barrier. */
void AOctaneEffects::Scrape(int32 Racer,double DeltaSeconds){
    const Race::Racer& p=Car->Field.Sim.Racers[Racer];if(!p.bScraping||FMath::Abs(p.Speed)<6)return;
    const FTransform Pose=Racer?FTransform(Car->Field.Drawn(Racer,Car->GetAlpha()).Rotation,Car->Field.Drawn(Racer,Car->GetAlpha()).Location):Car->GetActorTransform();const double Side=p.Lat>0?1:-1;
    FOctaneParticle q;q.At=Pose.TransformPosition(FVector(Dice.FRandRange(-90,130),Side*p.V.HalfWidth*100,Dice.FRandRange(25,55)));q.Velocity=Pose.GetRotation().GetForwardVector()*p.Speed*55;q.Life=.55f;q.Gravity=-980;q.Drag=.7f;q.Size=2.4f;q.EndSize=13;q.Color=FLinearColor(1,.46f,.10f);q.Strength=6;
    double Debt=Dice.FRand();Spray(EParticle::Spark,Due(Debt,170*FMath::Clamp(FMath::Abs(p.Speed)/50,.2,1.),DeltaSeconds),q,Pose.TransformVectorNoScale(FVector(-.7,-Side*.55,.45)),.4f,150,750);
    if(Dice.FRand()<DeltaSeconds*9)Flash(q.At,FLinearColor(1,.6f,.25f),.35f,420,.09f);
}
