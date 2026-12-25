#pragma once
// Special powers: bolt, missile, ice wave and shield. Port of src/race/abilities.mjs.
#include "Racer.h"
#include <functional>
namespace Race {
struct Missile {int Owner,Target;double Gap,Lat,Age,Duration;};
class Powers {
public:
    using Effect=std::function<void(Event::Type,int,int)>;
    std::vector<Missile> Missiles;bool bAllowed=true;
    Powers(std::vector<Racer>& field,const double& length,Effect effect):Field(field),Length(length),Notify(std::move(effect)){}
    void Reset(){Missiles.clear();for(size_t i=0;i<Field.size();++i){Field[i].Power={};Field[i].Power.Wait=i?5+i*.91:0;}}
    bool Block(Racer& p){if(!bAllowed||p.Power.Shield<=0)return false;p.Power.Pulse=.42;++p.Power.Blocks;Notify(Event::Type::PowerBlocked,p.Index,-1);return true;}
    struct Target {int Index;double Distance;};
    /** Cars in range, nearest first. Ice also reaches cars behind. */
    std::vector<Target> Targets(const Racer& p) const {
        const PowerSpec& spec=PowerOf(p.Model);std::vector<Target> list;if(!bAllowed||spec.Type==PowerType::Shield)return list;
        for(const Racer& q:Field){
            if(&q==&p||q.bFinished||q.Body.bAir||q.Power.Immune>0||q.Item.Stun>0)continue;
            const double ahead=std::fmod(q.S-p.S+Length,Length),arc=spec.Type==PowerType::Ice?std::min(ahead,Length-ahead):ahead;if(spec.Type!=PowerType::Ice&&arc<.1)continue;
            const double distance=std::hypot(arc,q.Lat-p.Lat);if(distance<=spec.Range)list.push_back({q.Index,distance});
        }
        std::stable_sort(list.begin(),list.end(),[](const Target& a,const Target& b){return a.Distance<b.Distance;});if(int(list.size())>spec.Count)list.resize(spec.Count);return list;
    }
    /** Empty when it worked, otherwise the reason to show. */
    const char* Use(Racer& p){
        const PowerSpec& spec=PowerOf(p.Model);
        if(!bAllowed)return "ITEMS DISABLED";if(p.bFinished||p.Speed<0)return "DRIVE FORWARD";if(p.Body.bAir)return "LAND FIRST";if(p.Item.Stun>0)return "RECOVERING";if(p.Power.Wait>0)return "RECHARGING";
        const auto list=Targets(p);if(spec.Type!=PowerType::Shield&&list.empty())return "NO TARGET";
        p.Power.Wait=spec.Reload;++p.Power.Uses;Notify(Event::Type::PowerCast,p.Index,list.empty()?-1:list[0].Index);
        if(spec.Type==PowerType::Shield)p.Power.Shield=spec.Duration;
        else if(spec.Type==PowerType::Missile){
            Racer& q=Field[list[0].Index];Missiles.push_back({p.Index,q.Index,std::fmod(q.S-p.S+Length,Length),p.Lat,0,spec.Flight+list[0].Distance/160});++q.Power.Incoming;Notify(Event::Type::MissileWarning,q.Index,p.Index);
        }else{
            int from=p.Index;
            for(const Target& t:list){if(spec.Type==PowerType::Bolt)Notify(Event::Type::Arc,from,t.Index);const Outcome result=Hit(p,Field[t.Index]);if(result==Outcome::Block&&spec.Type==PowerType::Bolt)break;from=t.Index;}
        }
        return "";
    }
    void Update(double dt,bool enabled){
        enabled=enabled&&bAllowed;
        for(Racer& p:Field)for(double* k:{&p.Power.Shield,&p.Power.Wait,&p.Power.Pulse,&p.Power.Ice,&p.Power.Shock,&p.Power.Immune})*k=std::max(0.,*k-dt);
        for(size_t i=Missiles.size();i-->0;){
            Missiles[i].Age+=dt;if(enabled&&Missiles[i].Age<Missiles[i].Duration)continue;
            const Missile m=Missiles[i];Missiles.erase(Missiles.begin()+i);--Field[m.Target].Power.Incoming;if(enabled&&Hit(Field[m.Owner],Field[m.Target])==Outcome::Miss)Notify(Event::Type::MissileMissed,m.Owner,m.Target);
        }
        if(!enabled)return;
        for(size_t i=1;i<Field.size();++i){
            Racer& p=Field[i];if(p.Power.Wait>0||p.bFinished||p.Body.bAir||p.Item.Stun>0||p.Speed<4)continue;
            if(PowerOf(p.Model).Type==PowerType::Shield&&!p.Power.Incoming){
                bool threat=false;for(const Racer& q:Field)threat|=&q!=&p&&!q.bFinished&&std::min(std::abs(q.S-p.S),Length-std::abs(q.S-p.S))<(q.Item.Active>0?15:8);
                if(!threat)continue;
            }
            Use(p);
        }
    }
private:
    std::vector<Racer>& Field;const double& Length;Effect Notify;enum class Outcome {Miss,Block,Hit};
    Outcome Hit(Racer& owner,Racer& q){
        const PowerSpec& spec=PowerOf(owner.Model);if(q.bFinished||q.Body.bAir||q.Power.Immune>0||q.Item.Stun>0)return Outcome::Miss;if(Block(q))return Outcome::Block;
        const double time=spec.Duration>0?spec.Duration:1.1;++owner.Power.Hits;q.Power.Immune=time+.65;q.Item.Stun=time;q.Item.Active=0;
        if(spec.Type==PowerType::Ice){q.Power.Ice=spec.Duration;q.Speed*=.42;}
        else if(spec.Type==PowerType::Bolt){q.Power.Shock=spec.Duration;q.Speed*=.76;}
        else{q.Speed*=.54;q.Body.Rear=std::max(.65,q.Body.Rear);q.Body.Spin=q.Lat>=owner.Lat?.55:-.55;q.Body.Side=q.Body.Spin*4;}
        Notify(Event::Type::PowerHit,q.Index,owner.Index);return Outcome::Hit;
    }
};
}
