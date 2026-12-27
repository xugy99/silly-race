#include "TrackPreviews.h"
#include "Vehicle/OctaneCatalog.h"
#include "Async/Async.h"
#include "IImageWrapper.h"
#include "IImageWrapperModule.h"
#include "ImageCore.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "TextureResource.h"

namespace OctaneUI {
namespace {
int32 PhotoID(int32 Car,int32 Course){return Car*OctaneCatalog::Courses().Num()+Course;}
bool Decode(IImageWrapperModule& Module,const FString& Path,FImage& Image){
    TArray<uint8> Bytes;
    if(!FFileHelper::LoadFileToArray(Bytes,*Path)||!Module.DecompressImage(Bytes.GetData(),Bytes.Num(),Image))return false;
    if(Image.SizeX<=0||Image.SizeY<=0||Image.SizeX>2048||Image.SizeY>2048)return false;
    Image.ChangeFormat(ERawImageFormat::BGRA8,EGammaSpace::sRGB);
    return true;
}
}
bool FTrackPreviewCache::HasRoadPhoto(int32 Car){
    if(!OctaneCatalog::Cars().IsValidIndex(Car))return false;
    const FString Key=OctaneCatalog::Cars()[Car].Key;
    return Key==TEXT("mazda6")||Key==TEXT("polo2009")||Key==TEXT("golf");
}
UTexture2D* FTrackPreviewCache::FindRoadPhoto(int32 Car,int32 Course) const {
    const auto* Photo=Photos.Find(PhotoID(Car,Course));
    return Photo?Photo->Get():nullptr;
}
void FTrackPreviewCache::Tick(int32 Car,int32 Course){
    check(IsInGameThread());
    if(!Batch){
        Batch=MakeShared<FBatch,ESPMode::ThreadSafe>();
        struct FFile {FString Path;int32 Index;EKind Kind;};
        TArray<FFile> Files;
        const auto& Tracks=OctaneCatalog::Courses();const auto& Models=OctaneCatalog::Cars();
        const FString Root=FPaths::ProjectContentDir()/TEXT("UI");
        for(int32 i=0;i<Tracks.Num();++i)Files.Add({Root/TEXT("TrackPreviews")/(FString(Tracks[i].Key)+TEXT("-scene.jpg")),i,EKind::Scene});
        for(int32 i=0;i<Models.Num();++i)if(!HasRoadPhoto(i))Files.Add({Root/TEXT("CarPreviews")/(FString(Models[i].Key)+TEXT("-hero.png")),i,EKind::Hero});
        for(int32 i=0;i<Models.Num();++i)if(!HasRoadPhoto(i))Files.Add({Root/TEXT("CarPreviews")/(FString(Models[i].Key)+TEXT("-night-hero.png")),i,EKind::HeroNight});
        for(int32 i=0;i<Tracks.Num();++i)Files.Add({Root/TEXT("TrackPreviews")/(FString(Tracks[i].Key)+TEXT(".jpg")),i,EKind::Track});
        auto* Module=&FModuleManager::LoadModuleChecked<IImageWrapperModule>(TEXT("ImageWrapper"));
        Async(EAsyncExecution::ThreadPool,[State=Batch,Files=MoveTemp(Files),Module]{
            for(const auto& File:Files){
                FImage Image;
                if(!Decode(*Module,File.Path,Image))continue;
                FDecoded Item;
                Item.Index=File.Index;Item.Kind=File.Kind;Item.Width=Image.SizeX;Item.Height=Image.SizeY;Item.Pixels=MoveTemp(Image.RawData);
                State->Decoded.Enqueue(MoveTemp(Item));
            }
            State->bComplete.Store(true);
        });
    }
    FDecoded Item;
    const bool Road=HasRoadPhoto(Car)&&OctaneCatalog::Courses().IsValidIndex(Course);
    const int32 Wanted=Road?PhotoID(Car,Course):INDEX_NONE;
    const bool bFinished=PendingPhoto.IsValid()&&PendingPhoto.IsReady();
    if(bFinished){
        Item=PendingPhoto.Get();PendingPhoto=TFuture<FDecoded>();
        if(Item.Pixels.IsEmpty())Missing.Add(Item.Index);
    }
    if(Road&&Photos.Contains(Wanted)){
        if(Recent.Last()!=Wanted){Recent.Remove(Wanted);Recent.Add(Wanted);}
    }else if(Road&&!PendingPhoto.IsValid()&&!Missing.Contains(Wanted)&&(!bFinished||Item.Index!=Wanted)){
        const FString File=FString::Printf(TEXT("%s-%s.jpg"),OctaneCatalog::Courses()[Course].Key,OctaneCatalog::Cars()[Car].Key);
        const FString Path=FPaths::ProjectContentDir()/TEXT("UI/CarPreviews")/File;
        auto* Module=&FModuleManager::LoadModuleChecked<IImageWrapperModule>(TEXT("ImageWrapper"));
        PendingPhoto=Async(EAsyncExecution::ThreadPool,[Module,Path,Wanted]{
            FDecoded Result;Result.Index=Wanted;FImage Image;
            if(Decode(*Module,Path,Image)){
                Result.Width=Image.SizeX;Result.Height=Image.SizeY;Result.Pixels=MoveTemp(Image.RawData);
            }
            return Result;
        });
    }
    // A completed request can belong to a previous selection.
    if(bFinished){
        if(Item.Pixels.IsEmpty()||Item.Index!=Wanted)return;
    }else if(!Batch->Decoded.Dequeue(Item))return;
    if(auto* Texture=UTexture2D::CreateTransient(Item.Width,Item.Height,PF_B8G8R8A8)){
        auto& Mip=Texture->GetPlatformData()->Mips[0];
        void* Pixels=Mip.BulkData.Lock(LOCK_READ_WRITE);
        FMemory::Memcpy(Pixels,Item.Pixels.GetData(),Item.Pixels.Num());
        Mip.BulkData.Unlock();
        Texture->SRGB=true;
        Texture->NeverStream=true;
        Texture->Filter=TF_Bilinear;
        Texture->UpdateResource();
        if(bFinished){
            if(Recent.Num()>=4){Photos.Remove(Recent[0]);Recent.RemoveAt(0);}
            Recent.Add(Item.Index);Photos.Add(Item.Index,TStrongObjectPtr<UTexture2D>(Texture));return;
        }
        auto& Cache=Item.Kind==EKind::Scene?Scenes:Item.Kind==EKind::Hero?Heroes:Item.Kind==EKind::HeroNight?HeroesNight:Textures;
        Cache.Add(Item.Index,TStrongObjectPtr<UTexture2D>(Texture));
    }
}
UTexture2D* FTrackPreviewCache::Find(int32 Course) const {
    const auto* Texture=Textures.Find(Course);
    return Texture?Texture->Get():nullptr;
}
UTexture2D* FTrackPreviewCache::FindScene(int32 Course) const {
    const auto* Texture=Scenes.Find(Course);
    return Texture?Texture->Get():Find(Course);
}
UTexture2D* FTrackPreviewCache::FindHero(int32 Car,bool bNight) const {
    if(bNight)if(const auto* Night=HeroesNight.Find(Car))return Night->Get();
    const auto* Texture=Heroes.Find(Car);
    return Texture?Texture->Get():nullptr;
}
bool FTrackPreviewCache::IsComplete() const {return !PendingPhoto.IsValid()&&Batch&&Batch->bComplete.Load()&&Batch->Decoded.IsEmpty();}
}
