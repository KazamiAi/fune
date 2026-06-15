#pragma once

#include <drogon/HttpController.h>

class VisualizationController : public drogon::HttpController<VisualizationController>
{
public:
    METHOD_LIST_BEGIN
    ADD_METHOD_TO(VisualizationController::page, "/visualization", drogon::Get);
    ADD_METHOD_TO(VisualizationController::scene, "/api/visualization/scene", drogon::Get);
    METHOD_LIST_END

    void page(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
    void scene(const drogon::HttpRequestPtr &req, std::function<void(const drogon::HttpResponsePtr &)> &&callback);
};
