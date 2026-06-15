#pragma once

#include <drogon/HttpController.h>

class DashboardController : public drogon::HttpController<DashboardController>
{
public:
    METHOD_LIST_BEGIN
    ADD_METHOD_TO(DashboardController::home, "/", drogon::Get);
    ADD_METHOD_TO(DashboardController::oow, "/oow", drogon::Get);
    ADD_METHOD_TO(DashboardController::captain, "/captain", drogon::Get);
    ADD_METHOD_TO(DashboardController::technician, "/technician", drogon::Get);
    ADD_METHOD_TO(DashboardController::environment, "/environment", drogon::Get);
    METHOD_LIST_END

    void home(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void oow(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void captain(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void technician(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void environment(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
};
