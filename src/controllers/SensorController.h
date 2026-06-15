#pragma once

#include <drogon/HttpController.h>

class SensorController : public drogon::HttpController<SensorController>
{
public:
    METHOD_LIST_BEGIN
    ADD_METHOD_TO(SensorController::list, "/api/sensors", drogon::Get);
    ADD_METHOD_TO(SensorController::save, "/api/sensors/save", drogon::Post);
    ADD_METHOD_TO(SensorController::maintenance, "/api/sensors/maintenance", drogon::Post);
    METHOD_LIST_END

    void list(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void save(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void maintenance(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
};
