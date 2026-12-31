#include "OctaneGameMode.h"
#include "Engine/Engine.h"
#include "Engine/AssetManager.h"
#include "Engine/StreamableManager.h"
#include "Engine/World.h"
#include "Misc/PackageName.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Vehicle/OctaneCar.h"
#include "Audio/OctaneAudio.h"
#include "Render/OctaneEffects.h"
#include "Render/OctaneFilm.h"
#include "Race/OctaneItems.h"
#include "Render/OctaneMirrors.h"
#include "Engine/TextureRenderTarget2D.h"
#include "QA/OctaneQA.h"
#include "Vehicle/OctaneRival.h"
#include "OctaneSession.h"
#include "World/OctaneVegetation.h"
#include "World/OctaneWeather.h"
#include "UI/SOctaneOverlay.h"

#include "OctaneGameModeDetail.h"

using namespace OctaneGameModeDetail;

void AOctaneGameMode::SetLoading(const FString& Label,float Progress){
    if(!View.bLoading){LoadingSince=FPlatformTime::Seconds();View.LoadingProgress=0;}
    View.bLoading=true;View.LoadingLabel=Label;View.LoadingProgress=FMath::Clamp(Progress,0.f,1.f);
}
void AOctaneGameMode::StopLoading(){View.bLoading=false;View.LoadingProgress=0;View.LoadingLabel.Reset();}
void AOctaneGameMode::FailLoading(const FString& Message){
    UE_LOG(LogTemp,Error,TEXT("OCTANE_LOAD_FAILED %s"),*Message);
    if(bBooting||Car->GetCarIndex()==INDEX_NONE){bBooting=false;bBootFailed=true;SetLoading(TEXT("ERROR: ")+Message,0);if(IsOffscreen())FPlatformMisc::RequestExitWithStatus(false,3);return;}
    Session->PreviewScreenOnArrival=INDEX_NONE;
    RaceLoad.bPreparing=RaceLoad.bRenderWarming=TravelLoad.bTraveling=false;RaceLoad.Roster.Reset();StopLoading();View.Cover=1;Show(EOctaneScreen::Menu);Notice(Message);
}
void AOctaneGameMode::TickBoot(){
    auto& s=Session->Settings;
    if(FPlatformTime::Seconds()-LoadingSince>240.){FailLoading(TEXT("World preparation timed out"));return;}
    const auto* Track=OctaneCatalog::ReadyCircuit(ActiveCourse);
    if(!Track&&!OctaneCatalog::IsCircuitPending(ActiveCourse))Track=OctaneCatalog::ReadyCircuit(ActiveCourse);
    if(!Track&&!OctaneCatalog::IsCircuitPending(ActiveCourse)){FailLoading(TEXT("Circuit data is unavailable"));return;}
    if(Track&&!Vegetation&&!bVegetationReady)Vegetation=MakeUnique<OctaneVegetation::FPreparation>(*GetWorld(),OctaneCatalog::Courses()[ActiveCourse].Key);
    if(Vegetation){const auto Plant=Vegetation->Tick(1.5f);if(Plant==OctaneVegetation::EState::Failed){FailLoading(TEXT("Scenery preparation failed"));return;}if(Plant==OctaneVegetation::EState::Ready){bVegetationReady=true;Vegetation.Reset();}}
    auto* Audio=GetWorld()->GetSubsystem<UOctaneAudioWorld>();const bool SoundReady=!Audio||Audio->IsReady()||Audio->HasFailed();const float SoundProgress=SoundReady?1.f:Audio->GetLoadProgress();
    const auto Common=Car->PrepareCommonMaterials();if(Common==EOctaneVehicleLoad::Failed){FailLoading(TEXT("Cockpit materials unavailable"));return;}
    const auto Vehicle=Car->PrepareCarAssets(s.Car,bBootFullRig);if(Vehicle==EOctaneVehicleLoad::Failed){FailLoading(TEXT("Vehicle resources unavailable"));return;}
    const auto Fx=OctaneFx::PrepareAssets();if(Fx==EOctaneFxLoad::Failed){FailLoading(TEXT("Effects resources unavailable"));return;}
    const float Plants=bVegetationReady?1.f:Vegetation?Vegetation->GetProgress():0.f;
    SetLoading(TEXT("LOADING CIRCUIT AND GARAGE"),.30f*Plants+.16f*SoundProgress+.16f*(Vehicle==EOctaneVehicleLoad::Ready)+.10f*(Fx==EOctaneFxLoad::Ready)+.20f*(float(BootStep)/8.f));
    if(!Track||Common!=EOctaneVehicleLoad::Ready||Vehicle!=EOctaneVehicleLoad::Ready||Fx!=EOctaneFxLoad::Ready)return;
    switch(BootStep){
    case 0:
        if(!Car->SetCarPrepared(s.Car,bBootFullRig)){FailLoading(TEXT("Could not mount vehicle"));return;}
        Car->SetPaint(s.Paint());Car->SetTrack(Track,ActiveCourse);View.Course=Track;break;
    case 1:
        Effects=GetWorld()->SpawnActorDeferred<AOctaneEffects>(AOctaneEffects::StaticClass(),FTransform::Identity);
        if(!Effects){FailLoading(TEXT("Effects actor unavailable"));return;}Effects->bIncrementalSetup=true;UGameplayStatics::FinishSpawningActor(Effects,FTransform::Identity);Effects->Follow(Car);break;
    case 2:if(!Effects->PreparePools())return;break;
    case 3:
        ItemView=GetWorld()->SpawnActor<AOctaneItems>();if(!ItemView){FailLoading(TEXT("Item actor unavailable"));return;}ItemView->Setup(Car,Effects,true);break;
    case 4:if(!ItemView->PrepareGrid(1))return;ItemView->Reset();break;
    case 5:Mirrors=UOctaneMirrors::Attach(*Car);break;
    case 6:Weather=GetWorld()->SpawnActor<AOctaneWeather>();if(!Weather){FailLoading(TEXT("Weather actor unavailable"));return;}Weather->Setup(Car,Effects,ActiveCourse);break;
    case 7:if(!Weather->Prepare(s))return;ApplySettings();break;
    default:
        if(!bVegetationReady||!SoundReady)return;
        // Legacy automated race/film checks expect prepared actors on the first synchronous test action.
        FString CheckMode;const bool bCheck=IsOffscreen()&&FParse::Value(FCommandLine::Get(),TEXT("OctaneCheck="),CheckMode);
        if(bCheck&&!FParse::Param(FCommandLine::Get(),TEXT("OctaneAsyncRace"))&&(CheckMode==TEXT("drive")||CheckMode==TEXT("race")||CheckMode==TEXT("film")||CheckMode==TEXT("items")||CheckMode==TEXT("tour")||CheckMode==TEXT("pause-graphics"))){
            const int32 Count=FMath::Max(s.GridSize(),CheckMode==TEXT("film")?8:1);float Progress=0;bool Failed=false;
            if(!PrepareRoster(FOctaneRace::PlannedCars(s.Car,Count),Progress,Failed)){if(Failed)FailLoading(TEXT("QA race resources unavailable"));return;}
        }
        FinishBoot();return;
    }
    ++BootStep;
}
void AOctaneGameMode::FinishBoot(){
    bBooting=false;StopLoading();Checks=FOctaneQA::Create(*this);
    UE_LOG(LogTemp,Display,TEXT("OCTANE_BOOT_READY %.2f seconds"),FPlatformTime::Seconds()-LoadingSince);
    if(Session->bRaceOnArrival){Session->bRaceOnArrival=false;StartRace();}
    else if(Session->PreviewScreenOnArrival!=INDEX_NONE){const auto Screen=EOctaneScreen(Session->PreviewScreenOnArrival);Session->PreviewScreenOnArrival=INDEX_NONE;bSetupFlow=true;SetupCourse=ActiveCourse;Show(Screen);}
    else if(Session->bEventOnArrival){Session->bEventOnArrival=false;bSetupFlow=true;Show(EOctaneScreen::Event);}
    else if(!Session->bWelcomed&&Session->Settings.Demo&&!Checks)PlayFilm();
    else Show(Session->bWelcomed?EOctaneScreen::Menu:EOctaneScreen::Title);
    FrameCar(true);Publish();
}
void AOctaneGameMode::BeginMapPreload(int32 Course){
    if(Course==ActiveCourse||!OctaneCatalog::HasMap(Course)){if(TravelLoad.Handle){TravelLoad.Handle->CancelHandle();TravelLoad.Handle.Reset();}TravelLoad.Requested=INDEX_NONE;return;}
    if(Course==TravelLoad.Requested&&TravelLoad.Handle&&!TravelLoad.Handle->WasCanceled())return;
    if(TravelLoad.Handle){TravelLoad.Handle->CancelHandle();TravelLoad.Handle.Reset();}TravelLoad.Requested=Course;
    const FString Name=OctaneCatalog::MapPath(Course);const FSoftObjectPath Path(Name+TEXT(".")+FPackageName::GetLongPackageAssetName(Name));
    TravelLoad.Handle=UAssetManager::GetStreamableManager().RequestAsyncLoad(Path);
    UE_LOG(LogTemp,Display,TEXT("OCTANE_COURSE_PRELOAD %s"),*Name);
}
void AOctaneGameMode::OpenCourse(int32 Course,bool bRace){
    Session->Settings.Course=Course;Session->Settings.Save();OctaneSettingsPersistence::FlushPending();Session->bWelcomed=true;
    TravelLoad.bRace=bRace;TravelLoad.Course=Course;TravelLoad.bTraveling=true;View.Cover=0;SetLoading(TEXT("PREPARING CIRCUIT"),0);BeginMapPreload(Course);
}
void AOctaneGameMode::TickTravel(){
    View.Cover=1;
    if(FPlatformTime::Seconds()-LoadingSince>180){FailLoading(TEXT("Circuit loading timed out"));return;}
    if(!TravelLoad.Handle||TravelLoad.Handle->WasCanceled()){FailLoading(TEXT("Unable to load circuit"));return;}
    SetLoading(TEXT("PREPARING CIRCUIT"),TravelLoad.Handle->GetProgress()*.90f);
    if(!TravelLoad.Handle->HasLoadCompleted())return;
    if(!Cast<UWorld>(TravelLoad.Handle->GetLoadedAsset())){FailLoading(TEXT("Missing circuit map"));return;}
    Session->PreparedMapHandle=TravelLoad.Handle;Session->bRaceOnArrival=TravelLoad.bRace;Session->Settings.Course=TravelLoad.Course;
    SetLoading(TEXT("ENTERING CIRCUIT"),.99f);Publish();
    const FString Name=OctaneCatalog::MapPath(TravelLoad.Course);TravelLoad.bTraveling=false;
    // Map switching must still activate the world on the game thread. The map package and referenced assets were prefetched.
    UGameplayStatics::OpenLevel(this,FName(*Name));
}
bool AOctaneGameMode::PrepareRoster(const TArray<int32>& Roster,float& Progress,bool& bFailed){
    Progress=0;bFailed=false;if(Roster.IsEmpty()){bFailed=true;return false;}
    GarageLoad.bPrimed=false;Car->RetainCarAssets(Roster);int32 Ready=0;
    for(int32 Index:Roster){const bool bOwn=Index==Roster[0];const auto Status=bOwn?Car->PrepareCarAssets(Index,true):Car->PrepareRivalAssets(Index);
        if(Status==EOctaneVehicleLoad::Failed){bFailed=true;return false;}if(Status==EOctaneVehicleLoad::Loading)break;++Ready;}
    Progress=float(Ready)/Roster.Num()*.85f;if(Ready<Roster.Num())return false;
    if(!Car->SetCarPrepared(Roster[0],true)){bFailed=true;return false;}Car->SetPaint(Session->Settings.Paint());
    // UE actors and scene components must be created on the game thread. Prepare one hidden rival per frame.
    if(RaceLoad.WarmedRoster!=Roster){RaceLoad.WarmedRoster=Roster;RaceLoad.WarmedRivals=0;}
    const int32 Count=Roster.Num()-1;
    if(RaceLoad.WarmedRivals<Count){
        const int32 i=RaceLoad.WarmedRivals;if(!Rivals.IsValidIndex(i))Rivals.Add(GetWorld()->SpawnActor<AOctaneRival>());
        auto* Rival=Rivals[i].Get();if(!Rival){bFailed=true;return false;}
        Rival->SetActorHiddenInGame(true);if(!Rival->Setup(*Car,i+1,Roster[i+1])){bFailed=true;return false;}
        ++RaceLoad.WarmedRivals;Progress=.85f+.10f*float(RaceLoad.WarmedRivals)/FMath::Max(1,Count);return false;
    }
    if(!ItemView->PrepareGrid(Roster.Num()))return false;
    Progress=.98f;return true;
}
void AOctaneGameMode::QueueRace(bool bFilm){
    if(RaceLoad.bPreparing||TravelLoad.bTraveling)return;
    if(!bFilm&&Session->Settings.Course!=ActiveCourse){OpenCourse(Session->Settings.Course,true);return;}
    RaceLoad.bFilm=bFilm;RaceLoad.bPreparing=true;RaceLoad.bRenderWarming=false;RaceLoad.WarmFrames=0;Car->bRunning=false;RaceLoad.Roster=FOctaneRace::PlannedCars(Session->Settings.Car,bFilm?8:Session->Settings.GridSize());
    SetLoading(bFilm?TEXT("PREPARING DEMO"):TEXT("PREPARING GRID"),0);View.Cover=1;
}
void AOctaneGameMode::TickRacePreparation(){
    if(FPlatformTime::Seconds()-LoadingSince>180){FailLoading(TEXT("Race preparation timed out"));return;}
    if(RaceLoad.bRenderWarming){
        // The first actual Metal draws of the visible grid, chosen cockpit and shadows may still
        // compile pipelines even when package and component precache requests have completed.
        // Keep all motion and the countdown stopped behind the loading cover for those frames.
        if(!RaceLoad.bFilm){
            if(RaceLoad.WarmFrames==0)Car->SetCamera(EOctaneCamera::Cockpit);
            else if(RaceLoad.WarmFrames==6)Car->SetCamera(EOctaneCamera::Chase);
            else if(RaceLoad.WarmFrames==12&&Car->SupportsClose())Car->SetCamera(EOctaneCamera::Close);
            else if(RaceLoad.WarmFrames==18)Car->SetCamera(EOctaneCamera(Session->Settings.View));
        }
        if(RaceLoad.WarmFrames++<(RaceLoad.bFilm?12:24))return;
        RaceLoad.bRenderWarming=RaceLoad.bPreparing=false;StopLoading();View.Cover=1;Car->bRunning=true;
        UE_LOG(LogTemp,Display,TEXT("OCTANE_RACE_RENDER_READY %.2f seconds"),FPlatformTime::Seconds()-LoadingSince);
        return;
    }
    float Progress=0;bool Failed=false;
    const bool Ready=PrepareRoster(RaceLoad.Roster,Progress,Failed);if(Failed){FailLoading(TEXT("Race vehicle resources unavailable"));return;}
    SetLoading(RaceLoad.bFilm?TEXT("PREPARING DEMO"):TEXT("PREPARING GRID"),Progress);
    if(!Weather->Prepare(Session->Settings))return;
    if(auto* Audio=GetWorld()->GetSubsystem<UOctaneAudioWorld>();Audio&&!Audio->IsReady()&&!Audio->HasFailed())return;
    if(!Ready)return;
    UE_LOG(LogTemp,Display,TEXT("OCTANE_RACE_ASSETS_READY %.2f seconds"),FPlatformTime::Seconds()-LoadingSince);
    if(RaceLoad.bFilm)DoPlayFilm();else DoStartRace();
    Car->bRunning=false;View.Cover=1;SetLoading(TEXT("WARMING RENDERER"),.99f);RaceLoad.bRenderWarming=true;RaceLoad.WarmFrames=0;
}
void AOctaneGameMode::TickMenuPrefetch(){
    if(View.Screen==EOctaneScreen::Track){View.Course=OctaneCatalog::ReadyCircuit(View.Selected);if(View.SelectionAge>.25f)BeginMapPreload(View.Selected);}
    if(View.Screen==EOctaneScreen::Setup){
        View.Course=OctaneCatalog::ReadyCircuit(SetupCourse);
        if(View.SelectionAge>.8f&&SetupCourse!=ActiveCourse&&OctaneCatalog::HasMap(SetupCourse)&&!HasPendingGarageCar()){
            // Keep the old valid world while the destination package loads.
            BeginMapPreload(SetupCourse);
            if(TravelLoad.Handle&&TravelLoad.Handle->HasLoadCompleted()){
                Session->PreviewScreenOnArrival=int32(EOctaneScreen::Setup);
                OpenCourse(SetupCourse,false);
            }
        }
    }
    if(View.Screen==EOctaneScreen::Event){
        const auto& s=Session->Settings;const TArray<int32> Next=FOctaneRace::PlannedCars(s.Car,s.GridSize());if(!GarageLoad.bPrimed)Car->RetainCarAssets(Next);
        // The event page is the user's natural preparation time. Work on the exact roster, one asset group at a time.
        for(int32 i:Next){const auto Status=i==s.Car?Car->PrepareCarAssets(i,true):Car->PrepareRivalAssets(i);if(Status==EOctaneVehicleLoad::Loading)break;}
    }
}
