#include "services/CollisionService.h"

#include <algorithm>
#include <cmath>

namespace
{
constexpr double kPi = 3.14159265358979323846;
}

CollisionRisk CollisionService::evaluate(const OwnShipStatus &ownShip, const TargetShip &targetShip) const
{
    const auto relativePosition = projectToNauticalMiles(
        ownShip.longitude,
        ownShip.latitude,
        targetShip.longitude,
        targetShip.latitude);

    const auto ownVelocity = velocityVector(ownShip.heading, ownShip.speed);
    const auto targetVelocity = velocityVector(targetShip.heading, targetShip.speed);

    const double relativeVelocityX = targetVelocity.first - ownVelocity.first;
    const double relativeVelocityY = targetVelocity.second - ownVelocity.second;
    const double relativeSpeedSquared = relativeVelocityX * relativeVelocityX + relativeVelocityY * relativeVelocityY;

    double tcpaHours = 0.0;
    if (relativeSpeedSquared > 0.000001)
    {
        tcpaHours = -((relativePosition.first * relativeVelocityX) + (relativePosition.second * relativeVelocityY)) / relativeSpeedSquared;
    }

    const double closestX = relativePosition.first + relativeVelocityX * tcpaHours;
    const double closestY = relativePosition.second + relativeVelocityY * tcpaHours;
    const double dcpaNm = std::sqrt(closestX * closestX + closestY * closestY);
    const double tcpaMinutes = tcpaHours * 60.0;

    const double relativeBearing = normalizeDegrees(std::atan2(relativePosition.first, relativePosition.second) * 180.0 / kPi - ownShip.heading);

    CollisionRisk risk;
    risk.targetShipId = targetShip.id;
    risk.targetShipName = targetShip.name;
    risk.dcpa = std::round(dcpaNm * 100.0) / 100.0;
    risk.tcpa = std::round(tcpaMinutes * 100.0) / 100.0;
    risk.riskLevel = classifyRisk(dcpaNm, tcpaMinutes);
    risk.encounterType = classifyEncounter(ownShip.heading, targetShip.heading, relativeBearing);
    risk.suggestedAction = suggestAction(risk.riskLevel, risk.encounterType);
    return risk;
}

double CollisionService::toRadians(double degrees)
{
    return degrees * kPi / 180.0;
}

double CollisionService::normalizeDegrees(double degrees)
{
    double value = std::fmod(degrees, 360.0);
    if (value < 0.0)
    {
        value += 360.0;
    }
    return value;
}

double CollisionService::bearingDifference(double a, double b)
{
    double diff = std::fabs(normalizeDegrees(a) - normalizeDegrees(b));
    return std::min(diff, 360.0 - diff);
}

std::pair<double, double> CollisionService::projectToNauticalMiles(double originLon, double originLat, double lon, double lat)
{
    const double avgLat = toRadians((originLat + lat) / 2.0);
    const double xEast = (lon - originLon) * 60.0 * std::cos(avgLat);
    const double yNorth = (lat - originLat) * 60.0;
    return {xEast, yNorth};
}

std::pair<double, double> CollisionService::velocityVector(double headingDegrees, double speedKnots)
{
    const double heading = toRadians(headingDegrees);
    return {std::sin(heading) * speedKnots, std::cos(heading) * speedKnots};
}

std::string CollisionService::classifyRisk(double dcpaNm, double tcpaMinutes)
{
    if (tcpaMinutes <= 0.0)
    {
        return "低风险";
    }
    if (dcpaNm <= 0.3 && tcpaMinutes <= 10.0)
    {
        return "紧迫危险";
    }
    if (dcpaNm <= 0.8 && tcpaMinutes <= 20.0)
    {
        return "高风险";
    }
    if (dcpaNm <= 1.5 && tcpaMinutes <= 35.0)
    {
        return "中风险";
    }
    return "低风险";
}

std::string CollisionService::classifyEncounter(double ownHeading, double targetHeading, double relativeBearing)
{
    const double headingDiff = bearingDifference(ownHeading, targetHeading);
    const bool nearAhead = relativeBearing <= 15.0 || relativeBearing >= 345.0;
    const bool nearAstern = relativeBearing >= 150.0 && relativeBearing <= 210.0;

    if (nearAhead && headingDiff >= 150.0)
    {
        return "对遇";
    }
    if (nearAstern && headingDiff <= 45.0)
    {
        return "追越";
    }
    if (relativeBearing > 0.0 && relativeBearing < 180.0)
    {
        return "交叉相遇";
    }
    if (relativeBearing > 180.0 && relativeBearing < 360.0)
    {
        return "交叉相遇";
    }
    return "无明显冲突";
}

std::string CollisionService::suggestAction(const std::string &riskLevel, const std::string &encounterType)
{
    if (riskLevel == "紧迫危险")
    {
        return "船长接管";
    }
    if (riskLevel == "高风险")
    {
        if (encounterType == "对遇" || encounterType == "交叉相遇")
        {
            return "右转避让";
        }
        return "减速避让";
    }
    if (riskLevel == "中风险")
    {
        return "加强瞭望";
    }
    return "保持航向";
}
