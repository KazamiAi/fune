async function fetchJson(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) {
        throw new Error(`${url} ${response.status}`);
    }
    return response.json();
}

let currentUser = null;

async function loadCurrentUser() {
    if (currentUser) return currentUser;
    try {
        currentUser = await fetchJson("/api/me");
    } catch (error) {
        currentUser = { roleType: "" };
    }
    return currentUser;
}

function isCaptainReadonlyPage() {
    return false;
}

function applyReadonlyMode() {
    if (!isCaptainReadonlyPage()) return;
    document.body.classList.add("readonly-mode");
    document.querySelectorAll("form input, form select, form textarea, form button, button").forEach(element => {
        element.disabled = true;
    });
}

function metric(label, value, unit = "") {
    return `<div class="metric"><span>${label}</span><strong>${value ?? "-"}${unit}</strong></div>`;
}

let latestDecisionByRisk = new Map();

function actionLabel(type) {
    return {
        OOW_CONFIRM: "OOW确认",
        OOW_REJECT: "OOW驳回",
        CAPTAIN_TAKEOVER: "船长接管",
        CAPTAIN_REVIEW: "船长评估"
    }[type] || type || "-";
}

async function loadSummary() {
    const panel = document.getElementById("riskSummaryPanel");
    if (!panel) return;
    const summary = await fetchJson("/api/dashboard/summary");
    const actions = (summary.actions || []).map(item => `${item.action} ${item.count}`).join(" / ") || "暂无";
    panel.innerHTML = [
        metric("当前场景", summary.scenarioName || "当前态势"),
        metric("目标船", summary.targetCount, " 艘"),
        metric("高风险", summary.highCount, " 条"),
        metric("紧迫危险", summary.criticalCount, " 条"),
        metric("最小DCPA", summary.minDcpa, " nm"),
        metric("最近TCPA", summary.minTcpa, " min"),
        metric("风险事件", summary.riskCount, " 条"),
        metric("建议动作", actions)
    ].join("");
}

async function loadOwnShip() {
    const panel = document.getElementById("ownShipPanel");
    if (!panel) return;
    const ship = await fetchJson("/api/own-ship/latest");
    panel.innerHTML = [
        metric("经度", ship.longitude),
        metric("纬度", ship.latitude),
        metric("航向", ship.heading, " deg"),
        metric("航速", ship.speed, " kn"),
        metric("舵角", ship.rudderAngle, " deg"),
        metric("吃水", ship.draft, " m"),
        metric("更新时间", ship.updatedAt || "-")
    ].join("");
}

async function loadTargetShips() {
    const tbody = document.getElementById("targetShipRows");
    if (!tbody) return;
    const ships = await fetchJson("/api/target-ships");
    const isOow = document.body.dataset.page === "oow";
    tbody.innerHTML = ships.map(ship => `
        <tr>
            <td>${ship.mmsi}</td>
            <td>${ship.name}</td>
            ${isOow ? "" : `<td>${ship.shipType}</td>`}
            <td>${ship.heading}</td>
            <td>${ship.speed} kn</td>
            ${isOow ? `<td>${ship.sourceType}</td>` : ""}
        </tr>
    `).join("");
}

async function loadFusion() {
    const container = document.getElementById("fusionPanel");
    if (!container) return;
    const items = await fetchJson("/api/fusion/targets");
    container.innerHTML = items.slice(0, 4).map(item => {
        const observations = item.observations.map(obs => `
            <span class="source-pill">${obs.source} ${obs.weight}</span>
        `).join("");
        return `
            <article class="fusion-card">
                <div class="risk-line">
                    <strong>${item.targetName}</strong>
                    <span class="badge">融合</span>
                </div>
                <div class="source-row">${observations}</div>
                <div>融合位置：${item.fused.longitude}, ${item.fused.latitude}</div>
                <div>融合航向/航速：${item.fused.heading} deg / ${item.fused.speed} kn</div>
            </article>
        `;
    }).join("");
}

function riskClass(level) {
    if (level === "紧迫危险") return "critical";
    if (level === "高风险") return "high";
    if (level === "中风险") return "mid";
    return "";
}

function riskCard(risk, mode) {
    const captain = mode === "captain";
    const readonly = isCaptainReadonlyPage();
    const decision = latestDecisionByRisk.get(risk.id);
    const status = decision?.status || "待确认";
    const statusClass = status.includes("接管") ? "critical" : status.includes("驳回") ? "high" : status.includes("确认") || status.includes("评估") ? "" : "mid";
    if (readonly) {
        return `
            <article class="risk-card">
                <div class="risk-line">
                    <strong>${risk.targetShipName || `目标船 ${risk.targetShipId}`}</strong>
                    <span class="badge ${riskClass(risk.riskLevel)}">${risk.riskLevel}</span>
                </div>
                <div>DCPA ${risk.dcpa} nm / TCPA ${risk.tcpa} min</div>
                <div>会遇类型：${risk.encounterType}　建议动作：${risk.suggestedAction}</div>
                <div>处置状态：<span class="badge ${statusClass}">${status}</span></div>
            </article>
        `;
    }
    const actions = captain ? `
        <button class="warn" onclick="decision('/api/decisions/takeover', ${risk.id}, '船长人工接管')">船长接管</button>
        <button class="secondary" onclick="decision('/api/decisions/review', ${risk.id}, '系统建议可采纳')">评估建议</button>
    ` : `
        <button class="primary" onclick="decision('/api/decisions/confirm', ${risk.id}, '建议合理，已确认')">确认建议</button>
        <button class="secondary" onclick="decision('/api/decisions/reject', ${risk.id}, '建议需人工复核')">驳回建议</button>
    `;

    return `
        <article class="risk-card">
            <div class="risk-line">
                <strong>${risk.targetShipName || `目标船 ${risk.targetShipId}`}</strong>
                <span class="badge ${riskClass(risk.riskLevel)}">${risk.riskLevel}</span>
            </div>
            <div>DCPA ${risk.dcpa} nm / TCPA ${risk.tcpa} min</div>
            <div>会遇类型：${risk.encounterType}　建议动作：${risk.suggestedAction}</div>
            <div>处置状态：<span class="badge ${statusClass}">${status}</span>${decision ? ` <span class="muted-text">${decision.createdAt} / ${actionLabel(decision.actionType)}</span>` : ""}</div>
            <div class="actions">${actions}</div>
        </article>
    `;
}

async function loadRisks() {
    const page = document.body.dataset.page;
    const riskContainer = document.getElementById(page === "captain" ? "captainRiskCards" : "riskCards");
    if (!riskContainer) return;
    const [risksData, decisions] = await Promise.all([fetchJson("/api/risks"), fetchJson("/api/decisions")]);
    latestDecisionByRisk = new Map();
    decisions.forEach(item => latestDecisionByRisk.set(item.riskId, item));
    let risks = risksData;
    if (page === "captain") {
        risks = risks.filter(risk => risk.riskLevel === "紧迫危险" || risk.riskLevel === "高风险");
    }
    riskContainer.innerHTML = risks.length ? risks.map(risk => riskCard(risk, page)).join("") : "<p>暂无风险数据。</p>";
}

async function loadDecisionLog() {
    const container = document.getElementById("decisionLog");
    if (!container) return;
    const decisions = await fetchJson("/api/decisions");
    container.innerHTML = decisions.length ? decisions.slice().reverse().map(item => `
        <article class="log-item">
            <strong>${actionLabel(item.actionType)} / 风险 ${item.riskId}</strong>
            <span>${item.createdAt}</span>
            <p>${item.comment || "无备注"}</p>
        </article>
    `).join("") : "<p>暂无处置记录。</p>";
}

async function loadRecommendations() {
    const container = document.getElementById("recommendationCards");
    if (!container) return;
    const page = document.body.dataset.page;
    const isCaptainPage = page === "captain";
    const isVisualizationPage = page === "visualization";
    const items = await fetchJson("/api/recommendations");
    container.innerHTML = items.length ? items.map(item => {
        const headingText = item.headingDelta ? `${item.headingDelta > 0 ? "+" : ""}${item.headingDelta}°` : "保持";
        const speedText = item.speedDelta ? `${item.speedDelta > 0 ? "+" : ""}${item.speedDelta} 节` : "保持";
        const actions = isCaptainPage ? `
                    <a class="button-link primary" href="/visualization">进入三维态势</a>
                    <button class="secondary" onclick="decision('/api/decisions/review', ${item.riskId}, '已查看三维态势公共推演，建议进入船长评估')">记录评估</button>
                ` : `
                    <a class="button-link primary" href="/visualization">进入三维态势</a>
                `;
        const compactDetails = isVisualizationPage
            ? `
                <div class="prediction-card-meta">目标船 ${item.targetShipName || `目标船 ${item.targetShipId}`}</div>
                <div class="prediction-card-meta">航向 ${headingText} / 航速 ${speedText} / ${item.horizonMinutes} min</div>
            `
            : `
                <div>目标船：${item.targetShipName || `目标船 ${item.targetShipId}`}　建议类型：${item.actionType}</div>
                <div>推演调整：航向 ${headingText} / 航速 ${speedText} / 时域 ${item.horizonMinutes} min</div>
                <div class="muted-text">${item.reason || "暂无说明"}　${item.createdAt || ""}</div>
            `;
        return `
            <article class="risk-card prediction-card${isVisualizationPage ? " compact" : ""}">
                <div class="risk-line">
                    <strong>${item.title}</strong>
                    <span class="badge ${riskClass(item.priority)}">${item.priority}</span>
                </div>
                ${compactDetails}
                <div class="actions">
                    ${actions}
                </div>
            </article>
        `;
    }).join("") : `<p>${isCaptainPage ? "暂无 OOW 结构化建议。" : "暂无可播放的预测推演建议。"}</p>`;
}

async function loadSensors() {
    const tbody = document.getElementById("sensorRows");
    if (!tbody) return;
    const sensors = await fetchJson("/api/sensors");
    tbody.innerHTML = sensors.map(sensor => `
        <tr>
            <td>${sensor.id}</td>
            <td>${sensor.name}</td>
            <td>${sensor.sensorType}</td>
            <td>${sensor.installPosition}</td>
            <td>${sensor.status}</td>
            <td>${sensor.lastCalibrationAt || "-"}</td>
            <td>${sensor.lastMaintenanceAt || "-"}</td>
        </tr>
    `).join("");
}

async function loadEnvironmentScene() {
    const panel = document.getElementById("environmentScenePanel");
    const targetRows = document.getElementById("environmentTargetRows");
    const riskRows = document.getElementById("environmentRiskRows");
    const sensorCards = document.getElementById("environmentSensorCards");
    if (!panel && !targetRows && !riskRows && !sensorCards) return;

    const scene = await fetchJson("/api/visualization/scene");
    const own = scene.ownShip || {};
    const targets = scene.targets || [];
    const risks = scene.risks || [];
    const sensors = scene.sensors || [];
    const critical = risks.filter(item => item.riskLevel === "紧迫危险").length;
    const high = risks.filter(item => item.riskLevel === "高风险").length;
    const minDepth = Math.max(6, Math.round((own.draft + 3.5) * 10) / 10);
    const bridgeClearance = Math.round((42 - own.draft * 0.2) * 10) / 10;

    if (panel) {
        panel.innerHTML = [
            metric("当前场景", scene.scenario?.name || "当前随机态势"),
            metric("本船坐标", `${own.longitude}, ${own.latitude}`),
            metric("本船航向", own.heading, " deg"),
            metric("本船吃水", own.draft, " m"),
            metric("目标船", targets.length, " 艘"),
            metric("高风险/紧迫", `${high}/${critical}`),
            metric("估算安全水深", minDepth, " m"),
            metric("桥区净空", bridgeClearance, " m")
        ].join("");
    }

    if (targetRows) {
        targetRows.innerHTML = targets.map(ship => `
            <tr>
                <td>${ship.mmsi}</td>
                <td>${ship.name}</td>
                <td>${ship.shipType}</td>
                <td>${ship.sourceType}</td>
                <td>${ship.heading} deg</td>
                <td>${ship.speed} kn</td>
            </tr>
        `).join("");
    }

    if (riskRows) {
        riskRows.innerHTML = risks.map(risk => `
            <tr>
                <td>${risk.targetShipName || `目标船 ${risk.targetShipId}`}</td>
                <td><span class="badge ${riskClass(risk.riskLevel)}">${risk.riskLevel}</span> ${risk.encounterType}</td>
                <td>${risk.dcpa} nm</td>
                <td>${risk.tcpa} min</td>
                <td>${risk.suggestedAction}</td>
            </tr>
        `).join("");
    }

    if (sensorCards) {
        sensorCards.innerHTML = sensors.map(sensor => {
            const warning = sensor.status === "正常" ? "" : "warn-border";
            const badge = sensor.status === "正常" ? "" : "mid";
            return `
                <article class="check-card ${warning}">
                    <div class="risk-line">
                        <strong>${sensor.name}</strong>
                        <span class="badge ${badge}">${sensor.status}</span>
                    </div>
                    <div>${sensor.sensorType} / ${sensor.installPosition}</div>
                    <div>最近校准：${sensor.lastCalibrationAt || "-"}　最近维护：${sensor.lastMaintenanceAt || "-"}</div>
                </article>
            `;
        }).join("");
    }
}

async function runSensorCheck() {
    const container = document.getElementById("sensorCheckPanel");
    if (!container) return;
    const items = await fetchJson("/api/sensors/check");
    container.innerHTML = items.map(item => `
        <article class="check-card ${item.level === "异常" ? "danger-border" : item.level === "正常" ? "" : "warn-border"}">
            <div class="risk-line">
                <strong>${item.name}</strong>
                <span class="badge ${item.level === "异常" ? "critical" : item.level === "正常" ? "" : "mid"}">${item.level}</span>
            </div>
            <div>${item.sensorType} / 当前状态：${item.status}</div>
            <div>${item.suggestion}</div>
        </article>
    `).join("");
}

async function loadDemoScenarios() {
    const container = document.getElementById("demoScenarioButtons");
    if (!container) return;
    if (document.body.dataset.page === "visualization") return;
    const scenarios = await fetchJson("/api/scenarios/demo");
    container.innerHTML = scenarios.map(item => `
        <button class="secondary" onclick="applyDemoScenario('${item.code}')">${item.name}</button>
    `).join("");
}

async function applyDemoScenario(code) {
    const body = new URLSearchParams({ scenario: code });
    await fetchJson("/api/scenarios/apply", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    await Promise.allSettled([loadSummary(), loadTargetShips(), loadFusion(), loadRisks(), loadDecisionLog()]);
}

async function loadScenarios() {
    const tbody = document.getElementById("scenarioRows");
    if (!tbody) return;
    const scenarios = await fetchJson("/api/scenarios");
    tbody.innerHTML = scenarios.length ? scenarios.map(item => `
        <tr>
            <td>${item.id}</td>
            <td>${item.scenarioName}</td>
            <td>${item.username}</td>
            <td>${item.roleType}</td>
            <td>${item.createdAt}</td>
            <td><a class="button-link secondary" href="/visualization?scenario_id=${item.id}">查看三维</a></td>
        </tr>
    `).join("") : `<tr><td colspan="6">暂无历史场景。</td></tr>`;
}

async function recalculateRisks() {
    await fetchJson("/api/risks/recalculate", { method: "POST" });
    await Promise.allSettled([loadSummary(), loadRisks(), loadDecisionLog()]);
}

async function decision(url, riskId, comment) {
    const body = new URLSearchParams({ risk_id: riskId, comment });
    await fetchJson(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    alert("操作已记录");
    await Promise.allSettled([loadRisks(), loadDecisionLog(), loadSummary()]);
}

async function boot() {
    await loadCurrentUser();
    applyReadonlyMode();
    await Promise.allSettled([loadOwnShip(), loadTargetShips(), loadSummary(), loadFusion(), loadRisks(), loadRecommendations(), loadDecisionLog(), loadSensors(), loadEnvironmentScene(), loadScenarios(), loadDemoScenarios()]);
    if (["oow", "risks", "captain"].includes(document.body.dataset.page)) {
        setInterval(() => Promise.allSettled([loadOwnShip(), loadTargetShips(), loadSummary(), loadRisks(), loadRecommendations(), loadDecisionLog()]), 15000);
    }
}

boot();
