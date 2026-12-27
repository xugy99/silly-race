// Part of Race::Simulation: the other drivers and contacts between cars. Port of stepAI, resolveCollisions and the arcade driver's impulse.
    void RivalLap(Racer& p){
        if(p.bFinished)return;if(p.Lap<0){p.Lap=0;return;}
        const double lap=Time-p.LapStart;p.LapStart=Time;p.LastLap=lap;++p.Lap;if(lap>5&&lap<900&&(p.Best==0||lap<p.Best))p.Best=lap;
        if(p.Lap==Rule.Laps){p.bFinished=true;p.Total=Time;Events.push_back({Event::Type::Finished,p.Index,-1,p.Pos});}
    }
    /** Every other car, rivals first and the player last: ties resolve like in the web game. */
    template<class Visit> void OtherCars(const Racer& me,Visit visit){for(size_t i=1;i<=Racers.size();++i){Racer& p=Racers[i%Racers.size()];if(&p!=&me)visit(p);}}
    /** Picks a slower car ahead and the freer side to pass it. */
    void ChoosePass(Racer& ai,double lane,double edge){
        double nearest=std::numeric_limits<double>::infinity();
        OtherCars(ai,[&](Racer& other){const double ahead=Gap(ai,other),look=14+Clamp((ai.Speed-other.Speed)*1.4,0,28);if(ahead>0&&ahead<look&&ahead<nearest&&std::abs(other.Lat-lane)<2.72){nearest=ahead;ai.PassTarget=other.Index;}});
        if(ai.PassTarget<0)return;const Racer& other=Racers[ai.PassTarget];
        const auto room=[&](double side){
            const double x=other.Lat+side*2.95;if(std::abs(x)>edge)return -100.;double score=-std::abs(x-ai.Lat)*.45;
            OtherCars(ai,[&](Racer& rival){if(&rival==&other)return;const double delta=Gap(ai,rival);if(delta>-8&&delta<nearest+7&&std::abs(rival.Lat-x)<2.55)score-=10;});return score;
        };
        ai.PassSide=room(1)>room(-1)?1:-1;
    }
    void MoveRival(Racer& ai,double dt){
        const double L=Road.Length;Motion& d=ai.Body;Recover(d,dt);const int idx=Road.IndexAt(ai.S);const Racer& player=Racers[0];
        double target=double(Road.Safe[idx])*ai.Skill*ai.GripPart*(1+.04*Clamp((player.Progress(L)-ai.Progress(L))/350,-1,1));if(ai.bFinished)target*=.55;target=std::min(target,ai.V.Top);
        const double edge=Rule.HalfWidth-1.48;double lane=ai.LaneBase+std::sin(Time*.5+ai.Phase)*.7;
        if(ai.PassTarget>=0){const double ahead=Gap(ai,Racers[ai.PassTarget]);if(ahead<-9||ahead>46)ai.PassTarget=-1;}
        if(ai.PassTarget<0)ChoosePass(ai,lane,edge);
        if(ai.PassTarget>=0){
            const Racer& other=Racers[ai.PassTarget];const double ahead=Gap(ai,other);if(ai.PassSide*other.Lat+2.9>edge+.24&&ahead>8)ai.PassSide*=-1;
            lane=other.Lat+ai.PassSide*2.96;constexpr double limit=5.6;
            if(ahead>0&&std::abs(ai.Lat-other.Lat)<2.3&&ahead<limit+std::max(0.,ai.Speed-other.Speed)*.72)target=std::min(target,std::max(0.,other.Speed)+std::max(0.,ahead-limit)*.6);
        }
        const double aim=Clamp(lane,-edge,edge),error=target-ai.Speed,braking=Clamp(-error*.32,0,1);ai.Braking=braking>.05?braking:0;
        if(!d.bAir)ai.Speed=Accelerate(ai.V,ai.Speed,Clamp(error*.65,0,Skill.Throttle)*EnginePart(ai)*(1-.38*d.Front),braking*(1-.18*d.Front),dt,0,Road.Tan[idx].Y);
        if(ai.Speed<0)ai.Speed=0;
        ai.S+=ai.Speed*dt;while(ai.S>=L){ai.S-=L;RivalLap(ai);}
        const double was=ai.Lat;if(!d.bAir){const double most=SteeringPart(ai)*std::min(5.2,ai.Speed*.42);ai.LateralSpeed=Clamp((aim-ai.Lat)*Skill.Reaction*(1-.35*d.Rear)+d.Pull*ai.Speed*.65,-most,most);}
        ai.Idx=Road.IndexAt(ai.S);const double wall=Road.WallAt(ai.Idx,was,Rule);ai.Lat=Clamp(was+(ai.LateralSpeed+d.Side)*dt,-wall,wall);
        const Track::Pose pose=Road.At(ai.S,ai.Lat);ai.Pos=pose.Pos;ai.Yaw=pose.Yaw-Clamp((aim-ai.Lat)*.04,-.08,.08)+d.Spin*.22;Ride(ai,dt);Orient(ai,pose.Roll);
        ai.WheelAngle=Clamp((aim-ai.Lat)*.15,-.4,.4);ai.SpinFront+=ai.Speed/ai.V.TireFront*dt;ai.SpinRear+=ai.Speed/ai.V.TireRear*dt;
    }
    void Collide(){
        for(size_t i=0;i<Racers.size();++i)for(size_t j=i+1;j<Racers.size();++j){
            Racer &a=Racers[i],&b=Racers[j];const Vec3 gap=a.Pos-b.Pos;if(gap.Dot(gap)>105)continue;
            const Contact c=Touching(FootprintOf(a),FootprintOf(b));if(!c.bHit)continue;
            const double severity=std::min(23.,c.Closing+.17*c.Rub);const bool bNew=severity>1.05&&IsNewImpact(a.Body,int(j),Time);
            const auto push=[&](Racer& p,double share,const TouchPoint& at){
                const double forwardPart=-std::sin(p.Yaw)*c.Nx-std::cos(p.Yaw)*c.Nz,rightPart=std::cos(p.Yaw)*c.Nx-std::sin(p.Yaw)*c.Nz,apart=share*(c.Depth+.008),old=p.Lat;const Vec3 &r=Road.Right[p.Idx],&t=Road.Tan[p.Idx];
                const double wall=Road.WallAt(p.Idx,old,Rule);p.Lat=Clamp(old+apart*(r.X*c.Nx+r.Z*c.Nz),-wall,wall);const double forward=apart*(t.X*c.Nx+t.Z*c.Nz);if(p.Index)p.S=Clamp(p.S+forward,0,Road.Length-.001);
                p.Pos=p.Pos+r*(p.Lat-old);p.Pos.X+=t.X*forward;p.Pos.Z+=t.Z*forward;const double impulse=share*std::min(43.,c.Closing*1.12);p.Speed=Clamp(p.Speed+forwardPart*impulse,p.Index?0:-4,p.V.Top);
                if(!bNew||Special.Block(p))return;
                Impact(p.Body,at.Along,at.Across,impulse*forwardPart,impulse*rightPart,severity*Clamp(std::abs(share)*2,.32,1.55));p.Speed*=1-std::min(.055,.002*c.Rub);
            };
            push(a,-c.Share,c.A);push(b,1-c.Share,c.B);if(bNew)Crash(a,{c.X,std::max(a.Pos.Y,b.Pos.Y)+.32,c.Z},{c.Nx,0,c.Nz},severity,b.Index);
        }
    }
    /** A push from a rigid contact, fed into the simpler motion of a rival. */
    void Push(Racer& p,const Vec3& impulse,const Vec3& point,const Vec3& correction,double dt){
        const RigidState s=RigidOf(p);const Vec3 wanted=s.Velocity+impulse*(1/s.Mass),m=s.Rotation.Unrotate((point-s.Com).Cross(impulse)),turn=s.Rotation.Rotate({m.X/s.Inertia.X,m.Y/s.Inertia.Y,m.Z/s.Inertia.Z});
        p.Body.Spin=Clamp(p.Body.Spin+turn.Y,-2.5,2.5);const double swing=Clamp(turn.Y*dt,-.15,.15);p.Yaw+=swing;p.Rotation=Quat::FromAxisAngle({0,1,0},swing)*p.Rotation;p.Omega=Quat::FromAxisAngle({0,1,0},swing).Rotate(p.Omega+turn);
        const double yaw=Road.Yaw[p.Idx],drift=p.Drift();p.Speed=(-std::sin(yaw)*wanted.X-std::cos(yaw)*wanted.Z)/std::max(.1,std::cos(drift));p.Body.Side=std::cos(yaw)*wanted.X-std::sin(yaw)*wanted.Z+p.Speed*std::sin(drift)-p.Slide*.6-p.LateralSpeed;p.Body.Vy=wanted.Y;
        if(impulse.Y/s.Mass>1.5&&!p.Body.bAir){p.Body.bAir=true;p.Body.AirTime=0;p.Body.Y=p.Pos.Y;}
        p.Pos=p.Pos+correction;p.Idx=Road.Locate(p.Pos,p.Idx);const Vec3 relative=p.Pos-Road.Pos[p.Idx],&r=Road.Right[p.Idx];const double lateral=relative.Dot(r),wall=Road.WallAt(p.Idx,lateral,Rule);p.Lat=Clamp(lateral,-wall,wall);p.Pos=p.Pos+r*(p.Lat-lateral);
        p.S=Clamp(p.S+std::fmod(Road.Project(relative,p.Idx)-p.S+Road.Length*1.5,Road.Length)-Road.Length*.5,0,Road.Length-.001);if(p.Body.bAir)p.Body.Y=p.Pos.Y;
    }
