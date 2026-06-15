cmake_minimum_required(VERSION 3.20)

project(MassNavigationDecisionSystem LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(BUILD_SIMPLE_SERVER "Build the dependency-free Windows HTTP server" ON)
option(BUILD_WEB_APP "Build the optional Drogon web application" OFF)
option(BUILD_TESTS "Build standalone algorithm tests" ON)

include_directories(${CMAKE_CURRENT_SOURCE_DIR}/src)

set(CORE_SOURCES
    src/services/CollisionService.cpp
)

if(BUILD_TESTS)
    add_executable(collision_service_test
        tests/collision_service_test.cpp
        ${CORE_SOURCES}
    )
endif()

if(BUILD_SIMPLE_SERVER)
    add_executable(mass_navigation_simple_server
        src/simple_server.cpp
        ${CORE_SOURCES}
    )

    set(MYSQL_SERVER_ROOT "D:/mysql/MySQL Server 8.0")
    if(EXISTS "${MYSQL_SERVER_ROOT}/include/mysql.h" AND EXISTS "${MYSQL_SERVER_ROOT}/lib/libmysql.dll")
        target_include_directories(mass_navigation_simple_server PRIVATE "${MYSQL_SERVER_ROOT}/include")
        target_compile_definitions(mass_navigation_simple_server PRIVATE
            MASS_NAVIGATION_WITH_MYSQL=1
            MASS_MYSQL_DEFAULT_LIB="${MYSQL_SERVER_ROOT}/lib/libmysql.dll"
        )
        message(STATUS "MySQL C API headers found: ${MYSQL_SERVER_ROOT}/include")
    else()
        message(WARNING "MySQL C API headers/libs not found. Simple server will use in-memory demo auth.")
    endif()

    if(WIN32)
        target_link_libraries(mass_navigation_simple_server PRIVATE ws2_32)
    endif()
endif()

if(BUILD_WEB_APP)
    find_package(Drogon CONFIG QUIET)

    if(Drogon_FOUND)
        add_executable(mass_navigation_server
            src/main.cpp
            src/controllers/DashboardController.cpp
            src/controllers/ShipController.cpp
            src/controllers/RiskController.cpp
            src/controllers/DecisionController.cpp
            src/controllers/SensorController.cpp
            src/controllers/VisualizationController.cpp
            src/repositories/DatabaseRepository.cpp
            ${CORE_SOURCES}
        )

        target_link_libraries(mass_navigation_server PRIVATE Drogon::Drogon)
        target_compile_definitions(mass_navigation_server PRIVATE MASS_NAVIGATION_WITH_DROGON=1)

        if(COMMAND drogon_create_views)
            drogon_create_views(
                mass_navigation_server
                ${CMAKE_CURRENT_SOURCE_DIR}/views
                ${CMAKE_CURRENT_BINARY_DIR}/generated_views
            )
        else()
            message(WARNING "drogon_create_views is unavailable. Generate CSP views with drogon_ctl if your Drogon package requires it.")
        endif()
    else()
        message(WARNING "Drogon was not found. Install Drogon and re-run CMake to build mass_navigation_server. The standalone collision_service_test target can still be built.")
    endif()
endif()
