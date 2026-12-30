#include "../Source/OctaneNative/Vehicle/CockpitGrip.h"
#include <initializer_list>

#include <cassert>
#include <cmath>
int main(){
    using OctaneCockpit::Grip;
    using OctaneCockpit::FormulaAngle;
    assert(std::abs(FormulaAngle(.31,.31)-FormulaAngle(.45,.45))<1e-9);
    assert(std::abs(FormulaAngle(.60,.31)-OctaneCockpit::FormulaLockDegrees)<1e-9);
    assert(std::abs(FormulaAngle(-.45,.45)+OctaneCockpit::FormulaLockDegrees)<1e-9);
    assert(FormulaAngle(0.,.31)==0.);
    for(int s:{-1,1}) {
        assert(Grip(0,s,true).Angle==0);
        assert(Grip(0,s,true).Release==0);
        assert(Grip(35,s,true).Angle==35);assert(Grip(-35,s,true).Angle==-35);
        assert(Grip(35,s,true).Release==0);assert(Grip(-35,s,true).Release==0);

        assert(Grip(65,s,false).Angle==65);
        auto last=Grip(-720,s,true);
        for(double a=-719.9;a<720;a+=.1){
            auto p=Grip(a,s,true),q=Grip(a,-s,true);
            assert(std::abs(p.Angle)<=85.001);
            assert(p.Release>=0&&p.Release<=1.);
            assert(p.Release<1e-6||q.Release<1e-6);
            assert(std::abs(last.Angle-p.Angle)<1.);
            if(p.Release<1e-6&&last.Release<1e-6)assert(std::abs((p.Angle-last.Angle)-.1)<1e-6);
            last=p;
        }
    }
}
