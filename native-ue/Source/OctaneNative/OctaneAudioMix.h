#pragma once
// The sound of the game as plain C++: what the car does goes in, stereo comes out. The game plays it through OctaneAudio.cpp and
// Tests/sound_test.cpp renders it to files, so both hear the same thing. No Unreal types here.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <string_view>
#include <vector>
namespace Sound {
inline double Unit(double v){return std::clamp(v,0.,1.);}
inline double Mix(double a,double b,double t){return a+(b-a)*t;}
struct Clip {std::vector<int16_t> Samples;double Rate=48000;};
/** One engine loop, recorded or built at NativeRpm. */
struct Loop {double Rpm=1000,NativeRpm=1000,Load=1,Gain=1;Clip Sound;};
using Bank=std::vector<Loop>;
/** Reads a loop at a fractional place. */
inline float Read(const std::vector<int16_t>& s,double at){
    const size_t n=s.size(),i=size_t(at),next=i+1<n?i+1:0;const float f=float(at-double(i));return (s[i]+(s[next]-s[i])*f)*(1.f/32768);
}

enum class Bed {Squeal,Scrub,Road,Gravel,Snow,Wind,Rain,Spray,Scrape,Kerb,Turbo,Whine,Electric,Jet,Chain,Freewheel,Place,Count};
enum class Shot {Click,Accept,Back,Light,Go,Shift,Pop1,Pop2,Pop3,Flutter,Thud,Metal,Land,Box,Fire,Egg,Zap,Ice,Warning,Lap,Finish,Rescue,Count};
constexpr int BedCount=int(Bed::Count),ShotCount=int(Shot::Count);
inline constexpr const char* BedNames[]={"squeal","scrub","road","gravel","snow","wind","rain","spray","scrape","kerb","turbo","whine","electric","jet","chain","freewheel"};
inline constexpr const char* ShotNames[]={"click","accept","back","light","go","shift","pop1","pop2","pop3","flutter","thud","metal","land","box","fire","egg","zap","ice","warning","lap","finish","rescue"};

/** Sounds outside the car: the cabin dulls them. The others are messages to the player. */
inline constexpr bool IsOutside(Shot s){return (s>=Shot::Shift&&s<=Shot::Land)||(s>=Shot::Fire&&s<=Shot::Ice);}

/** All loops in memory. Read-only while it plays. */
struct Library {std::vector<Bank> Banks;std::array<Clip,BedCount> Beds;std::array<Clip,ShotCount> Shots;std::vector<Clip> Places;};

/** How a car sounds besides its engine loops. Bank -1 has no engine. */
struct Character {int Bank=-1;double Gain=1,MaxRpm=7000,Turbo=0,Whine=0,Electric=0,Crackle=0,ShiftThump=1;bool bOpen=false;};
struct CarSound {std::string_view Car,Bank;Character How;};
/** One voice per kind of engine. Only the McLaren and the Puma are recordings; see docs/credits/sound.md. */
inline constexpr CarSound CarSounds[]={
    {"mclaren","mclaren",{-1,1.6,12200,.3,.35,.6,.45,.8,true}},{"f1","mclaren",{-1,1.6,12200,.3,.35,.6,.45,.8,true}},{"duck","mclaren",{-1,1.5,12200,.3,.3,.4,.45,.8,true}},
    {"ferrari","v8",{-1,.9,8500,.35,.12,0,.6,.7,false}},
    {"puma","puma",{-1,1,7500,1,.8,.3,1,1,false}},{"skoda","rally",{-1,.95,6900,.9,.75,0,.9,1,false}},{"polo","rally",{-1,1,7500,1,.95,0,1,1,false}},
    {"mazda6","road",{-1,.8,6500,0,.05,0,0,.2,false}},{"polo2009","road",{-1,.72,6250,0,.09,0,0,.2,false}},{"golf","road",{-1,.95,6500,.5,.05,0,.45,.4,false}},
    {"comet","kart",{-1,.85,14500,0,.3,0,.4,.6,true}},{"manta","kart",{-1,.85,13200,.4,.4,0,.4,.6,true}},
    {"pelican","",{-1,1,120,0,0,0,0,0,true}}};
/** Loop of each place; the course keys of the catalog. */
struct PlaceSound {std::string_view Course,Loop;};
inline constexpr PlaceSound PlaceSounds[]={{"lake","lake"},{"cape","coast"},{"blossom","spring"},{"orbit","space"},{"forest","pines"},{"city","city"},{"mesa","desert"},{"alpine","alpine"},{"neon","neon"}};
enum class Ground {Air,Asphalt,Kerb,Rough,Snow};
/** What the player's car does right now. */
struct Drive {
    Character Car;double Rpm=1000,Load=0,Speed=0,TopSpeed=80;bool bShifting=false;
    struct Tyre {Ground On=Ground::Asphalt;double Skid=0;};std::array<Tyre,4> Tyres;
    bool bScraping=false,bJet=false,bRain=false,bInside=false,bRunning=false;
    int Place=-1;double Volume=.8,PlaceGain=1;
};
struct Rival {int Id=0;Character Car;double Rpm=1000,Load=0,Distance=100,Pan=0,Doppler=1;};

/** Wanted loudness and pitch of every loop. */
struct Levels {
    double Engine=0,Master=0,Muffle=20000;std::array<double,BedCount> Gain{},Pitch{};
    double& operator[](Bed b){return Gain[int(b)];}double operator[](Bed b) const {return Gain[int(b)];}
};
/** Turns the state of the car into levels. Tyre numbers follow src/render/simcade-audio.mjs of the web game. */
inline Levels Balance(const Drive& d,double spool){
    Levels l;l.Pitch.fill(1);const auto pitch=[&](Bed b)->double&{return l.Pitch[int(b)];};
    const double speed=std::abs(d.Speed),part=Unit(speed/d.TopSpeed),rolling=Unit(speed/15);double squeal=0,scrub=0,rough=0,snow=0,road=0,kerb=0;
    for(const auto& t:d.Tyres){
        if(t.On==Ground::Rough)rough+=rolling*.06+t.Skid*.16;
        else if(t.On==Ground::Snow)snow+=rolling*.05+t.Skid*.12;
        else if(t.On!=Ground::Air){
            // A tyre hums first, then howls. On a wet road it only hisses.
            squeal+=d.bRain?0:Unit((t.Skid-.18)/.6)*rolling*.24;scrub+=t.Skid*rolling*(d.bRain?.16:.12);road+=rolling*(.25+.75*part)*.05;kerb+=t.On==Ground::Kerb?rolling*.5:0;
        }
    }
    l[Bed::Squeal]=squeal/4;l[Bed::Scrub]=scrub/4;l[Bed::Gravel]=rough;l[Bed::Snow]=snow;l[Bed::Road]=road/4;l[Bed::Kerb]=std::min(1.,kerb)*.55;
    pitch(Bed::Squeal)=Mix(.82,1.2,Unit(speed/55));pitch(Bed::Scrub)=Mix(.7,1.7,part);pitch(Bed::Gravel)=Mix(.75,1.35,Unit(speed/35));pitch(Bed::Snow)=Mix(.8,1.25,Unit(speed/35));
    pitch(Bed::Road)=Mix(.7,1.5,part);pitch(Bed::Kerb)=std::clamp(speed/2.4/10,.15,4.); // one ridge every 2.4 m, ten ridges in the loop
    l[Bed::Wind]=part*part*(d.Car.bOpen||!d.bInside?.42:.2);pitch(Bed::Wind)=Mix(.7,1.45,part);
    l[Bed::Rain]=d.bRain?(d.bInside&&!d.Car.bOpen?.2:.13):0;l[Bed::Spray]=d.bRain?.3*Unit(speed/50):0;
    l[Bed::Scrape]=d.bScraping?.5*Unit(speed/12):0;pitch(Bed::Scrape)=Mix(.8,1.3,Unit(speed/50));
    l[Bed::Turbo]=d.Car.Turbo*spool*spool*.3;pitch(Bed::Turbo)=Mix(.42,1.25,spool);
    l[Bed::Whine]=d.Car.Whine*Unit(speed/35)*(.25+.75*d.Load)*.3;pitch(Bed::Whine)=std::clamp(.3+speed*.024,.3,2.4);
    l[Bed::Electric]=d.Car.Electric*Unit(speed/20)*(.35+.65*d.Load)*.16;pitch(Bed::Electric)=Mix(.4,1.9,part);
    l[Bed::Jet]=d.bJet?.55:0;
    if(d.Car.Bank<0){const double legs=Unit(d.Load*4);l[Bed::Chain]=rolling*legs*.8;l[Bed::Freewheel]=rolling*(1-legs)*.8;pitch(Bed::Chain)=std::clamp(speed/14,.25,2.4);pitch(Bed::Freewheel)=std::clamp(speed/11,.25,2.6);}
    l.Engine=d.Car.Gain*(d.bInside?1.12:1);
    if(!d.bRunning){for(double& g:l.Gain)g=0;l.Engine=0;}
    l[Bed::Rain]=d.bRain&&!d.bRunning?.09:l[Bed::Rain];
    // The place is loudest when standing still.
    l[Bed::Place]=d.Place<0?0:d.PlaceGain*.5*(1-.75*Unit(speed/30))*(d.bInside&&!d.Car.bOpen?.45:1);
    l.Muffle=d.bInside?(d.Car.bOpen?6500:1900):16000;l.Master=std::pow(Unit(d.Volume),1.6);return l;
}

/** Plays the loops of one engine on a common crank clock, so all layers stay in step and pitch follows rpm exactly. */
class EngineVoice {
public:
    /** Adds `frames` samples. `cheap` uses one load layer, for the other cars. */
    void Render(const Bank& bank,double rpm,double load,bool shifting,double gain,double clock,bool cheap,float* out,int frames,double rate){
        if(Used!=&bank){Used=&bank;Sort(bank);Rpm=rpm;Load=load;Gain=0;}
        const double lowest=Speeds.front().Rpm,wanted=std::max(lowest*.4,rpm),target=Unit(load)*(shifting?.12:1),a=1-std::exp(-1/(rate*.022)),b=1-std::exp(-1/(rate*.03));
        const double rpmEnd=Mix(Rpm,wanted,1-std::pow(1-a,frames)),loadEnd=Mix(Load,target,1-std::pow(1-b,frames)),middle=(Rpm+rpmEnd)/2,pull=cheap?(target>.4?1:.5):(Load+loadEnd)/2;
        size_t high=0;while(high<Speeds.size()&&Speeds[high].Rpm<middle)++high;const size_t low=high?high-1:0;high=std::min(high,Speeds.size()-1);
        const double between=low==high?0:(middle-Speeds[low].Rpm)/(Speeds[high].Rpm-Speeds[low].Rpm);
        struct Part {const Loop* L;double From,To;};Part parts[4];int count=0;
        const auto add=[&](const std::vector<const Loop*>& rows,double share){
            if(share<=0)return;size_t up=0;while(up<rows.size()&&rows[up]->Load<pull)++up;const size_t down=up?up-1:0;up=std::min(up,rows.size()-1);
            // Recordings with one load only: turn them down off the throttle.
            if(down==up){const double part=rows[up]->Load>pull?Mix(.32,1,pull/std::max(.01,rows[up]->Load)):1;parts[count++]={rows[up],0,share*part};return;}
            const double t=(pull-rows[down]->Load)/(rows[up]->Load-rows[down]->Load);parts[count++]={rows[down],0,share*(1-t)};parts[count++]={rows[up],0,share*t};
        };
        add(Speeds[low].Rows,1-between);add(Speeds[high].Rows,between);
        for(int i=0;i<count;++i)for(const auto& old:Last)if(old.L==parts[i].L)parts[i].From=old.To;
        // Layers that just stopped still fade out over this block.
        Part fading[8];int faded=0;for(int i=0;i<count;++i)fading[faded++]=parts[i];
        for(const auto& old:Last){bool kept=!old.L||old.To<=0;for(int i=0;i<count;++i)kept|=parts[i].L==old.L;if(!kept)fading[faded++]={old.L,old.To,0};}
        const double cycles=Cycles;double at=0;
        for(int p=0;p<faded;++p){
            const Loop& l=*fading[p].L;const auto& s=l.Sound.Samples;const double n=double(s.size()),scale=120*l.Sound.Rate/l.NativeRpm;double r=Rpm;at=std::fmod(cycles*scale,n);
            for(int i=0;i<frames;++i){
                const double t=double(i+1)/frames;r+=(wanted-r)*a;at+=r*clock/(120*rate)*scale;while(at>=n)at-=n;
                out[i]+=Read(s,at)*float(l.Gain*Mix(fading[p].From,fading[p].To,t)*Mix(Gain,gain,t));
            }
        }
        double r=Rpm;for(int i=0;i<frames;++i){r+=(wanted-r)*a;Cycles+=r*clock/(120*rate);}
        Rpm=rpmEnd;Load=loadEnd;Gain=gain;for(int i=0;i<4;++i)Last[i]=i<count?Playing{parts[i].L,parts[i].To}:Playing{};
        if(Cycles>1e7)Cycles=0;
    }
    bool IsSilent() const {return Gain<=1e-4;}
    void Stop(){Used=nullptr;Gain=0;Last={};}
private:
    struct Speed {double Rpm;std::vector<const Loop*> Rows;};struct Playing {const Loop* L=nullptr;double To=0;};
    const Bank* Used=nullptr;std::vector<Speed> Speeds;std::array<Playing,4> Last{};double Cycles=0,Rpm=1000,Load=0,Gain=0;
    void Sort(const Bank& bank){
        Speeds.clear();Last={};
        for(const Loop& l:bank){auto it=std::find_if(Speeds.begin(),Speeds.end(),[&](const Speed& s){return s.Rpm==l.Rpm;});if(it==Speeds.end()){Speeds.push_back({l.Rpm,{}});it=Speeds.end()-1;}it->Rows.push_back(&l);}
        for(Speed& s:Speeds)std::sort(s.Rows.begin(),s.Rows.end(),[](auto* x,auto* y){return x->Load<y->Load;});
        std::sort(Speeds.begin(),Speeds.end(),[](const Speed& x,const Speed& y){return x.Rpm<y.Rpm;});
    }
};

/** The whole mix. Update and Render belong to one thread; the game hands over copies of its state. */
class Mixer {
public:
    explicit Mixer(const Library& library):Lib(library){}
    void Play(Shot shot,double gain=1,double pitch=1,double pan=0,double delay=0){
        const Clip& c=Lib.Shots[int(shot)];if(c.Samples.empty())return;
        if(Shots.size()>=MaxShots)Shots.erase(Shots.begin());Shots.push_back({&c,-delay,gain,pitch,pan,IsOutside(shot)});
    }
    void Update(const Drive& drive,const std::vector<Rival>& rivals){State=drive;Others=rivals;}
    const Levels& GetLevels() const {return Now;}
    double GetSpool() const {return Spool;}
    int GetPops() const {return Pops;}
    /** Writes interleaved stereo. */
    void Render(float* out,int frames,double rate){
        for(int done=0;done<frames;){const int n=std::min(Block,frames-done);RenderBlock(out+2*done,n,rate);done+=n;}
    }
private:
    static constexpr int Block=128,MaxRivals=16;static constexpr size_t MaxShots=24;
    struct Once {const Clip* C;double At,Gain,Pitch,Pan;bool bOutside;}; // At in seconds of the clip; negative while it waits
    const Library& Lib;Drive State;std::vector<Rival> Others;Levels Now;EngineVoice Engine;std::array<EngineVoice,MaxRivals> Fields;std::array<float,MaxRivals> Dull{};
    std::array<double,BedCount> Places{},Gains{},Pitches{};std::vector<Once> Shots;
    double Spool=0,Muffle=16000,Master=0,Held=0,SinceLift=9;float LowL1=0,LowL2=0,LowR1=0,LowR2=0;bool bShifted=false,bBlown=false;int PlaceNow=-1,Pops=0;uint32_t Seed=7;
    double Random(){Seed=Seed*1664525u+1013904223u;return Seed/4294967296.;}

    /** Sounds the mixer decides itself: gear changes, exhaust pops and turbo flutter. */
    void React(double dt){
        const Character& c=State.Car;const double load=State.bRunning?State.Load*(State.bShifting?.12:1):0,revs=State.Rpm/c.MaxRpm;
        const double wanted=Unit(load*(.25+.9*revs));Spool+=(wanted-Spool)*(1-std::exp(-dt/(wanted>Spool?.32:.45)));
        if(State.bShifting&&!bShifted&&c.Bank>=0&&State.bRunning){Play(Shot::Shift,.5*c.ShiftThump,.9+.2*Random());if(c.Crackle>0&&State.Load>.6&&revs>.6)Pop(.6);}
        bShifted=State.bShifting;
        Held=State.Load>.5&&State.bRunning?std::min(1.,Held+dt*2):std::max(0.,Held-dt*(State.Load<.1?.8:2));SinceLift=State.Load<.1?SinceLift+dt:0;
        // Unburnt fuel burns in the hot pipe just after lifting.
        if(c.Crackle>0&&State.bRunning&&State.Load<.1&&revs>.45&&SinceLift<1.3&&Random()<dt*22*c.Crackle*Held)Pop(.35+.65*Random());
        if(State.Load<.12&&!State.bShifting&&Spool>.42&&!bBlown&&c.Turbo>.3&&State.bRunning){Play(Shot::Flutter,c.Turbo*Spool,.92+.16*Random());bBlown=true;}
        if(State.Load>.5)bBlown=false;
    }
    void Pop(double gain){static constexpr Shot kinds[]={Shot::Pop1,Shot::Pop2,Shot::Pop3};Play(kinds[int(Random()*2.999)],gain*State.Car.Crackle*.75,.85+.35*Random(),.3*(Random()-.5));++Pops;}

    void RenderBlock(float* out,int n,double rate){
        const double dt=n/rate;React(dt);Now=Balance(State,Spool);float engine[Block]={},left[Block]={},right[Block]={};
        if(State.Car.Bank>=0&&(Now.Engine>0||!Engine.IsSilent()))Engine.Render(Lib.Banks[State.Car.Bank],State.Rpm,State.Load,State.bShifting,Now.Engine,1,false,engine,n,rate);
        else if(State.Car.Bank<0)Engine.Stop();
        for(int i=0;i<n;++i)left[i]=right[i]=engine[i];
        // A new place starts after the old one has faded.
        const int place=int(Bed::Place);if(State.Place!=PlaceNow){if(Gains[place]<1e-3)PlaceNow=State.Place;Now.Gain[place]=0;}
        for(int b=0;b<BedCount;++b){
            const Clip& c=b==place?(PlaceNow>=0&&PlaceNow<int(Lib.Places.size())?Lib.Places[PlaceNow]:Lib.Beds[b]):Lib.Beds[b];if(c.Samples.empty())continue;
            const double from=Gains[b],to=from+(Now.Gain[b]-from)*(1-std::exp(-dt/(b==place?.5:.06)));Gains[b]=to;if(from<1e-5&&to<1e-5)continue;
            Pitches[b]+=(Now.Pitch[b]-Pitches[b])*(from<1e-5?1:1-std::exp(-dt/.05));
            // Both ears hear another part of the same loop, which makes it wide.
            const double size=double(c.Samples.size()),step=Pitches[b]*c.Rate/rate,apart=b==int(Bed::Turbo)||b==int(Bed::Whine)||b==int(Bed::Kerb)||b==int(Bed::Chain)||b==int(Bed::Freewheel)||b==int(Bed::Electric)?0:size*.5;
            double at=std::fmod(Places[b],size);
            for(int i=0;i<n;++i){const float g=float(Mix(from,to,double(i+1)/n));left[i]+=Read(c.Samples,at)*g;double other=at+apart;if(other>=size)other-=size;right[i]+=Read(c.Samples,other)*g;at+=step;while(at>=size)at-=size;}
            Places[b]=at;
        }
        std::array<bool,MaxRivals> heard{};
        for(const Rival& r:Others)if(r.Id>=0&&r.Id<MaxRivals&&r.Car.Bank>=0){heard[r.Id]=true;AddRival(r,left,right,n,rate,1);}
        for(int i=0;i<MaxRivals;++i)if(!heard[i]&&!Fields[i].IsSilent())Fields[i].Stop();
        for(Once& s:Shots)if(s.bOutside)AddShot(s,left,right,n,rate);
        // The cabin dulls everything from outside; the start lights and the menu come after it.
        Muffle*=std::pow(Now.Muffle/Muffle,1-std::exp(-dt/.08));const float k=float(1-std::exp(-2*3.14159265*std::min(Muffle,rate*.45)/rate));
        for(int i=0;i<n;++i){LowL1+=(left[i]-LowL1)*k;LowL2+=(LowL1-LowL2)*k;LowR1+=(right[i]-LowR1)*k;LowR2+=(LowR1-LowR2)*k;left[i]=LowL2;right[i]=LowR2;}
        for(Once& s:Shots)if(!s.bOutside)AddShot(s,left,right,n,rate);
        Shots.erase(std::remove_if(Shots.begin(),Shots.end(),[](const Once& s){return s.At*s.C->Rate>=double(s.C->Samples.size()-1);}),Shots.end());
        const double before=Master;Master+=(Now.Master-Master)*(1-std::exp(-dt/.03));if(Now.Master==0&&Master<1e-5)Master=0;
        for(int i=0;i<n;++i){const double g=Mix(before,Master,double(i+1)/n);out[2*i]=float(Limit(left[i])*g);out[2*i+1]=float(Limit(right[i])*g);}
    }
    /** Clean up to 0.6, then rounds off towards 0.97. */
    static double Limit(double v){const double a=std::abs(v);return a<=.6?v:std::copysign(.6+.37*std::tanh((a-.6)/.37),v);}
    void AddRival(const Rival& r,float* left,float* right,int n,double rate,double level){
        float mono[Block]={};const double near=1/(1+std::pow(r.Distance/9,1.6)),gain=r.Distance>220?0:r.Car.Gain*near*.8*Unit((220-r.Distance)/60)*level*(State.bRunning?1:0);
        if(gain<=1e-4&&Fields[r.Id].IsSilent())return;
        Fields[r.Id].Render(Lib.Banks[r.Car.Bank],r.Rpm,r.Load,false,gain,r.Doppler,true,mono,n,rate);
        // Air swallows the high notes of a distant car.
        const float k=float(1-std::exp(-2*3.14159265*std::clamp(9000/(1+r.Distance/25),500.,9000.)/rate)),pan=float(std::clamp(r.Pan,-1.,1.)*.8),l=std::sqrt(.5f*(1-pan))*1.3f,rr=std::sqrt(.5f*(1+pan))*1.3f;
        float& low=Dull[r.Id];for(int i=0;i<n;++i){low+=(mono[i]-low)*k;left[i]+=low*l;right[i]+=low*rr;}
    }
    static void AddShot(Once& s,float* left,float* right,int n,double rate){
        const auto& data=s.C->Samples;const float l=float(s.Gain*std::sqrt(1-Unit(s.Pan))),r=float(s.Gain*std::sqrt(1-Unit(-s.Pan)));
        for(int i=0;i<n;++i){
            if(s.At>=0){const double at=s.At*s.C->Rate;if(at>=double(data.size()-1))return;const float v=Read(data,at);left[i]+=v*l;right[i]+=v*r;}
            s.At+=(s.At<0?1:s.Pitch)/rate;
        }
    }
};
}
