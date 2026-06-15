#include "controllers/VisualizationController.h"

#include "controllers/Common.h"
#include "repositories/DatabaseRepository.h"

#include <drogon/drogon.h>

void VisualizationController::page(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    callback(drogon::HttpResponse::newHttpViewResponse("visualization.csp", drogon::HttpViewData{}));
}

void VisualizationController::scene(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    DatabaseRepository repository;
    Json::Value scene;
    scene["ownShip"] = ownShipToJson(repository.getLatestOwnShip());

    for (const auto &target : repository.getTargetShips())
    {
        scene["targets"].append(targetShipToJson(target));
    }
    for (const auto &risk : repository.getRisks())
    {
        scene["risks"].append(riskToJson(risk));
    }
    for (const auto &object : repository.getEnvironmentObjects())
    {
        scene["environmentObjects"].append(environmentObjectToJson(object));
    }
    for (const auto &track : repository.getTracks())
    {
        Json::Value value;
        value["id"] = track.id;
        value["targetShipId"] = track.targetShipId;
        value["longitude"] = track.longitude;
        value["latitude"] = track.latitude;
        value["heading"] = track.heading;
        value["speed"] = track.speed;
        value["recordedAt"] = track.recordedAt;
        scene["tracks"].append(value);
    }
    callback(drogon::HttpResponse::newHttpJsonResponse(scene));
}
