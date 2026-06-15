#include "controllers/SensorController.h"

#include "controllers/Common.h"
#include "repositories/DatabaseRepository.h"

#include <drogon/drogon.h>

namespace
{
int formInt(const drogon::HttpRequestPtr &req, const std::string &name)
{
    const auto value = req->getParameter(name);
    return value.empty() ? 0 : std::stoi(value);
}
}

void SensorController::list(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    Json::Value array(Json::arrayValue);
    for (const auto &sensor : DatabaseRepository{}.getSensors())
    {
        array.append(sensorToJson(sensor));
    }
    callback(drogon::HttpResponse::newHttpJsonResponse(array));
}

void SensorController::save(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    Sensor sensor;
    sensor.name = req->getParameter("name");
    sensor.sensorType = req->getParameter("sensor_type");
    sensor.installPosition = req->getParameter("install_position");
    sensor.status = req->getParameter("status");
    DatabaseRepository{}.saveSensor(sensor);
    callback(drogon::HttpResponse::newRedirectionResponse("/technician"));
}

void SensorController::maintenance(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    DatabaseRepository{}.saveMaintenance(
        formInt(req, "sensor_id"),
        req->getParameter("maintenance_type"),
        req->getParameter("content"),
        req->getParameter("operator_name"));
    callback(drogon::HttpResponse::newRedirectionResponse("/technician"));
}
