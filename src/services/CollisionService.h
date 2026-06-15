#pragma once

#include "models/DomainModels.h"

#include <utility>

class CollisionService
{
public:
    CollisionRisk evaluate(const OwnShipStatus &ownShip, const TargetShip &targetShip) const;

private:
    static double toRadians(double degrees);
    static double normalizeDegrees(double degrees);
    static double bearingDifference(double a, double b);
    static std::pair<double, double> projectToNauticalMiles(double originLon, double originLat, double lon, double lat);
    static std::pair<double, double> velocityVector(double headingDegrees, double speedKnots);
    static std::string classifyRisk(double dcpaNm, double tcpaMinutes);
    static std::string classifyEncounter(double ownHeading, double targetHeading, double relativeBearing);
    static std::string suggestAction(const std::string &riskLevel, const std::string &encounterType);
};
