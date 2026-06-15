#pragma once

#include "models/DomainModels.h"

#ifdef MASS_NAVIGATION_WITH_DROGON
#include <drogon/drogon.h>
#endif

#include <string>
#include <vector>

class DatabaseRepository
{
public:
    OwnShipStatus getLatestOwnShip() const;
    std::vector<TargetShip> getTargetShips() const;
    std::vector<TargetShipTrack> getTracks() const;
    std::vector<EnvironmentObject> getEnvironmentObjects() const;
    std::vector<Sensor> getSensors() const;
    std::vector<CollisionRisk> getRisks() const;
    std::vector<DecisionAction> getDecisionActions() const;

    void saveOwnShip(const OwnShipStatus &ship) const;
    void saveTargetShip(const TargetShip &ship) const;
    void saveSensor(const Sensor &sensor) const;
    void saveMaintenance(int sensorId, const std::string &type, const std::string &content, const std::string &operatorName) const;
    void replaceRisks(const std::vector<CollisionRisk> &risks) const;
    void saveDecision(int riskId, const std::string &roleType, const std::string &actionType, const std::string &comment) const;

private:
#ifdef MASS_NAVIGATION_WITH_DROGON
    drogon::orm::DbClientPtr db() const;
#endif
};
