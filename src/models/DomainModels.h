#pragma once

#include <string>
#include <vector>

struct OwnShipStatus
{
    int id = 0;
    double longitude = 0.0;
    double latitude = 0.0;
    double heading = 0.0;
    double speed = 0.0;
    double rudderAngle = 0.0;
    double draft = 0.0;
    std::string updatedAt;
};

struct TargetShip
{
    int id = 0;
    std::string mmsi;
    std::string name;
    std::string shipType;
    double length = 0.0;
    double width = 0.0;
    std::string sourceType;
    double longitude = 0.0;
    double latitude = 0.0;
    double heading = 0.0;
    double speed = 0.0;
};

struct TargetShipTrack
{
    int id = 0;
    int targetShipId = 0;
    double longitude = 0.0;
    double latitude = 0.0;
    double heading = 0.0;
    double speed = 0.0;
    std::string recordedAt;
};

struct EnvironmentObject
{
    int id = 0;
    std::string name;
    std::string objectType;
    double longitude = 0.0;
    double latitude = 0.0;
    double waterDepth = 0.0;
    double bridgeClearance = 0.0;
    std::string description;
};

struct Sensor
{
    int id = 0;
    std::string name;
    std::string sensorType;
    std::string installPosition;
    std::string status;
    std::string lastCalibrationAt;
    std::string lastMaintenanceAt;
};

struct CollisionRisk
{
    int id = 0;
    int targetShipId = 0;
    std::string targetShipName;
    double dcpa = 0.0;
    double tcpa = 0.0;
    std::string riskLevel;
    std::string encounterType;
    std::string suggestedAction;
    std::string calculatedAt;
};

struct DecisionAction
{
    int id = 0;
    int riskId = 0;
    std::string roleType;
    std::string actionType;
    std::string comment;
    std::string createdAt;
};

struct SceneData
{
    OwnShipStatus ownShip;
    std::vector<TargetShip> targets;
    std::vector<CollisionRisk> risks;
    std::vector<TargetShipTrack> tracks;
};
