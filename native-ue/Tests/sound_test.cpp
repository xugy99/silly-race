// Renders the game's sound to WAV files without a sound device. Reads the list of loops from Tests/test_sound.py on stdin.
#include "../Source/OctaneNative/Audio/OctaneAudioMix.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iostream>
#include <iterator>
#include <map>
#include <string>
using namespace Sound;
static constexpr double Rate=48000;
static Clip ReadWav(const std::string& path){
    std::ifstream file(path,std::ios::binary);const std::vector<char> b{std::istreambuf_iterator<char>(file),{}};Clip c;
    if(b.size()<44){std::fprintf(stderr,"cannot read %s\n",path.c_str());std::exit(1);}
    for(size_t at=12;at+8<=b.size();){uint32_t size;std::memcpy(&size,&b[at+4],4);
        if(!std::memcmp(&b[at],"fmt ",4)){uint32_t r;std::memcpy(&r,&b[at+12],4);c.Rate=r;}
        if(!std::memcmp(&b[at],"data",4)){c.Samples.resize(size/2);std::memcpy(c.Samples.data(),&b[at+8],size/2*2);break;}
        at+=8+size+size%2;}
    return c;
}
struct File {
    std::vector<int16_t> Data;
    void Add(const float* v,int n){for(int i=0;i<n;++i)Data.push_back(int16_t(std::lround(std::clamp(v[i],-1.f,1.f)*32767)));}
    void Save(const std::string& path) const {
        std::ofstream f(path,std::ios::binary);const uint32_t size=uint32_t(Data.size()*2),all=36+size,sixteen=16,rate=uint32_t(Rate),bytes=rate*4;const uint16_t pcm=1,two=2,frame=4,bits=16;
        const auto w=[&](const auto& v){f.write(reinterpret_cast<const char*>(&v),sizeof v);};f.write("RIFF",4);w(all);f.write("WAVEfmt ",8);w(sixteen);w(pcm);w(two);w(rate);w(bytes);w(frame);w(bits);f.write("data",4);w(size);f.write(reinterpret_cast<const char*>(Data.data()),size);
    }
};
int main(int argc,char** argv){
    if(argc!=2)return 2;const std::string out=std::string(argv[1])+"/";Library lib;std::map<std::string,int> banks,places;std::string kind,name,path;double rpm,native,load,gain;
    while(std::cin>>kind>>name>>path>>rpm>>native>>load>>gain){
        if(kind=="bank"){if(!banks.count(name)){banks[name]=int(lib.Banks.size());lib.Banks.emplace_back();}lib.Banks[banks[name]].push_back({rpm,native,load,gain,ReadWav(path)});}
        else if(kind=="bed"){bool bed=false;for(int i=0;i<int(std::size(BedNames));++i)if(name==BedNames[i]){lib.Beds[i]=ReadWav(path);bed=true;}if(!bed){places[name]=int(lib.Places.size());lib.Places.push_back(ReadWav(path));}}
        else for(int i=0;i<ShotCount;++i)if(name==ShotNames[i])lib.Shots[i]=ReadWav(path);
    }
    const auto drive=[&](const CarSound& c){Drive d;d.Car=c.How;d.Car.Bank=c.Bank.empty()?-1:banks.at(std::string(c.Bank));d.bRunning=true;d.Volume=1;return d;};
    constexpr int Frame=800;float buffer[2*Frame];
    // Every car: up through the revs on full throttle, off the throttle, then steady speeds with full, half and no load.
    for(const CarSound& c:CarSounds){
        for(const bool inside:{false,true}){
            Mixer mixer(lib);File file;Drive d=drive(c);d.bInside=inside;const double low=d.Car.Bank<0?20:d.Car.MaxRpm*.28;double top=0;
            for(int i=0;i<60*8;++i){const double t=i/60.;d.Load=t<5?1:0;d.Rpm=t<5?low+(d.Car.MaxRpm-low)*t/5:d.Car.MaxRpm-(d.Car.MaxRpm-low)*(t-5)/3;d.Speed=60*(d.Rpm/d.Car.MaxRpm);d.bShifting=false;mixer.Update(d,{});mixer.Render(buffer,Frame,Rate);file.Add(buffer,2*Frame);top=std::max(top,mixer.GetSpool());}
            file.Save(out+std::string(c.Car)+(inside?"_inside.wav":"_sweep.wav"));if(!inside)std::printf("%s pops %d spool %.2f\n",std::string(c.Car).c_str(),mixer.GetPops(),top);
        }
        if(c.Bank.empty())continue;
        // Only the engine, for the pitch check.
        EngineVoice voice;const Bank& bank=lib.Banks[banks.at(std::string(c.Bank))];File file;for(const double part:{.3,.45,.6,.75,.9}){for(int i=0;i<60;++i){float mono[Frame]={};voice.Render(bank,c.How.MaxRpm*part,1,false,.8,1,false,mono,Frame,Rate);for(int k=0;k<Frame;++k)buffer[2*k]=buffer[2*k+1]=mono[k];file.Add(buffer,2*Frame);}}
        file.Save(out+std::string(c.Car)+"_steady.wav");
    }
    // Every loop alone at normal pitch, and every single sound.
    for(int b=0;b<BedCount-1;++b){
        Mixer mixer(lib);File file;Drive d=drive(CarSounds[0]);d.Car.Bank=0;d.Car.Gain=0;d.Speed=30;
        const Bed bed=Bed(b);const auto tyres=[&](Ground g,double skid){for(auto& t:d.Tyres)t={g,skid};};
        if(bed==Bed::Squeal||bed==Bed::Scrub)tyres(Ground::Asphalt,.8);if(bed==Bed::Gravel)tyres(Ground::Rough,.6);if(bed==Bed::Snow)tyres(Ground::Snow,.6);if(bed==Bed::Kerb)tyres(Ground::Kerb,0);
        if(bed==Bed::Rain||bed==Bed::Spray)d.bRain=true;if(bed==Bed::Scrape)d.bScraping=true;if(bed==Bed::Jet)d.bJet=true;if(bed==Bed::Chain||bed==Bed::Freewheel){d=drive(CarSounds[std::size(CarSounds)-1]);d.Speed=12;d.Load=bed==Bed::Chain;}
        if(bed==Bed::Turbo||bed==Bed::Whine||bed==Bed::Electric)d.Load=d.Rpm=1;
        for(int i=0;i<60*4;++i){mixer.Update(d,{});mixer.Render(buffer,Frame,Rate);file.Add(buffer,2*Frame);}
        file.Save(out+"bed_"+BedNames[b]+".wav");std::printf("bed %s level %.3f\n",BedNames[b],mixer.GetLevels().Gain[b]);
    }
    {Mixer mixer(lib);File file;Drive d=drive(CarSounds[0]);d.bRunning=false;for(int s=0;s<ShotCount;++s){mixer.Update(d,{});mixer.Play(Shot(s));for(int i=0;i<60;++i){mixer.Render(buffer,Frame,Rate);file.Add(buffer,2*Frame);}}file.Save(out+"shots.wav");}
    for(const PlaceSound& p:PlaceSounds){Mixer mixer(lib);File file;Drive d=drive(CarSounds[0]);d.bRunning=false;d.Place=places.at(std::string(p.Loop));for(int i=0;i<60*15;++i){mixer.Update(d,{});mixer.Render(buffer,Frame,Rate);file.Add(buffer,2*Frame);}file.Save(out+"place_"+std::string(p.Course)+".wav");}
    // Five rivals drive past from behind; Doppler comes from their closing speed.
    {Mixer mixer(lib);File file;Drive d=drive(CarSounds[4]);d.Car.Gain=0;d.Rpm=3000;
        for(int i=0;i<60*8;++i){const double t=i/60.;std::vector<Rival> cars;for(int r=0;r<5;++r){const CarSound& c=CarSounds[r*2];Rival v;v.Id=r+1;v.Car=drive(c).Car;v.Rpm=c.How.MaxRpm*.8;v.Load=1;const double along=(t-2-r)*22;v.Distance=std::hypot(along,3.5);v.Pan=r%2?.8:-.8;v.Doppler=343/(343+22*along/v.Distance);cars.push_back(v);}
            mixer.Update(d,cars);mixer.Render(buffer,Frame,Rate);file.Add(buffer,2*Frame);}
        file.Save(out+"rivals.wav");}
    // The loudest moment in the game must not clip, and volume 0 must be silent.
    for(const bool quiet:{false,true}){Mixer mixer(lib);File file;Drive d=drive(CarSounds[4]);d.Volume=quiet?0:1;d.Load=1;d.Rpm=7000;d.Speed=55;d.bRain=d.bJet=d.bScraping=true;d.Place=0;for(auto& t:d.Tyres)t={Ground::Rough,1};std::vector<Rival> cars;for(int r=0;r<5;++r)cars.push_back({r+1,d.Car,6500,1,4,0,1});
        for(int i=0;i<60*3;++i){if(i%20==0)mixer.Play(Shot::Metal);mixer.Update(d,cars);mixer.Render(buffer,Frame,Rate);file.Add(buffer,2*Frame);}file.Save(out+(quiet?"volume0.wav":"loudest.wav"));}
}
