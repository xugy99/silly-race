// Prints the contact between two moving boxes from stdin; race_parity.mjs compares it with the web's rigid contact.
#include "../Source/OctaneNative/Race/Boxes.h"
#include <cstdio>
#include <iostream>
using namespace Race;
static std::istream& operator>>(std::istream& in,Vec3& v){return in>>v.X>>v.Y>>v.Z;}
static std::istream& operator>>(std::istream& in,RigidState& s){return in>>s.Position>>s.Rotation.X>>s.Rotation.Y>>s.Rotation.Z>>s.Rotation.W>>s.Velocity>>s.Omega>>s.Com>>s.Mass>>s.Inertia>>s.Width>>s.Height>>s.Length;}
int main(){
    int count;std::cin>>count;
    for(int i=0;i<count;++i){
        RigidState a0,a1,b0,b1;std::cin>>a0>>a1>>b0>>b1;const PairHit h=CollidePair(a0,a1,b0,b1);
        std::printf("%d %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g %.12g\n",h.bHit?1:0,h.Normal.X,h.Normal.Y,h.Normal.Z,h.Point.X,h.Point.Y,h.Point.Z,h.Impulse.X,h.Impulse.Y,h.Impulse.Z,h.ImpactSpeed,h.Separation);
    }
}
