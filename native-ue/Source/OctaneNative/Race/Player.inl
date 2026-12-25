// Part of Race::Simulation: the player's car. Port of updatePlayer and stepPlayerMotion.
    /** Follows a point on the centre line, for self driving and after the flag. */
    DriverInput Follow(const Racer& p) const {
        DriverInput in;const Vec3& aim=Road.Pos[Road.IndexAt(p.S+Clamp(7+.53*std::abs(p.Speed),10,41))];const double dx=aim.X-p.Pos.X,dz=aim.Z-p.Pos.Z,error=std::atan2(-dx,-dz)-p.Yaw;
        const double turn=2*std::max(7.,std::abs(p.Speed))*std::sin(error)/std::max(4.,std::hypot(dx,dz));in.Steer=Clamp(-turn/std::max(.78,SteerYaw(p.V,p.Speed)),-1,1);
        const double target=double(Road.Safe[p.Idx])*std::sqrt(LimitsOf(p.V,40).Lateral/Rule.LateralGrip)*(bFinished?.5:.98);if(p.Speed<target)in.Throttle=1;else in.Brake=Clamp((p.Speed-target)/8,0,1);return in;
    }
    void PlayerLap(Racer& p){
        if(bFinished)return;
        // The run from the grid to the line belongs to the first lap.
        if(p.Lap<0){p.Lap=0;return;}
        const double lap=Time-p.LapStart;p.LapStart=Time;p.LastLap=lap;++p.Lap;if(lap>5&&lap<900&&(p.Best==0||lap<p.Best))p.Best=lap;
        Events.push_back({Event::Type::Lap,0,-1,p.Pos,{},lap});if(p.Lap>=Rule.Laps){bFinished=p.bFinished=true;p.Total=Time;Events.push_back({Event::Type::Finished,0,-1,p.Pos});}
    }
    void MovePlayer(Racer& p,double dt,DriverInput in){
        const bool bAuto=bAssist||bFinished;if(bAuto){const bool bHold=in.bHandbrake;in=Follow(p);if(bHold)in.Brake=1;in.bHandbrake=bHold;}
        const Vehicle& v=p.V;Motion& d=p.Body;Recover(d,dt);const double before=p.Speed;
        if(bAuto&&p.Drift()!=0){p.Yaw+=p.Drift();p.Slip={};p.Kick=0;}
        const double steering=Clamp(in.Steer*SteeringPart(p)*(1-.44*d.Front)+d.Pull,-1,1);p.Steer+=(steering-p.Steer)*(1-std::exp(-dt*v.Steer));
        const double use=std::abs(p.Steer)*Clamp(std::abs(p.Speed)/32,0,1);
        if(d.bAir)p.Speed*=std::exp(-.004*dt);
        else if(p.Speed>=0&&!(in.Brake!=0&&p.Speed<.40&&!bAuto)){
            const double grade=Road.Tan[p.Idx].Y*std::cos(p.Yaw-Road.Yaw[p.Idx]);p.Speed=Accelerate(v,p.Speed,in.Throttle*EnginePart(p)*(1-.38*d.Front),in.Brake*(1-.18*d.Front),dt,use,grade);
            if(!bAuto&&Rule.bGravel&&std::abs(p.Lat)>Rule.HalfWidth-1.45)p.Speed*=std::exp(-dt*.085);
            // Only with a real barrier beyond the grass: the open verge costs speed.
            if(!Road.WallLeft.empty()&&std::abs(p.Lat)>Rule.HalfWidth+.6)p.Speed*=std::exp(-dt*VergeDrag);
        }else if(in.Brake!=0&&!bAuto)p.Speed=std::max(-6.,p.Speed-4*dt);
        else p.Speed=std::min(0.,p.Speed+(in.Throttle!=0?5:.8)*dt);
        const bool bTug=in.bHandbrake||p.Kick>0;p.Kick=bAuto?0:std::max(0.,p.Kick-dt);
        if(d.bAir)p.Kick=0;
        else if(!bAuto&&(p.Drift()!=0||(bTug&&in.Steer!=0&&p.Speed>=DriftMinSpeed))){
            const double travel=p.Yaw+p.Drift();const DriftResult r=DriftStep(v,p.Speed,p.Slip,p.Steer,in.Steer,in.Throttle,bTug,dt);p.Slip=r.State;p.Yaw=travel-r.Arc-p.Drift();p.Speed=r.Speed;p.Slide=0;
        }else{
            p.Slip.Lock=p.Slip.Lateral=0;if(in.bHandbrake&&!bAuto)p.Speed*=std::exp(-1.6*dt);
            const double most=bAuto?std::max(.78,SteerYaw(v,p.Speed)):SteerYaw(v,p.Speed);p.Yaw-=p.Steer*most*(1+.35*d.Rear)*Sign(p.Speed)*dt;
            const double slip=p.Steer*Clamp(std::abs(p.Speed)/45,0,1)*((Rule.bGravel?3.4:2.)/v.Mu);p.Slide+=(slip*(1+d.Rear*2.1)-p.Slide)*(1-std::exp(-dt*(4-2*d.Rear)));
        }
        p.Yaw+=d.Spin*dt;d.Load+=(Clamp((p.Speed-before)/dt/13,-1,1)-d.Load)*(1-std::exp(-dt*7));d.Roll+=((d.bAir?0:p.Steer*std::min(1.,std::abs(p.Speed)/23))-d.Roll)*(1-std::exp(-dt*8));
        p.Braking=(in.Brake>.05&&p.Speed>=0)||in.bHandbrake||p.Slip.Lock>.45?std::max(in.Brake,.3):0;
        const double travel=p.Yaw+p.Drift();const Vec3 forward{-std::sin(travel),0,-std::cos(travel)},right{std::cos(p.Yaw),0,-std::sin(p.Yaw)};p.Pos=p.Pos+forward*(p.Speed*dt)+right*((p.Slide*.6+d.Side)*dt);
        p.Idx=Road.Locate(p.Pos,p.Idx);const Vec3 &c=Road.Pos[p.Idx],&r=Road.Right[p.Idx],&t=Road.Tan[p.Idx];const double lateral=(p.Pos-c).Dot(r),wall=Road.WallAt(p.Idx,lateral,Rule);
        p.bScraping=std::abs(lateral)>wall;if(p.bScraping)HitWall(p,dt,lateral,wall,forward,r);p.Lat=Clamp(lateral,-wall,wall);
        double s=std::fmod(Road.Project(p.Pos-c,p.Idx),Road.Length);if(s<0)s+=Road.Length;const double step=s-p.PreviousS;
        if(step<-Road.Length/2){if(p.Lap<0||p.SectorMask==(1<<Rule.Sectors)-1)PlayerLap(p);p.SectorMask=0;}
        else if(step>Road.Length/2&&p.Lap>0){--p.Lap;p.SectorMask=0;}
        p.SectorMask|=1<<int(std::floor(s/Road.Length*Rule.Sectors));p.PreviousS=p.S=s;Ride(p,dt);
        p.bWrongWay=!bFinished&&p.Speed>5&&forward.X*t.X+forward.Z*t.Z<-.25;p.DriftDistance=std::abs(p.Drift())>.085?p.DriftDistance+p.Speed*dt:0;
        Orient(p,p.Model==Kind::McLaren?0:Road.Bank[p.Idx]*.35-p.Slide*.012);TurnWheels(p,dt);
    }
    static constexpr double VergeDrag=.3;
    void HitWall(Racer& p,double dt,double lateral,double wall,const Vec3& forward,const Vec3& r){
        const double side=Sign(lateral);p.Pos=p.Pos+r*(-side*(std::abs(lateral)-wall));p.Speed*=1-2*dt;p.Yaw=AngleLerp(p.Yaw+p.Drift(),Road.Yaw[p.Idx]+(p.Speed<0?Pi:0),1-std::exp(-5*dt));p.Slip={};p.Kick=0;p.Slide*=.5;Shake=std::max(Shake,.3);
        const double outward=side*(forward.X*r.X+forward.Z*r.Z),severity=std::abs(p.Speed)*(.105+std::abs(outward)*.86);
        if(std::abs(p.Speed)<=4||!IsNewImpact(p.Body,side>0?RightWall:LeftWall,Time)||Special.Block(p))return;
        const double end=outward>.06?1:outward<-.06?-1:0;Impact(p.Body,end,side,-end*severity*.16,-side*severity*.26,severity);p.Speed*=1-std::min(.36,std::abs(outward)*.43);
        const double along=end*p.V.Base*.5;Crash(p,{p.Pos.X+r.X*side*p.V.WheelX+forward.X*along,p.Pos.Y+.24,p.Pos.Z+r.Z*side*p.V.WheelX+forward.Z*along},{r.X*side,0,r.Z*side},severity,-1);
    }
    void Crash(const Racer& p,const Vec3& at,const Vec3& normal,double force,int other){Events.push_back({Event::Type::Crash,p.Index,other,at,normal,force});if(!p.Index)Shake=std::max(Shake,std::min(.65,.08+force*.032));}
    /** Springs, jumps and landings over the sampled road. */
    void Ride(Racer& p,double dt){
        const Track::Road road=Road.RoadAt(p.S);const double along=std::cos(p.Yaw+p.Drift()-Road.Yaw[p.Idx]);const bool bWas=p.Body.bAir;const double landing=Vertical(p.Body,road.Height,road.Grade*along,road.Curvature*along*along,p.Speed,dt);p.Pos.Y=p.Body.Y;
        if(!bWas&&p.Body.bAir)Events.push_back({Event::Type::Jump,p.Index,-1,p.Pos});
        if(landing<=1)return;
        p.Speed*=1-std::min(.087,landing*.006);Events.push_back({Event::Type::Land,p.Index,-1,p.Pos,{0,1,0},landing});if(!p.Index)Shake=std::max(Shake,std::min(.49,landing*.048));
    }
    void TurnWheels(Racer& p,double dt){
        const double input=Clamp(p.Steer*(1-std::abs(p.Drift()))-p.Drift()*1.82,-1,1);p.WheelAngle=input*.45;
        if(p.Model==Kind::McLaren||p.Model==Kind::F1){const double speed=std::abs(p.Speed),lock=speed<3?p.V.Angle:std::atan(p.V.Base*SteerYaw(p.V,speed)/speed);p.WheelAngle=input*std::min(p.V.Angle,lock+.042+std::abs(p.Drift())*.5);}
        const double rolling=p.Speed*std::cos(p.Drift());p.SpinFront+=rolling/p.V.TireFront*dt;p.SpinRear+=rolling*(1-p.Slip.Lock)/p.V.TireRear*dt;
    }
    /** Copies the real Simcade motion into the race record. */
    void SyncSimcade(const RigidState& s,double forwardSpeed,double slip){
        Racer& p=Racers[0];p.Pos=s.Position;p.Rotation=s.Rotation;p.Omega=s.Omega;const Vec3 f=s.Rotation.Rotate({0,0,-1});p.Yaw=std::atan2(-f.X,-f.Z);p.Speed=forwardSpeed;p.Slip.Angle=slip;p.Body.Y=p.Pos.Y;p.Body.Vy=s.Velocity.Y;
        p.Idx=Road.Locate(p.Pos,p.Idx);const Vec3 relative=p.Pos-Road.Pos[p.Idx];p.Lat=relative.Dot(Road.Right[p.Idx]);p.S=std::fmod(Road.Project(relative,p.Idx)+Road.Length,Road.Length);
    }
