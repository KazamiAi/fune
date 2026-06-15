# 船舶工程智能船舶航行态势三维可视化与辅助决策系统

这是一个第一版 C++ 后端原型，重点覆盖页面展示、角色职责、MySQL 数据脚本、避碰决策算法和三维态势页面。

当前默认版本 **不依赖 Drogon**，使用 `CMake + MinGW g++ + Windows WinSock` 编译一个简易 C++ HTTP 服务，便于在 Windows 本机直接运行展示。

## 快速运行

首次运行前，请先在 Windows 本机安装 `CMake` 和 `MinGW g++`。准备好后，直接双击：

```text
启动系统.bat
```

脚本会在需要时自动构建 `build-simple\mass_navigation_simple_server.exe`，然后打开：

```text
http://localhost:8091/
```

演示账号：

- 值班驾驶员：`oow / 123456`
- 船长：`captain / 123456`
- 航海技术员：`tech / 123456`

未配置 MySQL 时会自动使用内存演示数据。三维态势页面使用本地 `static/js/vendor/three.min.js`，不需要联网加载 Three.js。

## 技术栈

- C++17
- Windows WinSock 简易 HTTP 服务
- MySQL 建表脚本与演示数据
- MySQL C API 动态连接，用于登录、注册、注销和角色权限账号落库
- CMake
- HTML/CSS/JavaScript

## 目录结构

- `src/simple_server.cpp`：无第三方框架的 C++ HTTP 服务入口
- `src/main.cpp`：可选 Drogon 服务入口
- `src/controllers`：页面路由与 API 控制器
- `src/services/CollisionService.*`：DCPA/TCPA 与避碰建议算法
- `src/repositories/DatabaseRepository.*`：MySQL 数据访问
- `views`：Drogon CSP 服务端页面
- `static/css`、`static/js`：页面样式和交互
- `sql/schema.sql`：MySQL 建表脚本
- `sql/seed.sql`：演示数据
- `tests/collision_service_test.cpp`：独立算法测试

## 数据库初始化

1. 启动 MySQL。当前机器上可使用 `D:\mysql\MySQL Server 8.0\bin\mysql.exe`。
2. 执行建表脚本：

```powershell
mysql -u root -p < sql/schema.sql
```

3. 导入演示数据：

```powershell
mysql -u root -p < sql/seed.sql
```

4. 复制配置文件并修改数据库密码：

```powershell
Copy-Item config.example.json config.json
```

将 `config.json` 中的 `user`、`passwd`、`dbname` 改为本机 MySQL 配置。

## MySQL 登录/注册配置

简易 C++ 服务会优先连接 MySQL 保存用户账号；如果没有配置密码或连接失败，会退回内存演示账号。

PowerShell 启动前设置：

```powershell
$env:MASS_DB_HOST="127.0.0.1"
$env:MASS_DB_PORT="3306"
$env:MASS_DB_NAME="mass_navigation"
$env:MASS_DB_USER="root"
$env:MASS_DB_PASSWORD="你的MySQL密码"
$env:MASS_MYSQL_LIB="D:\mysql\MySQL Server 8.0\lib\libmysql.dll"
```

再启动服务：

```powershell
.\build-simple\mass_navigation_simple_server.exe 8091
```

账号表是 `user_account`，注册用户会写入该表。登录、注册、注销和角色权限分离由 C++ 后端处理。

## 构建

当前环境至少需要 CMake 和 MinGW g++。默认 Web 服务不需要 Drogon。

构建默认简易 Web 服务和算法测试：

```powershell
cmake -S . -B build -G "MinGW Makefiles"
cmake --build build
```

运行算法测试：

```powershell
.\build\collision_service_test.exe
```

运行简易 C++ Web 服务：

```powershell
.\build\mass_navigation_simple_server.exe 8080
```

启动后访问：

```text
http://localhost:8080/
```

如果以后需要切换 Drogon，可以安装 Drogon 后执行：

```powershell
cmake -S . -B build-drogon -G "MinGW Makefiles" -DBUILD_WEB_APP=ON -DBUILD_SIMPLE_SERVER=OFF
cmake --build build-drogon
.\build-drogon\mass_navigation_server.exe config.json
```

## 页面功能

- `/`：系统首页与三角色入口
- `/oow`：值班驾驶员工作台
- `/captain`：船长工作台
- `/technician`：航海技术员工作台
- `/ships/own`：本船动态数据
- `/ships/targets`：目标船数据
- `/risks`：避碰风险与重新计算
- `/visualization`：三维态势展示

## 说明

本仓库已经实现 C++ 避碰算法、无第三方依赖的简易 Web 后端、页面展示和 Drogon 可选代码。简易服务使用内存演示数据，源码构建后即可运行；MySQL 表结构和演示数据位于 `sql/`，后续可替换为 MySQL Connector 或 ODBC 持久化实现。
