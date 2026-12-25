#pragma once
#include "CoreMinimal.h"

class AActor;
class AOctaneCar;

/** The opening film: short camera shots of a real race that drives itself on the open circuit. */
class FOctaneFilm {
public:
    explicit FOctaneFilm(AOctaneCar& InCar):Car(InCar){}
    /** Moves the camera. Lead is a rival near the front. Returns false when the last shot is over. */
    bool Update(double DeltaSeconds,const AActor* Lead);
    int32 Shot=0;
    /** Seconds since the last cut, and how long this shot lasts. */
    double Clock=0;
    double Length() const;
    static int32 Shots();
    /** Black cover for the first and the last moment, 0..1. */
    float Cover() const;
private:
    AOctaneCar& Car;FVector Stand=FVector::ZeroVector;bool bPlaced=false;
    FVector Roadside(double MetresAhead,double Side,double Height) const;
    void Look(const FVector& Eye,const FVector& Target,float FieldOfView);
};
