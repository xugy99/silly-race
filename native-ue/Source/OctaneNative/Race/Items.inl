// Part of Race::Simulation: items, eggs and item boxes. Port of raceItems.update in src/render/item-effects.js.
    void OnPower(Event::Type what,int a,int b){Events.push_back({what,a,b,Racers[a].Pos});if(what==Event::Type::PowerHit&&!a&&PowerOf(Racers[b].Model).Type==PowerType::Missile)Shake=std::max(Shake,.4);}
    void HitByItem(Racer& target,bool egg,double side,int owner){
        if(Special.Block(target)||target.Power.Immune>0||!Strike(target,egg,side))return;
        Events.push_back({egg?Event::Type::EggHit:Event::Type::JetHit,target.Index,owner,target.Pos});if(!target.Index)Shake=std::max(Shake,.4);
    }
    void UpdateItems(double dt){
        const bool enabled=bItems&&!bFinished;Special.Update(dt,enabled);
        for(Racer& p:Racers){
            if(enabled&&p.Index&&p.Item.Wait<=0&&p.Speed>11&&!p.bFinished)UseIfUseful(p);
            StepItem(p,dt);if(!enabled||p.Item.Active<=0)continue;
            for(Racer& target:Racers){if(&target==&p||p.Item.Struck>>target.Index&1||!InJet(p,target))continue;p.Item.Struck|=1u<<target.Index;HitByItem(target,false,target.Lat>p.Lat?1:-1,p.Index);}
        }
        for(Egg& e:Eggs)MoveEgg(e,dt,enabled);
        Eggs.erase(std::remove_if(Eggs.begin(),Eggs.end(),[](const Egg& e){return e.Life<=0;}),Eggs.end());
        if(!Boxes.empty())TakeBoxes(dt,enabled);
    }
    void UseIfUseful(Racer& p){
        const bool egg=SpecOf(p.Item.Held).bEgg;bool chased=false;for(const Racer& q:Racers)chased|=&q!=&p&&std::fmod(p.S-q.S+Road.Length,Road.Length)<32&&std::abs(q.Lat-p.Lat)<2.45;
        if(egg?chased||(Time>9&&!p.Item.Uses):std::abs(Road.Curvature[p.Idx])<.0045&&(chased||p.Speed<p.V.Top*.8))UseItem(p);
    }
    /** The egg keeps some of the car's speed, bounces, then waits on the road. */
    void MoveEgg(Egg& e,double dt,bool enabled){
        e.Life=std::max(0.,e.Life-dt);const double t=e.Age(),u=std::min(1.,t/.52);e.At=Road.At(e.Start+e.Speed*.52*(u-.38*u*u)-u*2.4,e.Lat).Pos;
        e.At.Y+=.44+2.19*u*(1-u)+std::max(0.,.25-(t-.52)*.9)*std::abs(std::sin(std::max(0.,t-.52)*12));e.Turn=u*2*Pi;if(!enabled||t<=.1)return;
        for(size_t i=0;i<Racers.size();++i){
            Racer& p=Racers[i];if(p.Index==e.Owner||p.Body.bAir||p.bFinished)continue;const double dx=e.At.X-p.Pos.X,dz=e.At.Z-p.Pos.Z,s=std::sin(p.Yaw),c=std::cos(p.Yaw);
            if(std::abs(e.At.Y-p.Pos.Y)<1.65&&std::abs(dx*c-dz*s)<p.V.WheelX+.51&&std::abs(dx*s+dz*c)<p.V.Base*.58+.81){HitByItem(p,true,p.Lat>e.Lat?1:-1,e.Owner);e.Life=0;break;}
        }
    }
    void TakeBoxes(double dt,bool enabled){
        for(ItemBox& b:Boxes){
            b.Wait=std::max(0.,b.Wait-dt);if(!enabled||b.Wait>0)continue;
            for(Racer& p:Racers){
                if(p.bFinished||p.Body.Clearance>1.3||p.Item.Active>0)continue;const double gap=std::fmod(b.S-p.S+Road.Length*1.5,Road.Length)-Road.Length*.5;if(std::abs(gap)>p.V.Length*.5+.5||std::abs(b.Lat-p.Lat)>p.V.HalfWidth+.55)continue;
                b.Wait=BoxReload;p.Item.Held=ItemId(Dice.Below(int(ItemId::Count)));p.Item.Wait=0;Events.push_back({Event::Type::BoxTaken,p.Index,-1,b.At});break;
            }
        }
    }
