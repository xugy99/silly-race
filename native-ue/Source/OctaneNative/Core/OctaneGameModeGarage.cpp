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

void AOctaneGameMode::Show(EOctaneScreen Next){
    View.bSetupFlow=bSetupFlow;View.bFromPause=View.Screen==EOctaneScreen::Paused;View.Screen=Next;
    if(GEngine&&GEngine->GameViewport)GEngine->GameViewport->bDisableWorldRendering=Next==EOctaneScreen::Track;
    View.ScreenAge=View.SelectionAge=0;View.Selected=0;
    if(Next!=EOctaneScreen::Track&&Next!=EOctaneScreen::Setup&&Next!=EOctaneScreen::Event&&!TravelLoad.bTraveling&&TravelLoad.Handle){TravelLoad.Handle->CancelHandle();TravelLoad.Handle.Reset();TravelLoad.Requested=INDEX_NONE;}
    if(Next==EOctaneScreen::Car){View.Selected=Session->Settings.Car;GarageLoad.PendingCar=INDEX_NONE;View.bPreviewLoading=false;}
    if(Next==EOctaneScreen::Track){View.Selected=Session->Settings.Course;View.Course=OctaneCatalog::ReadyCircuit(View.Selected);View.bCourseReady=OctaneCatalog::HasMap(View.Selected);}
    else if(Next==EOctaneScreen::Setup){if(!OctaneCatalog::Courses().IsValidIndex(SetupCourse))SetupCourse=Session->Settings.Course;View.Selected=Session->Settings.Car;View.CourseSelection=SetupCourse;View.Course=OctaneCatalog::ReadyCircuit(SetupCourse);View.bCourseReady=OctaneCatalog::HasMap(SetupCourse);}
    else if(Car->GetCarIndex()!=INDEX_NONE)View.Course=&Car->GetTrack();
    const bool bDriving=Next==EOctaneScreen::Race;Car->bRunning=bDriving||Next==EOctaneScreen::Results;
    if(Next==EOctaneScreen::Results)Car->SetCamera(EOctaneCamera::Chase);
    else if(!bDriving&&Next!=EOctaneScreen::Paused&&Next!=EOctaneScreen::PauseGraphics&&Car->GetCamera()!=EOctaneCamera::Beauty){Car->Park();SpawnRivals();ItemView->Reset();Effects->ClearMarks();Car->SetCamera(EOctaneCamera::Beauty);}
    View.PersonalBest=Session->PersonalBest();FillItems();FrameCar(false);
    if(Next==EOctaneScreen::Car&&!GarageLoad.bPrimed){GarageLoad.bPriming=true;GarageLoad.bLeaving=GarageLoad.bRestored=false;GarageLoad.PrimeIndex=GarageLoad.PrimeFrames=0;SetLoading(TEXT("PREPARING GARAGE"),0);}
    else if(Next==EOctaneScreen::Car&&Car->GetCarIndex()!=Session->Settings.Car)RequestGarageCar(Session->Settings.Car);
}
void AOctaneGameMode::FrameCar(bool bCut){
    // Relative to the car: X forward, Y right, Z up. Scaled by car length, so a kart and a saloon fill the frame alike.
    // Lists stand on the left, so those shots aim beside the car and keep it on the right.
    struct FShot {FVector Eye,Target;float Fov;};FShot s{{610,-420,92},{40,60,58},34};
    switch(View.Screen){
    case EOctaneScreen::Setup:s={{610,470,110},{0,0,45},39};break;
    case EOctaneScreen::Menu:s={{640,-370,78},{74,128,62},41};break;
    case EOctaneScreen::Car:s={{590,-590,100},{-22,-8,28},39};break;
    case EOctaneScreen::Track:s={{-1600,0,1250},{5200,-2100,-300},58};break;
    case EOctaneScreen::Event:s={{-600,-410,120},{100,-122,56},50};break;
    case EOctaneScreen::Options:s={{440,-380,70},{216,-22,52},37};break;
    default:break;
    }
    const double k=Car->GetRig().Size.X/550.,High=Car->GetRig().Size.Z/113.;Car->SetBeautyShot(s.Eye*FVector(k,k,FMath::Lerp(k,High,.5)),s.Target*FVector(k,k,High),s.Fov,bCut);
    Car->SetMenuBeautyFrame(View.Screen==EOctaneScreen::Setup?1:View.Screen==EOctaneScreen::Car?2:View.Screen==EOctaneScreen::Event?3:0);
}
void AOctaneGameMode::FillItems(){
    auto& Items=View.Items;Items.Reset();const auto& s=Session->Settings;const FCarInfo& CarInfo=OctaneCatalog::Cars()[s.Car];
    const auto Options=[&](EOptionPage Page){
        for(const FOctaneOption& o:OctaneOptions())if(o.Page==Page){
            FString Value=o.Values[s.*o.Field];bool bFixed=false;
            if(o.Field==&FOctaneSettings::Mode&&!OctaneCatalog::HasSimcade(s.Car,s.Course)){Value=TEXT("Fun");bFixed=true;}
            Items.Add({o.Label,Value,bFixed?FString(CarInfo.bSimcade?TEXT("This car is too low for a gravel or snow stage, so it uses the Fun driving model here."):TEXT("This car only has the Fun driving model.")):FString(o.Note),bFixed});
        }
    };
    switch(View.Screen){
    case EOctaneScreen::Menu:Items={{TEXT("RACE")},{TEXT("CAR"),CarInfo.Name},{TEXT("CIRCUIT"),OctaneCatalog::Courses()[s.Course].Name},{TEXT("OPTIONS")},{TEXT("QUIT")}};break;
    case EOctaneScreen::Car:for(const FCarInfo& c:OctaneCatalog::Cars())Items.Add({c.Name,c.Class});break;
    case EOctaneScreen::Track:for(int32 i=0;i<OctaneCatalog::Courses().Num();++i){const auto& c=OctaneCatalog::Courses()[i];Items.Add({c.Name,c.Surface,FString(),!OctaneCatalog::HasMap(i)});}break;
    case EOctaneScreen::Setup:for(const FCarInfo& c:OctaneCatalog::Cars())Items.Add({c.Name,c.Class});for(int32 j=0;j<OctaneCatalog::Courses().Num();++j){const auto& c=OctaneCatalog::Courses()[j];Items.Add({c.Name,c.Surface,FString(),!OctaneCatalog::HasMap(j)});}Items.Add({TEXT("CONFIGURE RACE")});break;
    case EOctaneScreen::Event:Options(EOptionPage::Event);Items.Add({TEXT("START"),FString(),TEXT("Enter starts the race from any row.")});break;
    case EOctaneScreen::Options:Options(View.Page);break;
    case EOctaneScreen::Paused:Items={{TEXT("RESUME")},{TEXT("RESTART")},{TEXT("MIRRORS"),s.Mirrors?TEXT("On"):TEXT("Off")},{TEXT("GRAPHICS"),OctaneOptions().FindByPredicate([](const FOctaneOption& o){return o.Field==&FOctaneSettings::Quality;})->Values[s.Quality]},{TEXT("BACK TO MENU")}};break;
    case EOctaneScreen::PauseGraphics:
        for(const FOctaneOption& o:OctaneOptions())if(o.Page==EOptionPage::Graphics&&o.Field!=&FOctaneSettings::Demo)Items.Add({o.Label,o.Values[s.*o.Field],o.Note});
        Items.Add({TEXT("BACK TO PAUSE"),FString(),TEXT("Changes take effect immediately. Resume to continue from the same point.")});break;
    case EOctaneScreen::Results:Items={{TEXT("RACE AGAIN")},{TEXT("BACK TO MENU")}};break;
    default:break;
    }
}
void AOctaneGameMode::OpenSetup(int32 Focus){
    bSetupFlow=true;bReturnToSetup=false;SetupCourse=Session->Settings.Course;Show(EOctaneScreen::Setup);
    if(Focus==1)View.Selected=OctaneCatalog::Cars().Num()+SetupCourse;
}
void AOctaneGameMode::SelectSetupItem(int32 Index){
    const int32 Cars=OctaneCatalog::Cars().Num(),Courses=OctaneCatalog::Courses().Num();
    if(Index<0||Index>Cars+Courses)return;
    View.Selected=Index;View.SelectionAge=0;
    if(Index<Cars){RequestGarageCar(Index);return;}
    if(Index<Cars+Courses){SetupCourse=Index-Cars;View.CourseSelection=SetupCourse;View.Course=OctaneCatalog::ReadyCircuit(SetupCourse);View.bCourseReady=OctaneCatalog::HasMap(SetupCourse);}
}
void AOctaneGameMode::MoveSetup(int32 Direction){
    const int32 Cars=OctaneCatalog::Cars().Num(),Courses=OctaneCatalog::Courses().Num();
    const int32 Row=View.Selected<Cars?0:View.Selected<Cars+Courses?1:2;
    switch((Row+Direction+3)%3){case 0:SelectSetupItem(Session->Settings.Car);break;case 1:SelectSetupItem(Cars+SetupCourse);break;default:SelectSetupItem(Cars+Courses);break;}
}
void AOctaneGameMode::Move(int32 Step){if(View.Items.IsEmpty())return;View.Selected=(View.Selected+Step+View.Items.Num())%View.Items.Num();View.SelectionAge=0;}
void AOctaneGameMode::Change(int32 Step){
    auto& s=Session->Settings;
    if(View.Screen==EOctaneScreen::Setup){const int32 Cars=OctaneCatalog::Cars().Num(),Courses=OctaneCatalog::Courses().Num();if(View.Selected<Cars)SelectSetupItem((s.Car+Step+Cars)%Cars);else if(View.Selected<Cars+Courses)SelectSetupItem(Cars+(SetupCourse+Step+Courses)%Courses);return;}
    if(OctaneUI::IsStrip(View.Screen)){
        Move(Step);
        if(View.Screen==EOctaneScreen::Car)RequestGarageCar(View.Selected);
        else RequestTrackPreview(View.Selected);
        return;
    }
    if(View.Screen==EOctaneScreen::Paused&&View.Selected==2){ToggleMirrors();return;}
    if(View.Screen==EOctaneScreen::PauseGraphics){
        int32 Row=0;for(const FOctaneOption& o:OctaneOptions())if(o.Page==EOptionPage::Graphics&&o.Field!=&FOctaneSettings::Demo&&Row++==View.Selected){
            s.*o.Field=(s.*o.Field+Step+o.Values.Num())%o.Values.Num();ApplyGraphicsSettings();s.Save();FillItems();return;
        }
        return;
    }
    if(View.Screen!=EOctaneScreen::Event&&View.Screen!=EOctaneScreen::Options)return;
    if(!View.Items.IsValidIndex(View.Selected)||View.Items[View.Selected].bFixed)return;
    const EOptionPage Page=View.Screen==EOctaneScreen::Event?EOptionPage::Event:View.Page;int32 Row=0;
    for(const FOctaneOption& o:OctaneOptions())if(o.Page==Page&&Row++==View.Selected){s.*o.Field=(s.*o.Field+Step+o.Values.Num())%o.Values.Num();break;}
    ApplySettings();FillItems();
}
void AOctaneGameMode::ChoosePaint(int32 Index){
    auto& s=Session->Settings;if(View.Screen!=EOctaneScreen::Car||View.bPreviewLoading||!Car->CanRepaint())return;
    const int32 Count=OctaneCatalog::Paints().Num();s.Paints[s.Car]=(Index+Count)%Count;Car->SetPaint(s.Paint());
}
void AOctaneGameMode::Accept(){
    const int32 i=View.Selected;
    switch(View.Screen){
    case EOctaneScreen::Film:EndFilm();break;
    case EOctaneScreen::Title:Session->bWelcomed=true;Show(EOctaneScreen::Menu);break;
    case EOctaneScreen::Menu:
        if(i==4)Cover([this]{UKismetSystemLibrary::QuitGame(this,UGameplayStatics::GetPlayerController(this,0),EQuitPreference::Quit,false);});
        else if(i==3){bSetupFlow=false;Show(EOctaneScreen::Options);}else OpenSetup(i==2?1:0);break;
    case EOctaneScreen::Car:if(HasPendingGarageCar())bConfirmGarage=true;else FinishGarageChoice();break;
    case EOctaneScreen::Track:ChooseTrack();break;
    case EOctaneScreen::Setup:if(!HasPendingGarageCar())ChooseTrack();break;
    case EOctaneScreen::Event:Session->Settings.Save();StartRace();break;
    case EOctaneScreen::Options:Change(1);break;
    case EOctaneScreen::PauseGraphics:if(i==View.Items.Num()-1)Show(EOctaneScreen::Paused);else Change(1);break;
    case EOctaneScreen::Paused:if(i==0)Show(EOctaneScreen::Race);else if(i==1)StartRace();else if(i==2)ToggleMirrors();else if(i==3)Show(EOctaneScreen::PauseGraphics);else Cover([this]{Show(EOctaneScreen::Menu);FrameCar(true);});break;
    case EOctaneScreen::Results:if(i==0)StartRace();else Cover([this]{Show(EOctaneScreen::Menu);FrameCar(true);});break;
    default:break;
    }
}
void AOctaneGameMode::RequestGarageCar(int32 Index){
    if(!OctaneCatalog::Cars().IsValidIndex(Index))return;
    View.Selected=Index;View.SelectionAge=0;bConfirmGarage=false;
    GarageLoad.PendingCar=Index==Car->GetCarIndex()?INDEX_NONE:Index;View.bPreviewLoading=GarageLoad.PendingCar!=INDEX_NONE;
    const int32 Count=OctaneCatalog::Cars().Num();if(!GarageLoad.bPrimed&&!GarageLoad.bPriming)Car->RetainCarAssets({Index,Car->GetCarIndex(),(Index+Count-1)%Count,(Index+1)%Count});
}
void AOctaneGameMode::RequestTrackPreview(int32 Index){
    if(!OctaneCatalog::Courses().IsValidIndex(Index))return;
    View.Selected=Index;View.SelectionAge=0;View.Course=OctaneCatalog::ReadyCircuit(Index);View.bCourseReady=OctaneCatalog::HasMap(Index);
}
void AOctaneGameMode::RequestCourseForQA(int32 Course){OpenSetup(1);SelectSetupItem(OctaneCatalog::Cars().Num()+Course);ChooseTrack();}
void AOctaneGameMode::TickGaragePrime(){
    const int32 Count=OctaneCatalog::Cars().Num();
    // One exterior group at a time. Present each rig under the loading cover so the first actual
    // Metal draw also takes place before interaction. Cockpits stay lazy and the race drops unused exteriors.
    if(!GarageLoad.bLeaving&&FPlatformTime::Seconds()-LoadingSince>180){GarageLoad.bLeaving=true;GarageLoad.PrimeIndex=Count;}
    if(auto* Player=UGameplayStatics::GetPlayerController(this,0);Player&&Pressed(*Player,{EKeys::Escape,EKeys::Gamepad_FaceButton_Right})){GarageLoad.bLeaving=true;GarageLoad.PrimeIndex=Count;GarageLoad.PrimeFrames=0;GarageLoad.bRestored=false;}
    if(GarageLoad.PrimeIndex<Count){
        SetLoading(TEXT("PREPARING GARAGE"),float(GarageLoad.PrimeIndex)/Count*.95f);
        if(GarageLoad.PrimeFrames>0){if(--GarageLoad.PrimeFrames==0)++GarageLoad.PrimeIndex;return;}
        const auto Status=Car->PrepareCarAssets(GarageLoad.PrimeIndex,false);
        if(Status==EOctaneVehicleLoad::Loading)return;
        if(Status==EOctaneVehicleLoad::Failed||!Car->SetCarPrepared(GarageLoad.PrimeIndex,false)){++GarageLoad.PrimeIndex;return;}
        Car->SetCamera(EOctaneCamera::Beauty);FrameCar(true);GarageLoad.PrimeFrames=4;return;
    }
    const int32 Selected=Session->Settings.Car;
    SetLoading(TEXT("PREPARING GARAGE"),.98f);
    if(!GarageLoad.bRestored){
        const auto Status=Car->PrepareCarAssets(Selected,false);
        if(Status==EOctaneVehicleLoad::Loading)return;
        if(Status==EOctaneVehicleLoad::Failed||!Car->SetCarPrepared(Selected,false)){GarageLoad.bPriming=false;FailLoading(TEXT("Garage vehicle unavailable"));return;}
        Car->SetPaint(Session->Settings.Paint());Car->SetCamera(EOctaneCamera::Beauty);FrameCar(true);
        GarageLoad.bRestored=true;GarageLoad.PrimeFrames=4;return;
    }
    if(GarageLoad.PrimeFrames>0){--GarageLoad.PrimeFrames;return;}
    GarageLoad.bPriming=false;GarageLoad.bPrimed=!GarageLoad.bLeaving;View.Selected=Selected;View.Cover=1;StopLoading();
    UE_LOG(LogTemp,Display,TEXT("OCTANE_GARAGE_PRIMED %.2fs complete=%d"),FPlatformTime::Seconds()-LoadingSince,GarageLoad.bPrimed);
    if(GarageLoad.bLeaving){if(bReturnToSetup){bReturnToSetup=false;Show(EOctaneScreen::Setup);}else Show(EOctaneScreen::Menu);return;}
}
void AOctaneGameMode::TickGarage(){
    if(View.Screen!=EOctaneScreen::Car&&View.Screen!=EOctaneScreen::Setup)return;
    const int32 Index=GarageLoad.PendingCar!=INDEX_NONE?GarageLoad.PendingCar:Session->Settings.Car,Count=OctaneCatalog::Cars().Num();
    if(HasPendingGarageCar()){
        const auto Status=Car->PrepareCarAssets(GarageLoad.PendingCar,false);
        if(Status==EOctaneVehicleLoad::Failed){Notice(TEXT("VEHICLE UNAVAILABLE"));GarageLoad.PendingCar=INDEX_NONE;bConfirmGarage=false;View.bPreviewLoading=false;View.Selected=Car->GetCarIndex();return;}
        if(Status!=EOctaneVehicleLoad::Ready)return;
        if(!Car->SetCarPrepared(GarageLoad.PendingCar,false)){Notice(TEXT("VEHICLE UNAVAILABLE"));GarageLoad.PendingCar=INDEX_NONE;bConfirmGarage=false;View.bPreviewLoading=false;View.Selected=Car->GetCarIndex();return;}
        auto& s=Session->Settings;s.SelectCar(GarageLoad.PendingCar);Car->SetCameraSettings(s.MotionSmooth/100.,s.CameraShake/100.);Car->SetPaint(s.Paint());FrameCar(false);View.CarReveal=1;
        UE_LOG(LogTemp,Display,TEXT("OCTANE_GARAGE_READY car=%d age=%.3f"),GarageLoad.PendingCar,View.SelectionAge);
        GarageLoad.PendingCar=INDEX_NONE;View.bPreviewLoading=false;
        if(bConfirmGarage){bConfirmGarage=false;FinishGarageChoice();return;}
    }
    // Keep only nearby cars in the garage cache, and stagger their GPU work behind the visible car.
    if(View.SelectionAge>=.12f){const int32 Previous=(Index+Count-1)%Count,Next=(Index+1)%Count;if(!GarageLoad.bPrimed)Car->RetainCarAssets({Index,Previous,Next});
        if(Car->PrepareCarAssets(Next,false)!=EOctaneVehicleLoad::Loading)Car->PrepareCarAssets(Previous,false);
    }
}
void AOctaneGameMode::FinishGarageChoice(){Session->Settings.Save();View.bPreviewLoading=false;GarageLoad.PendingCar=INDEX_NONE;if(bReturnToSetup){bReturnToSetup=false;Show(EOctaneScreen::Setup);return;}Show(bSetupFlow?EOctaneScreen::Setup:EOctaneScreen::Menu);}
void AOctaneGameMode::ChooseTrack(){
    const int32 Course=View.Screen==EOctaneScreen::Setup?SetupCourse:View.Selected;if(!OctaneCatalog::HasMap(Course)){Notice(TEXT("CIRCUIT UNAVAILABLE"));return;}
    Session->Settings.Course=Course;Session->Settings.Save();
    if(Course!=ActiveCourse){Session->bEventOnArrival=bSetupFlow;OpenCourse(Course,false);}
    else Show(bSetupFlow?EOctaneScreen::Event:EOctaneScreen::Menu);
}
void AOctaneGameMode::Back(){
    if(View.Screen==EOctaneScreen::PauseGraphics){Session->Settings.Save();Show(EOctaneScreen::Paused);return;}
    if(View.Screen==EOctaneScreen::Paused){Show(EOctaneScreen::Race);return;}
    if(View.Screen==EOctaneScreen::Film){EndFilm();return;}if(View.Screen==EOctaneScreen::Title||View.Screen==EOctaneScreen::Menu||View.Screen==EOctaneScreen::Results)return;
    GarageLoad.PendingCar=INDEX_NONE;bConfirmGarage=false;View.bPreviewLoading=false;
    if(bReturnToSetup&&View.Screen==EOctaneScreen::Car){bReturnToSetup=false;Show(EOctaneScreen::Setup);return;}
    if(bSetupFlow){if(View.Screen==EOctaneScreen::Event){SetupCourse=Session->Settings.Course;Show(EOctaneScreen::Setup);return;}if(View.Screen==EOctaneScreen::Track){Show(EOctaneScreen::Setup);return;}bSetupFlow=false;}
    Session->Settings.Save();View.Course=&Car->GetTrack();Show(EOctaneScreen::Menu);
}
void AOctaneGameMode::Navigate(APlayerController& Player){
    if((View.Screen==EOctaneScreen::Paused||View.Screen==EOctaneScreen::PauseGraphics)&&Pressed(Player,{EKeys::Gamepad_Special_Right})){Back();return;}
    if(View.Screen==EOctaneScreen::Paused&&Pressed(Player,{EKeys::M}))ToggleMirrors();
    if(View.Screen==EOctaneScreen::Setup&&Pressed(Player,{EKeys::Gamepad_LeftShoulder})){Show(EOctaneScreen::Options);return;}
    if(View.Screen==EOctaneScreen::Setup&&Pressed(Player,{EKeys::P,EKeys::Gamepad_RightShoulder})){bReturnToSetup=true;Show(EOctaneScreen::Car);return;}
    if(Pressed(Player,{EKeys::Up,EKeys::W,EKeys::Gamepad_DPad_Up,EKeys::Gamepad_LeftStick_Up})){if(View.Screen==EOctaneScreen::Setup)MoveSetup(-1);else if(OctaneUI::IsStrip(View.Screen))ChoosePaint(Session->Settings.Paint()-1);else Move(-1);}
    if(Pressed(Player,{EKeys::Down,EKeys::S,EKeys::Gamepad_DPad_Down,EKeys::Gamepad_LeftStick_Down})){if(View.Screen==EOctaneScreen::Setup)MoveSetup(1);else if(OctaneUI::IsStrip(View.Screen))ChoosePaint(Session->Settings.Paint()+1);else Move(1);}
    if(Pressed(Player,{EKeys::Left,EKeys::A,EKeys::Gamepad_DPad_Left,EKeys::Gamepad_LeftStick_Left}))Change(-1);
    if(Pressed(Player,{EKeys::Right,EKeys::D,EKeys::Gamepad_DPad_Right,EKeys::Gamepad_LeftStick_Right}))Change(1);
    if(View.Screen==EOctaneScreen::Options&&Pressed(Player,{EKeys::Tab,EKeys::Gamepad_RightShoulder})){View.Page=View.Page==EOptionPage::Driving?EOptionPage::Graphics:EOptionPage::Driving;View.Selected=0;View.ScreenAge=View.SelectionAge=0;FillItems();}
    bool bAccept=Pressed(Player,{EKeys::Enter,EKeys::SpaceBar,EKeys::Gamepad_FaceButton_Bottom,EKeys::Gamepad_Special_Right});
    FVector2D Mouse;int32 Width=0,Height=0;Player.GetViewportSize(Width,Height);
    if(Height>0&&Player.GetMousePosition(Mouse.X,Mouse.Y)){
        const float k=1080.f/Height;const FVector2f At(Mouse.X*k,Mouse.Y*k);const bool bMoved=!Mouse.Equals(LastMouse,.5),bClick=Player.WasInputKeyJustPressed(EKeys::LeftMouseButton);LastMouse=Mouse;
        if(bClick&&(View.Screen==EOctaneScreen::Title||View.Screen==EOctaneScreen::Film))bAccept=true;
        if(bClick)for(int32 i=0;i<OctaneCatalog::Paints().Num();++i)if(OctaneUI::PaintBounds(i).IsInside(At))ChoosePaint(i);
        for(int32 i=0;(bMoved||bClick)&&i<View.Items.Num();++i)if(OctaneUI::ItemBounds(View,i,Width*k).IsInside(At)){
            if(View.Screen==EOctaneScreen::Setup){if(bClick){SelectSetupItem(i);bAccept=i==View.Items.Num()-1;}break;}
            const bool bWas=i==View.Selected;if(!bWas&&(bClick||!OctaneUI::IsStrip(View.Screen))){if(OctaneUI::IsStrip(View.Screen))Change(i-View.Selected);else Move(i-View.Selected);}
            if(bClick&&(bWas||!OctaneUI::IsStrip(View.Screen))){if(View.Screen==EOctaneScreen::Event&&i<View.Items.Num()-1)Change(1);else bAccept=true;}break;
        }
    }
    // The handbrake uses the same buttons, so a press just after the finish must not skip the table.
    if(View.Screen==EOctaneScreen::Results&&View.ScreenAge<ResultsHold)bAccept=false;
    if(bAccept)Accept();else if(Pressed(Player,{EKeys::Escape,EKeys::BackSpace,EKeys::RightMouseButton,EKeys::Gamepad_FaceButton_Right}))Back();
}
