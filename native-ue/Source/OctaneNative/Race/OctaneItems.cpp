#include "OctaneItems.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "Kismet/GameplayStatics.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Vehicle/OctaneCar.h"
#include "Render/OctaneEffects.h"

namespace {
constexpr int32 MaxBoxes=64,MaxEggs=8,MaxSpikes=180,MaxMissiles=4,MaxArcs=12,StrandsPerArc=3;
constexpr double BoxHeight=95;
const FName PowerName(TEXT("Power")),HitName(TEXT("Hit")),SideName(TEXT("Side")),ColorName(TEXT("Color")),CoreName(TEXT("Core")),SeedName(TEXT("Seed")),DeltaName(TEXT("Delta")),WidthName(TEXT("Width")),JagName(TEXT("Jag"));
const FLinearColor BoltColor(.22f,.42f,1.f),IceColor(.25f,.62f,1.f),ShieldColor(.08f,.45f,1.f),FireColor(1.f,.36f,.07f);
const FTransform Hidden(FQuat::Identity,FVector(0,0,-100000),FVector(.001));
}

AOctaneItems::AOctaneItems(){PrimaryActorTick.bCanEverTick=true;SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));}
double AOctaneItems::Now() const {return GetWorld()->GetTimeSeconds();}
UMaterialInstanceDynamic* AOctaneItems::Look(UStaticMeshComponent& Part) const {return CastChecked<UMaterialInstanceDynamic>(Part.GetMaterial(0));}
FTransform AOctaneItems::PoseOf(int32 Racer) const {if(!Racer)return Car->GetActorTransform();const FRacePose p=Car->Field.Drawn(Racer,Car->GetAlpha());return FTransform(p.Rotation,p.Location);}

void AOctaneItems::Setup(AOctaneCar* InCar,AOctaneEffects* InEffects,bool bIncremental){
    Car=InCar;Effects=InEffects;AddTickPrerequisiteActor(InCar);
    if(!bIncremental)while(!PreparePools()){}
}
bool AOctaneItems::PreparePools(){
    if(bPoolsReady)return true;
    const auto Attach=[this](USceneComponent* c,USceneComponent* Parent){c->SetupAttachment(Parent);AddInstanceComponent(c);c->RegisterComponent();};
    const auto Batch=[&](const TCHAR* Shape,int32 Count,int32 Data,bool bShadow){
        auto* b=NewObject<UInstancedStaticMeshComponent>(this);b->SetStaticMesh(OctaneFx::Mesh(Shape));b->SetCollisionEnabled(ECollisionEnabled::NoCollision);b->SetCastShadow(bShadow);b->SetReceivesDecals(false);b->SetNumCustomDataFloats(Data);Attach(b,GetRootComponent());
        TArray<FTransform> Idle;Idle.Init(Hidden,Count);b->AddInstances(Idle,false,true);return b;
    };
    if(!Boxes){Boxes=Batch(TEXT("ItemBox"),MaxBoxes,0,true);return false;}
    if(!Eggs){Eggs=Batch(TEXT("Egg"),MaxEggs,0,true);return false;}
    if(!Spikes){Spikes=Batch(TEXT("IceSpike"),MaxSpikes,3,true);return false;}
    const auto Part=[&](const TCHAR* Shape,const TCHAR* Surface){auto* c=NewObject<UStaticMeshComponent>(this);c->SetStaticMesh(OctaneFx::Mesh(Shape));c->SetCollisionEnabled(ECollisionEnabled::NoCollision);c->SetReceivesDecals(false);if(Surface){c->SetCastShadow(false);c->SetMaterial(0,UMaterialInstanceDynamic::Create(OctaneFx::Surface(Surface),this));}c->SetVisibility(false);Attach(c,GetRootComponent());return c;};
    const auto Lamp=[&]{auto* l=NewObject<UPointLightComponent>(this);l->SetMobility(EComponentMobility::Movable);l->IntensityUnits=ELightUnits::Candelas;l->SetCastShadows(false);l->SetVolumetricScatteringIntensity(.04f);l->SetVisibility(false);Attach(l,GetRootComponent());return l;};
    if(Missiles.Num()<MaxMissiles){const int32 i=Missiles.Num();Missiles.Add(Part(TEXT("Missile"),nullptr));MissileFlames.Add(Part(TEXT("Plume"),TEXT("M_Plume")));Look(*MissileFlames[i])->SetVectorParameterValue(ColorName,FireColor);Look(*MissileFlames[i])->SetScalarParameterValue(CoreName,.45f);MissileLights.Add(Lamp());MissileLights[i]->SetLightColor(FLinearColor(1,.5f,.18f));MissileLights[i]->SetAttenuationRadius(900);return false;}
    if(Bolts.Num()<MaxArcs*StrandsPerArc){for(int32 i=0;i<6&&Bolts.Num()<MaxArcs*StrandsPerArc;++i){auto* c=Part(TEXT("Bolt"),TEXT("M_Bolt"));c->SetBoundsScale(200);Look(*c)->SetVectorParameterValue(ColorName,BoltColor);Bolts.Add(c);}return false;}
    Arcs.SetNum(MaxArcs);MissileAt.Init(FVector::ZeroVector,MaxMissiles);SmokeOwed.Init(0,MaxMissiles);bPoolsReady=true;return true;
}
void AOctaneItems::MakeGear(FRacerGear& g){
    const auto Attach=[this](USceneComponent* c,USceneComponent* Parent){c->SetupAttachment(Parent);AddInstanceComponent(c);c->RegisterComponent();};
    g.Root=NewObject<USceneComponent>(this);Attach(g.Root,GetRootComponent());
    const auto Part=[&](const TCHAR* Shape,const TCHAR* Surface){auto* c=NewObject<UStaticMeshComponent>(this);c->SetStaticMesh(OctaneFx::Mesh(Shape));c->SetCollisionEnabled(ECollisionEnabled::NoCollision);c->SetReceivesDecals(false);if(Surface){c->SetCastShadow(false);c->SetMaterial(0,UMaterialInstanceDynamic::Create(OctaneFx::Surface(Surface),this));}c->SetVisibility(false);Attach(c,g.Root);return c;};
    const auto Lamp=[&](bool bShadow){auto* l=NewObject<UPointLightComponent>(this);l->SetMobility(EComponentMobility::Movable);l->IntensityUnits=ELightUnits::Candelas;l->SetCastShadows(bShadow);l->SetVolumetricScatteringIntensity(.04f);l->SetSourceRadius(18);l->SetVisibility(false);Attach(l,g.Root);return l;};
    for(int32 i=0;i<4;++i){auto* c=Part(TEXT("Plume"),TEXT("M_Plume"));Look(*c)->SetScalarParameterValue(CoreName,i%2?1.f:0.f);Look(*c)->SetScalarParameterValue(SeedName,float(Dice.FRand()*9));g.Plumes.Add(c);}
    // Only the player's own jet needs a shadow casting light.
    g.JetLight=Lamp(Gear.IsEmpty());g.Shield=Part(TEXT("Bubble"),TEXT("M_Shield"));g.AuraLight=Lamp(false);g.Ice=Part(TEXT("IceShell"),nullptr);
    const int32 Index=Gear.Num();
    for(int32 i=0;i<(Index?1:2);++i){
        auto* l=NewObject<USpotLightComponent>(this);l->SetMobility(EComponentMobility::Movable);l->bUseInverseSquaredFalloff=false;l->SetLightFalloffExponent(2);l->SetCastShadows(Index==0);l->SetOuterConeAngle(30);l->SetInnerConeAngle(0);l->SetAttenuationRadius(9000);l->SetLightColor(FLinearColor(1,.95f,.86f));l->SetVolumetricScatteringIntensity(.1f);l->bAffectTranslucentLighting=false;l->SetupAttachment(g.Root);AddInstanceComponent(l);l->SetVisibility(false);l->RegisterComponent();g.HeadLamps.Add(l);
    }

}
bool AOctaneItems::PrepareGrid(int32 Count){
    if(!PreparePools())return false;
    if(Gear.Num()<Count){FRacerGear g;MakeGear(g);Gear.Add(MoveTemp(g));}
    return Gear.Num()>=Count;
}
void AOctaneItems::Reset(){
    const int32 Count=int32(Car->Field.Sim.Racers.size());while(!PrepareGrid(Count)){}
    for(FRacerGear& g:Gear){g.ShieldPower=g.JetPower=g.IcePower=0;for(auto& c:g.Plumes)c->SetVisibility(false);g.JetLight->SetVisibility(false);g.Shield->SetVisibility(false);g.AuraLight->SetVisibility(false);g.Ice->SetVisibility(false);for(auto& l:g.HeadLamps)l->SetVisibility(false);}
    for(FArc& a:Arcs)a.Start=-1e9;for(int32 i=0;i<MaxSpikes;++i)Spikes->UpdateInstanceTransform(i,Hidden,true,true,true);
}

void AOctaneItems::Strike(const FArc& Arc){Arcs[NextArc]=Arc;Arcs[NextArc].Start=Now();NextArc=(NextArc+1)%Arcs.Num();}
void AOctaneItems::Show(const std::vector<Race::Event>& Events){
    if(!bPoolsReady)return;
    using T=Race::Event::Type;const FVector Up=FVector::UpVector;
    for(const Race::Event& e:Events){
        const FVector At=OctaneSpace::Point(e.At);const int32 Count=int32(Car->Field.Sim.Racers.size());if(e.A>=Count||e.B>=Count)continue;const FTransform Pose=PoseOf(e.A);const FVector Body=Pose.GetLocation()+Up*55;FOctaneParticle p;p.At=At;const bool bMine=e.A==0;
        const FVector Travel=OctaneSpace::Point(Car->Field.Sim.RigidOf(Car->Field.Sim.Racers[e.A]).Velocity);
        switch(e.What){
        case T::Crash:{
            const float k=float(FMath::Clamp(e.Force/12,.15,1.4));p.Velocity=Travel*.5;p.Life=.6f;p.Gravity=-980;p.Drag=.6f;p.Size=2.6f;p.EndSize=14;p.Color=FLinearColor(1,.5f,.12f);p.Strength=7;Effects->Spray(EParticle::Spark,int32(46*k),p,Up,.8f,200,1000*k+300);
            if(e.Force>4){p.Life=1.5f;p.Size=8;p.EndSize=60;p.Color=FLinearColor(.02f,.02f,.022f);p.Strength=1;Effects->Spray(EParticle::Debris,int32(11*k),p,Up,.7f,200,800*k+200);p.Life=1.3f;p.Gravity=30;p.Drag=2;p.Size=30;p.EndSize=210;p.Color=FLinearColor(.45f,.45f,.46f);p.Strength=.34f;Effects->Spray(EParticle::Smoke,int32(6*k),p,Up,.7f,60,260);}
            Effects->Flash(At+Up*20,FLinearColor(1,.62f,.3f),.7f*k,600,.12f);if(bMine||e.B==0)Car->Kick(k);break;}
        case T::Land:
            p.At=Pose.GetLocation()+Up*15;p.Velocity=Travel*.45;p.Life=1.5f;p.Drag=2.4f;p.Size=50;p.EndSize=330;p.Color=Car->GetTrack().Road==Simcade::RoadKind::Asphalt?FLinearColor(.5f,.5f,.5f):Car->GetTrack().Road==Simcade::RoadKind::Snow?FLinearColor(.8f,.84f,.9f):Effects->DustColor;p.Strength=.6f;
            Effects->Spray(EParticle::Smoke,int32(FMath::Min(18.,4+e.Force*2)),p,Up,.95f,90,420);if(bMine)Car->Kick(FMath::Min(1.,e.Force*.14));break;
        case T::ItemFired:{
            const FLinearColor c=OctaneFx::Srgb(Race::SpecOf(Car->Field.Sim.Racers[e.A].Item.Firing).Color);const auto& v=Car->Field.Sim.Racers[e.A].V;p.At=Pose.TransformPosition(FVector(-v.ExhaustZ*100,0,FMath::Max(v.ExhaustY,.38)*100));p.Velocity=Travel*.8;
            p.Life=.4f;p.Drag=3;p.Size=36;p.EndSize=190;p.Color=c;p.Strength=1.5f;Effects->Spray(EParticle::Fire,9,p,-Pose.GetRotation().GetForwardVector(),.4f,200,900);Effects->Flash(p.At,c,1.6f,1300,.35f,bMine);if(bMine)Car->Kick(.55);break;}
        case T::EggDropped:p.At=At;p.Life=.7f;p.Size=20;p.EndSize=120;p.Color=FLinearColor(.9f,.85f,.7f);p.Strength=.4f;p.Velocity=Travel*.5;Effects->Spray(EParticle::Smoke,5,p,Up,.8f,40,160);break;
        case T::EggHit:{
            p.At=Pose.GetLocation()+Up*30;p.Velocity=Travel*.35;p.Life=1.7f;p.Drag=.5f;p.Gravity=-980;p.Size=100;p.EndSize=26;p.Color=FLinearColor(.86f,.62f,.30f);p.Strength=1;Effects->Spray(EParticle::Shell,14,p,Up,.75f,180,620);
            p.Life=.8f;p.Size=5;p.EndSize=20;p.Color=FLinearColor(1,.45f,.02f);Effects->Spray(EParticle::Debris,26,p,Up,.8f,150,520);Effects->Mark(EMark::Yolk,Pose.GetLocation(),125,45,Dice.FRand()*360);if(bMine)Car->Kick(.8);break;}
        case T::JetHit:p.At=Body;p.Velocity=Travel*.8;p.Life=.6f;p.Drag=2;p.Size=50;p.EndSize=230;p.Color=FireColor;p.Strength=1.2f;Effects->Spray(EParticle::Fire,9,p,Up,.9f,60,300);p.Life=1.2f;p.Gravity=200;p.Color=FLinearColor(.07f,.065f,.06f);p.Strength=.5f;Effects->Spray(EParticle::Smoke,7,p,Up,.9f,60,260);if(bMine)Car->Kick(.6);break;
        case T::PowerCast:{
            const auto Type=Race::PowerOf(Car->Field.Sim.Racers[e.A].Model).Type;if(Type==Race::PowerType::Ice)IceWave(e.A);
            if(Type==Race::PowerType::Missile){p.At=Body;p.Velocity=Travel*.7;p.Life=1.2f;p.Drag=2.4f;p.Size=34;p.EndSize=220;p.Color=FLinearColor(.6f,.6f,.6f);p.Strength=.55f;Effects->Spray(EParticle::Smoke,10,p,-Pose.GetRotation().GetForwardVector(),.5f,150,600);Effects->Flash(Body,FLinearColor(1,.55f,.2f),1.3f,900,.25f);}
            if(bMine)Car->Kick(.4);break;}
        case T::Arc:
            Strike({e.A,e.B,FVector::ZeroVector,FVector::ZeroVector,0,.62f,40,true});Effects->Flash(Body+Up*40,BoltColor,1.8f,1700,.4f,true);
            {const FVector To=PoseOf(e.B).GetLocation()+Up*60;Effects->Flash(To+Up*30,BoltColor,2.6f,1500,.5f);Effects->Flash((Body+To)*.5+Up*60,BoltColor,2.6f,1800,.45f);Effects->Blast(To,BoltColor,210,.3f,false);p.At=To;p.Velocity=Travel*.7;p.Life=.7f;p.Gravity=-700;p.Drag=.8f;p.Size=2.4f;p.EndSize=13;p.Color=FLinearColor(.35f,.55f,1);p.Strength=8;Effects->Spray(EParticle::Spark,54,p,Up,.9f,250,1100);}break;
        case T::PowerHit:{
            const auto Type=Race::PowerOf(Car->Field.Sim.Racers[e.B].Model).Type;
            if(Type==Race::PowerType::Missile)Explosion(e.A);
            else if(Type==Race::PowerType::Ice){p.At=Body;p.Velocity=Travel*.4;p.Life=1.3f;p.Gravity=-600;p.Drag=.5f;p.Size=7;p.EndSize=60;p.Color=FLinearColor(.62f,.84f,.97f);p.Strength=1;Effects->Spray(EParticle::Debris,24,p,Up,.9f,120,480);p.Life=1.8f;p.Gravity=-30;p.Drag=2;p.Size=60;p.EndSize=260;p.Color=FLinearColor(.75f,.88f,1.f);p.Strength=.5f;Effects->Spray(EParticle::Smoke,9,p,Up,.95f,60,260);Effects->Flash(Body,IceColor,1.2f,900,.4f);}
            if(bMine)Car->Kick(1);break;}
        case T::PowerBlocked:p.At=Body;p.Velocity=Travel;p.Life=.6f;p.Gravity=-300;p.Size=2.4f;p.EndSize=12;p.Color=ShieldColor;p.Strength=7;Effects->Spray(EParticle::Spark,40,p,Up,1.f,300,900);Effects->Flash(Body+Up*40,ShieldColor,1.5f,1200,.35f);if(bMine)Car->Kick(.3);break;
        case T::MissileMissed:break;
        case T::BoxTaken:
            p.At=At+Up*BoxHeight;p.Velocity=Travel*.55;p.Life=.75f;p.Gravity=-420;p.Drag=1.4f;p.Size=2.8f;p.EndSize=13;p.Color=FLinearColor(.1f,.7f,1);p.Strength=7;Effects->Spray(EParticle::Spark,60,p,Up,.95f,220,900);p.Life=1.2f;p.Size=9;p.EndSize=95;p.Color=FLinearColor(.03f,.10f,.15f);p.Strength=1;Effects->Spray(EParticle::Debris,16,p,Up,.9f,150,620);
            Effects->Blast(p.At,FLinearColor(.1f,.65f,1),190,.34f);Effects->Flash(p.At,FLinearColor(.15f,.65f,1),1.2f,900,.3f);if(bMine)Car->Kick(.25);break;
        case T::Rescue:p.At=Body;p.Life=1;p.Size=60;p.EndSize=260;p.Color=FLinearColor(.7f,.75f,.8f);p.Strength=.35f;Effects->Spray(EParticle::Smoke,8,p,Up,1.f,60,240);break;
        default:break;
        }
    }
}
void AOctaneItems::Explosion(int32 Target){
    const FVector At=PoseOf(Target).GetLocation();Effects->Explode(At+FVector(0,0,8),FLinearColor(1,.52f,.16f),1);
    const double Near=FVector::Dist(At,Car->GetActorLocation());if(Target&&Near<6000)Car->Kick(1.1*(1-Near/6000));
}
/** Crystals break out of the road in widening rings around the car. */
void AOctaneItems::IceWave(int32 Racer){
    const FTransform Pose=PoseOf(Racer);const auto& Track=Car->GetTrack();const FVector Center=Pose.GetLocation();const double t=Now(),Range=FMath::Min(Race::PowerOf(Car->Field.Sim.Racers[Racer].Model).Range,20.)*100;
    for(int32 Ring=0;Ring<4;++Ring){
        const double Radius=Range*(.24+Ring*.22);const int32 Count=9+Ring*4;
        for(int32 k=0;k<Count;++k){
            const double a=2*UE_DOUBLE_PI*(k+Dice.FRand()*.7)/Count,r=Radius*Dice.FRandRange(.9,1.12);const FVector Flat=Center+FVector(FMath::Cos(a)*r,FMath::Sin(a)*r,0);
            const auto Road=Track.Locate(Flat.X/100,Flat.Y/100,Car->GetStation());const auto& s=Track.At(Road.Index);if(FMath::Abs(Road.Lateral)>(Road.Lateral<0?s.BarrierLeft:s.BarrierRight)-.4)continue;
            const double High=Dice.FRandRange(.55,1.25)*(1-.1*Ring);const float Data[3]={float(t+r/3600),float(Dice.FRandRange(1.3f,2.f)),float(High)};
            Spikes->SetCustomData(NextSpike,MakeArrayView(Data));Spikes->UpdateInstanceTransform(NextSpike,FTransform(FRotator(Dice.FRandRange(-9,9),Dice.FRand()*360,Dice.FRandRange(-9,9)),FVector(Flat.X,Flat.Y,(Road.RoadZ+Track.SurfaceOffset(s,Road.Lateral))*100-6),FVector(High*Dice.FRandRange(.8,1.1),High*Dice.FRandRange(.8,1.1),High)),true,true,true);NextSpike=(NextSpike+1)%MaxSpikes;
        }
    }
    Effects->Mark(EMark::Frost,Center,float(Range*.95),7,Dice.FRand()*360);Effects->Blast(Center+FVector(0,0,25),IceColor,float(Range*1.05),.7f,true,.1f);Effects->Flash(Center+FVector(0,0,120),IceColor,2.2f,float(Range*1.3),.8f,true);
    FOctaneParticle p;p.At=Center+FVector(0,0,30);p.Life=2.2f;p.Drag=1.7f;p.Gravity=-12;p.Size=70;p.EndSize=420;p.Color=FLinearColor(.72f,.87f,1);p.Strength=.55f;
    for(int32 k=0;k<30;++k){const double a=2*UE_DOUBLE_PI*k/30;p.Velocity=FVector(FMath::Cos(a),FMath::Sin(a),.12)*Range*Dice.FRandRange(1.2,1.9);Effects->Emit(EParticle::Smoke,p);}
    p.Life=1.1f;p.Gravity=-500;p.Size=6;p.EndSize=40;p.Color=FLinearColor(.65f,.87f,1);p.Strength=1;Effects->Spray(EParticle::Debris,40,p,FVector::UpVector,.95f,300,1300);
}

void AOctaneItems::DrawBoxes(){
    const auto& List=Car->Field.Sim.Boxes;const double t=Now();const auto& Track=Car->GetTrack();
    for(int32 i=0;i<MaxBoxes;++i){
        if(i>=int32(List.size())||List[i].Wait>.35){Boxes->UpdateInstanceTransform(i,Hidden,true,i==MaxBoxes-1,true);continue;}
        const auto& b=List[i];const FVector At=OctaneSpace::Point(b.At);const auto Road=Track.Locate(At.X/100,At.Y/100,int32(Race::ToCircuit(Track,b.S)/Track.Step));const double Grow=1-FMath::Square(b.Wait/.35);
        Boxes->UpdateInstanceTransform(i,FTransform(FRotator(9*FMath::Sin(t*1.1+i),t*62+i*37,7*FMath::Cos(t*.9+i)),FVector(At.X,At.Y,Road.RoadZ*100+BoxHeight+9*FMath::Sin(t*2.1+i*1.7)),FVector(FMath::Max(.01,Grow))),true,i==MaxBoxes-1,Grow<1);
    }
}
void AOctaneItems::DrawEggs(){
    const auto& List=Car->Field.Sim.Eggs;
    for(int32 i=0;i<MaxEggs;++i){
        if(i>=int32(List.size())){Eggs->UpdateInstanceTransform(i,Hidden,true,i==MaxEggs-1,true);continue;}
        const auto& e=List[i];const FQuat Yaw(FVector::UpVector,-e.Yaw);const double Rock=e.Landed()?FMath::Sin(e.Age()*7)*.16*FMath::Exp(-e.Age()*.4):0;
        // The simulated point is the middle of the egg; the mesh stands on its end.
        const FQuat Turn=Yaw*FQuat(FVector::RightVector,-e.Turn)*FQuat(FVector::ForwardVector,Rock);Eggs->UpdateInstanceTransform(i,FTransform(Turn,OctaneSpace::Point(e.At)-Turn.RotateVector(FVector(0,0,46))),true,i==MaxEggs-1);
    }
}
void AOctaneItems::DrawMissiles(double DeltaSeconds){
    const auto& Race=Car->Field.Sim;const auto& List=Race.Special.Missiles;const auto& Track=Car->GetTrack();
    for(int32 i=0;i<MaxMissiles;++i){
        const bool bOn=i<int32(List.size());Missiles[i]->SetVisibility(bOn);MissileFlames[i]->SetVisibility(bOn);MissileLights[i]->SetVisibility(bOn);if(!bOn){MissileAt[i]=FVector::ZeroVector;continue;}
        // It closes the gap to its target in the flight time, climbs first and dives at the end.
        const auto& m=List[i];const auto& Target=Race.Racers[m.Target];const double t=FMath::Clamp(m.Age/m.Duration,0.,1.),s=Target.S-m.Gap*(1-t),Lat=FMath::Lerp(m.Lat,Target.Lat,FMath::SmoothStep(.1,.9,t));
        const auto Pose=Race.Road.At(s,Lat);FVector At=OctaneSpace::Point(Pose.Pos);At.Z=Track.Locate(At.X/100,At.Y/100,int32(Race::ToCircuit(Track,FMath::Fmod(s+Track.Length,Track.Length))/Track.Step)).RoadZ*100+85+230*FMath::Sin(UE_DOUBLE_PI*FMath::Pow(t,.75))*(1-t*.35);
        const FVector Old=MissileAt[i].IsZero()?At-FVector(FMath::Cos(Pose.Yaw),-FMath::Sin(Pose.Yaw),-.25)*50:MissileAt[i];const FVector Move=At-Old;if(Move.SizeSquared()<1){continue;}
        const FQuat Turn=FRotationMatrix::MakeFromX(Move.GetSafeNormal()).ToQuat()*FQuat(FVector::ForwardVector,Now()*5);Missiles[i]->SetWorldTransform(FTransform(Turn,At,FVector(1.15)));MissileFlames[i]->SetWorldTransform(FTransform(Turn,At-Move.GetSafeNormal()*80,FVector(2.1+.35*FMath::Sin(Now()*61),.17,.17)));
        MissileLights[i]->SetWorldLocation(At-Move.GetSafeNormal()*110);MissileLights[i]->SetIntensity(Effects->Candela(1.5f));
        FOctaneParticle p;p.Life=1.35f;p.Drag=4.5f;p.Gravity=60;p.Size=54;p.EndSize=200;p.Color=FLinearColor(.72f,.72f,.73f);p.Strength=.5f;const int32 n=FMath::Clamp(int32(Move.Size()/26),1,40);
        for(int32 k=0;k<n;++k){p.At=FMath::Lerp(Old,At,(k+Dice.FRand())/n)-Move.GetSafeNormal()*90;p.Velocity=Dice.VRand()*40-Move.GetSafeNormal()*900;Effects->Emit(EParticle::Smoke,p);if(k%3==0){auto q=p;q.Life=.4f;q.Gravity=-500;q.Size=2.2f;q.EndSize=12;q.Color=FireColor;q.Strength=6;q.Velocity=Dice.VRand()*220-Move.GetSafeNormal()*300;Effects->Emit(EParticle::Spark,q);}}
        MissileAt[i]=At;
    }
}
void AOctaneItems::DrawBolts(){
    const double t=Now();
    for(int32 i=0;i<Arcs.Num();++i){
        const FArc& a=Arcs[i];const double Age=(t-a.Start)/a.Seconds;const bool bOn=Age>=0&&Age<1;
        for(int32 k=0;k<StrandsPerArc;++k){
            auto* c=Bolts[i*StrandsPerArc+k].Get();c->SetVisibility(bOn);if(!bOn)continue;
            FVector A=a.A,B=a.B;if(a.bCars){A=PoseOf(a.From).TransformPosition(FVector(60,0,95));B=PoseOf(a.To).TransformPosition(FVector(0,(k-1)*45,55+k*12));}
            c->SetWorldLocation(A);auto* m=Look(*c);const FVector d=B-A;m->SetVectorParameterValue(DeltaName,FLinearColor(float(d.X),float(d.Y),float(d.Z)));m->SetScalarParameterValue(SeedName,float(i*3+k));m->SetScalarParameterValue(WidthName,a.Width*(k?.3f:1.f));m->SetScalarParameterValue(JagName,a.bCars?(k?.17f:.085f):.34f);m->SetScalarParameterValue(PowerName,float(FMath::Square(1-Age))*(k?.6f:1.9f));
        }
    }
}
void AOctaneItems::DrawGear(int32 Index,double DeltaSeconds){
    FRacerGear& g=Gear[Index];const Race::Racer& p=Car->Field.Sim.Racers[Index];const FTransform Pose=PoseOf(Index);g.Root->SetWorldTransform(Pose);const auto Ease=[DeltaSeconds](double Rate){return float(1-FMath::Exp(-DeltaSeconds*Rate));};const double t=Now();
    const FVector Forward=Pose.GetRotation().GetForwardVector(),Travel=OctaneSpace::Point(Car->Field.Sim.RigidOf(p).Velocity);const auto& Spec=Race::SpecOf(p.Item.Firing);
    // Jets
    const bool bJet=p.Item.Active>0&&!Spec.bEgg;g.JetPower=FMath::Lerp(g.JetPower,bJet?float(FMath::Min(1.,p.Item.Active*4)):0.f,Ease(bJet?22:12));const bool bLit=g.JetPower>.02f;const FLinearColor Hue=OctaneFx::Srgb(Spec.Color);const int32 Pipes=p.V.ExhaustX>.01?2:1;
    for(int32 i=0;i<g.Plumes.Num();++i){
        auto* c=g.Plumes[i].Get();const int32 Pipe=i/2;const bool bCore=i%2!=0,bOn=bLit&&Pipe<Pipes;c->SetVisibility(bOn);if(!bOn)continue;
        const double Flicker=.93+.07*FMath::Sin(t*47+i*2)+.05*FMath::Sin(t*83+Pipe),Long=Spec.Reach*(bCore?.42:.8)*g.JetPower*Flicker,Wide=(Pipes>1?.22:.31)*(bCore?.34:1)*(.6+.4*g.JetPower);
        c->SetRelativeLocation(FVector(-p.V.ExhaustZ*100+6,Pipes>1?(Pipe?1:-1)*p.V.ExhaustX*100:0,FMath::Max(p.V.ExhaustY,.34)*100));c->SetRelativeRotation(FRotator(-2.5,FMath::Sin(t*9+Pipe)*1.2,0));c->SetRelativeScale3D(FVector(Long,Wide,Wide));
        auto* m=Look(*c);m->SetVectorParameterValue(ColorName,Hue);m->SetScalarParameterValue(PowerName,g.JetPower*(bCore?2.4f:.85f));
    }
    g.JetLight->SetVisibility(bLit);
    if(bLit){
        g.JetLight->SetRelativeLocation(FVector(-p.V.ExhaustZ*100-130,0,75));g.JetLight->SetLightColor(Hue);g.JetLight->SetAttenuationRadius(1300);g.JetLight->SetIntensity(Effects->Candela(1.5f)*g.JetPower*float(.9+.1*FMath::Sin(t*57)));
        const FVector Nozzle=Pose.TransformPosition(FVector(-p.V.ExhaustZ*100-40,0,FMath::Max(p.V.ExhaustY,.34)*100));FOctaneParticle q;q.At=Nozzle;q.Velocity=Travel*.75-Forward*500;q.Life=.55f;q.Gravity=-350;q.Drag=1.2f;q.Size=2.2f;q.EndSize=13;q.Color=Hue;q.Strength=6;
        g.SparkDebt+=60*DeltaSeconds*g.JetPower;for(;g.SparkDebt>=1;--g.SparkDebt)Effects->Spray(EParticle::Spark,1,q,-Forward,.45f,150,800);
        // Straight from behind a cone of flame is only rings, so small puffs fill it there. From the side they would hide the jet.
        const auto* Eye=UGameplayStatics::GetPlayerCameraManager(this,0);const double Behind=Eye?FMath::SmoothStep(.80,.95,FVector::DotProduct((Nozzle-Eye->GetCameraLocation()).GetSafeNormal(),Forward)):0;
        FOctaneParticle f;f.Velocity=Travel-Forward*1150;f.Life=.13f;f.Drag=1;f.Size=float(11+6*g.JetPower);f.EndSize=30;f.Color=Hue;f.Strength=float(.24*Behind);
        g.FlameDebt+=70*DeltaSeconds*g.JetPower*Behind;for(;g.FlameDebt>=1;--g.FlameDebt)for(int32 i=0;i<Pipes;++i){f.At=Pose.TransformPosition(FVector(-p.V.ExhaustZ*100-10,Pipes>1?(i?1:-1)*p.V.ExhaustX*100:0,FMath::Max(p.V.ExhaustY,.34)*100));Effects->Spray(EParticle::Fire,1,f,-Forward,.08f,0,220);}
        q.At=Nozzle-Forward*Spec.Reach*55;q.Velocity=Travel*.45-Forward*250;q.Life=1.5f;q.Gravity=70;q.Drag=1.9f;q.Size=46;q.EndSize=230;q.Color=FLinearColor(.10f,.10f,.10f);q.Strength=.14f;g.SmokeDebt+=22*DeltaSeconds*g.JetPower;for(;g.SmokeDebt>=1;--g.SmokeDebt)Effects->Spray(EParticle::Smoke,1,q,FVector::UpVector,.7f,30,160);
    }
    // Shield
    const FVector Half(p.V.Length*66,p.V.Width*82,FMath::Max(p.V.Height*110,135.));g.ShieldPower=FMath::Lerp(g.ShieldPower,p.Power.Shield>0?float(FMath::Min(1.,p.Power.Shield*2.5)):0.f,Ease(p.Power.Shield>0?14:9));const bool bShield=g.ShieldPower>.02f;g.Shield->SetVisibility(bShield);
    if(bShield){auto* m=Look(*g.Shield);g.Shield->SetRelativeLocation(FVector((p.V.Nose-p.V.Tail)*50,0,p.V.Height*42));g.Shield->SetRelativeScale3D(Half/100*(.86+.14*g.ShieldPower)*(1+.03*FMath::Sin(t*5)));m->SetScalarParameterValue(PowerName,g.ShieldPower);m->SetScalarParameterValue(HitName,float(p.Power.Pulse/.42));}
    // Ice around a frozen car, and the light of shield, ice and shock
    g.IcePower=FMath::Lerp(g.IcePower,p.Power.Ice>0?float(FMath::Min(1.,p.Power.Ice*2)):0.f,Ease(p.Power.Ice>0?16:5));const bool bIce=g.IcePower>.03f;g.Ice->SetVisibility(bIce);if(bIce){g.Ice->SetRelativeLocation(FVector((p.V.Nose-p.V.Tail)*50,0,-4));g.Ice->SetRelativeScale3D(FVector(p.V.Length/5.1*.98,p.V.Width/2.1*1.02,FMath::Max(.02f,g.IcePower)*FMath::Clamp(p.V.Height*.75,.7,1.4)));}
    const bool bShock=p.Power.Shock>0,bAura=bShield||bIce||bShock;g.AuraLight->SetVisibility(bAura);if(bAura){g.AuraLight->SetRelativeLocation(FVector(0,0,150));g.AuraLight->SetLightColor(bShock?BoltColor:bShield?ShieldColor:IceColor);g.AuraLight->SetAttenuationRadius(800);g.AuraLight->SetIntensity(Effects->Candela(.55f)*(bShock?Dice.FRandRange(.2f,1.5f):FMath::Max(g.ShieldPower,g.IcePower)));}
    if(bShock&&(g.ArcWait-=DeltaSeconds)<=0){
        // Small arcs jump over the dead car until its power is back.
        g.ArcWait=.07;const auto Spot=[&]{return Pose.TransformPosition(FVector(Dice.FRandRange(-p.V.Tail,p.V.Nose)*85,Dice.FRandRange(-1,1)*p.V.HalfWidth*105,Dice.FRandRange(12,float(p.V.Height*85))));};Strike({0,0,Spot(),Spot(),0,.15f,8,false});
        FOctaneParticle q;q.At=Spot();q.Velocity=Travel*.8;q.Life=.5f;q.Gravity=-800;q.Size=2;q.EndSize=11;q.Color=FLinearColor(.4f,.6f,1);q.Strength=7;Effects->Spray(EParticle::Spark,4,q,FVector::UpVector,.9f,120,480);
    }
    DrawLamps(g,Index);
}
/** Head lamps light the road at night, as strong as the camera of the moment needs. A lamp 60 cm above the road burns out the first metre
    and leaves the rest dark, so the beam starts three metres ahead of the nose, a little higher, and loses strength evenly over its reach.
    Single seaters have no lamps: they only get them where nothing else lights the road. */
void AOctaneItems::DrawLamps(FRacerGear& g,int32 Index){
    const auto& p=Car->Field.Sim.Racers[Index];const auto& v=p.V;const bool bFormula=p.Model==Race::Kind::McLaren||p.Model==Race::Kind::F1;
    const bool bOn=Effects->Night>.05&&!(bFormula&&Effects->bLitRoad);
    const double Lux=(Index?40:22)*Effects->White*Effects->Night*(Effects->bLitRoad?.45:1);
    for(int32 i=0;i<g.HeadLamps.Num();++i){auto* l=g.HeadLamps[i].Get();l->SetVisibility(bOn);if(!bOn)continue;const double Side=Index?0:i?1:-1;l->SetRelativeLocation(FVector(v.Nose*100+300,Side*v.HalfWidth*62,120));l->SetRelativeRotation(FRotator(-4,Side*3,0));l->SetIntensity(float(Lux));}
}
void AOctaneItems::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if(!bPoolsReady||!Car||!Effects)return;const double dt=FMath::Min(double(DeltaSeconds),.1);
    const int32 Count=FMath::Min(Gear.Num(),int32(Car->Field.Sim.Racers.size()));DrawBoxes();DrawEggs();DrawMissiles(dt);for(int32 i=0;i<Count;++i)DrawGear(i,dt);DrawBolts();
}
