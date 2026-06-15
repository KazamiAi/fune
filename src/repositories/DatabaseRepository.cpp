#include "repositories/DatabaseRepository.h"

#ifdef MASS_NAVIGATION_WITH_DROGON
#include <drogon/orm/Exception.h>
#include <stdexcept>

namespace
{
std::string asString(const drogon::orm::Row &row, const char *column)
{
    return row[column].isNull() ? "" : row[column].as<std::string>();
}
}

drogon::orm::DbClientPtr DatabaseRepository::db() const
{
    auto client = drogon::app().getDbClient("default");
    if (!client)
    {
        throw std::runtime_error("MySQL client 'default' is not configured. Check config.json.");
    }
    return client;
}

OwnShipStatus DatabaseRepository::getLatestOwnShip() const
{
    auto result = db()->execSqlSync("select * from own_ship_status order by updated_at desc, id desc limit 1");
    OwnShipStatus ship;
    if (!result.empty())
    {
        const auto &row = result.front();
        ship.id = row["id"].as<int>();
        ship.longitude = row["longitude"].as<double>();
        ship.latitude = row["latitude"].as<double>();
        ship.heading = row["heading"].as<double>();
        ship.speed = row["speed"].as<double>();
        ship.rudderAngle = row["rudder_angle"].as<double>();
        ship.draft = row["draft"].as<double>();
        ship.updatedAt = asString(row, "updated_at");
    }
    return ship;
}

std::vector<TargetShip> DatabaseRepository::getTargetShips() const
{
    auto result = db()->execSqlSync(
        "select ts.*, tr.longitude, tr.latitude, tr.heading, tr.speed "
        "from target_ship ts "
        "left join target_ship_track tr on tr.id = (select id from target_ship_track where target_ship_id = ts.id order by recorded_at desc, id desc limit 1) "
        "order by ts.id");

    std::vector<TargetShip> ships;
    for (const auto &row : result)
    {
        TargetShip ship;
        ship.id = row["id"].as<int>();
        ship.mmsi = asString(row, "mmsi");
        ship.name = asString(row, "name");
        ship.shipType = asString(row, "ship_type");
        ship.length = row["length"].as<double>();
        ship.width = row["width"].as<double>();
        ship.sourceType = asString(row, "source_type");
        ship.longitude = row["longitude"].isNull() ? 0.0 : row["longitude"].as<double>();
        ship.latitude = row["latitude"].isNull() ? 0.0 : row["latitude"].as<double>();
        ship.heading = row["heading"].isNull() ? 0.0 : row["heading"].as<double>();
        ship.speed = row["speed"].isNull() ? 0.0 : row["speed"].as<double>();
        ships.push_back(ship);
    }
    return ships;
}

std::vector<TargetShipTrack> DatabaseRepository::getTracks() const
{
    auto result = db()->execSqlSync("select * from target_ship_track order by target_ship_id, recorded_at");
    std::vector<TargetShipTrack> tracks;
    for (const auto &row : result)
    {
        TargetShipTrack track;
        track.id = row["id"].as<int>();
        track.targetShipId = row["target_ship_id"].as<int>();
        track.longitude = row["longitude"].as<double>();
        track.latitude = row["latitude"].as<double>();
        track.heading = row["heading"].as<double>();
        track.speed = row["speed"].as<double>();
        track.recordedAt = asString(row, "recorded_at");
        tracks.push_back(track);
    }
    return tracks;
}

std::vector<EnvironmentObject> DatabaseRepository::getEnvironmentObjects() const
{
    auto result = db()->execSqlSync("select * from environment_object order by id");
    std::vector<EnvironmentObject> objects;
    for (const auto &row : result)
    {
        EnvironmentObject object;
        object.id = row["id"].as<int>();
        object.name = asString(row, "name");
        object.objectType = asString(row, "object_type");
        object.longitude = row["longitude"].as<double>();
        object.latitude = row["latitude"].as<double>();
        object.waterDepth = row["water_depth"].isNull() ? 0.0 : row["water_depth"].as<double>();
        object.bridgeClearance = row["bridge_clearance"].isNull() ? 0.0 : row["bridge_clearance"].as<double>();
        object.description = asString(row, "description");
        objects.push_back(object);
    }
    return objects;
}

std::vector<Sensor> DatabaseRepository::getSensors() const
{
    auto result = db()->execSqlSync("select * from sensor order by id");
    std::vector<Sensor> sensors;
    for (const auto &row : result)
    {
        Sensor sensor;
        sensor.id = row["id"].as<int>();
        sensor.name = asString(row, "name");
        sensor.sensorType = asString(row, "sensor_type");
        sensor.installPosition = asString(row, "install_position");
        sensor.status = asString(row, "status");
        sensor.lastCalibrationAt = asString(row, "last_calibration_at");
        sensor.lastMaintenanceAt = asString(row, "last_maintenance_at");
        sensors.push_back(sensor);
    }
    return sensors;
}

std::vector<CollisionRisk> DatabaseRepository::getRisks() const
{
    auto result = db()->execSqlSync(
        "select cr.*, ts.name as target_ship_name from collision_risk cr "
        "join target_ship ts on ts.id = cr.target_ship_id "
        "order by field(cr.risk_level, '紧迫危险', '高风险', '中风险', '低风险'), cr.tcpa");
    std::vector<CollisionRisk> risks;
    for (const auto &row : result)
    {
        CollisionRisk risk;
        risk.id = row["id"].as<int>();
        risk.targetShipId = row["target_ship_id"].as<int>();
        risk.targetShipName = asString(row, "target_ship_name");
        risk.dcpa = row["dcpa"].as<double>();
        risk.tcpa = row["tcpa"].as<double>();
        risk.riskLevel = asString(row, "risk_level");
        risk.encounterType = asString(row, "encounter_type");
        risk.suggestedAction = asString(row, "suggested_action");
        risk.calculatedAt = asString(row, "calculated_at");
        risks.push_back(risk);
    }
    return risks;
}

std::vector<DecisionAction> DatabaseRepository::getDecisionActions() const
{
    auto result = db()->execSqlSync("select * from decision_action order by created_at desc, id desc limit 50");
    std::vector<DecisionAction> actions;
    for (const auto &row : result)
    {
        DecisionAction action;
        action.id = row["id"].as<int>();
        action.riskId = row["risk_id"].as<int>();
        action.roleType = asString(row, "role_type");
        action.actionType = asString(row, "action_type");
        action.comment = asString(row, "comment");
        action.createdAt = asString(row, "created_at");
        actions.push_back(action);
    }
    return actions;
}

void DatabaseRepository::saveOwnShip(const OwnShipStatus &ship) const
{
    db()->execSqlSync(
        "insert into own_ship_status(longitude, latitude, heading, speed, rudder_angle, draft, updated_at) values(?, ?, ?, ?, ?, ?, now())",
        ship.longitude, ship.latitude, ship.heading, ship.speed, ship.rudderAngle, ship.draft);
}

void DatabaseRepository::saveTargetShip(const TargetShip &ship) const
{
    db()->execSqlSync(
        "insert into target_ship(mmsi, name, ship_type, length, width, source_type) values(?, ?, ?, ?, ?, ?)",
        ship.mmsi, ship.name, ship.shipType, ship.length, ship.width, ship.sourceType);
}

void DatabaseRepository::saveSensor(const Sensor &sensor) const
{
    db()->execSqlSync(
        "insert into sensor(name, sensor_type, install_position, status, last_calibration_at, last_maintenance_at) values(?, ?, ?, ?, null, null)",
        sensor.name, sensor.sensorType, sensor.installPosition, sensor.status);
}

void DatabaseRepository::saveMaintenance(int sensorId, const std::string &type, const std::string &content, const std::string &operatorName) const
{
    db()->execSqlSync(
        "insert into sensor_maintenance(sensor_id, maintenance_type, content, operator_name, created_at) values(?, ?, ?, ?, now())",
        sensorId, type, content, operatorName);
    if (type == "校准")
    {
        db()->execSqlSync("update sensor set last_calibration_at = now() where id = ?", sensorId);
    }
    else
    {
        db()->execSqlSync("update sensor set last_maintenance_at = now() where id = ?", sensorId);
    }
}

void DatabaseRepository::replaceRisks(const std::vector<CollisionRisk> &risks) const
{
    auto client = db();
    client->execSqlSync("delete from collision_risk");
    for (const auto &risk : risks)
    {
        client->execSqlSync(
            "insert into collision_risk(target_ship_id, dcpa, tcpa, risk_level, encounter_type, suggested_action, calculated_at) values(?, ?, ?, ?, ?, ?, now())",
            risk.targetShipId, risk.dcpa, risk.tcpa, risk.riskLevel, risk.encounterType, risk.suggestedAction);
    }
}

void DatabaseRepository::saveDecision(int riskId, const std::string &roleType, const std::string &actionType, const std::string &comment) const
{
    db()->execSqlSync(
        "insert into decision_action(risk_id, role_type, action_type, comment, created_at) values(?, ?, ?, ?, now())",
        riskId, roleType, actionType, comment);
}
#else

OwnShipStatus DatabaseRepository::getLatestOwnShip() const { return {}; }
std::vector<TargetShip> DatabaseRepository::getTargetShips() const { return {}; }
std::vector<TargetShipTrack> DatabaseRepository::getTracks() const { return {}; }
std::vector<EnvironmentObject> DatabaseRepository::getEnvironmentObjects() const { return {}; }
std::vector<Sensor> DatabaseRepository::getSensors() const { return {}; }
std::vector<CollisionRisk> DatabaseRepository::getRisks() const { return {}; }
std::vector<DecisionAction> DatabaseRepository::getDecisionActions() const { return {}; }
void DatabaseRepository::saveOwnShip(const OwnShipStatus &) const {}
void DatabaseRepository::saveTargetShip(const TargetShip &) const {}
void DatabaseRepository::saveSensor(const Sensor &) const {}
void DatabaseRepository::saveMaintenance(int, const std::string &, const std::string &, const std::string &) const {}
void DatabaseRepository::replaceRisks(const std::vector<CollisionRisk> &) const {}
void DatabaseRepository::saveDecision(int, const std::string &, const std::string &, const std::string &) const {}

#endif
