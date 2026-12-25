// Replays a scenario from stdin on the native Fun model and prints a trace; race_parity.mjs runs the same one on the web game.
#include "../Source/OctaneNative/Race/Simulation.h"
#include <cstdio>
#include <iostream>
using namespace Race;
int main(){
    Simulation race;double width,length;int gravel,snow,laps,difficulty,count,jumps,cars,ticks,items,assist;
    std::cin>>width>>gravel>>snow>>laps>>difficulty>>items>>assist>>length>>count;race.Rule=Rules::For(width,gravel,snow);race.Rule.Laps=laps;race.bItems=items;race.bAssist=assist;
    std::vector<Vec3> points(count);for(Vec3& p:points)std::cin>>p.X>>p.Y>>p.Z;
    std::cin>>jumps;std::vector<Jump> humps(jumps);for(Jump& j:humps)std::cin>>j.At>>j.Rise>>j.Half;race.Road.Build(points,length,humps,race.Rule);
    std::cin>>cars;std::vector<Kind> kinds;std::vector<GridSlot> slots;std::vector<double> phases;
    for(int i=0;i<cars;++i){std::string key;GridSlot s;double phase;std::cin>>key>>s.S>>s.Lat>>phase;kinds.push_back(KindOf(key.c_str()));slots.push_back(s);phases.push_back(phase);}
    race.SetField(kinds,difficulty);race.Reset(slots,1);for(int i=0;i<cars;++i)race.Racers[i].Phase=phases[i];
    std::cin>>ticks;
    for(int i=0;i<ticks;++i){
        DriverInput in;int hand,kick,use,power;std::cin>>in.Throttle>>in.Brake>>in.Steer>>hand>>kick>>use>>power;in.bHandbrake=hand;
        if(kick)race.Kick();if(use)race.UseItem(race.Racers[0]);if(power)race.Special.Use(race.Racers[0]);race.Step(1/120.,in);
        if(i%12==0||i+1==ticks)for(const Racer& p:race.Racers)std::printf("%d %d %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %d %.12g %d %.12g %.12g %.12g %.12g %d %d %.12g\n",i,p.Index,p.Pos.X,p.Pos.Y,p.Pos.Z,p.Yaw,p.Speed,p.S,p.Lat,p.Drift(),p.Body.Spin,p.Body.Front,p.Body.Rear,p.Lap,p.Best,p.Body.bAir?1:0,p.Item.Wait,p.Item.Stun,p.Power.Wait,p.Power.Shield,p.Item.Hits,p.Power.Hits,p.Total);
    }
    std::printf("place %d\n",race.Place);
}
