#include "OctaneFloods.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Render/OctaneEffects.h"
#include "Simcade/Circuit.h"
#include "UObject/UObjectIterator.h"

namespace {
const FLinearColor MastColor(.90f,.95f,1),PostColor(1,.80f,.52f),ScreenColor(.12f,.48f,.88f),BridgeColor(.62f,.80f,1);
constexpr double MastGap=55,MastLamp=17.4,MastBehindBarrier=2.8,BridgeGap=26;// metres
/** Lamp strength (candela) that shows a grey surface at this distance (m) as this share of picture white. */
float CandelaFor(double White,double Share,double Distance){return float(White*Share*PI/.18*Distance*Distance);}
}

AOctaneFloods::AOctaneFloods(){PrimaryActorTick.bCanEverTick=true;SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));}
void AOctaneFloods::Setup(const Simcade::Circuit& Track,double White){while(!Prepare(Track,White)){}}
bool AOctaneFloods::Prepare(const Simcade::Circuit& Track,double White){
    if(PrepareStage==0){
        SetActorHiddenInGame(true);SetActorTickEnabled(false);
        const auto Glow=[&](const FLinearColor& c,float Power){auto* m=UMaterialInstanceDynamic::Create(OctaneFx::Surface(TEXT("M_NightGlow")),this);m->SetVectorParameterValue(TEXT("Color"),c);m->SetScalarParameterValue(TEXT("Power"),Power);Glows.Add(m);};
        Glow(MastColor,9);Glow(ScreenColor,.8f);
        Masts=NewObject<UInstancedStaticMeshComponent>(this);Masts->SetStaticMesh(Cast<UStaticMesh>(OctaneFx::Asset(TEXT("/Game/Generated/Props/LightMast.LightMast"))));Masts->SetCollisionEnabled(ECollisionEnabled::NoCollision);Masts->SetupAttachment(GetRootComponent());AddInstanceComponent(Masts);Masts->RegisterComponent();
        ++PrepareStage;return false;
    }
    if(PrepareStage==1){AddProps(White);++PrepareStage;return false;}
    if(PrepareStage==2){AddMasts(Track,White);++PrepareStage;return false;}
    if(PrepareStage==3){AddBridge(Track,White);++PrepareStage;return false;}
    if(PrepareStage==4){
        for(int32 j=0;j<4&&Lights.Num()<WithShadows+Plain;++j){
            const int32 i=Lights.Num();
            auto* l=NewObject<USpotLightComponent>(this);l->SetMobility(EComponentMobility::Movable);l->IntensityUnits=ELightUnits::Candelas;l->SetCastShadows(i<WithShadows);l->SetSourceRadius(20);l->SetVolumetricScatteringIntensity(.15f);l->SetVisibility(false);
            l->SetupAttachment(GetRootComponent());AddInstanceComponent(l);l->RegisterComponent();Lights.Add(l);Held.Add(INDEX_NONE);
        }
        if(Lights.Num()<WithShadows+Plain)return false;
        ++PrepareStage;
        UE_LOG(LogTemp,Display,TEXT("Night lights: %d lamps along the circuit, %d of them on added masts"),Lamps.Num(),Masts->GetInstanceCount());
    }
    return true;
}
void AOctaneFloods::AddMast(const FTransform& Pose,double White){
    const FVector Out=Pose.GetRotation().GetForwardVector();Lamps.Add({Pose.TransformPosition(FVector(60,0,MastLamp*100)),(Out-FVector(0,0,1.15)).GetSafeNormal(),MastColor,CandelaFor(White,.27,24),75,7500});
}
/** The masts, posts and screens that the circuit already has. */
void AOctaneFloods::AddProps(double White){
    for(TObjectIterator<UInstancedStaticMeshComponent> i;i;++i){
        if(i->GetWorld()!=GetWorld()||*i==Masts||!i->GetStaticMesh())continue;const FString Name=i->GetStaticMesh()->GetName();
        const bool bMast=Name==TEXT("LightMast"),bPost=Name==TEXT("MarshalPost"),bScreen=Name==TEXT("BigScreen");if(!bMast&&!bPost&&!bScreen)continue;
        for(int32 k=0;k<i->GetNumMaterials();++k){
            auto* m=i->GetMaterial(k);const FString Look=m?m->GetName():FString();const int32 g=Look==TEXT("M_Lamp")?0:Look==TEXT("M_Screen")?1:INDEX_NONE;if(g!=INDEX_NONE)Swaps.Add({*i,k,m,Glows[g].Get()});
        }
        for(int32 k=0;k<i->GetInstanceCount();++k){
            FTransform Pose;i->GetInstanceTransform(k,Pose,true);const FVector Out=Pose.GetRotation().GetForwardVector();
            if(bMast)AddMast(Pose,White);
            else if(bPost)Lamps.Add({Pose.TransformPosition(FVector(135,0,330)),(Out-FVector(0,0,.42)).GetSafeNormal(),PostColor,CandelaFor(White,.22,9),66,3200});
            else Lamps.Add({Pose.TransformPosition(FVector(60,0,460)),(Out-FVector(0,0,.35)).GetSafeNormal(),ScreenColor,CandelaFor(White,.16,12),75,3600});
        }
    }
}
TArray<FSphere> AOctaneFloods::Obstacles() const {
    TArray<FSphere> List;
    for(TObjectIterator<UInstancedStaticMeshComponent> i;i;++i){
        if(i->GetWorld()!=GetWorld()||*i==Masts||!i->GetStaticMesh())continue;const FBoxSphereBounds b=i->GetStaticMesh()->GetBounds();if(b.BoxExtent.Z*2<140)continue;
        for(int32 k=0;k<i->GetInstanceCount();++k){FTransform Pose;i->GetInstanceTransform(k,Pose,true);List.Emplace(Pose.GetLocation(),FMath::Clamp(b.BoxExtent.Size2D()*Pose.GetScale3D().X*.35,150.,500.));}
    }
    for(TActorIterator<AStaticMeshActor> i(GetWorld());i;++i)if(auto* c=i->GetStaticMeshComponent();c&&c->GetStaticMesh()&&c->GetStaticMesh()->GetName().StartsWith(TEXT("Gallery")))List.Emplace(c->Bounds.Origin,c->Bounds.BoxExtent.Size2D()+200);
    return List;
}
/** More of the same masts behind the barrier, in turn on both sides, where the circuit has none. They only stand there at night, out of
    reach of any car, and move along the barrier when their place is taken. */
void AOctaneFloods::AddMasts(const Simcade::Circuit& Track,double White){
    const TArray<FLamp> Known=Lamps;const TArray<FSphere> Taken=Obstacles();const int32 Gap=FMath::Max(1,int32(MastGap/Track.Step)),Nudge=FMath::Max(1,int32(3/Track.Step));int32 Skipped=0;
    for(int32 k=0;k*Gap+Gap/2<Track.Count();++k){
        const double Side=k%2?1:-1;bool bPlaced=false;
        for(int32 Try=0;Try<17&&!bPlaced;++Try){
            const int32 i=k*Gap+Nudge*(Try%2?1:-1)*((Try+1)/2);const auto& s=Track.At(i);if(s.Bridge>.02)continue;
            const double Off=(Side<0?s.BarrierLeft:s.BarrierRight)+MastBehindBarrier;const FVector Right(s.RightX,s.RightY,0),Foot=FVector(s.X,s.Y,s.Z-.5)*100+Right*Side*Off*100;
            if(Known.ContainsByPredicate([&](const FLamp& l){return FVector::Dist2D(l.At,Foot)<2700&&l.Color==MastColor;}))break;
            if(Taken.ContainsByPredicate([&](const FSphere& o){return FVector::Dist2D(o.Center,Foot)<o.W;})){Skipped+=Try==16;continue;}
            const FTransform Pose((-Right*Side).Rotation(),Foot,FVector(.8));Masts->AddInstance(Pose,true);AddMast(Pose,White);bPlaced=true;
        }
    }
    if(Skipped)UE_LOG(LogTemp,Display,TEXT("Night lights: %d masts left out, no free place behind the barrier"),Skipped);
    for(int32 k=0;k<Masts->GetNumMaterials();++k)if(auto* m=Masts->GetMaterial(k);m&&m->GetName()==TEXT("M_Lamp"))Masts->SetMaterial(k,Glows[0]);
}
/** Up lights at both edges of the deck. They reach the cables and the pylons, and their spill lights the parapet. */
void AOctaneFloods::AddBridge(const Simcade::Circuit& Track,double White){
    const int32 Step=FMath::Max(1,int32(BridgeGap/Track.Step));
    for(int32 i=0;i<Track.Count();i+=Step){
        const auto& s=Track.At(i);if(s.Bridge<=.5)continue;const FVector Right(s.RightX,s.RightY,0);
        for(const double Side:{-1.,1.}){const double Off=(Side<0?s.BarrierLeft:s.BarrierRight)-.25;Lamps.Add({FVector(s.X,s.Y,s.Z+.9)*100+Right*Side*Off*100,(FVector(0,0,1)-Right*Side*.12).GetSafeNormal(),BridgeColor,CandelaFor(White,.30,15),38,6000});}
    }
}
void AOctaneFloods::Show(bool bOn){
    SetActorHiddenInGame(!bOn);SetActorTickEnabled(bOn);Wait=0;for(auto& s:Swaps)if(s.Mesh.IsValid())s.Mesh->SetMaterial(s.Slot,(bOn?s.Night:s.Day).Get());
    for(int32 i=0;i<Lights.Num();++i){Held[i]=INDEX_NONE;Lights[i]->SetVisibility(false);}
    if(bOn)RefreshLights();
}
/** Lights keep their lamp while it is still wanted, so nothing jumps in view. */
void AOctaneFloods::Assign(int32 First,int32 Count,const TArray<int32>& Wanted){
    TArray<int32> Open=Wanted;for(int32 i=First;i<First+Count;++i)if(!Open.Remove(Held[i]))Held[i]=INDEX_NONE;
    for(int32 i=First;i<First+Count;++i)if(Held[i]==INDEX_NONE){
        auto* l=Lights[i].Get();const bool bOn=!Open.IsEmpty();l->SetVisibility(bOn);if(!bOn)continue;Held[i]=Open.Pop();const FLamp& p=Lamps[Held[i]];
        l->SetWorldLocationAndRotation(p.At,p.Aim.Rotation());l->SetLightColor(p.Color);l->SetOuterConeAngle(p.Cone);l->SetInnerConeAngle(p.Cone*.6f);l->SetAttenuationRadius(p.Reach);l->SetIntensity(p.Candela);
    }
}
void AOctaneFloods::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if((Wait-=DeltaSeconds)>0)return;Wait=.2f;RefreshLights();
}
void AOctaneFloods::RefreshLights(){
    if(PrepareStage<5)return;const auto* Eye=UGameplayStatics::GetPlayerCameraManager(this,0);if(!Eye||Lamps.IsEmpty())return;
    const FVector At=Eye->GetCameraLocation(),Look=Eye->GetCameraRotation().Vector();TArray<TPair<double,int32>> Order;
    // Near lamps first; a lamp behind the camera counts as much further away.
    for(int32 i=0;i<Lamps.Num();++i){const FVector To=Lamps[i].At-At;const double Far=To.Size();Order.Emplace(Far*(1.5-.5*FVector::DotProduct(To/FMath::Max(1.,Far),Look)),i);}
    Order.Sort([](const auto& a,const auto& b){return a.Key<b.Key;});TArray<int32> Near,Rest;
    for(const auto& p:Order){if(Near.Num()<WithShadows)Near.Add(p.Value);else if(Rest.Num()<Plain)Rest.Add(p.Value);else break;}
    Assign(0,WithShadows,Near);Assign(WithShadows,Plain,Rest);
}
