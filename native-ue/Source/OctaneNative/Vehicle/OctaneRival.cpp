#include "OctaneRival.h"
#include "Materials/Material.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/Paths.h"
#include "OctaneCar.h"

UStaticMesh* OctaneRig::PartMesh(const FString& Path){
    if(Path.IsEmpty())return nullptr;
    UStaticMesh* Mesh=LoadObject<UStaticMesh>(nullptr,*(Path+TEXT(".")+FPaths::GetBaseFilename(Path)));
    if(!Mesh)UE_LOG(LogTemp,Error,TEXT("Missing car part %s; run Tools/setup-mac.sh"),*Path);return Mesh;
}
FTransform OctaneRig::LeanOf(const Race::Racer& p,double SizeZ){
    // Low formula cars hardly move; saloons roll the most.
    const double Soft=FMath::GetMappedRangeValueClamped(FVector2D(110,150),FVector2D(.25,1),SizeZ);const auto& d=p.Body;
    return FTransform(FRotator((d.Load*1.5-d.Front*.6+d.Rear*.6)*Soft,0,-d.Roll*2.6*Soft),FVector(0,0,FMath::Clamp(d.Compression,-.06,.04)*100*FMath::Max(Soft,.4)));
}
void OctaneRig::PlaceWheel(USceneComponent& Upright,USceneComponent& Wheel,const FCarRig::FWheel& Spec,const Race::Racer& p){
    const double Drop=p.Body.bAir?FMath::Min(5.,p.Body.Clearance*20):0;
    Upright.SetRelativeLocationAndRotation(Spec.At-FVector(0,0,Drop),FRotator(0,Spec.bFront?FMath::RadiansToDegrees(p.WheelAngle):0,Spec.Lean));
    Wheel.SetRelativeRotation(FRotator(-FMath::RadiansToDegrees(FMath::Fmod(Spec.bFront?p.SpinFront:p.SpinRear,2*UE_DOUBLE_PI)),0,0));
}
void FCarLamps::Find(UStaticMeshComponent& Body){
    Brake.Reset();Head.Reset();LowBeams.Reset();BeamState=INDEX_NONE;const TArray<FName> Slots=Body.GetMaterialSlotNames();
    for(int32 i=0;i<Slots.Num();++i){
        UMaterialInterface* Material=Body.GetMaterial(i);float Glow;
        if(Material&&Material->GetScalarParameterValue(TEXT("LowBeam"),Glow)){
            LowBeams.Add(Body.CreateDynamicMaterialInstance(i,Material));continue;
        }
        if(!Material||!Material->GetScalarParameterValue(FName(TEXT("Glow")),Glow))continue;
        const FString Name=Slots[i].ToString().ToLower();const bool bRear=Name.Contains(TEXT("brake"))||Name.Contains(TEXT("tail"))||Name.Contains(TEXT("rear")),bFront=Name.Contains(TEXT("head"))||Name.Contains(TEXT("front"));
        if(bRear||bFront)(bRear?Brake:Head).Add(Body.CreateDynamicMaterialInstance(i,Material));
    }
}
void FCarLamps::Set(double Braking,double Night,bool bLightsOn){
    static const FName LowBeam(TEXT("LowBeam"));
    if(BeamState!=int32(bLightsOn)){
        BeamState=int32(bLightsOn);
        for(auto& m:LowBeams)if(m){
            const bool bDRL=m->GetBaseMaterial()->GetName().EndsWith(TEXT("_DayLight"));
            m->SetScalarParameterValue(LowBeam,bLightsOn?1.f:bDRL?.55f:0.f);
        }
    }
    // Glow 1 is a lit lamp in daylight; at night the same lamp needs far less to look bright.
    static const FName Glow(TEXT("Glow"));const double Day=1-Night;
    for(auto& m:Brake)if(m)m->SetScalarParameterValue(Glow,float(Braking>.02?Day*26+Night*.35:Day*1.2+Night*.06));
    for(auto& m:Head)if(m)m->SetScalarParameterValue(Glow,float(Day*20+Night*1.1));
}

AOctaneRival::AOctaneRival(){
    PrimaryActorTick.bCanEverTick=true;auto* Root=CreateDefaultSubobject<USceneComponent>(TEXT("Root"));SetRootComponent(Root);
    const auto MakePart=[this](const FName Name,USceneComponent* Parent){auto* Part=CreateDefaultSubobject<UStaticMeshComponent>(Name);Part->SetupAttachment(Parent);Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);return Part;};
    Body=MakePart(TEXT("Body"),Root);
    for(int32 i=0;i<4;++i){auto* Upright=CreateDefaultSubobject<USceneComponent>(FName(*FString::Printf(TEXT("Upright%d"),i)));Upright->SetupAttachment(Root);Uprights.Add(Upright);Wheels.Add(MakePart(FName(*FString::Printf(TEXT("Wheel%d"),i)),Upright));}
}
bool AOctaneRival::Setup(AOctaneCar& InPlayer,int32 Racer,int32 Car){
    if(Player!=&InPlayer){Player=&InPlayer;AddTickPrerequisiteActor(&InPlayer);}
    RacerIndex=Racer;if(Car==CarIndex)return true;
    const auto* Prepared=InPlayer.PreparedRig(Car);if(!Prepared)return false;
    FCarRig Next=*Prepared;UStaticMesh* Shell=InPlayer.PreparedMesh(Car,Next.Body);if(!Shell)return false;
    for(const auto& Wheel:Next.Wheels)if(!Wheel.Mesh.IsEmpty()&&!InPlayer.PreparedMesh(Car,Wheel.Mesh))return false;
    Rig=MoveTemp(Next);CarIndex=Car;Body->EmptyOverrideMaterials();Body->SetStaticMesh(Shell);Lamps.Find(*Body);
    for(int32 i=0;i<Wheels.Num();++i)Wheels[i]->SetStaticMesh(Rig.Wheels.IsValidIndex(i)?InPlayer.PreparedMesh(Car,Rig.Wheels[i].Mesh):nullptr);
    return true;
}
void AOctaneRival::Tick(float DeltaSeconds){
    Super::Tick(DeltaSeconds);if(!Player||CarIndex==INDEX_NONE||!Player->Field.Sim.Racers.size()||RacerIndex>=int32(Player->Field.Sim.Racers.size()))return;
    const FRacePose Pose=Player->Field.Drawn(RacerIndex,Player->GetAlpha());SetActorLocationAndRotation(Pose.Location,Pose.Rotation);
    const Race::Racer& p=Player->Field.Sim.Racers[RacerIndex];Body->SetRelativeTransform(OctaneRig::LeanOf(p,Rig.Size.Z));
    for(int32 i=0;i<FMath::Min(Wheels.Num(),Rig.Wheels.Num());++i)OctaneRig::PlaceWheel(*Uprights[i],*Wheels[i],Rig.Wheels[i],p);
    Lamps.Set(p.Braking,Player->Night,Player->bLightsOn);
}
