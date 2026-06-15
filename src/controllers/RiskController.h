#pragma once

#include <drogon/HttpController.h>

class RiskController : public drogon::HttpController<RiskController>
{
public:
    METHOD_LIST_BEGIN
    ADD_METHOD_TO(RiskController::page, "/risks", drogon::Get);
    ADD_METHOD_TO(RiskController::list, "/api/risks", drogon::Get);
    ADD_METHOD_TO(RiskController::recalculate, "/api/risks/recalculate", drogon::Post);
    METHOD_LIST_END

    void page(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void list(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void recalculate(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
};
