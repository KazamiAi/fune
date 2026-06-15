#include "services/CollisionService.h"

#include <cassert>
#include <iostream>

int main()
{
    CollisionService service;

    OwnShipStatus own;
    own.longitude = 121.88;
    own.latitude = 31.23;
    own.heading = 90.0;
    own.speed = 14.5;

    TargetShip headOn;
    headOn.id = 1;
    headOn.name = "HeadOn";
    headOn.longitude = 121.94;
    headOn.latitude = 31.23;
    headOn.heading = 270.0;
    headOn.speed = 13.5;

    const auto headOnRisk = service.evaluate(own, headOn);
    assert(headOnRisk.riskLevel == "紧迫危险" || headOnRisk.riskLevel == "高风险");
    assert(headOnRisk.encounterType == "对遇");

    TargetShip away;
    away.id = 2;
    away.name = "Away";
    away.longitude = 121.80;
    away.latitude = 31.23;
    away.heading = 270.0;
    away.speed = 12.0;

    const auto awayRisk = service.evaluate(own, away);
    assert(awayRisk.riskLevel == "低风险");

    std::cout << "collision_service_test passed\n";
    std::cout << "head-on DCPA=" << headOnRisk.dcpa << " TCPA=" << headOnRisk.tcpa << "\n";
    std::cout << "away DCPA=" << awayRisk.dcpa << " TCPA=" << awayRisk.tcpa << "\n";
    return 0;
}
