#include "controllers/DashboardController.h"

#include <drogon/drogon.h>

namespace
{
void render(const std::string &view, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    drogon::HttpViewData data;
    auto response = drogon::HttpResponse::newHttpViewResponse(view, data);
    callback(response);
}
}

void DashboardController::home(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    render("home.csp", std::move(callback));
}

void DashboardController::oow(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    render("oow.csp", std::move(callback));
}

void DashboardController::captain(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    render("captain.csp", std::move(callback));
}

void DashboardController::technician(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    render("technician.csp", std::move(callback));
}

void DashboardController::environment(const drogon::HttpRequestPtr &, std::function<void(const drogon::HttpResponsePtr &)> &&callback)
{
    render("environment.csp", std::move(callback));
}
