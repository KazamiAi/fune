#include "controllers/ShipController.h"

#include "controllers/Common.h"
#include "repositories/DatabaseRepository.h"

#include <drogon/drogon.h>

namespace
{
double formDouble(const drogon::HttpRequestPtr &req, const std::string &name)
{
    const auto value = req->getParameter(name);
    return value.empty() ? 0.0 : std::stod(value);
}
}

void ShipController::ownPage(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    callback(drogon::HttpResponse::newHttpViewResponse("own_ship.csp", drogon::HttpViewData{}));
}

void ShipController::targetPage(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    callback(drogon::HttpResponse::newHttpViewResponse("target_ships.csp", drogon::HttpViewData{}));
}

void ShipController::latestOwnShip(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    callback(drogon::HttpResponse::newHttpJsonResponse(ownShipToJson(DatabaseRepository{}.getLatestOwnShip())));
}

void ShipController::saveOwnShip(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    OwnShipStatus ship;
    ship.longitude = formDouble(req, "longitude");
    ship.latitude = formDouble(req, "latitude");
    ship.heading = formDouble(req, "heading");
    ship.speed = formDouble(req, "speed");
    ship.rudderAngle = formDouble(req, "rudder_angle");
    ship.draft = formDouble(req, "draft");
    DatabaseRepository{}.saveOwnShip(ship);
    callback(drogon::HttpResponse::newRedirectionResponse("/ships/own"));
}

void ShipController::targetShips(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    Json::Value array(Json::arrayValue);
    for (const auto &ship : DatabaseRepository{}.getTargetShips())
    {
        array.append(targetShipToJson(ship));
    }
    callback(drogon::HttpResponse::newHttpJsonResponse(array));
}

void ShipController::saveTargetShip(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    TargetShip ship;
    ship.mmsi = req->getParameter("mmsi");
    ship.name = req->getParameter("name");
    ship.shipType = req->getParameter("ship_type");
    ship.length = formDouble(req, "length");
    ship.width = formDouble(req, "width");
    ship.sourceType = req->getParameter("source_type");
    DatabaseRepository{}.saveTargetShip(ship);
    callback(drogon::HttpResponse::newRedirectionResponse("/ships/targets"));
}
