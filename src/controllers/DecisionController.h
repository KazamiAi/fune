#pragma once

#include <drogon/HttpController.h>

class DecisionController : public drogon::HttpController<DecisionController>
{
public:
    METHOD_LIST_BEGIN
    ADD_METHOD_TO(DecisionController::confirm, "/api/decisions/confirm", drogon::Post);
    ADD_METHOD_TO(DecisionController::reject, "/api/decisions/reject", drogon::Post);
    ADD_METHOD_TO(DecisionController::takeover, "/api/decisions/takeover", drogon::Post);
    ADD_METHOD_TO(DecisionController::review, "/api/decisions/review", drogon::Post);
    METHOD_LIST_END

    void confirm(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void reject(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void takeover(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void review(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);

private:
    static void save(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback, const std::string &role, const std::string &action);
};
