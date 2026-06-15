#include <drogon/drogon.h>

int main(int argc, char *argv[])
{
    const std::string configPath = argc > 1 ? argv[1] : "config.json";
    drogon::app()
        .loadConfigFile(configPath)
        .setDocumentRoot("./static")
        .run();
    return 0;
}
