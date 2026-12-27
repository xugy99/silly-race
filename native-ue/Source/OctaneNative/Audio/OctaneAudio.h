#pragma once
// Plays the mix of OctaneAudioMix.h. It only reads the game: the car, the race, the menu and the settings.
#include "CoreMinimal.h"
#include "Components/SynthComponent.h"
#include "Subsystems/WorldSubsystem.h"
#include "OctaneAudioMix.h"
#include "Core/OctaneTypes.h"
#include "OctaneAudio.generated.h"

class AOctaneCar;
class AOctaneGameMode;
class FOctaneAudioLoader;

/** One sound source for the whole game. Its own thread mixes; the game thread hands over what every car does. */
UCLASS()
class UOctaneAudio : public USynthComponent {
    GENERATED_BODY()
public:
    UOctaneAudio(const FObjectInitializer& Initializer);
    virtual void TickComponent(float DeltaTime,ELevelTick TickType,FActorComponentTickFunction* Function) override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    void BeginLibraryRequest();
    bool IsReady() const;
    bool HasFailed() const;
    float GetLoadProgress() const;
protected:
    virtual bool Init(int32& SampleRate) override;
    virtual int32 OnGenerateAudio(float* Out,int32 Samples) override;
private:
    struct FCue {Sound::Shot What;double Gain=1,Pitch=1,Pan=0;};
    FCriticalSection Gate;Sound::Drive Shared;std::vector<Sound::Rival> SharedRivals;TArray<FCue> Cues; // guarded by Gate
    TSharedPtr<FOctaneAudioLoader> Loader;
    TSharedPtr<const Sound::Library> Library;TUniquePtr<Sound::Mixer> Mixer;double MixRate=48000;
    // Game thread only
    Sound::Drive State;std::vector<Sound::Rival> Rivals;TArray<FCue> Pending;
    EOctaneScreen Screen=EOctaneScreen::Title;int32 Selected=0,Lights=0,Course=INDEX_NONE,Gear=0;bool bStarted=false,bBoundToCar=false,bWasLocked=true;double ShiftLeft=0,Airborne=0,HitWait=0,ScrapeLeft=0;FString Values;
    // Checks without a sound device
    bool bSilent=false,bLog=false;FString WavPath;TArray<int16> Recorded;double Peak=0,LogWait=0,Behind=0;

    void Cue(Sound::Shot What,double Gain=1,double Pitch=1,double Pan=0){Pending.Add({What,Gain,Pitch,Pan});}
    void ReadCar(AOctaneCar& Car,double DeltaTime);
    void ReadRivals(const AOctaneCar& Car);
    void ReadEvents(const AOctaneCar& Car);
    void ReadMenu(AOctaneGameMode& Game);
    void TakeOver();
    void RenderSilently(double DeltaTime);
};
/** Puts the sound into every game map. */
UCLASS()
class UOctaneAudioWorld : public UWorldSubsystem {
    GENERATED_BODY()
public:
    virtual void OnWorldBeginPlay(UWorld& World) override;
    bool IsReady() const;
    bool HasFailed() const;
    float GetLoadProgress() const;
protected:
    virtual bool DoesSupportWorldType(const EWorldType::Type Type) const override {return Type==EWorldType::Game||Type==EWorldType::PIE;}
private:
    UPROPERTY() TObjectPtr<UOctaneAudio> Audio;
};
