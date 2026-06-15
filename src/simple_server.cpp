#include "models/DomainModels.h"
#include "services/CollisionService.h"

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#else
#error "This simple server target is intended for Windows/MinGW. Use Drogon or adapt sockets for Linux."
#endif

#ifdef MASS_NAVIGATION_WITH_MYSQL
#include <mysql.h>
#endif

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdlib>
#include <ctime>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <mutex>
#include <random>
#include <sstream>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

namespace
{
struct DataStore
{
    OwnShipStatus ownShip;
    std::vector<TargetShip> targets;
    std::vector<TargetShipTrack> tracks;
    std::vector<EnvironmentObject> environmentObjects;
    std::vector<Sensor> sensors;
    std::vector<CollisionRisk> risks;
    std::vector<DecisionAction> decisions;
    struct OowRecommendation
    {
        int id = 0;
        int riskId = 0;
        int targetShipId = 0;
        std::string targetShipName;
        std::string title;
        std::string actionType;
        std::string priority;
        std::string status;
        std::string reason;
        double headingDelta = 0.0;
        double speedDelta = 0.0;
        int horizonMinutes = 20;
        int stepSeconds = 60;
        std::string createdBy;
        std::string createdAt;
        std::string baseSceneJson;
    };
    std::vector<OowRecommendation> recommendations;
    struct UserAccount
    {
        int id = 0;
        std::string username;
        std::string passwordHash;
        std::string displayName;
        std::string roleType;
        std::string createdAt;
        std::string lastLoginAt;
    };
    std::vector<UserAccount> users;
    std::map<std::string, std::string> sessions;
    int currentScenarioId = 0;
    std::string currentScenarioName;
    std::string currentScenarioJson;
    int nextRiskId = 1;
    int nextSensorId = 6;
    int nextDecisionId = 1;
    int nextUserId = 4;
    int nextRecommendationId = 1;
};

std::string nowText()
{
    std::time_t now = std::time(nullptr);
    std::tm localTime{};
#ifdef _WIN32
    localtime_s(&localTime, &now);
#else
    localtime_r(&now, &localTime);
#endif
    char buffer[32]{};
    std::strftime(buffer, sizeof(buffer), "%Y-%m-%d %H:%M:%S", &localTime);
    return buffer;
}

DataStore makeSeedData()
{
    DataStore data;
    data.ownShip.id = 1;
    data.ownShip.longitude = 121.88;
    data.ownShip.latitude = 31.23;
    data.ownShip.heading = 90.0;
    data.ownShip.speed = 14.5;
    data.ownShip.rudderAngle = 0.0;
    data.ownShip.draft = 8.2;
    data.ownShip.updatedAt = nowText();

    data.targets = {
        {1, "413000101", "海巡目标A", "货船", 180.0, 28.0, "AIS", 121.94, 31.23, 270.0, 13.5},
        {2, "413000202", "远洋目标B", "油船", 220.0, 36.0, "Radar", 121.90, 31.25, 210.0, 11.0},
        {3, "413000303", "近岸目标C", "拖轮", 42.0, 11.0, "CV/LiDAR", 121.865, 31.22, 70.0, 8.0},
    };
    data.tracks = {
        {1, 1, 121.96, 31.23, 270.0, 13.5, nowText()},
        {2, 1, 121.94, 31.23, 270.0, 13.5, nowText()},
        {3, 2, 121.91, 31.27, 210.0, 11.0, nowText()},
        {4, 2, 121.90, 31.25, 210.0, 11.0, nowText()},
        {5, 3, 121.85, 31.215, 70.0, 8.0, nowText()},
        {6, 3, 121.865, 31.22, 70.0, 8.0, nowText()},
    };
    data.environmentObjects = {
        {1, "主航道西侧浅区", "浅滩", 121.805, 31.285, 7.0, 0.0, "左舷近岸浅区"},
        {2, "主航道西北边缘", "浅滩", 121.835, 31.258, 9.5, 0.0, "岸侧水深快速抬升"},
        {3, "主航道入口", "航道", 121.858, 31.240, 16.8, 0.0, "中部航道起始段"},
        {4, "主航道中央A", "航道", 121.885, 31.235, 22.5, 0.0, "航道中轴较深"},
        {5, "主航道中央B", "航道", 121.910, 31.228, 25.4, 0.0, "航道中轴较深"},
        {6, "主航道中央C", "航道", 121.940, 31.235, 21.6, 0.0, "航道保持安全吃水"},
        {7, "东侧缓坡A", "缓坡", 121.972, 31.246, 17.9, 0.0, "向东逐步变浅"},
        {8, "东侧缓坡B", "缓坡", 121.998, 31.262, 13.8, 0.0, "靠近航道外缘"},
        {9, "西南浅滩", "浅滩", 121.824, 31.208, 5.2, 0.0, "低潮限制大吃水船接近"},
        {10, "南向过渡区", "缓坡", 121.860, 31.200, 11.6, 0.0, "浅水向主航道过渡"},
        {11, "南部深槽", "深槽", 121.905, 31.190, 28.6, 0.0, "局部深槽"},
        {12, "东南深槽", "深槽", 121.955, 31.205, 31.2, 0.0, "局部最深区"},
    };
    data.sensors = {
        {1, "AIS接收机-01", "AIS", "驾驶台设备柜", "正常", nowText(), nowText()},
        {2, "X波段雷达-01", "Radar", "桅杆顶部", "正常", nowText(), nowText()},
        {3, "前向摄像头-01", "Camera", "艏部", "需清洁", nowText(), nowText()},
        {4, "舷侧LiDAR-01", "LiDAR", "右舷中部", "正常", nowText(), nowText()},
        {5, "电子海图ECDIS", "ECDIS", "驾驶台", "正常", nowText(), nowText()},
    };
    data.users = {
        {1, "oow", "123456", "值班驾驶员", "OOW", nowText(), ""},
        {2, "captain", "123456", "船长", "CAPTAIN", nowText(), ""},
        {3, "tech", "123456", "航海技术员", "TECHNICIAN", nowText(), ""},
    };
    return data;
}

DataStore gData = makeSeedData();
std::mutex gRequestMutex;

constexpr double kScenarioPi = 3.14159265358979323846;

std::string envValue(const char *name, const std::string &fallback = "")
{
    const char *value = std::getenv(name);
    return value && *value ? value : fallback;
}

std::string escapeJson(const std::string &value);

#ifdef MASS_NAVIGATION_WITH_MYSQL
class MySqlAuthStore
{
public:
    ~MySqlAuthStore()
    {
        if (connection_ && mysql_close_)
        {
            mysql_close_(connection_);
        }
        if (library_)
        {
            FreeLibrary(library_);
        }
    }

    bool init()
    {
        if (initialized_)
        {
            return enabled_;
        }
        initialized_ = true;

        const std::string password = envValue("MASS_DB_PASSWORD");
        if (password.empty())
        {
            std::cerr << "[mysql] MASS_DB_PASSWORD is empty. Auth will use in-memory demo data.\n";
            return false;
        }

        const std::string libPath = envValue("MASS_MYSQL_LIB", MASS_MYSQL_DEFAULT_LIB);
        const auto slash = libPath.find_last_of("\\/");
        if (slash != std::string::npos)
        {
            SetDllDirectoryA(libPath.substr(0, slash).c_str());
        }
        library_ = LoadLibraryA(libPath.c_str());
        if (!library_)
        {
            std::cerr << "[mysql] Cannot load " << libPath << ". Auth will use in-memory demo data.\n";
            return false;
        }

        mysql_init_ = reinterpret_cast<decltype(&mysql_init)>(GetProcAddress(library_, "mysql_init"));
        mysql_real_connect_ = reinterpret_cast<decltype(&mysql_real_connect)>(GetProcAddress(library_, "mysql_real_connect"));
        mysql_query_ = reinterpret_cast<decltype(&mysql_query)>(GetProcAddress(library_, "mysql_query"));
        mysql_store_result_ = reinterpret_cast<decltype(&mysql_store_result)>(GetProcAddress(library_, "mysql_store_result"));
        mysql_fetch_row_ = reinterpret_cast<decltype(&mysql_fetch_row)>(GetProcAddress(library_, "mysql_fetch_row"));
        mysql_free_result_ = reinterpret_cast<decltype(&mysql_free_result)>(GetProcAddress(library_, "mysql_free_result"));
        mysql_close_ = reinterpret_cast<decltype(&mysql_close)>(GetProcAddress(library_, "mysql_close"));
        mysql_error_ = reinterpret_cast<decltype(&mysql_error)>(GetProcAddress(library_, "mysql_error"));
        mysql_real_escape_string_ = reinterpret_cast<decltype(&mysql_real_escape_string)>(GetProcAddress(library_, "mysql_real_escape_string"));

        if (!mysql_init_ || !mysql_real_connect_ || !mysql_query_ || !mysql_store_result_ ||
            !mysql_fetch_row_ || !mysql_free_result_ || !mysql_close_ || !mysql_error_ || !mysql_real_escape_string_)
        {
            std::cerr << "[mysql] libmysql.dll does not expose required C API symbols.\n";
            return false;
        }

        connection_ = mysql_init_(nullptr);
        const std::string host = envValue("MASS_DB_HOST", "127.0.0.1");
        const std::string user = envValue("MASS_DB_USER", "root");
        database_ = envValue("MASS_DB_NAME", "mass_navigation");
        const unsigned int port = static_cast<unsigned int>(std::stoul(envValue("MASS_DB_PORT", "3306")));

        if (!mysql_real_connect_(connection_, host.c_str(), user.c_str(), password.c_str(), nullptr, port, nullptr, 0))
        {
            std::cerr << "[mysql] Connect failed: " << mysql_error_(connection_) << "\n";
            return false;
        }

        if (!exec("create database if not exists `" + database_ + "` default character set utf8mb4 collate utf8mb4_unicode_ci") ||
            !exec("use `" + database_ + "`") ||
            !exec("set names utf8mb4") ||
            !exec("create table if not exists user_account ("
                  "id int primary key auto_increment,"
                  "username varchar(64) not null unique,"
                  "password_hash varchar(255) not null,"
                  "display_name varchar(64) not null,"
                  "role_type varchar(32) not null,"
                  "created_at datetime not null,"
                  "last_login_at datetime"
                  ") engine=InnoDB default charset=utf8mb4"))
        {
            return false;
        }
        if (!exec("create table if not exists scenario ("
                  "id int primary key auto_increment,"
                  "username varchar(64) not null,"
                  "role_type varchar(32) not null,"
                  "scenario_name varchar(128) not null,"
                  "scene_json json not null,"
                  "created_at datetime not null,"
                  "index idx_scenario_user_time(username, created_at)"
                  ") engine=InnoDB default charset=utf8mb4"))
        {
            return false;
        }

        seedDefaultUsers();
        enabled_ = true;
        std::cerr << "[mysql] Connected. Auth data is stored in MySQL database '" << database_ << "'.\n";
        return true;
    }

    bool enabled() const
    {
        return enabled_;
    }

    bool findUser(const std::string &username, DataStore::UserAccount &user)
    {
        if (!enabled_) return false;
        const std::string sql =
            "select id, username, password_hash, display_name, role_type, "
            "date_format(created_at, '%Y-%m-%d %H:%i:%s'), ifnull(date_format(last_login_at, '%Y-%m-%d %H:%i:%s'), '') "
            "from user_account where username='" + escape(username) + "' limit 1";
        if (mysql_query_(connection_, sql.c_str()) != 0)
        {
            std::cerr << "[mysql] Query failed: " << mysql_error_(connection_) << "\n";
            return false;
        }
        MYSQL_RES *result = mysql_store_result_(connection_);
        if (!result)
        {
            return false;
        }
        MYSQL_ROW row = mysql_fetch_row_(result);
        if (!row)
        {
            mysql_free_result_(result);
            return false;
        }
        user.id = row[0] ? std::stoi(row[0]) : 0;
        user.username = row[1] ? row[1] : "";
        user.passwordHash = row[2] ? row[2] : "";
        user.displayName = row[3] ? row[3] : "";
        user.roleType = row[4] ? row[4] : "";
        user.createdAt = row[5] ? row[5] : "";
        user.lastLoginAt = row[6] ? row[6] : "";
        mysql_free_result_(result);
        return true;
    }

    bool createUser(const DataStore::UserAccount &user)
    {
        if (!enabled_) return false;
        const std::string sql =
            "insert into user_account(username, password_hash, display_name, role_type, created_at, last_login_at) values('" +
            escape(user.username) + "','" + escape(user.passwordHash) + "','" + escape(user.displayName) + "','" +
            escape(user.roleType) + "',now(),now())";
        return exec(sql);
    }

    void updateLastLogin(const std::string &username)
    {
        if (!enabled_) return;
        exec("update user_account set last_login_at=now() where username='" + escape(username) + "'");
    }

    int saveScenario(const std::string &username, const std::string &roleType, const std::string &scenarioName, const std::string &sceneJson)
    {
        if (!enabled_) return 0;
        const std::string sql =
            "insert into scenario(username, role_type, scenario_name, scene_json, created_at) values('" +
            escape(username) + "','" + escape(roleType) + "','" + escape(scenarioName) + "',cast('" +
            escape(sceneJson) + "' as json),now())";
        if (!exec(sql))
        {
            return 0;
        }
        MYSQL_RES *result = nullptr;
        if (mysql_query_(connection_, "select last_insert_id()") != 0)
        {
            return 0;
        }
        result = mysql_store_result_(connection_);
        if (!result)
        {
            return 0;
        }
        MYSQL_ROW row = mysql_fetch_row_(result);
        const int id = row && row[0] ? std::stoi(row[0]) : 0;
        mysql_free_result_(result);
        return id;
    }

    std::string scenariosJson(int limit = 50)
    {
        if (!enabled_) return "[]";
        std::ostringstream sql;
        sql << "select id, username, role_type, scenario_name, "
            << "date_format(created_at, '%Y-%m-%d %H:%i:%s') "
            << "from scenario order by id desc limit " << limit;
        if (mysql_query_(connection_, sql.str().c_str()) != 0)
        {
            std::cerr << "[mysql] Query failed: " << mysql_error_(connection_) << "\n";
            return "[]";
        }
        MYSQL_RES *result = mysql_store_result_(connection_);
        if (!result)
        {
            return "[]";
        }
        std::ostringstream out;
        out << "[";
        bool first = true;
        MYSQL_ROW row = nullptr;
        while ((row = mysql_fetch_row_(result)) != nullptr)
        {
            if (!first) out << ",";
            first = false;
            out << "{\"id\":" << (row[0] ? row[0] : "0")
                << ",\"username\":\"" << escapeJson(row[1] ? row[1] : "")
                << "\",\"roleType\":\"" << escapeJson(row[2] ? row[2] : "")
                << "\",\"scenarioName\":\"" << escapeJson(row[3] ? row[3] : "")
                << "\",\"createdAt\":\"" << escapeJson(row[4] ? row[4] : "") << "\"}";
        }
        out << "]";
        mysql_free_result_(result);
        return out.str();
    }

    std::string latestScenarioJson()
    {
        if (!enabled_) return "";
        const std::string sql =
            "select json_unquote(json_extract(scene_json, '$')) from scenario order by id desc limit 1";
        if (mysql_query_(connection_, sql.c_str()) != 0)
        {
            std::cerr << "[mysql] Query failed: " << mysql_error_(connection_) << "\n";
            return "";
        }
        MYSQL_RES *result = mysql_store_result_(connection_);
        if (!result)
        {
            return "";
        }
        MYSQL_ROW row = mysql_fetch_row_(result);
        const std::string json = row && row[0] ? row[0] : "";
        mysql_free_result_(result);
        return json;
    }

    std::string scenarioJsonById(int id)
    {
        if (!enabled_ || id <= 0) return "";
        const std::string sql =
            "select scene_json from scenario where id=" + std::to_string(id) + " limit 1";
        if (mysql_query_(connection_, sql.c_str()) != 0)
        {
            std::cerr << "[mysql] Query failed: " << mysql_error_(connection_) << "\n";
            return "";
        }
        MYSQL_RES *result = mysql_store_result_(connection_);
        if (!result)
        {
            return "";
        }
        MYSQL_ROW row = mysql_fetch_row_(result);
        const std::string json = row && row[0] ? row[0] : "";
        mysql_free_result_(result);
        return json;
    }

private:
    bool exec(const std::string &sql)
    {
        if (mysql_query_(connection_, sql.c_str()) != 0)
        {
            std::cerr << "[mysql] SQL failed: " << mysql_error_(connection_) << "\n";
            return false;
        }
        MYSQL_RES *result = mysql_store_result_(connection_);
        if (result)
        {
            mysql_free_result_(result);
        }
        return true;
    }

    std::string escape(const std::string &value)
    {
        std::string out(value.size() * 2 + 1, '\0');
        const unsigned long length = mysql_real_escape_string_(connection_, out.data(), value.c_str(), static_cast<unsigned long>(value.size()));
        out.resize(length);
        return out;
    }

    void seedDefaultUsers()
    {
        exec("insert ignore into user_account(username,password_hash,display_name,role_type,created_at,last_login_at) values"
             "('oow','123456','值班驾驶员','OOW',now(),null),"
             "('captain','123456','船长','CAPTAIN',now(),null),"
             "('tech','123456','航海技术员','TECHNICIAN',now(),null)");
    }

    bool initialized_ = false;
    bool enabled_ = false;
    std::string database_;
    HMODULE library_ = nullptr;
    MYSQL *connection_ = nullptr;
    decltype(&mysql_init) mysql_init_ = nullptr;
    decltype(&mysql_real_connect) mysql_real_connect_ = nullptr;
    decltype(&mysql_query) mysql_query_ = nullptr;
    decltype(&mysql_store_result) mysql_store_result_ = nullptr;
    decltype(&mysql_fetch_row) mysql_fetch_row_ = nullptr;
    decltype(&mysql_free_result) mysql_free_result_ = nullptr;
    decltype(&mysql_close) mysql_close_ = nullptr;
    decltype(&mysql_error) mysql_error_ = nullptr;
    decltype(&mysql_real_escape_string) mysql_real_escape_string_ = nullptr;
};

MySqlAuthStore gAuthDb;
#endif

std::string escapeJson(const std::string &value)
{
    std::ostringstream out;
    for (char c : value)
    {
        switch (c)
        {
        case '"': out << "\\\""; break;
        case '\\': out << "\\\\"; break;
        case '\n': out << "\\n"; break;
        case '\r': out << "\\r"; break;
        case '\t': out << "\\t"; break;
        default: out << c; break;
        }
    }
    return out.str();
}

std::string urlDecode(const std::string &value)
{
    std::string result;
    for (size_t i = 0; i < value.size(); ++i)
    {
        if (value[i] == '%' && i + 2 < value.size())
        {
            const std::string hex = value.substr(i + 1, 2);
            result.push_back(static_cast<char>(std::strtol(hex.c_str(), nullptr, 16)));
            i += 2;
        }
        else if (value[i] == '+')
        {
            result.push_back(' ');
        }
        else
        {
            result.push_back(value[i]);
        }
    }
    return result;
}

std::map<std::string, std::string> parseForm(const std::string &body)
{
    std::map<std::string, std::string> form;
    std::stringstream stream(body);
    std::string pair;
    while (std::getline(stream, pair, '&'))
    {
        const auto equals = pair.find('=');
        if (equals == std::string::npos)
        {
            continue;
        }
        form[urlDecode(pair.substr(0, equals))] = urlDecode(pair.substr(equals + 1));
    }
    return form;
}

std::map<std::string, std::string> parseCookies(const std::string &header)
{
    std::map<std::string, std::string> cookies;
    std::istringstream stream(header);
    std::string line;
    while (std::getline(stream, line))
    {
        if (!line.empty() && line.back() == '\r')
        {
            line.pop_back();
        }
        if (line.rfind("Cookie:", 0) != 0)
        {
            continue;
        }
        std::string cookieLine = line.substr(7);
        std::stringstream cookieStream(cookieLine);
        std::string pair;
        while (std::getline(cookieStream, pair, ';'))
        {
            while (!pair.empty() && std::isspace(static_cast<unsigned char>(pair.front())))
            {
                pair.erase(pair.begin());
            }
            const auto equals = pair.find('=');
            if (equals != std::string::npos)
            {
                cookies[pair.substr(0, equals)] = pair.substr(equals + 1);
            }
        }
    }
    return cookies;
}

double formDouble(const std::map<std::string, std::string> &form, const std::string &key)
{
    auto it = form.find(key);
    if (it == form.end() || it->second.empty())
    {
        return 0.0;
    }
    try
    {
        return std::stod(it->second);
    }
    catch (const std::exception &)
    {
        return 0.0;
    }
}

int formInt(const std::map<std::string, std::string> &form, const std::string &key)
{
    auto it = form.find(key);
    if (it == form.end() || it->second.empty())
    {
        return 0;
    }
    try
    {
        return std::stoi(it->second);
    }
    catch (const std::exception &)
    {
        return 0;
    }
}

std::string formText(const std::map<std::string, std::string> &form, const std::string &key)
{
    auto it = form.find(key);
    return it == form.end() ? "" : it->second;
}

std::string readFile(const std::string &path)
{
    std::ifstream file(path, std::ios::binary);
    if (!file)
    {
        return "";
    }
    std::ostringstream buffer;
    buffer << file.rdbuf();
    return buffer.str();
}

std::string makeSessionToken()
{
    static unsigned long long counter = 1;
    std::ostringstream out;
    out << std::hex << std::time(nullptr) << counter++ << std::rand();
    return out.str();
}

DataStore::UserAccount *findUserByName(const std::string &username)
{
    for (auto &user : gData.users)
    {
        if (user.username == username)
        {
            return &user;
        }
    }
    return nullptr;
}

DataStore::UserAccount *findUserById(int id)
{
    for (auto &user : gData.users)
    {
        if (user.id == id)
        {
            return &user;
        }
    }
    return nullptr;
}

DataStore::UserAccount *currentUser(const std::string &header)
{
    const auto cookies = parseCookies(header);
    const auto cookie = cookies.find("mass_session");
    if (cookie == cookies.end())
    {
        return nullptr;
    }
    const auto session = gData.sessions.find(cookie->second);
    if (session == gData.sessions.end())
    {
        return nullptr;
    }
#ifdef MASS_NAVIGATION_WITH_MYSQL
    if (gAuthDb.enabled())
    {
        static DataStore::UserAccount dbUser;
        if (gAuthDb.findUser(session->second, dbUser))
        {
            return &dbUser;
        }
    }
#endif
    return findUserByName(session->second);
}

bool hasRole(const DataStore::UserAccount *user, std::initializer_list<const char *> roles)
{
    if (!user)
    {
        return false;
    }
    for (const char *role : roles)
    {
        if (user->roleType == role)
        {
            return true;
        }
    }
    return false;
}

std::string buildSceneJson();
std::string sceneJson();
void syncRecommendationsFromRisks();

void recalculateRisks()
{
    CollisionService service;
    gData.risks.clear();
    gData.nextRiskId = 1;
    for (const auto &target : gData.targets)
    {
        auto risk = service.evaluate(gData.ownShip, target);
        risk.id = gData.nextRiskId++;
        risk.calculatedAt = nowText();
        gData.risks.push_back(risk);
    }
    syncRecommendationsFromRisks();
}

double roundN(double value, double scale)
{
    return std::round(value * scale) / scale;
}

double headingOffset(double heading, double offset)
{
    double value = std::fmod(heading + offset, 360.0);
    if (value < 0.0)
    {
        value += 360.0;
    }
    return roundN(value, 10.0);
}

const CollisionRisk *findRiskById(int riskId)
{
    for (const auto &risk : gData.risks)
    {
        if (risk.id == riskId) return &risk;
    }
    return nullptr;
}

const TargetShip *findTargetById(int targetId)
{
    for (const auto &target : gData.targets)
    {
        if (target.id == targetId) return &target;
    }
    return nullptr;
}

const DataStore::OowRecommendation *findRecommendationById(int recommendationId)
{
    for (const auto &item : gData.recommendations)
    {
        if (item.id == recommendationId) return &item;
    }
    return nullptr;
}

std::string recommendationActionType(const CollisionRisk &risk)
{
    if (risk.suggestedAction.find("右转") != std::string::npos) return "ALTER_COURSE_STARBOARD";
    if (risk.suggestedAction.find("减速") != std::string::npos) return "REDUCE_SPEED";
    if (risk.suggestedAction.find("接管") != std::string::npos) return "CAPTAIN_TAKEOVER_PREVIEW";
    if (risk.suggestedAction.find("瞭望") != std::string::npos) return "ENHANCED_LOOKOUT";
    return "MAINTAIN_COURSE";
}

int recommendationPriorityWeight(const std::string &priority)
{
    if (priority == "紧迫危险") return 3;
    if (priority == "高风险") return 2;
    if (priority == "中风险") return 1;
    return 0;
}

void recommendationDeltas(const CollisionRisk &risk, double &headingDelta, double &speedDelta)
{
    headingDelta = 0.0;
    speedDelta = 0.0;
    if (risk.suggestedAction.find("右转") != std::string::npos)
    {
        headingDelta = risk.riskLevel == "紧迫危险" ? 22.0 : 15.0;
    }
    else if (risk.suggestedAction.find("减速") != std::string::npos)
    {
        speedDelta = risk.riskLevel == "紧迫危险" ? -4.0 : -2.5;
    }
    else if (risk.suggestedAction.find("接管") != std::string::npos)
    {
        headingDelta = 12.0;
        speedDelta = -2.0;
    }
}

const DataStore::OowRecommendation *defaultRecommendation()
{
    if (gData.recommendations.empty())
    {
        return nullptr;
    }
    const DataStore::OowRecommendation *selected = &gData.recommendations.front();
    for (const auto &item : gData.recommendations)
    {
        if (recommendationPriorityWeight(item.priority) > recommendationPriorityWeight(selected->priority))
        {
            selected = &item;
        }
    }
    return selected;
}

void syncRecommendationsFromRisks()
{
    gData.recommendations.clear();
    gData.nextRecommendationId = 1;
    const std::string baseScene = buildSceneJson();
    for (const auto &risk : gData.risks)
    {
        if (risk.riskLevel != "紧迫危险" && risk.riskLevel != "高风险" && risk.riskLevel != "中风险")
        {
            continue;
        }
        double headingDelta = 0.0;
        double speedDelta = 0.0;
        recommendationDeltas(risk, headingDelta, speedDelta);

        DataStore::OowRecommendation item;
        item.id = gData.nextRecommendationId++;
        item.riskId = risk.id;
        item.targetShipId = risk.targetShipId;
        item.targetShipName = risk.targetShipName;
        item.title = risk.targetShipName + " - " + risk.suggestedAction;
        item.actionType = recommendationActionType(risk);
        item.priority = risk.riskLevel;
        item.status = "SUBMITTED";
        item.reason = risk.encounterType + "，DCPA " + std::to_string(risk.dcpa) + " nm，TCPA " + std::to_string(risk.tcpa) + " min";
        item.headingDelta = headingDelta;
        item.speedDelta = speedDelta;
        item.horizonMinutes = risk.riskLevel == "中风险" ? 15 : 20;
        item.stepSeconds = 60;
        item.createdBy = "oow";
        item.createdAt = nowText();
        item.baseSceneJson = baseScene;
        gData.recommendations.push_back(item);
    }
}

void projectPosition(double longitude, double latitude, double heading, double speed, double minutes, double &outLon, double &outLat)
{
    const double radians = heading * kScenarioPi / 180.0;
    const double distanceNm = speed * minutes / 60.0;
    const double eastNm = std::sin(radians) * distanceNm;
    const double northNm = std::cos(radians) * distanceNm;
    const double cosLat = (std::max)(0.2, std::cos(latitude * kScenarioPi / 180.0));
    outLat = roundN(latitude + northNm / 60.0, 1000000.0);
    outLon = roundN(longitude + eastNm / (60.0 * cosLat), 1000000.0);
}

std::string riskJsonFor(const CollisionRisk &risk)
{
    std::ostringstream out;
    out << "{\"id\":" << risk.id
        << ",\"targetShipId\":" << risk.targetShipId
        << ",\"targetShipName\":\"" << escapeJson(risk.targetShipName)
        << "\",\"dcpa\":" << risk.dcpa
        << ",\"tcpa\":" << risk.tcpa
        << ",\"riskLevel\":\"" << escapeJson(risk.riskLevel)
        << "\",\"encounterType\":\"" << escapeJson(risk.encounterType)
        << "\",\"suggestedAction\":\"" << escapeJson(risk.suggestedAction)
        << "\",\"calculatedAt\":\"" << escapeJson(nowText()) << "\"}";
    return out.str();
}

std::string ownShipJsonFor(const OwnShipStatus &ship)
{
    std::ostringstream out;
    out << "{\"id\":" << ship.id
        << ",\"longitude\":" << ship.longitude
        << ",\"latitude\":" << ship.latitude
        << ",\"heading\":" << ship.heading
        << ",\"speed\":" << ship.speed
        << ",\"rudderAngle\":" << ship.rudderAngle
        << ",\"draft\":" << ship.draft
        << ",\"updatedAt\":\"" << escapeJson(ship.updatedAt) << "\"}";
    return out.str();
}

std::string targetJsonFor(const TargetShip &ship)
{
    std::ostringstream out;
    out << "{\"id\":" << ship.id
        << ",\"mmsi\":\"" << escapeJson(ship.mmsi)
        << "\",\"name\":\"" << escapeJson(ship.name)
        << "\",\"shipType\":\"" << escapeJson(ship.shipType)
        << "\",\"length\":" << ship.length
        << ",\"width\":" << ship.width
        << ",\"sourceType\":\"" << escapeJson(ship.sourceType)
        << "\",\"longitude\":" << ship.longitude
        << ",\"latitude\":" << ship.latitude
        << ",\"heading\":" << ship.heading
        << ",\"speed\":" << ship.speed << "}";
    return out.str();
}

std::string recommendationsJson()
{
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.recommendations.size(); ++i)
    {
        const auto &item = gData.recommendations[i];
        const auto *risk = findRiskById(item.riskId);
        if (i) out << ",";
        out << "{\"id\":" << item.id
            << ",\"riskId\":" << item.riskId
            << ",\"targetShipId\":" << item.targetShipId
            << ",\"targetShipName\":\"" << escapeJson(item.targetShipName)
            << "\",\"title\":\"" << escapeJson(item.title)
            << "\",\"actionType\":\"" << escapeJson(item.actionType)
            << "\",\"priority\":\"" << escapeJson(item.priority)
            << "\",\"status\":\"" << escapeJson(item.status)
            << "\",\"reason\":\"" << escapeJson(item.reason)
            << "\",\"headingDelta\":" << item.headingDelta
            << ",\"speedDelta\":" << item.speedDelta
            << ",\"horizonMinutes\":" << item.horizonMinutes
            << ",\"stepSeconds\":" << item.stepSeconds
            << ",\"createdBy\":\"" << escapeJson(item.createdBy)
            << "\",\"createdAt\":\"" << escapeJson(item.createdAt)
            << "\",\"risk\":" << (risk ? riskJsonFor(*risk) : "null") << "}";
    }
    out << "]";
    return out.str();
}

std::string predictionJson(int recommendationId)
{
    DataStore::OowRecommendation fallbackRecommendation;
    const DataStore::OowRecommendation *recommendation = recommendationId > 0 ? findRecommendationById(recommendationId) : nullptr;
    if (!recommendation)
    {
        recommendation = defaultRecommendation();
    }
    if (!recommendation)
    {
        fallbackRecommendation.id = 0;
        fallbackRecommendation.riskId = gData.risks.empty() ? 0 : gData.risks.front().id;
        fallbackRecommendation.targetShipId = gData.targets.empty() ? 0 : gData.targets.front().id;
        fallbackRecommendation.targetShipName = gData.targets.empty() ? "当前态势" : gData.targets.front().name;
        fallbackRecommendation.title = "公共推演";
        fallbackRecommendation.actionType = "MAINTAIN_COURSE";
        fallbackRecommendation.priority = gData.risks.empty() ? "常规观察" : gData.risks.front().riskLevel;
        fallbackRecommendation.status = "AUTO";
        fallbackRecommendation.reason = "所有角色进入三维态势后均可直接播放公共推演";
        fallbackRecommendation.headingDelta = 0.0;
        fallbackRecommendation.speedDelta = 0.0;
        fallbackRecommendation.horizonMinutes = 15;
        fallbackRecommendation.stepSeconds = 60;
        fallbackRecommendation.createdBy = "system";
        fallbackRecommendation.createdAt = nowText();
        fallbackRecommendation.baseSceneJson = buildSceneJson();
        recommendation = &fallbackRecommendation;
    }

    CollisionService service;
    const int stepMinutes = (std::max)(1, recommendation->stepSeconds / 60);
    double beforeDcpa = 0.0;
    bool hasBeforeDcpa = false;
    if (const auto *risk = findRiskById(recommendation->riskId))
    {
        beforeDcpa = risk->dcpa;
        hasBeforeDcpa = true;
    }
    if (!hasBeforeDcpa)
    {
        for (const auto &risk : gData.risks)
        {
            if (!hasBeforeDcpa || risk.dcpa < beforeDcpa)
            {
                beforeDcpa = risk.dcpa;
                hasBeforeDcpa = true;
            }
        }
    }
    double minDcpa = 0.0;
    double minTcpa = 0.0;
    bool hasMin = false;

    std::ostringstream frames;
    std::ostringstream ownTrajectory;
    std::map<int, std::ostringstream> targetTrajectories;
    bool firstFrame = true;
    bool firstOwnPoint = true;

    for (int minute = 0; minute <= recommendation->horizonMinutes; minute += stepMinutes)
    {
        OwnShipStatus own = gData.ownShip;
        own.heading = headingOffset(own.heading, recommendation->headingDelta);
        own.speed = (std::max)(0.0, own.speed + recommendation->speedDelta);
        projectPosition(gData.ownShip.longitude, gData.ownShip.latitude, own.heading, own.speed, minute, own.longitude, own.latitude);
        own.updatedAt = "+" + std::to_string(minute) + " min";

        std::vector<TargetShip> targets;
        for (const auto &target : gData.targets)
        {
            TargetShip predicted = target;
            projectPosition(target.longitude, target.latitude, target.heading, target.speed, minute, predicted.longitude, predicted.latitude);
            targets.push_back(predicted);

            if (targetTrajectories.find(target.id) == targetTrajectories.end())
            {
                targetTrajectories[target.id] << "{\"targetShipId\":" << target.id << ",\"targetShipName\":\"" << escapeJson(target.name) << "\",\"points\":[";
            }
            else
            {
                targetTrajectories[target.id] << ",";
            }
            targetTrajectories[target.id] << "{\"t\":" << minute << ",\"longitude\":" << predicted.longitude << ",\"latitude\":" << predicted.latitude << "}";
        }

        std::vector<CollisionRisk> risks;
        for (const auto &target : targets)
        {
            auto risk = service.evaluate(own, target);
            risk.id = target.id;
            risk.calculatedAt = nowText();
            risks.push_back(risk);
            if (risk.tcpa > 0.0 && (!hasMin || risk.dcpa < minDcpa))
            {
                minDcpa = risk.dcpa;
                minTcpa = risk.tcpa;
                hasMin = true;
            }
        }

        if (!firstFrame) frames << ",";
        firstFrame = false;
        frames << "{\"t\":" << minute
               << ",\"ownShip\":" << ownShipJsonFor(own)
               << ",\"targets\":[";
        for (size_t i = 0; i < targets.size(); ++i)
        {
            if (i) frames << ",";
            frames << targetJsonFor(targets[i]);
        }
        frames << "],\"risks\":[";
        for (size_t i = 0; i < risks.size(); ++i)
        {
            if (i) frames << ",";
            frames << riskJsonFor(risks[i]);
        }
        frames << "]}";

        if (!firstOwnPoint) ownTrajectory << ",";
        firstOwnPoint = false;
        ownTrajectory << "{\"t\":" << minute << ",\"longitude\":" << own.longitude << ",\"latitude\":" << own.latitude << "}";
    }

    std::ostringstream targetTrajectoryJson;
    bool firstTargetTrajectory = true;
    for (auto &item : targetTrajectories)
    {
        if (!firstTargetTrajectory) targetTrajectoryJson << ",";
        firstTargetTrajectory = false;
        item.second << "]}";
        targetTrajectoryJson << item.second.str();
    }

    const double afterDcpa = hasMin ? minDcpa : 0.0;
    const std::string trend = afterDcpa > beforeDcpa + 0.05 ? "风险降低" : afterDcpa + 0.05 < beforeDcpa ? "风险升高" : "基本持平";
    std::ostringstream out;
    out << "{\"mode\":\"prediction\""
        << ",\"recommendation\":{\"id\":" << recommendation->id
        << ",\"riskId\":" << recommendation->riskId
        << ",\"targetShipId\":" << recommendation->targetShipId
        << ",\"title\":\"" << escapeJson(recommendation->title)
        << "\",\"actionType\":\"" << escapeJson(recommendation->actionType)
        << "\",\"priority\":\"" << escapeJson(recommendation->priority)
        << "\",\"headingDelta\":" << recommendation->headingDelta
        << ",\"speedDelta\":" << recommendation->speedDelta
        << ",\"horizonMinutes\":" << recommendation->horizonMinutes << "}"
        << ",\"baseScene\":" << (recommendation->baseSceneJson.empty() ? sceneJson() : recommendation->baseSceneJson)
        << ",\"frames\":[" << frames.str() << "]"
        << ",\"trajectories\":{\"ownShip\":[" << ownTrajectory.str() << "],\"targets\":[" << targetTrajectoryJson.str() << "]}"
        << ",\"riskZones\":[";
    if (recommendation->targetShipId > 0)
    {
        out << "{\"targetShipId\":" << recommendation->targetShipId
            << ",\"radiusMeters\":" << (recommendation->priority == "紧迫危险" ? 360 : 240)
            << ",\"level\":\"" << escapeJson(recommendation->priority) << "\"}";
    }
    out << "]"
        << ",\"summary\":{\"minDcpaBefore\":" << beforeDcpa
        << ",\"minDcpaAfter\":" << afterDcpa
        << ",\"minTcpaAfter\":" << (hasMin ? minTcpa : 0.0)
        << ",\"riskTrend\":\"" << escapeJson(trend) << "\"}}";
    return out.str();
}

TargetShip makeScenarioTarget(int id, const std::string &mmsi, const std::string &name, const std::string &type,
                              const std::string &source, double lonOffset, double latOffset,
                              double heading, double speed, double length = 120.0, double width = 22.0)
{
    TargetShip target;
    target.id = id;
    target.mmsi = mmsi;
    target.name = name;
    target.shipType = type;
    target.length = length;
    target.width = width;
    target.sourceType = source;
    target.longitude = roundN(gData.ownShip.longitude + lonOffset, 1000000.0);
    target.latitude = roundN(gData.ownShip.latitude + latOffset, 1000000.0);
    target.heading = heading;
    target.speed = speed;
    return target;
}

void rebuildTracks()
{
    gData.tracks.clear();
    for (const auto &target : gData.targets)
    {
        for (int j = 2; j >= 0; --j)
        {
            TargetShipTrack track;
            track.id = static_cast<int>(gData.tracks.size()) + 1;
            track.targetShipId = target.id;
            track.longitude = roundN(target.longitude - std::sin(target.heading * kScenarioPi / 180.0) * 0.006 * j, 1000000.0);
            track.latitude = roundN(target.latitude - std::cos(target.heading * kScenarioPi / 180.0) * 0.006 * j, 1000000.0);
            track.heading = target.heading;
            track.speed = target.speed;
            track.recordedAt = nowText();
            gData.tracks.push_back(track);
        }
    }
}

EnvironmentObject makeEnvironmentObject(int id, const std::string &name, const std::string &type,
                                        double lonOffset, double latOffset, double waterDepth,
                                        double bridgeClearance, const std::string &description)
{
    EnvironmentObject object;
    object.id = id;
    object.name = name;
    object.objectType = type;
    object.longitude = roundN(gData.ownShip.longitude + lonOffset, 1000000.0);
    object.latitude = roundN(gData.ownShip.latitude + latOffset, 1000000.0);
    object.waterDepth = waterDepth;
    object.bridgeClearance = bridgeClearance;
    object.description = description;
    return object;
}

void rebuildEnvironmentObjects(const std::string &profile)
{
    std::vector<EnvironmentObject> objects;
    int nextId = 1;
    auto addDepth = [&](const std::string &name, const std::string &type,
                        double lonOffset, double latOffset, double waterDepth,
                        const std::string &description) {
        objects.push_back(makeEnvironmentObject(nextId++, name, type, lonOffset, latOffset, waterDepth, 0.0, description));
    };
    auto addBridge = [&](const std::string &name, double lonOffset, double latOffset,
                         double bridgeClearance, const std::string &description) {
        objects.push_back(makeEnvironmentObject(nextId++, name, "桥梁", lonOffset, latOffset, 0.0, bridgeClearance, description));
    };

    if (profile == "nearshore")
    {
        addDepth("近岸浅滩北段", "浅滩", -0.150, 0.090, 4.8, "近岸浅区");
        addDepth("近岸浅滩中段", "浅滩", -0.125, 0.040, 5.6, "近岸浅区");
        addDepth("近岸浅滩南段", "浅滩", -0.110, -0.040, 6.4, "近岸浅区");
        addDepth("岸侧缓坡A", "缓坡", -0.085, 0.070, 9.0, "向航道快速过渡");
        addDepth("岸侧缓坡B", "缓坡", -0.070, 0.010, 10.8, "向航道快速过渡");
        addDepth("航道西侧边界", "航道", -0.040, 0.060, 14.8, "进入主航道");
        addDepth("航道中线北段", "航道", 0.000, 0.080, 21.5, "可满足本船吃水");
        addDepth("航道中线中段", "航道", 0.020, 0.015, 24.8, "主通航水域");
        addDepth("航道中线南段", "航道", 0.030, -0.060, 23.1, "主通航水域");
        addDepth("东侧深槽A", "深槽", 0.072, 0.055, 28.5, "东侧局部深槽");
        addDepth("东侧深槽B", "深槽", 0.095, -0.020, 31.0, "东侧局部最深区");
        addDepth("东南过渡带", "缓坡", 0.120, -0.085, 18.4, "远离深槽后变浅");
    }
    else if (profile == "bridge")
    {
        addDepth("左岸浅区北段", "浅滩", -0.135, 0.080, 8.5, "靠近桥岸变浅");
        addDepth("左岸浅区南段", "浅滩", -0.130, -0.055, 9.2, "靠近桥岸变浅");
        addDepth("左侧边坡", "缓坡", -0.085, 0.020, 13.4, "向通航孔过渡");
        addDepth("桥区航道北口", "航道", -0.030, 0.070, 20.5, "桥区进槽");
        addDepth("桥区主通航孔A", "航道", 0.000, 0.020, 28.8, "主通航孔较深");
        addDepth("桥区主通航孔B", "航道", 0.035, -0.030, 30.6, "主通航孔较深");
        addDepth("桥区主通航孔C", "航道", 0.070, 0.040, 27.2, "通航孔出口");
        addDepth("右侧边坡", "缓坡", 0.105, 0.010, 15.0, "离开通航孔后变浅");
        addDepth("右岸浅区北段", "浅滩", 0.145, 0.085, 10.8, "桥右岸浅区");
        addDepth("右岸浅区南段", "浅滩", 0.150, -0.060, 11.4, "桥右岸浅区");
        addBridge("跨海桥梁A", 0.040, 0.060, 52.0, "桥区净空限制");
    }
    else
    {
        addDepth("西北浅区", "浅滩", -0.140, 0.090, 7.2, "边缘浅区");
        addDepth("西侧边坡A", "缓坡", -0.105, 0.030, 10.0, "向航道渐深");
        addDepth("西侧边坡B", "缓坡", -0.090, -0.055, 12.6, "向航道渐深");
        addDepth("主航道北口", "航道", -0.040, 0.085, 18.2, "进入主航道");
        addDepth("主航道中段A", "航道", -0.010, 0.020, 22.8, "安全通航水域");
        addDepth("主航道中段B", "航道", 0.025, -0.015, 25.0, "安全通航水域");
        addDepth("主航道中段C", "航道", 0.060, 0.060, 23.4, "中部保持较深");
        addDepth("东侧深槽A", "深槽", 0.095, 0.020, 28.2, "右舷局部深槽");
        addDepth("东侧深槽B", "深槽", 0.120, -0.060, 31.5, "右舷局部最深区");
        addDepth("东北过渡区", "缓坡", 0.145, 0.095, 16.8, "深槽外侧回浅");
        addDepth("西南浅区", "浅滩", -0.125, -0.100, 6.2, "低潮风险较高");
        addDepth("南向过渡区", "缓坡", -0.020, -0.105, 14.2, "由浅转深");
        addDepth("南部深槽", "深槽", 0.070, -0.125, 29.6, "南侧深槽");
    }

    gData.environmentObjects = objects;
}

std::string environmentProfileFromName(const std::string &name)
{
    if (name.find("近岸") != std::string::npos) return "nearshore";
    if (name.find("桥区") != std::string::npos) return "bridge";
    if (name.find("密集") != std::string::npos) return "dense";
    return "";
}

void applyDemoScenario(const std::string &scenarioCode)
{
    gData.ownShip.id = 1;
    gData.ownShip.longitude = 121.88;
    gData.ownShip.latitude = 31.23;
    gData.ownShip.heading = 90.0;
    gData.ownShip.speed = 14.5;
    gData.ownShip.rudderAngle = 0.0;
    gData.ownShip.draft = 8.2;
    gData.ownShip.updatedAt = nowText();
    gData.targets.clear();

    std::string name = "对遇场景";
    if (scenarioCode == "crossing")
    {
        name = "交叉相遇场景";
        gData.targets = {
            makeScenarioTarget(1, "413200101", "右舷来船A", "货船", "AIS/Radar", 0.035, -0.028, 330.0, 15.0, 168.0, 26.0),
            makeScenarioTarget(2, "413200202", "远洋目标B", "油船", "Radar", 0.065, 0.020, 245.0, 10.8, 218.0, 34.0),
            makeScenarioTarget(3, "413200303", "近岸目标C", "拖轮", "CV/LiDAR", -0.028, -0.015, 70.0, 7.5, 42.0, 11.0),
        };
    }
    else if (scenarioCode == "overtaking")
    {
        name = "追越场景";
        gData.targets = {
            makeScenarioTarget(1, "413300101", "慢速货船A", "货船", "AIS/Radar", 0.020, 0.000, 90.0, 8.2, 146.0, 24.0),
            makeScenarioTarget(2, "413300202", "左舷目标B", "散货船", "AIS", 0.044, 0.026, 250.0, 11.4, 190.0, 32.0),
            makeScenarioTarget(3, "413300303", "后方巡逻艇C", "巡逻艇", "Radar", -0.036, -0.014, 80.0, 16.0, 32.0, 8.0),
        };
    }
    else if (scenarioCode == "nearshore")
    {
        name = "近岸航行场景";
        gData.targets = {
            makeScenarioTarget(1, "413400101", "近岸拖轮A", "拖轮", "CV/LiDAR", 0.025, -0.012, 315.0, 6.8, 36.0, 10.0),
            makeScenarioTarget(2, "413400202", "施工船B", "工程船", "Radar", 0.041, 0.018, 180.0, 4.5, 88.0, 20.0),
            makeScenarioTarget(3, "413400303", "航道货船C", "货船", "AIS/Radar", 0.075, 0.000, 270.0, 12.0, 156.0, 25.0),
        };
    }
    else if (scenarioCode == "bridge")
    {
        name = "桥区通航场景";
        gData.targets = {
            makeScenarioTarget(1, "413500101", "桥区目标A", "集装箱船", "AIS/Radar", 0.038, 0.000, 270.0, 12.6, 210.0, 33.0),
            makeScenarioTarget(2, "413500202", "引航艇B", "巡逻艇", "CV/LiDAR", 0.018, -0.020, 15.0, 9.2, 28.0, 7.0),
            makeScenarioTarget(3, "413500303", "桥墩维护船C", "工程船", "Radar", 0.056, 0.025, 220.0, 3.0, 60.0, 16.0),
        };
    }
    else if (scenarioCode == "dense")
    {
        name = "多目标密集场景";
        gData.targets = {
            makeScenarioTarget(1, "413600101", "密集目标A", "货船", "AIS/Radar", 0.035, 0.000, 270.0, 13.5, 180.0, 28.0),
            makeScenarioTarget(2, "413600202", "密集目标B", "油船", "Radar", 0.030, 0.028, 210.0, 11.0, 220.0, 36.0),
            makeScenarioTarget(3, "413600303", "密集目标C", "拖轮", "CV/LiDAR", -0.015, -0.018, 70.0, 8.0, 42.0, 11.0),
            makeScenarioTarget(4, "413600404", "密集目标D", "集装箱船", "AIS", 0.060, -0.030, 300.0, 16.0, 236.0, 38.0),
            makeScenarioTarget(5, "413600505", "密集目标E", "散货船", "ARPA", -0.040, 0.022, 115.0, 12.2, 188.0, 30.0),
        };
    }
    else
    {
        gData.targets = {
            makeScenarioTarget(1, "413100101", "对遇目标A", "货船", "AIS/Radar", 0.040, 0.000, 270.0, 13.5, 180.0, 28.0),
            makeScenarioTarget(2, "413100202", "远洋目标B", "油船", "Radar", 0.020, 0.030, 210.0, 11.0, 220.0, 36.0),
            makeScenarioTarget(3, "413100303", "近岸目标C", "拖轮", "CV/LiDAR", -0.015, -0.010, 70.0, 8.0, 42.0, 11.0),
        };
    }

    rebuildTracks();
    rebuildEnvironmentObjects(scenarioCode);
    gData.decisions.clear();
    gData.nextDecisionId = 1;
    recalculateRisks();
    gData.currentScenarioId = 0;
    gData.currentScenarioName = name;
    gData.currentScenarioJson = buildSceneJson();
}

double randomDouble(std::mt19937 &rng, double minValue, double maxValue)
{
    std::uniform_real_distribution<double> dist(minValue, maxValue);
    return dist(rng);
}

int randomInt(std::mt19937 &rng, int minValue, int maxValue)
{
    std::uniform_int_distribution<int> dist(minValue, maxValue);
    return dist(rng);
}

std::string sensorStatusFor(std::mt19937 &rng, int index)
{
    const int value = randomInt(rng, 0, 99);
    if (value < 72) return "正常";
    if (value < 86) return "需清洁";
    if (value < 95) return "需校准";
    return index == 2 ? "信号弱" : "维护中";
}

void generateScenarioForLogin(const DataStore::UserAccount &user)
{
    static int scenarioCounter = 1;
    std::random_device device;
    std::mt19937 rng(device() ^ static_cast<unsigned int>(std::time(nullptr)) ^ static_cast<unsigned int>(scenarioCounter * 7919));

    const double baseLon = 121.72 + randomDouble(rng, -0.12, 0.16);
    const double baseLat = 31.12 + randomDouble(rng, -0.08, 0.10);
    const double ownHeading = randomDouble(rng, 20.0, 340.0);

    gData.ownShip.id = 1;
    gData.ownShip.longitude = std::round(baseLon * 1000000.0) / 1000000.0;
    gData.ownShip.latitude = std::round(baseLat * 1000000.0) / 1000000.0;
    gData.ownShip.heading = std::round(ownHeading * 10.0) / 10.0;
    gData.ownShip.speed = std::round(randomDouble(rng, 9.0, 17.5) * 10.0) / 10.0;
    gData.ownShip.rudderAngle = std::round(randomDouble(rng, -8.0, 8.0) * 10.0) / 10.0;
    gData.ownShip.draft = std::round(randomDouble(rng, 6.5, 11.0) * 10.0) / 10.0;
    gData.ownShip.updatedAt = nowText();

    const std::vector<std::string> names = {"东海目标", "远洋货轮", "近岸拖轮", "集装箱船", "成品油船", "巡逻艇", "散货船"};
    const std::vector<std::string> types = {"货船", "油船", "拖轮", "集装箱船", "巡逻艇", "散货船"};
    const std::vector<std::string> sources = {"AIS", "Radar", "CV/LiDAR", "ARPA", "AIS/Radar"};
    const int targetCount = randomInt(rng, 4, 7);
    gData.targets.clear();
    gData.tracks.clear();
    for (int i = 1; i <= targetCount; ++i)
    {
        const double angle = randomDouble(rng, 0.0, 360.0);
        const double distanceDeg = randomDouble(rng, 0.018, 0.085);
        TargetShip target;
        target.id = i;
        target.mmsi = "413" + std::to_string(100000 + randomInt(rng, 1000, 99999));
        target.name = names[static_cast<size_t>((i - 1) % names.size())] + std::to_string(i);
        target.shipType = types[static_cast<size_t>(randomInt(rng, 0, static_cast<int>(types.size() - 1)))];
        target.length = std::round(randomDouble(rng, 38.0, 240.0) * 10.0) / 10.0;
        target.width = std::round(randomDouble(rng, 9.0, 38.0) * 10.0) / 10.0;
        target.sourceType = sources[static_cast<size_t>(randomInt(rng, 0, static_cast<int>(sources.size() - 1)))];
        target.longitude = std::round((baseLon + std::sin(angle * 3.14159265358979323846 / 180.0) * distanceDeg) * 1000000.0) / 1000000.0;
        target.latitude = std::round((baseLat + std::cos(angle * 3.14159265358979323846 / 180.0) * distanceDeg) * 1000000.0) / 1000000.0;
        target.heading = std::round(randomDouble(rng, 0.0, 359.0) * 10.0) / 10.0;
        target.speed = std::round(randomDouble(rng, 5.0, 18.0) * 10.0) / 10.0;
        if (i == 1)
        {
            target.longitude = std::round((baseLon + 0.045) * 1000000.0) / 1000000.0;
            target.latitude = gData.ownShip.latitude;
            target.heading = std::fmod(gData.ownShip.heading + 180.0, 360.0);
            target.speed = std::round((gData.ownShip.speed - 0.5) * 10.0) / 10.0;
        }
        gData.targets.push_back(target);

        for (int j = 2; j >= 0; --j)
        {
            TargetShipTrack track;
            track.id = static_cast<int>(gData.tracks.size()) + 1;
            track.targetShipId = target.id;
            track.longitude = std::round((target.longitude - std::sin(target.heading * 3.14159265358979323846 / 180.0) * 0.006 * j) * 1000000.0) / 1000000.0;
            track.latitude = std::round((target.latitude - std::cos(target.heading * 3.14159265358979323846 / 180.0) * 0.006 * j) * 1000000.0) / 1000000.0;
            track.heading = target.heading;
            track.speed = target.speed;
            track.recordedAt = nowText();
            gData.tracks.push_back(track);
        }
    }
    rebuildEnvironmentObjects(targetCount >= 6 ? "dense" : "");

    gData.sensors = {
        {1, "AIS接收机-01", "AIS", "驾驶台设备柜", sensorStatusFor(rng, 1), nowText(), nowText()},
        {2, "X波段雷达-01", "Radar", "桅杆顶部", sensorStatusFor(rng, 2), nowText(), nowText()},
        {3, "前向摄像头-01", "Camera", "艏部", sensorStatusFor(rng, 3), nowText(), nowText()},
        {4, "舷侧LiDAR-01", "LiDAR", "右舷中部", sensorStatusFor(rng, 4), nowText(), nowText()},
        {5, "电子海图ECDIS", "ECDIS", "驾驶台", sensorStatusFor(rng, 5), nowText(), nowText()},
    };
    gData.nextSensorId = 6;
    gData.decisions.clear();
    gData.nextDecisionId = 1;
    recalculateRisks();

    gData.currentScenarioId = 0;
    gData.currentScenarioName = "登录态势-" + user.displayName + "-" + std::to_string(scenarioCounter++);
    gData.currentScenarioJson = buildSceneJson();
#ifdef MASS_NAVIGATION_WITH_MYSQL
    if (gAuthDb.enabled())
    {
        const int id = gAuthDb.saveScenario(user.username, user.roleType, gData.currentScenarioName, gData.currentScenarioJson);
        if (id > 0)
        {
            gData.currentScenarioId = id;
            gData.currentScenarioJson = buildSceneJson();
        }
    }
#endif
}

std::string ownShipJson()
{
    const auto &s = gData.ownShip;
    std::ostringstream out;
    out << "{\"id\":" << s.id
        << ",\"longitude\":" << s.longitude
        << ",\"latitude\":" << s.latitude
        << ",\"heading\":" << s.heading
        << ",\"speed\":" << s.speed
        << ",\"rudderAngle\":" << s.rudderAngle
        << ",\"draft\":" << s.draft
        << ",\"updatedAt\":\"" << escapeJson(s.updatedAt) << "\"}";
    return out.str();
}

std::string targetsJson()
{
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.targets.size(); ++i)
    {
        const auto &s = gData.targets[i];
        if (i) out << ",";
        out << "{\"id\":" << s.id
            << ",\"mmsi\":\"" << escapeJson(s.mmsi)
            << "\",\"name\":\"" << escapeJson(s.name)
            << "\",\"shipType\":\"" << escapeJson(s.shipType)
            << "\",\"length\":" << s.length
            << ",\"width\":" << s.width
            << ",\"sourceType\":\"" << escapeJson(s.sourceType)
            << "\",\"longitude\":" << s.longitude
            << ",\"latitude\":" << s.latitude
            << ",\"heading\":" << s.heading
            << ",\"speed\":" << s.speed << "}";
    }
    out << "]";
    return out.str();
}

std::string risksJson()
{
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.risks.size(); ++i)
    {
        const auto &r = gData.risks[i];
        if (i) out << ",";
        out << "{\"id\":" << r.id
            << ",\"targetShipId\":" << r.targetShipId
            << ",\"targetShipName\":\"" << escapeJson(r.targetShipName)
            << "\",\"dcpa\":" << r.dcpa
            << ",\"tcpa\":" << r.tcpa
            << ",\"riskLevel\":\"" << escapeJson(r.riskLevel)
            << "\",\"encounterType\":\"" << escapeJson(r.encounterType)
            << "\",\"suggestedAction\":\"" << escapeJson(r.suggestedAction)
            << "\",\"calculatedAt\":\"" << escapeJson(r.calculatedAt) << "\"}";
    }
    out << "]";
    return out.str();
}

std::string environmentObjectsJson()
{
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.environmentObjects.size(); ++i)
    {
        const auto &object = gData.environmentObjects[i];
        if (i) out << ",";
        out << "{\"id\":" << object.id
            << ",\"name\":\"" << escapeJson(object.name)
            << "\",\"objectType\":\"" << escapeJson(object.objectType)
            << "\",\"longitude\":" << object.longitude
            << ",\"latitude\":" << object.latitude
            << ",\"waterDepth\":" << object.waterDepth
            << ",\"bridgeClearance\":" << object.bridgeClearance
            << ",\"description\":\"" << escapeJson(object.description) << "\"}";
    }
    out << "]";
    return out.str();
}

std::string riskSummaryJson()
{
    int critical = 0;
    int high = 0;
    int mid = 0;
    double minDcpa = 0.0;
    double minTcpa = 0.0;
    bool hasPositiveTcpa = false;
    std::map<std::string, int> actionCounts;
    for (size_t i = 0; i < gData.risks.size(); ++i)
    {
        const auto &risk = gData.risks[i];
        if (risk.riskLevel == "紧迫危险") ++critical;
        else if (risk.riskLevel == "高风险") ++high;
        else if (risk.riskLevel == "中风险") ++mid;
        if (i == 0 || risk.dcpa < minDcpa) minDcpa = risk.dcpa;
        if (risk.tcpa > 0.0 && (!hasPositiveTcpa || risk.tcpa < minTcpa))
        {
            minTcpa = risk.tcpa;
            hasPositiveTcpa = true;
        }
        ++actionCounts[risk.suggestedAction];
    }

    std::ostringstream out;
    out << "{\"targetCount\":" << gData.targets.size()
        << ",\"riskCount\":" << gData.risks.size()
        << ",\"criticalCount\":" << critical
        << ",\"highCount\":" << high
        << ",\"midCount\":" << mid
        << ",\"minDcpa\":" << roundN(minDcpa, 100.0)
        << ",\"minTcpa\":" << (hasPositiveTcpa ? roundN(minTcpa, 100.0) : 0.0)
        << ",\"scenarioName\":\"" << escapeJson(gData.currentScenarioName.empty() ? "当前态势" : gData.currentScenarioName)
        << "\",\"actions\":[";
    bool first = true;
    for (const auto &item : actionCounts)
    {
        if (!first) out << ",";
        first = false;
        out << "{\"action\":\"" << escapeJson(item.first) << "\",\"count\":" << item.second << "}";
    }
    out << "]}";
    return out.str();
}

std::string latestDecisionForRisk(int riskId)
{
    for (auto it = gData.decisions.rbegin(); it != gData.decisions.rend(); ++it)
    {
        if (it->riskId == riskId)
        {
            if (it->actionType == "OOW_CONFIRM") return "OOW已确认";
            if (it->actionType == "OOW_REJECT") return "OOW已驳回";
            if (it->actionType == "CAPTAIN_TAKEOVER") return "船长已接管";
            if (it->actionType == "CAPTAIN_REVIEW") return "船长已评估";
        }
    }
    return "待确认";
}

std::string decisionsJson()
{
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.decisions.size(); ++i)
    {
        const auto &action = gData.decisions[i];
        if (i) out << ",";
        out << "{\"id\":" << action.id
            << ",\"riskId\":" << action.riskId
            << ",\"roleType\":\"" << escapeJson(action.roleType)
            << "\",\"actionType\":\"" << escapeJson(action.actionType)
            << "\",\"status\":\"" << escapeJson(latestDecisionForRisk(action.riskId))
            << "\",\"comment\":\"" << escapeJson(action.comment)
            << "\",\"createdAt\":\"" << escapeJson(action.createdAt) << "\"}";
    }
    out << "]";
    return out.str();
}

std::string fusionJson()
{
    const std::vector<std::string> sources = {"AIS", "Radar", "CV", "LiDAR"};
    const std::vector<double> weights = {0.40, 0.35, 0.15, 0.10};
    const std::vector<double> offsets = {0.0000, -0.0005, 0.0003, -0.0002};
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.targets.size(); ++i)
    {
        const auto &target = gData.targets[i];
        if (i) out << ",";
        double lon = 0.0;
        double lat = 0.0;
        double heading = 0.0;
        double speed = 0.0;
        out << "{\"targetId\":" << target.id
            << ",\"targetName\":\"" << escapeJson(target.name)
            << "\",\"observations\":[";
        for (size_t j = 0; j < sources.size(); ++j)
        {
            const double lonValue = roundN(target.longitude + offsets[j], 1000000.0);
            const double latValue = roundN(target.latitude - offsets[(j + 1) % offsets.size()], 1000000.0);
            const double headingValue = headingOffset(target.heading, (static_cast<double>(j) - 1.5) * 2.0);
            const double speedValue = roundN(target.speed + (static_cast<double>(j) - 1.5) * 0.2, 10.0);
            lon += lonValue * weights[j];
            lat += latValue * weights[j];
            heading += headingValue * weights[j];
            speed += speedValue * weights[j];
            if (j) out << ",";
            out << "{\"source\":\"" << sources[j]
                << "\",\"longitude\":" << lonValue
                << ",\"latitude\":" << latValue
                << ",\"heading\":" << headingValue
                << ",\"speed\":" << speedValue
                << ",\"weight\":" << weights[j] << "}";
        }
        out << "],\"fused\":{\"longitude\":" << roundN(lon, 1000000.0)
            << ",\"latitude\":" << roundN(lat, 1000000.0)
            << ",\"heading\":" << roundN(heading, 10.0)
            << ",\"speed\":" << roundN(speed, 10.0)
            << ",\"sourceType\":\"多源融合\"}}";
    }
    out << "]";
    return out.str();
}

std::string sensorCheckJson()
{
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.sensors.size(); ++i)
    {
        const auto &sensor = gData.sensors[i];
        std::string level = "正常";
        std::string suggestion = "保持运行并按计划巡检";
        if (sensor.status.find("清洁") != std::string::npos)
        {
            level = "需维护";
            suggestion = "建议清洁镜头或外壳并复核识别效果";
        }
        else if (sensor.status.find("校准") != std::string::npos)
        {
            level = "需校准";
            suggestion = "建议执行方位或位置偏差校准";
        }
        else if (sensor.status.find("弱") != std::string::npos || sensor.status.find("维护") != std::string::npos)
        {
            level = "异常";
            suggestion = "建议切换备份来源并安排现场检查";
        }
        else if (sensor.sensorType == "ECDIS")
        {
            suggestion = "确认电子海图版本并保持更新";
        }
        if (i) out << ",";
        out << "{\"sensorId\":" << sensor.id
            << ",\"name\":\"" << escapeJson(sensor.name)
            << "\",\"sensorType\":\"" << escapeJson(sensor.sensorType)
            << "\",\"status\":\"" << escapeJson(sensor.status)
            << "\",\"level\":\"" << escapeJson(level)
            << "\",\"suggestion\":\"" << escapeJson(suggestion)
            << "\",\"checkedAt\":\"" << escapeJson(nowText()) << "\"}";
    }
    out << "]";
    return out.str();
}

std::string sensorsJson()
{
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < gData.sensors.size(); ++i)
    {
        const auto &s = gData.sensors[i];
        if (i) out << ",";
        out << "{\"id\":" << s.id
            << ",\"name\":\"" << escapeJson(s.name)
            << "\",\"sensorType\":\"" << escapeJson(s.sensorType)
            << "\",\"installPosition\":\"" << escapeJson(s.installPosition)
            << "\",\"status\":\"" << escapeJson(s.status)
            << "\",\"lastCalibrationAt\":\"" << escapeJson(s.lastCalibrationAt)
            << "\",\"lastMaintenanceAt\":\"" << escapeJson(s.lastMaintenanceAt) << "\"}";
    }
    out << "]";
    return out.str();
}

std::string sceneJson()
{
    if (!gData.currentScenarioJson.empty())
    {
        return gData.currentScenarioJson;
    }
    return buildSceneJson();
}

std::string buildSceneJson()
{
    std::ostringstream out;
    out << "{\"scenario\":{\"id\":" << gData.currentScenarioId
        << ",\"name\":\"" << escapeJson(gData.currentScenarioName)
        << "\",\"generatedAt\":\"" << escapeJson(gData.ownShip.updatedAt) << "\"}"
        << ",\"ownShip\":" << ownShipJson()
        << ",\"targets\":" << targetsJson()
        << ",\"environmentObjects\":" << environmentObjectsJson()
        << ",\"sensors\":" << sensorsJson()
        << ",\"risks\":" << risksJson()
        << ",\"tracks\":[";
    for (size_t i = 0; i < gData.tracks.size(); ++i)
    {
        const auto &t = gData.tracks[i];
        if (i) out << ",";
        out << "{\"id\":" << t.id
            << ",\"targetShipId\":" << t.targetShipId
            << ",\"longitude\":" << t.longitude
            << ",\"latitude\":" << t.latitude
            << ",\"heading\":" << t.heading
            << ",\"speed\":" << t.speed
            << ",\"recordedAt\":\"" << escapeJson(t.recordedAt) << "\"}";
    }
    out << "]}";
    return out.str();
}

std::string contentType(const std::string &path)
{
    if (path.size() >= 4 && path.substr(path.size() - 4) == ".css") return "text/css; charset=utf-8";
    if (path.size() >= 3 && path.substr(path.size() - 3) == ".js") return "application/javascript; charset=utf-8";
    if (path.size() >= 5 && path.substr(path.size() - 5) == ".json") return "application/json; charset=utf-8";
    if (path.size() >= 4 && path.substr(path.size() - 4) == ".png") return "image/png";
    if (path.size() >= 4 && path.substr(path.size() - 4) == ".jpg") return "image/jpeg";
    if (path.size() >= 5 && path.substr(path.size() - 5) == ".jpeg") return "image/jpeg";
    if (path.size() >= 5 && path.substr(path.size() - 5) == ".webp") return "image/webp";
    if (path.size() >= 4 && path.substr(path.size() - 4) == ".svg") return "image/svg+xml";
    return "text/html; charset=utf-8";
}

std::string httpResponse(int status, const std::string &statusText, const std::string &body, const std::string &type)
{
    std::ostringstream out;
    out << "HTTP/1.1 " << status << " " << statusText << "\r\n"
        << "Content-Type: " << type << "\r\n"
        << "Content-Length: " << body.size() << "\r\n"
        << "Connection: close\r\n\r\n"
        << body;
    return out.str();
}

std::string redirect(const std::string &location, const std::string &extraHeader = "")
{
    std::ostringstream out;
    out << "HTTP/1.1 302 Found\r\nLocation: " << location
        << "\r\n";
    if (!extraHeader.empty())
    {
        out << extraHeader << "\r\n";
    }
    out << "Content-Length: 0\r\nConnection: close\r\n\r\n";
    return out.str();
}

std::string pagePath(const std::string &route)
{
    if (route == "/") return "views/home.csp";
    if (route == "/login") return "views/login.csp";
    if (route == "/register") return "views/register.csp";
    if (route == "/forbidden") return "views/forbidden.csp";
    if (route == "/oow") return "views/oow.csp";
    if (route == "/captain") return "views/captain.csp";
    if (route == "/technician") return "views/technician.csp";
    if (route == "/ships/own") return "views/own_ship.csp";
    if (route == "/ships/targets") return "views/target_ships.csp";
    if (route == "/environment") return "views/environment.csp";
    if (route == "/risks") return "views/risks.csp";
    if (route == "/visualization") return "views/visualization.csp";
    if (route == "/scenarios") return "views/scenarios.csp";
    return "";
}

bool routeAllowed(const std::string &method, const std::string &path, const DataStore::UserAccount *user)
{
    if (path == "/login" || path == "/register" || path.rfind("/css/", 0) == 0 ||
        path.rfind("/js/", 0) == 0 || path.rfind("/images/", 0) == 0)
    {
        return true;
    }
    if (!user)
    {
        return false;
    }
    if (path == "/" || path == "/visualization" || path == "/scenarios" || path == "/api/visualization/scene" ||
        path == "/api/me" || path == "/api/dashboard/summary" || path == "/api/fusion/targets" ||
        path == "/api/decisions" || path == "/api/scenarios/demo" ||
        path == "/api/recommendations" || path == "/api/recommendations/predict")
    {
        return true;
    }
    if (path == "/api/scenarios" || path == "/api/scenarios/latest")
    {
        return true;
    }
    if (method == "GET" && hasRole(user, {"CAPTAIN"}))
    {
        return true;
    }
    if ((path == "/api/decisions/takeover" || path == "/api/decisions/review") && method == "POST")
    {
        return hasRole(user, {"CAPTAIN"});
    }
    if (method == "POST" && hasRole(user, {"CAPTAIN"}))
    {
        return false;
    }
    if (path == "/oow" || path == "/ships/own" || path == "/ships/targets" || path == "/risks" ||
        path == "/api/own-ship/latest" || path == "/api/target-ships" || path == "/api/risks")
    {
        return hasRole(user, {"OOW"});
    }
    if (path == "/api/own-ship/save" || path == "/api/target-ships/save" || path == "/api/risks/recalculate" ||
        path == "/api/scenarios/apply" ||
        path == "/api/decisions/confirm" || path == "/api/decisions/reject")
    {
        return hasRole(user, {"OOW"});
    }
    if (path == "/captain")
    {
        return hasRole(user, {"CAPTAIN"});
    }
    if (path == "/technician" || path == "/environment" || path == "/api/sensors" || path == "/api/sensors/check")
    {
        return hasRole(user, {"TECHNICIAN"});
    }
    if (path == "/api/sensors/save" || path == "/api/sensors/maintenance")
    {
        return hasRole(user, {"TECHNICIAN"});
    }
    return true;
}

std::string handleRequest(const std::string &request)
{
    const auto headerEnd = request.find("\r\n\r\n");
    const std::string header = headerEnd == std::string::npos ? request : request.substr(0, headerEnd);
    const std::string body = headerEnd == std::string::npos ? "" : request.substr(headerEnd + 4);

    std::istringstream firstLine(header);
    std::string method;
    std::string path;
    firstLine >> method >> path;
    const std::string rawPath = path;

    if (path.find('?') != std::string::npos)
    {
        path = path.substr(0, path.find('?'));
    }

    if (gData.risks.empty())
    {
        recalculateRisks();
    }

    DataStore::UserAccount *user = currentUser(header);

    if (method == "GET")
    {
        if (path == "/logout")
        {
            const auto cookies = parseCookies(header);
            const auto cookie = cookies.find("mass_session");
            if (cookie != cookies.end())
            {
                gData.sessions.erase(cookie->second);
            }
            return redirect("/login", "Set-Cookie: mass_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
        }

        if (!routeAllowed(method, path, user))
        {
            return user ? redirect("/forbidden") : redirect("/login");
        }

        if (path == "/api/me")
        {
            std::ostringstream out;
            out << "{\"username\":\"" << escapeJson(user->username)
                << "\",\"displayName\":\"" << escapeJson(user->displayName)
                << "\",\"roleType\":\"" << escapeJson(user->roleType) << "\"}";
            return httpResponse(200, "OK", out.str(), "application/json; charset=utf-8");
        }

        if (path == "/api/own-ship/latest") return httpResponse(200, "OK", ownShipJson(), "application/json; charset=utf-8");
        if (path == "/api/target-ships") return httpResponse(200, "OK", targetsJson(), "application/json; charset=utf-8");
        if (path == "/api/risks") return httpResponse(200, "OK", risksJson(), "application/json; charset=utf-8");
        if (path == "/api/recommendations") return httpResponse(200, "OK", recommendationsJson(), "application/json; charset=utf-8");
        if (path == "/api/recommendations/predict")
        {
            const auto queryPos = rawPath.find('?');
            int recommendationId = 0;
            if (queryPos != std::string::npos)
            {
                const auto params = parseForm(rawPath.substr(queryPos + 1));
                recommendationId = formInt(params, "id");
            }
            return httpResponse(200, "OK", predictionJson(recommendationId), "application/json; charset=utf-8");
        }
        if (path == "/api/dashboard/summary") return httpResponse(200, "OK", riskSummaryJson(), "application/json; charset=utf-8");
        if (path == "/api/fusion/targets") return httpResponse(200, "OK", fusionJson(), "application/json; charset=utf-8");
        if (path == "/api/decisions") return httpResponse(200, "OK", decisionsJson(), "application/json; charset=utf-8");
        if (path == "/api/sensors") return httpResponse(200, "OK", sensorsJson(), "application/json; charset=utf-8");
        if (path == "/api/sensors/check") return httpResponse(200, "OK", sensorCheckJson(), "application/json; charset=utf-8");
        if (path == "/api/scenarios/demo")
        {
            return httpResponse(200, "OK",
                "[{\"code\":\"headon\",\"name\":\"对遇场景\"},{\"code\":\"crossing\",\"name\":\"交叉相遇\"},{\"code\":\"overtaking\",\"name\":\"追越场景\"},{\"code\":\"nearshore\",\"name\":\"近岸航行\"},{\"code\":\"bridge\",\"name\":\"桥区通航\"},{\"code\":\"dense\",\"name\":\"多目标密集\"}]",
                "application/json; charset=utf-8");
        }
        if (path == "/api/visualization/scene")
        {
            const auto queryPos = rawPath.find('?');
            if (queryPos != std::string::npos)
            {
                const std::string query = rawPath.substr(queryPos + 1);
                const auto params = parseForm(query);
                const int scenarioId = formInt(params, "scenario_id");
#ifdef MASS_NAVIGATION_WITH_MYSQL
                if (scenarioId > 0 && gAuthDb.enabled())
                {
                    const std::string saved = gAuthDb.scenarioJsonById(scenarioId);
                    if (!saved.empty()) return httpResponse(200, "OK", saved, "application/json; charset=utf-8");
                }
#endif
            }
            return httpResponse(200, "OK", sceneJson(), "application/json; charset=utf-8");
        }
        if (path == "/api/scenarios/latest")
        {
#ifdef MASS_NAVIGATION_WITH_MYSQL
            if (gAuthDb.enabled())
            {
                const std::string saved = gAuthDb.latestScenarioJson();
                if (!saved.empty()) return httpResponse(200, "OK", saved, "application/json; charset=utf-8");
            }
#endif
            return httpResponse(200, "OK", sceneJson(), "application/json; charset=utf-8");
        }
        if (path == "/api/scenarios")
        {
#ifdef MASS_NAVIGATION_WITH_MYSQL
            if (gAuthDb.enabled()) return httpResponse(200, "OK", gAuthDb.scenariosJson(), "application/json; charset=utf-8");
#endif
            return httpResponse(200, "OK", "[]", "application/json; charset=utf-8");
        }

        if (path.rfind("/css/", 0) == 0 || path.rfind("/js/", 0) == 0 || path.rfind("/images/", 0) == 0)
        {
            const std::string file = "static" + path;
            const std::string content = readFile(file);
            if (!content.empty()) return httpResponse(200, "OK", content, contentType(file));
        }

        const std::string file = pagePath(path);
        if (!file.empty())
        {
            const std::string content = readFile(file);
            if (!content.empty()) return httpResponse(200, "OK", content, "text/html; charset=utf-8");
        }
        return httpResponse(404, "Not Found", "Not Found", "text/plain; charset=utf-8");
    }

    if (method == "POST")
    {
        const auto form = parseForm(body);
        if (path == "/login")
        {
            const std::string username = formText(form, "username");
            const std::string password = formText(form, "password");
            DataStore::UserAccount dbUser;
            DataStore::UserAccount *loginUser = nullptr;

#ifdef MASS_NAVIGATION_WITH_MYSQL
            if (gAuthDb.enabled() && gAuthDb.findUser(username, dbUser))
            {
                loginUser = &dbUser;
            }
#endif
            if (!loginUser)
            {
                loginUser = findUserByName(username);
            }

            if (!loginUser || loginUser->passwordHash != password)
            {
                return redirect("/login?error=1");
            }
            loginUser->lastLoginAt = nowText();
#ifdef MASS_NAVIGATION_WITH_MYSQL
            if (gAuthDb.enabled())
            {
                gAuthDb.updateLastLogin(loginUser->username);
            }
#endif
            const std::string token = makeSessionToken();
            if (!findUserByName(loginUser->username))
            {
                gData.users.push_back(*loginUser);
            }
            generateScenarioForLogin(*loginUser);
            gData.sessions[token] = loginUser->username;
            const std::string cookie = "Set-Cookie: mass_session=" + token + "; Path=/; HttpOnly; SameSite=Lax";
            if (loginUser->roleType == "OOW") return redirect("/oow", cookie);
            if (loginUser->roleType == "CAPTAIN") return redirect("/captain", cookie);
            if (loginUser->roleType == "TECHNICIAN") return redirect("/technician", cookie);
            return redirect("/", cookie);
        }

        if (path == "/register")
        {
            const std::string username = formText(form, "username");
            DataStore::UserAccount existingDbUser;
            const bool existsInMemory = findUserByName(username) != nullptr;
#ifdef MASS_NAVIGATION_WITH_MYSQL
            const bool existsInDb = gAuthDb.enabled() && gAuthDb.findUser(username, existingDbUser);
#else
            const bool existsInDb = false;
#endif
            if (username.empty() || formText(form, "password").empty() || existsInMemory || existsInDb)
            {
                return redirect("/register");
            }
            DataStore::UserAccount newUser;
            newUser.id = gData.nextUserId++;
            newUser.username = username;
            newUser.passwordHash = formText(form, "password");
            newUser.displayName = formText(form, "display_name");
            newUser.roleType = formText(form, "role_type");
            newUser.createdAt = nowText();
            newUser.lastLoginAt = nowText();
            gData.users.push_back(newUser);
#ifdef MASS_NAVIGATION_WITH_MYSQL
            if (gAuthDb.enabled())
            {
                gAuthDb.createUser(newUser);
            }
#endif

            const std::string token = makeSessionToken();
            generateScenarioForLogin(newUser);
            gData.sessions[token] = newUser.username;
            const std::string cookie = "Set-Cookie: mass_session=" + token + "; Path=/; HttpOnly; SameSite=Lax";
            if (newUser.roleType == "OOW") return redirect("/oow", cookie);
            if (newUser.roleType == "CAPTAIN") return redirect("/captain", cookie);
            if (newUser.roleType == "TECHNICIAN") return redirect("/technician", cookie);
            return redirect("/", cookie);
        }

        if (!routeAllowed(method, path, user))
        {
            return user ? redirect("/forbidden") : redirect("/login");
        }

        if (path == "/api/own-ship/save")
        {
            gData.ownShip.longitude = formDouble(form, "longitude");
            gData.ownShip.latitude = formDouble(form, "latitude");
            gData.ownShip.heading = formDouble(form, "heading");
            gData.ownShip.speed = formDouble(form, "speed");
            gData.ownShip.rudderAngle = formDouble(form, "rudder_angle");
            gData.ownShip.draft = formDouble(form, "draft");
            gData.ownShip.updatedAt = nowText();
            rebuildEnvironmentObjects(environmentProfileFromName(gData.currentScenarioName));
            recalculateRisks();
            gData.currentScenarioJson = buildSceneJson();
            return redirect("/ships/own");
        }
        if (path == "/api/target-ships/save")
        {
            TargetShip ship;
            ship.id = static_cast<int>(gData.targets.size()) + 1;
            ship.mmsi = formText(form, "mmsi");
            ship.name = formText(form, "name");
            ship.shipType = formText(form, "ship_type");
            ship.length = formDouble(form, "length");
            ship.width = formDouble(form, "width");
            ship.sourceType = formText(form, "source_type");
            ship.longitude = gData.ownShip.longitude + 0.04;
            ship.latitude = gData.ownShip.latitude;
            ship.heading = 270.0;
            ship.speed = 10.0;
            gData.targets.push_back(ship);
            recalculateRisks();
            gData.currentScenarioJson = buildSceneJson();
            return redirect("/ships/targets");
        }
        if (path == "/api/risks/recalculate")
        {
            recalculateRisks();
            gData.currentScenarioJson = buildSceneJson();
            return httpResponse(200, "OK", "{\"success\":true,\"message\":\"风险计算已完成\"}", "application/json; charset=utf-8");
        }
        if (path == "/api/scenarios/apply")
        {
            applyDemoScenario(formText(form, "scenario"));
            return httpResponse(200, "OK", "{\"success\":true,\"message\":\"典型场景已切换\"}", "application/json; charset=utf-8");
        }
        if (path == "/api/decisions/confirm" || path == "/api/decisions/reject" || path == "/api/decisions/takeover" || path == "/api/decisions/review")
        {
            DecisionAction action;
            action.id = gData.nextDecisionId++;
            action.riskId = formInt(form, "risk_id");
            action.comment = formText(form, "comment");
            action.createdAt = nowText();
            action.roleType = path.find("takeover") != std::string::npos || path.find("review") != std::string::npos ? "CAPTAIN" : "OOW";
            action.actionType = path.find("confirm") != std::string::npos ? "OOW_CONFIRM" :
                                path.find("reject") != std::string::npos ? "OOW_REJECT" :
                                path.find("takeover") != std::string::npos ? "CAPTAIN_TAKEOVER" : "CAPTAIN_REVIEW";
            gData.decisions.push_back(action);
            gData.currentScenarioJson = buildSceneJson();
            return httpResponse(200, "OK", "{\"success\":true}", "application/json; charset=utf-8");
        }
        if (path == "/api/sensors/save")
        {
            Sensor sensor;
            sensor.id = gData.nextSensorId++;
            sensor.name = formText(form, "name");
            sensor.sensorType = formText(form, "sensor_type");
            sensor.installPosition = formText(form, "install_position");
            sensor.status = formText(form, "status");
            gData.sensors.push_back(sensor);
            return redirect("/technician");
        }
        if (path == "/api/sensors/maintenance")
        {
            const int sensorId = formInt(form, "sensor_id");
            const std::string maintenanceType = formText(form, "maintenance_type");
            for (auto &sensor : gData.sensors)
            {
                if (sensor.id == sensorId)
                {
                    if (maintenanceType == "校准") sensor.lastCalibrationAt = nowText();
                    else sensor.lastMaintenanceAt = nowText();
                }
            }
            return redirect("/technician");
        }
    }

    return httpResponse(405, "Method Not Allowed", "Method Not Allowed", "text/plain; charset=utf-8");
}

void sendAll(SOCKET socketHandle, const std::string &data)
{
    size_t sent = 0;
    while (sent < data.size())
    {
        const int count = send(socketHandle, data.data() + sent, static_cast<int>(data.size() - sent), 0);
        if (count <= 0) break;
        sent += static_cast<size_t>(count);
    }
}

void handleClient(SOCKET client)
{
    DWORD timeoutMs = 3000;
    setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char *>(&timeoutMs), sizeof(timeoutMs));
    setsockopt(client, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char *>(&timeoutMs), sizeof(timeoutMs));

    std::string request;
    char buffer[8192]{};
    int received = recv(client, buffer, sizeof(buffer), 0);
    if (received > 0)
    {
        request.assign(buffer, buffer + received);
        std::string response;
        try
        {
            std::lock_guard<std::mutex> lock(gRequestMutex);
            response = handleRequest(request);
        }
        catch (const std::exception &ex)
        {
            std::cerr << "[server] Request failed: " << ex.what() << "\n";
            response = httpResponse(500, "Internal Server Error", "Internal Server Error", "text/plain; charset=utf-8");
        }
        catch (...)
        {
            std::cerr << "[server] Request failed: unknown exception\n";
            response = httpResponse(500, "Internal Server Error", "Internal Server Error", "text/plain; charset=utf-8");
        }
        sendAll(client, response);
    }
    closesocket(client);
}
}

int main(int argc, char *argv[])
{
    const int port = argc > 1 ? std::atoi(argv[1]) : 8080;
    WSADATA wsaData{};
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0)
    {
        std::cerr << "WSAStartup failed\n";
        return 1;
    }

    SOCKET serverSocket = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (serverSocket == INVALID_SOCKET)
    {
        std::cerr << "socket failed\n";
        WSACleanup();
        return 1;
    }

    sockaddr_in address{};
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = htonl(INADDR_ANY);
    address.sin_port = htons(static_cast<u_short>(port));

    int reuse = 1;
    setsockopt(serverSocket, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char *>(&reuse), sizeof(reuse));

    if (bind(serverSocket, reinterpret_cast<sockaddr *>(&address), sizeof(address)) == SOCKET_ERROR)
    {
        std::cerr << "bind failed on port " << port << "\n";
        closesocket(serverSocket);
        WSACleanup();
        return 1;
    }

    if (listen(serverSocket, SOMAXCONN) == SOCKET_ERROR)
    {
        std::cerr << "listen failed\n";
        closesocket(serverSocket);
        WSACleanup();
        return 1;
    }

    recalculateRisks();
#ifdef MASS_NAVIGATION_WITH_MYSQL
    gAuthDb.init();
#endif
    std::cout << "Mass navigation simple C++ server listening on http://localhost:" << port << "\n";

    while (true)
    {
        SOCKET client = accept(serverSocket, nullptr, nullptr);
        if (client == INVALID_SOCKET)
        {
            continue;
        }

        std::thread(handleClient, client).detach();
    }
}
