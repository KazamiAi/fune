#pragma once

#include "models/DomainModels.h"

#include <json/json.h>

inline Json::Value ownShipToJson(const OwnShipStatus &ship)
{
    Json::Value value;
    value["id"] = ship.id;
    value["longitude"] = ship.longitude;
    value["latitude"] = ship.latitude;
    value["heading"] = ship.heading;
    value["speed"] = ship.speed;
    value["rudderAngle"] = ship.rudderAngle;
    value["draft"] = ship.draft;
    value["updatedAt"] = ship.updatedAt;
    return value;
}

inline Json::Value targetShipToJson(const TargetShip &ship)
{
    Json::Value value;
    value["id"] = ship.id;
    value["mmsi"] = ship.mmsi;
    value["name"] = ship.name;
    value["shipType"] = ship.shipType;
    value["length"] = ship.length;
    value["width"] = ship.width;
    value["sourceType"] = ship.sourceType;
    value["longitude"] = ship.longitude;
    value["latitude"] = ship.latitude;
    value["heading"] = ship.heading;
    value["speed"] = ship.speed;
    return value;
}

inline Json::Value riskToJson(const CollisionRisk &risk)
{
    Json::Value value;
    value["id"] = risk.id;
    value["targetShipId"] = risk.targetShipId;
    value["targetShipName"] = risk.targetShipName;
    value["dcpa"] = risk.dcpa;
    value["tcpa"] = risk.tcpa;
    value["riskLevel"] = risk.riskLevel;
    value["encounterType"] = risk.encounterType;
    value["suggestedAction"] = risk.suggestedAction;
    value["calculatedAt"] = risk.calculatedAt;
    return value;
}

inline Json::Value environmentObjectToJson(const EnvironmentObject &object)
{
    Json::Value value;
    value["id"] = object.id;
    value["name"] = object.name;
    value["objectType"] = object.objectType;
    value["longitude"] = object.longitude;
    value["latitude"] = object.latitude;
    value["waterDepth"] = object.waterDepth;
    value["bridgeClearance"] = object.bridgeClearance;
    value["description"] = object.description;
    return value;
}

inline Json::Value sensorToJson(const Sensor &sensor)
{
    Json::Value value;
    value["id"] = sensor.id;
    value["name"] = sensor.name;
    value["sensorType"] = sensor.sensorType;
    value["installPosition"] = sensor.installPosition;
    value["status"] = sensor.status;
    value["lastCalibrationAt"] = sensor.lastCalibrationAt;
    value["lastMaintenanceAt"] = sensor.lastMaintenanceAt;
    return value;
}
