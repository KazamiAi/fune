#include "controllers/DecisionController.h"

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

void DecisionController::save(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback, const std::string &role, const std::string &action)
{
    DatabaseRepository{}.saveDecision(formInt(req, "risk_id"), role, action, req->getParameter("comment"));
    Json::Value response;
    response["success"] = true;
    response["action"] = action;
    callback(drogon::HttpResponse::newHttpJsonResponse(response));
}

void DecisionController::confirm(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    save(req, std::move(callback), "OOW", "OOW_CONFIRM");
}

void DecisionController::reject(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    save(req, std::move(callback), "OOW", "OOW_REJECT");
}

void DecisionController::takeover(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    save(req, std::move(callback), "CAPTAIN", "CAPTAIN_TAKEOVER");
}

void DecisionController::review(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    save(req, std::move(callback), "CAPTAIN", "CAPTAIN_REVIEW");
}
