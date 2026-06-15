#pragma once

#include <drogon/HttpController.h>

class ShipController : public drogon::HttpController<ShipController>
{
public:
    METHOD_LIST_BEGIN
    ADD_METHOD_TO(ShipController::ownPage, "/ships/own", drogon::Get);
    ADD_METHOD_TO(ShipController::targetPage, "/ships/targets", drogon::Get);
    ADD_METHOD_TO(ShipController::latestOwnShip, "/api/own-ship/latest", drogon::Get);
    ADD_METHOD_TO(ShipController::saveOwnShip, "/api/own-ship/save", drogon::Post);
    ADD_METHOD_TO(ShipController::targetShips, "/api/target-ships", drogon::Get);
    ADD_METHOD_TO(ShipController::saveTargetShip, "/api/target-ships/save", drogon::Post);
    METHOD_LIST_END

    void ownPage(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void targetPage(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void latestOwnShip(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void saveOwnShip(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void targetShips(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void saveTargetShip(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
};
