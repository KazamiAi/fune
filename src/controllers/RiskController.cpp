#include "controllers/RiskController.h"

#include "controllers/Common.h"
#include "repositories/DatabaseRepository.h"
#include "services/CollisionService.h"

#include <drogon/drogon.h>

void RiskController::page(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    callback(drogon::HttpResponse::newHttpViewResponse("risks.csp", drogon::HttpViewData{}));
}

void RiskController::list(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    Json::Value array(Json::arrayValue);
    for (const auto &risk : DatabaseRepository{}.getRisks())
    {
        array.append(riskToJson(risk));
    }
    callback(drogon::HttpResponse::newHttpJsonResponse(array));
}

void RiskController::recalculate(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    DatabaseRepository repository;
    CollisionService service;
    const auto ownShip = repository.getLatestOwnShip();
    const auto targets = repository.getTargetShips();

    std::vector<CollisionRisk> risks;
    for (const auto &target : targets)
    {
        risks.push_back(service.evaluate(ownShip, target));
    }
    repository.replaceRisks(risks);

    Json::Value response;
    response["success"] = true;
    response["message"] = "风险计算已完成";
    response["count"] = static_cast<Json::UInt64>(risks.size());
    callback(drogon::HttpResponse::newHttpJsonResponse(response));
}
