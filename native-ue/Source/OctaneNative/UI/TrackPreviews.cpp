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
bool Decode(IImageWrapperModule& Module,const FString& Path,FImage& Image){
    TArray<uint8> Bytes;
    if(!FFileHelper::LoadFileToArray(Bytes,*Path)||!Module.DecompressImage(Bytes.GetData(),Bytes.Num(),Image))return false;
    if(Image.SizeX<=0||Image.SizeY<=0||Image.SizeX>2048||Image.SizeY>2048)return false;
    Image.ChangeFormat(ERawImageFormat::BGRA8,EGammaSpace::sRGB);
    return true;
}
}
void FTrackPreviewCache::Tick(){
    check(IsInGameThread());
    if(!Batch){
        Batch=MakeShared<FBatch,ESPMode::ThreadSafe>();
        struct FFile {FString Path;int32 Index;};
        TArray<FFile> Files;
        const auto& Tracks=OctaneCatalog::Courses();
        const FString Root=FPaths::ProjectContentDir()/TEXT("UI");
        for(int32 i=0;i<Tracks.Num();++i)Files.Add({Root/TEXT("TrackPreviews")/(FString(Tracks[i].Key)+TEXT(".jpg")),i});
        auto* Module=&FModuleManager::LoadModuleChecked<IImageWrapperModule>(TEXT("ImageWrapper"));
        Async(EAsyncExecution::ThreadPool,[State=Batch,Files=MoveTemp(Files),Module]{
            for(const auto& File:Files){
                FImage Image;
                if(!Decode(*Module,File.Path,Image))continue;
                FDecoded Item;
                Item.Index=File.Index;Item.Width=Image.SizeX;Item.Height=Image.SizeY;Item.Pixels=MoveTemp(Image.RawData);
                State->Decoded.Enqueue(MoveTemp(Item));
            }
            State->bComplete.Store(true);
        });
    }
    FDecoded Item;
    if(!Batch->Decoded.Dequeue(Item))return;
    if(auto* Texture=UTexture2D::CreateTransient(Item.Width,Item.Height,PF_B8G8R8A8)){
        auto& Mip=Texture->GetPlatformData()->Mips[0];
        void* Pixels=Mip.BulkData.Lock(LOCK_READ_WRITE);
        FMemory::Memcpy(Pixels,Item.Pixels.GetData(),Item.Pixels.Num());
        Mip.BulkData.Unlock();
        Texture->SRGB=true;
        Texture->NeverStream=true;
        Texture->Filter=TF_Bilinear;
        Texture->UpdateResource();
        Textures.Add(Item.Index,TStrongObjectPtr<UTexture2D>(Texture));
    }
}
UTexture2D* FTrackPreviewCache::Find(int32 Course) const {
    const auto* Texture=Textures.Find(Course);
    return Texture?Texture->Get():nullptr;
}
bool FTrackPreviewCache::IsComplete() const {return Batch&&Batch->bComplete.Load()&&Batch->Decoded.IsEmpty();}
}
