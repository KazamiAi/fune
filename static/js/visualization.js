const canvas = document.getElementById("sceneCanvas");
const sceneStage = document.getElementById("sceneStage");
const info = document.getElementById("sceneInfo");
const scenarioSelect = document.getElementById("scenarioSelect");
const routeInfo = document.getElementById("routeInfo");
const demoScenarioButtons = document.getElementById("demoScenarioButtons");
const bathymetryToggle = document.getElementById("bathymetryToggle");
const bathymetrySeaLevel = document.getElementById("bathymetrySeaLevel");
const bathymetrySeaLevelValue = document.getElementById("bathymetrySeaLevelValue");
const bathymetryStatus = document.getElementById("bathymetryStatus");
const bathymetryLegend = document.getElementById("bathymetryLegend");
const bathymetryLegendTicks = document.getElementById("bathymetryLegendTicks");
let predictionControls = null;

const shipTypes = [
    { code: "container", name: "集装箱船", color: "#2563eb" },
    { code: "tanker", name: "油轮", color: "#374151" },
    { code: "passenger", name: "客轮", color: "#f8fafc" },
    { code: "fishing", name: "渔船", color: "#16a34a" }
];

const shipNames = ["远洋星", "海巡一号", "港湾晨光", "东海蓝鲸", "沪航先锋", "江海安澜", "临港渔歌", "浦江客运", "深蓝能源", "北斗航标"];
const safetyDistanceMeters = 180;
const warningDistanceMeters = 360;
const distanceTextThresholdMeters = 5;
const motionDefaults = {
    positionDurationMs: 860,
    minDurationMs: 420,
    maxDurationMs: 1120,
    turnLagFactor: 0.38,
    maxCourseLagDeg: 16,
    speedResponse: 4.2
};
const predictionCollisionSettings = {
    boxTightenX: 0.84,
    boxTightenY: 0.92,
    boxTightenZ: 0.78,
    minPlanarOverlapSq: 42,
    minVerticalOverlap: 1.4
};
const conditionDefinitions = {
    headon: "对遇场景",
    crossing: "交叉相遇",
    overtaking: "追越场景",
    nearshore: "近岸航行",
    bridge: "桥区通航",
    dense: "多目标密集"
};
const bathymetryPalette = [
    { stop: 0, color: "#c8ffe4" },
    { stop: 0.18, color: "#f7f5a8" },
    { stop: 0.45, color: "#6bd3c3" },
    { stop: 0.72, color: "#1d5fbf" },
    { stop: 1, color: "#08111f" }
];
const seaColorTop = new THREE.Color("#9cf1ff");
const seaColorShore = new THREE.Color("#61bfe8");
const seaColorDeep = new THREE.Color("#0d2742");

const state = {
    renderer: null,
    scene: null,
    camera: null,
    root: null,
    sea: null,
    seaGrid: null,
    labelLayer: null,
    predictionAlertLayer: null,
    labels: [],
    distanceLinks: [],
    criticalMarkers: [],
    alertShockwaves: [],
    ships: [],
    ownShip: null,
    currentSceneData: null,
    predictionData: null,
    viewMode: "current",
    predictionFrameIndex: 0,
    playbackTimer: null,
    activePredictionAlert: null,
    predictionVisualAlertEnabled: true,
    activeConditionId: "",
    detectedConditions: [],
    sceneData: null,
    motionEnhanced: true,
    motionSettings: motionDefaults,
    lastAnimationTime: 0,
    theta: -0.62,
    phi: 0.76,
    radius: 620,
    target: null,
    dragging: false,
    lastPointer: { x: 0, y: 0 },
    labelUpdateTick: 0,
    environmentBaseKey: "",
    environmentOverrideKey: "",
    lastEnvironmentPresetKey: "",
    bathymetry: {
        enabled: true,
        seaLevelOffset: 0,
        mesh: null,
        wireframe: null,
        referencePlane: null,
        clipPlane: null,
        data: null,
        viewBlend: 0,
        heightBlend: 0
    }
};

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function lerp(start, end, amount) {
    return start + (end - start) * amount;
}

function smoothStep(value) {
    const clamped = clamp(value, 0, 1);
    return clamped * clamped * (3 - 2 * clamped);
}

function normalizeHeading(heading) {
    return ((heading % 360) + 360) % 360;
}

function shortestHeadingDelta(from, to) {
    return ((((to - from) % 360) + 540) % 360) - 180;
}

function blendHeading(from, to, amount) {
    return normalizeHeading(from + shortestHeadingDelta(from, to) * amount);
}

function moveHeadingToward(from, to, maxDelta) {
    const delta = shortestHeadingDelta(from, to);
    if (Math.abs(delta) <= maxDelta) return normalizeHeading(to);
    return normalizeHeading(from + Math.sign(delta) * maxDelta);
}

function moveValueToward(from, to, maxDelta) {
    const delta = to - from;
    if (Math.abs(delta) <= maxDelta) return to;
    return from + Math.sign(delta) * maxDelta;
}

function randomBetween(min, max) {
    return min + Math.random() * (max - min);
}

function randomInt(min, max) {
    return Math.floor(randomBetween(min, max + 1));
}

function headingVector(heading) {
    const rad = heading * Math.PI / 180;
    return new THREE.Vector3(Math.sin(rad), 0, -Math.cos(rad)).normalize();
}

function angleDifference(a, b) {
    return Math.abs((((a - b) % 360) + 540) % 360 - 180);
}

function shipAlertId(ship) {
    return String(ship?.sourceId ?? ship?.id ?? "");
}

function headingFromVector(vector) {
    if (!vector || vector.lengthSq() <= 1e-6) return 0;
    return normalizeHeading((Math.atan2(vector.x, -vector.z) * 180 / Math.PI) + 360);
}

function bearingFromOwn(target) {
    const dx = target.position.x - state.ownShip.position.x;
    const dz = target.position.z - state.ownShip.position.z;
    return ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
}

function relativeBearing(target) {
    return ((((bearingFromOwn(target) - state.ownShip.heading) % 360) + 540) % 360) - 180;
}

function distanceColor(distanceMeters) {
    if (distanceMeters <= safetyDistanceMeters) return "#ef4444";
    if (distanceMeters <= warningDistanceMeters) return "#f97316";
    return "#93c5fd";
}

function distanceLinkStyle(distanceMeters) {
    if (distanceMeters <= safetyDistanceMeters) {
        return { color: "#f59e0b", opacity: 0.96, dashSize: 7, gapSize: 4, lineWidth: 2, className: "risk" };
    }
    if (distanceMeters <= warningDistanceMeters) {
        return { color: "#fb923c", opacity: 0.82, dashSize: 11, gapSize: 6, lineWidth: 1.5, className: "warning" };
    }
    return { color: "#94a3b8", opacity: 0.5, dashSize: 18, gapSize: 10, lineWidth: 1, className: "normal" };
}

function formatDistance(distanceMeters) {
    const nauticalMiles = distanceMeters / 1852;
    if (distanceMeters >= 1000) {
        return `${distanceMeters.toFixed(0)} m / ${nauticalMiles.toFixed(2)} NM`;
    }
    return `${distanceMeters.toFixed(0)} m`;
}

function createMat(color, options = {}) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness: options.roughness ?? 0.58,
        metalness: options.metalness ?? 0.08,
        transparent: options.transparent || false,
        opacity: options.opacity ?? 1,
        emissive: options.emissive || 0x000000,
        emissiveIntensity: options.emissiveIntensity ?? 0
    });
}

function createHullGeometry(length, width, height, bowSharpness = 0.5) {
    const zBow = -length / 2;
    const zShoulder = -length * (0.24 + bowSharpness * 0.08);
    const zStern = length / 2;
    const deckY = height * 0.42;
    const chineY = -height * 0.1;
    const keelY = -height * 0.5;
    const deckW = width * 0.5;
    const chineW = width * 0.38;

    const vertices = [
        0, deckY, zBow,
        deckW, deckY, zShoulder,
        deckW, deckY, zStern,
        -deckW, deckY, zStern,
        -deckW, deckY, zShoulder,
        0, chineY, zBow + length * 0.06,
        chineW, chineY, zShoulder,
        width * 0.42, chineY, zStern,
        -width * 0.42, chineY, zStern,
        -chineW, chineY, zShoulder,
        0, keelY, zBow + length * 0.18,
        width * 0.18, keelY, zShoulder,
        width * 0.2, keelY, zStern - length * 0.04,
        -width * 0.2, keelY, zStern - length * 0.04,
        -width * 0.18, keelY, zShoulder
    ];

    const faces = [
        0, 1, 4, 1, 2, 3, 1, 3, 4,
        0, 5, 6, 0, 6, 1,
        1, 6, 7, 1, 7, 2,
        2, 7, 8, 2, 8, 3,
        3, 8, 9, 3, 9, 4,
        4, 9, 5, 4, 5, 0,
        5, 10, 11, 5, 11, 6,
        6, 11, 12, 6, 12, 7,
        7, 12, 13, 7, 13, 8,
        8, 13, 14, 8, 14, 9,
        9, 14, 10, 9, 10, 5,
        10, 13, 12, 10, 14, 13, 10, 12, 11
    ];

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return geometry;
}

function mesh(geometry, color, x = 0, y = 0, z = 0, options = {}) {
    const item = new THREE.Mesh(geometry, createMat(color, options));
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    return item;
}

function box(width, height, depth, color, x, y, z, options = {}) {
    return mesh(new THREE.BoxGeometry(width, height, depth), color, x, y, z, options);
}

function cylinder(radius, depth, color, x, y, z, rotation = new THREE.Euler(), options = {}) {
    const item = mesh(new THREE.CylinderGeometry(radius, radius, depth, 24), color, x, y, z, options);
    item.rotation.copy(rotation);
    return item;
}

function cone(radius, height, color, x, y, z, direction, options = {}) {
    const item = mesh(new THREE.ConeGeometry(radius, height, 28), color, x, y, z, options);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    return item;
}

function createBaseShip(data, length, width, height, color, bowSharpness = 0.55) {
    const group = new THREE.Group();
    const hull = mesh(createHullGeometry(length, width, height, bowSharpness), color, 0, 0, 0, {
        roughness: 0.5,
        metalness: 0.12
    });
    group.add(hull);
    group.add(box(width * 0.82, 1.2, length * 0.64, "#d8e2ea", 0, height * 0.45 + 0.8, length * 0.02));
    group.rotation.y = -data.heading * Math.PI / 180;
    group.userData.labelOffset = new THREE.Vector3(0, height + 38, 0);
    return group;
}

function createContainerShip(data, isOwn) {
    const color = isOwn ? "#facc15" : "#2563eb";
    const group = createBaseShip(data, 86, 18, 13, color, 0.72);
    const containerColors = ["#ef4444", "#f97316", "#22c55e", "#0ea5e9", "#eab308", "#64748b"];
    for (let row = 0; row < 3; row += 1) {
        for (let col = -2; col <= 2; col += 1) {
            for (let stack = 0; stack < 2; stack += 1) {
                const index = Math.abs(row * 7 + col * 3 + stack);
                group.add(box(
                    5.4,
                    3.2,
                    8.2,
                    containerColors[index % containerColors.length],
                    col * 6,
                    9.2 + stack * 3.35,
                    -21 + row * 10.4,
                    { roughness: 0.72 }
                ));
            }
        }
    }
    group.add(box(12, 12, 11, "#f8fafc", 0, 14.8, 25));
    group.add(box(10, 3, 9, "#1f2937", 0, 22.1, 23.8));
    group.userData.labelOffset.set(0, 49, 0);
    return group;
}

function createTanker(data, isOwn) {
    const color = isOwn ? "#facc15" : "#374151";
    const group = createBaseShip(data, 96, 15, 10, color, 0.8);
    for (let z = -28; z <= 12; z += 13.5) {
        const tank = cylinder(4.3, 10.5, "#4b5563", 0, 10.2, z, new THREE.Euler(0, 0, Math.PI / 2), {
            roughness: 0.42,
            metalness: 0.18
        });
        group.add(tank);
    }
    group.add(cylinder(1.2, 58, "#9ca3af", 0, 16, -8, new THREE.Euler(Math.PI / 2, 0, 0)));
    group.add(box(11, 8, 10, "#d1d5db", 0, 11.2, 31));
    group.add(cylinder(1.9, 9, "#111827", 4.6, 15.5, 33));
    group.userData.labelOffset.set(0, 42, 0);
    return group;
}

function createPassengerShip(data, isOwn) {
    const color = isOwn ? "#facc15" : "#f8fafc";
    const group = createBaseShip(data, 78, 24, 14, color, 0.5);
    group.add(box(18.5, 4.4, 44, "#ffffff", 0, 11.5, 4, { roughness: 0.48 }));
    group.add(box(16.5, 4.2, 36, "#e2e8f0", 0, 16, 6));
    group.add(box(13.5, 4, 25, "#f8fafc", 0, 20.2, 7));
    for (let deck = 0; deck < 3; deck += 1) {
        for (let index = -3; index <= 3; index += 1) {
            group.add(box(2.2, 1.1, 0.5, "#38bdf8", index * 3, 12.3 + deck * 4.1, -14 + deck * 3.4, {
                emissive: "#0284c7",
                emissiveIntensity: 0.16
            }));
        }
    }
    group.add(cylinder(1.8, 9, "#ef4444", -5, 27, 16));
    group.add(cylinder(1.8, 9, "#ef4444", 5, 27, 16));
    group.userData.labelOffset.set(0, 55, 0);
    return group;
}

function createFishingBoat(data, isOwn) {
    const color = isOwn ? "#facc15" : "#16a34a";
    const group = createBaseShip(data, 44, 13, 9, color, 0.48);
    group.add(box(9, 8, 9, "#ecfdf5", 0, 10.2, 5));
    group.add(box(7, 2.2, 0.6, "#0f766e", 0, 12.5, 0.2, { emissive: "#14b8a6", emissiveIntensity: 0.14 }));
    group.add(cylinder(0.5, 17, "#d1fae5", -5.8, 15, -3.5, new THREE.Euler(0.55, 0, 0.25)));
    group.add(cylinder(0.5, 17, "#d1fae5", 5.8, 15, -3.5, new THREE.Euler(0.55, 0, -0.25)));
    group.add(box(12, 0.8, 8, "#065f46", 0, 6.5, -12, { transparent: true, opacity: 0.78 }));
    group.userData.labelOffset.set(0, 38, 0);
    return group;
}

function createShipModel(data) {
    if (data.typeCode === "container") return createContainerShip(data, data.isOwn);
    if (data.typeCode === "tanker") return createTanker(data, data.isOwn);
    if (data.typeCode === "passenger") return createPassengerShip(data, data.isOwn);
    return createFishingBoat(data, data.isOwn);
}

function updateShipAnchors(model) {
    if (!model) return;
    const savedRotationY = model.rotation.y;
    model.rotation.y = 0;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    model.rotation.y = savedRotationY;
    model.updateMatrixWorld(true);
    if (bounds.isEmpty()) {
        model.userData.highlightOffset = new THREE.Vector3(0, 1.1, 0);
        return;
    }
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    model.userData.highlightOffset = new THREE.Vector3(center.x, Math.max(0.8, bounds.min.y + size.y * 0.18), center.z);
}

function markExcludedFromCollision(object) {
    if (!object) return object;
    object.traverse(node => {
        node.userData.excludeFromCollision = true;
    });
    return object;
}

function createOwnShipArrow(ship) {
    const direction = new THREE.Vector3(0, 0, -1);
    const arrow = new THREE.Group();
    const shaft = cylinder(1.2, 58, "#fde047", direction.x * 46, 8, direction.z * 46, new THREE.Euler(0, 0, Math.PI / 2), {
        emissive: "#facc15",
        emissiveIntensity: 0.18
    });
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    arrow.add(shaft);
    arrow.add(cone(7, 18, "#facc15", direction.x * 82, 8, direction.z * 82, direction, {
        emissive: "#facc15",
        emissiveIntensity: 0.2
    }));
    return arrow;
}

function createSea() {
    const seaGeometry = new THREE.PlaneGeometry(2600, 2600, 36, 36);
    seaGeometry.rotateX(-Math.PI / 2);
    const seaPosition = seaGeometry.attributes.position;
    const seaColors = new Float32Array(seaPosition.count * 3);
    let seaMinY = Infinity;
    let seaMaxY = -Infinity;

    for (let index = 0; index < seaPosition.count; index += 1) {
        const x = seaPosition.getX(index);
        const z = seaPosition.getZ(index);
        const wave = (
            Math.sin(x * 0.0105) * 0.9 +
            Math.cos(z * 0.0115) * 0.7 +
            Math.sin((x + z) * 0.0065) * 0.55 +
            Math.cos(Math.hypot(x, z) * 0.010) * 0.4
        );
        const y = wave * 1.35;
        seaPosition.setY(index, y);
        seaMinY = Math.min(seaMinY, y);
        seaMaxY = Math.max(seaMaxY, y);
    }

    for (let index = 0; index < seaPosition.count; index += 1) {
        const x = seaPosition.getX(index);
        const z = seaPosition.getZ(index);
        const y = seaPosition.getY(index);
        const heightBlend = clamp((y - seaMinY) / Math.max(1, seaMaxY - seaMinY), 0, 1);
        const radialBlend = clamp(Math.hypot(x, z) / 1400, 0, 1);
        const mix = clamp(heightBlend * 0.58 + radialBlend * 0.42, 0, 1);
        const color = new THREE.Color("#98f7ff")
            .lerp(new THREE.Color("#0ea5e9"), mix * 0.48)
            .lerp(new THREE.Color("#0f2744"), mix);
        seaColors[index * 3] = color.r;
        seaColors[index * 3 + 1] = color.g;
        seaColors[index * 3 + 2] = color.b;
    }

    seaGeometry.setAttribute("color", new THREE.Float32BufferAttribute(seaColors, 3));
    seaGeometry.computeVertexNormals();

    const sea = new THREE.Mesh(
        seaGeometry,
        new THREE.MeshLambertMaterial({
            color: "#67c7ef",
            vertexColors: true,
            flatShading: true,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    sea.renderOrder = 3;
    state.scene.add(sea);
    state.sea = sea;

    const grid = new THREE.GridHelper(1500, 30, 0xf8fafc, 0xe2e8f0);
    grid.position.y = 0.55;
    grid.material.transparent = true;
    grid.material.opacity = 0.06;
    grid.material.depthWrite = false;
    grid.renderOrder = 4;
    state.scene.add(grid);
    state.seaGrid = grid;
}

function updateSeaAppearance() {
    if (!state.sea || !state.camera) return;
    const cameraHeight = clamp((state.camera.position.y + 60) / 760, 0, 1);
    const viewPitch = clamp(state.bathymetry.viewBlend || 0, 0, 1);
    const alpha = lerp(0.36, 0.14, smoothStep(cameraHeight * 0.74 + viewPitch * 0.26));
    if (state.sea.material) {
        state.sea.material.opacity = alpha;
        state.sea.material.color.copy(seaColorTop).lerp(seaColorShore, 1 - cameraHeight * 0.8);
        if (cameraHeight < 0.28) {
            state.sea.material.color.lerp(seaColorDeep, 0.28);
        }
    }
    if (state.seaGrid?.material) {
        state.seaGrid.material.opacity = lerp(0.035, 0.08, cameraHeight);
    }
}

function laneStrip(width, depth, color, x, z, rotationY = 0, opacity = 0.72) {
    const strip = mesh(new THREE.PlaneGeometry(width, depth), color, x, 1.2, z, {
        transparent: true,
        opacity
    });
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = rotationY;
    strip.renderOrder = 4;
    return strip;
}

function blendColor(from, to, amount) {
    return new THREE.Color(from).lerp(new THREE.Color(to), clamp(amount, 0, 1));
}

function createTerrainPatch({
    width,
    depth,
    segmentsX = 16,
    segmentsZ = 16,
    colorLow = "#7c8b73",
    colorHigh = "#a4ad8c",
    x = 0,
    y = 0,
    z = 0,
    rotationZ = 0,
    opacity = 1,
    materialType = "lambert",
    heightFn = () => 0
}) {
    const geometry = new THREE.PlaneGeometry(width, depth, segmentsX, segmentsZ);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 3);

    for (let index = 0; index < position.count; index += 1) {
        const localX = position.getX(index);
        const localZ = position.getZ(index);
        const nx = (localX / width) + 0.5;
        const nz = (localZ / depth) + 0.5;
        const height = heightFn(localX, localZ, nx, nz);
        position.setY(index, height);
        const color = blendColor(colorLow, colorHigh, clamp((height + 6) / 26, 0, 1));
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
    }

    position.needsUpdate = true;
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const materialOptions = {
        vertexColors: true,
        flatShading: true,
        transparent: opacity < 1,
        opacity,
        side: THREE.DoubleSide
    };
    const material = materialType === "standard"
        ? new THREE.MeshStandardMaterial({ ...materialOptions, roughness: 0.92, metalness: 0.04 })
        : new THREE.MeshLambertMaterial(materialOptions);
    const meshPatch = new THREE.Mesh(geometry, material);
    meshPatch.position.set(x, y, z);
    meshPatch.rotation.z = rotationZ;
    return meshPatch;
}

function createRockCluster(baseColor, points, origin = new THREE.Vector3()) {
    const group = new THREE.Group();
    points.forEach((point, index) => {
        const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(point.radius || 10, 0),
            new THREE.MeshLambertMaterial({
                color: blendColor(baseColor, index % 2 ? "#bdc2c7" : "#8c9299"),
                flatShading: true
            })
        );
        rock.position.set(origin.x + point.x, origin.y + point.y, origin.z + point.z);
        rock.scale.set(
            point.scaleX || 1.2,
            point.scaleY || 0.8,
            point.scaleZ || 1.4
        );
        rock.rotation.set(point.rx || 0, point.ry || 0, point.rz || 0);
        group.add(rock);
    });
    return group;
}

function addChannelMarkerLine(x, zFrom, zTo, color = "#ffffff", dash = true) {
    const material = dash
        ? new THREE.LineDashedMaterial({ color, dashSize: 18, gapSize: 12, transparent: true, opacity: 0.32 })
        : new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.24 });
    const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 1.6, zFrom),
        new THREE.Vector3(x, 1.6, zTo)
    ]);
    const line = new THREE.Line(geometry, material);
    if (dash) line.computeLineDistances();
    line.renderOrder = 4;
    return line;
}

function sceneTargetDistanceMeters(target, ownShip) {
    if (!target || !ownShip) return Infinity;
    const position = positionFromGeo(target, ownShip);
    return position.length();
}

function detectEnvironmentKey(sceneData) {
    const sourceName = sceneData?.scenario?.name || "";
    if (sourceName.includes("桥")) return "bridge";
    if (sourceName.includes("近岸")) return "nearshore";

    const ownShip = sceneData?.ownShip || null;
    const targets = Array.isArray(sceneData?.targets) ? sceneData.targets : [];
    const environmentObjects = Array.isArray(sceneData?.environmentObjects) ? sceneData.environmentObjects : [];
    const environmentText = environmentObjects.map(item => `${item?.name || ""} ${item?.objectType || ""} ${item?.description || ""}`).join(" ");
    if (environmentText.includes("桥")) return "bridge";
    if (environmentText.includes("岸") || environmentText.includes("浅滩") || environmentText.includes("码头")) return "nearshore";

    const targetText = targets.map(target => `${target?.name || ""} ${target?.shipType || ""}`).join(" ");
    if (targetText.includes("桥")) return "bridge";
    if (targetText.includes("近岸") || targetText.includes("拖轮") || targetText.includes("渔")) return "nearshore";

    if (ownShip && targets.some(target => sceneTargetDistanceMeters(target, ownShip) <= 380 && (`${target?.shipType || ""} ${target?.name || ""}`.includes("渔") || `${target?.shipType || ""} ${target?.name || ""}`.includes("拖")))) {
        return "nearshore";
    }

    if (ownShip) {
        const closeTargets = targets.filter(target => sceneTargetDistanceMeters(target, ownShip) <= 360);
        if (closeTargets.length >= 3) {
            return "bridge";
        }
    }

    return "";
}

function detectEnvironmentKeyFromPrediction(predictionData) {
    const recommendationText = `${predictionData?.recommendation?.title || ""} ${predictionData?.summary?.riskTrend || ""}`;
    if (recommendationText.includes("桥")) return "bridge";
    if (recommendationText.includes("近岸") || recommendationText.includes("拖轮") || recommendationText.includes("渔")) return "nearshore";
    return "";
}

function sceneEnvironmentKey(sceneData) {
    if (sceneData?.environmentKey) return sceneData.environmentKey;
    if (state.environmentOverrideKey) return state.environmentOverrideKey;
    return detectEnvironmentKey(sceneData) || state.environmentBaseKey || detectEnvironmentKey(state.currentSceneData);
}

function sceneShipWorldPositions(sceneData) {
    const referenceOwnShip = sceneReferenceOwnShip(sceneData);
    const ownShip = sceneData?.ownShip;
    if (!referenceOwnShip || !ownShip) return [new THREE.Vector3(0, 0, 0)];
    const positions = [positionFromGeo(ownShip, referenceOwnShip)];
    (sceneData.targets || []).forEach(target => positions.push(positionFromGeo(target, referenceOwnShip)));
    return positions;
}

function environmentTransform(sceneData) {
    const layoutScene = sceneStaticEnvironmentScene(sceneData);
    const ownShip = layoutScene?.ownShip || {};
    const heading = normalizeHeading(Number(ownShip.heading || sceneData?.targets?.[0]?.heading || 90));
    const rotationY = THREE.MathUtils.degToRad(180 - heading);
    const worldToLocalAngle = -rotationY;
    const worldPoints = sceneShipWorldPositions(layoutScene);
    const localPoints = worldPoints.map(point => point.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), worldToLocalAngle));
    const xs = localPoints.map(point => point.x);
    const zs = localPoints.map(point => point.z);
    const minX = xs.length ? Math.min(...xs) : -80;
    const maxX = xs.length ? Math.max(...xs) : 80;
    const minZ = zs.length ? Math.min(...zs) : -120;
    const maxZ = zs.length ? Math.max(...zs) : 180;
    const laneCenterX = clamp((minX + maxX) / 2, -60, 60);
    const trafficHalfWidth = Math.max(Math.abs(minX - laneCenterX), Math.abs(maxX - laneCenterX), 36);
    const channelHalfWidth = clamp(trafficHalfWidth + 150, 220, 420);
    const zStart = Math.min(-680, minZ - 260);
    const zEnd = Math.max(760, maxZ + 360);
    return {
        heading,
        rotationY,
        laneCenterX,
        trafficHalfWidth,
        channelHalfWidth,
        minX,
        maxX,
        minZ,
        maxZ,
        zStart,
        zEnd,
        toWorld(localVector) {
            return localVector.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
        }
    };
}

function addNearshoreEnvironment(sceneData) {
    const env = environmentTransform(sceneData);
    const group = new THREE.Group();
    group.rotation.y = env.rotationY;

    const shoreMaterial = new THREE.MeshStandardMaterial({ color: "#4b5447", roughness: 0.98, metalness: 0.02, flatShading: true });
    const beaconColor = "#e2e8f0";
    const laneCenterX = env.laneCenterX;
    const leftChannelEdge = laneCenterX - env.channelHalfWidth;
    const rightChannelEdge = laneCenterX + env.channelHalfWidth;
    const shoreInnerX = leftChannelEdge - 128;
    const shoreOuterX = shoreInnerX - 280;
    const harborEdgeX = rightChannelEdge + 104;
    const quayCenterX = harborEdgeX + 196;
    const shoreShape = new THREE.Shape();
    shoreShape.moveTo(shoreOuterX, env.zStart - 120);
    shoreShape.lineTo(shoreInnerX - 108, env.zStart + 40);
    shoreShape.lineTo(shoreInnerX - 44, env.zStart + 260);
    shoreShape.lineTo(shoreInnerX - 16, -80);
    shoreShape.lineTo(shoreInnerX + 18, 120);
    shoreShape.lineTo(shoreInnerX - 6, 340);
    shoreShape.lineTo(shoreInnerX - 56, env.zEnd - 180);
    shoreShape.lineTo(shoreInnerX - 132, env.zEnd + 28);
    shoreShape.lineTo(shoreOuterX, env.zEnd + 120);
    shoreShape.lineTo(shoreOuterX, env.zStart - 120);
    const shore = new THREE.Mesh(new THREE.ExtrudeGeometry(shoreShape, {
        depth: 28,
        bevelEnabled: true,
        bevelSegments: 1,
        bevelSize: 12,
        bevelThickness: 5
    }), shoreMaterial);
    shore.rotation.x = -Math.PI / 2;
    shore.position.y = -3;
    group.add(shore);

    group.add(createTerrainPatch({
        width: 420,
        depth: env.zEnd - env.zStart + 120,
        segmentsX: 18,
        segmentsZ: 24,
        colorLow: "#50594a",
        colorHigh: "#69725d",
        x: shoreInnerX - 126,
        y: 4,
        z: (env.zStart + env.zEnd) / 2,
        rotationZ: -0.12,
        materialType: "standard",
        heightFn: (localX, localZ, nx) => {
            const slope = (1 - nx) * 16;
            const undulation = Math.sin(localZ * 0.014) * 1.4 + Math.cos(localX * 0.024) * 0.9;
            return Math.max(0, slope + undulation);
        }
    }));

    group.add(createTerrainPatch({
        width: 220,
        depth: env.zEnd - env.zStart - 40,
        segmentsX: 10,
        segmentsZ: 22,
        colorLow: "#61584e",
        colorHigh: "#7b7062",
        x: shoreInnerX - 6,
        y: 0.8,
        z: (env.zStart + env.zEnd) / 2 + 20,
        rotationZ: -0.1,
        materialType: "lambert",
        heightFn: (localX, localZ, nx) => {
            const berm = (1 - nx) * 5.4;
            const wash = Math.sin(localZ * 0.018) * 0.55 + Math.cos(localX * 0.03) * 0.32;
            return Math.max(0, berm + wash);
        }
    }));

    group.add(createTerrainPatch({
        width: 128,
        depth: env.zEnd - env.zStart - 80,
        segmentsX: 8,
        segmentsZ: 20,
        colorLow: "#4caeaf",
        colorHigh: "#91d2c7",
        x: leftChannelEdge - 42,
        y: 0.16,
        z: (env.zStart + env.zEnd) / 2,
        rotationZ: -0.08,
        opacity: 0.09,
        heightFn: (localX, localZ, nx) => Math.max(0, (1 - nx) * 0.8 + Math.sin(localZ * 0.024) * 0.12)
    }));

    const breakwaterBaseX = harborEdgeX + 26;
    const breakwater = createRockCluster("#8f959c", [
        { x: breakwaterBaseX, y: 10, z: env.zEnd - 360, radius: 18, scaleX: 1.55, scaleY: 0.82, scaleZ: 1.82, ry: 0.35 },
        { x: breakwaterBaseX + 36, y: 8, z: env.zEnd - 322, radius: 15, scaleX: 1.6, scaleY: 0.74, scaleZ: 1.76, ry: -0.18 },
        { x: breakwaterBaseX + 74, y: 9, z: env.zEnd - 284, radius: 16, scaleX: 1.52, scaleY: 0.76, scaleZ: 1.72, ry: 0.14 },
        { x: breakwaterBaseX + 108, y: 8, z: env.zEnd - 242, radius: 14, scaleX: 1.46, scaleY: 0.72, scaleZ: 1.64, ry: -0.2 },
        { x: breakwaterBaseX + 142, y: 9, z: env.zEnd - 196, radius: 17, scaleX: 1.6, scaleY: 0.8, scaleZ: 1.86, ry: 0.16 },
        { x: breakwaterBaseX + 176, y: 10, z: env.zEnd - 150, radius: 18, scaleX: 1.68, scaleY: 0.84, scaleZ: 1.92, ry: -0.1 }
    ]);
    group.add(breakwater);

    group.add(createTerrainPatch({
        width: 272,
        depth: 360,
        segmentsX: 8,
        segmentsZ: 8,
        colorLow: "#76746d",
        colorHigh: "#8f8d86",
        x: quayCenterX,
        y: 1.7,
        z: env.zEnd - 260,
        rotationZ: 0.04,
        materialType: "standard",
        heightFn: () => 0
    }));

    [
        box(86, 16, 72, "#8e877b", quayCenterX - 58, 8.8, env.zEnd - 332, { roughness: 0.95 }),
        box(96, 18, 68, "#9f978a", quayCenterX + 40, 9.8, env.zEnd - 250, { roughness: 0.94 }),
        box(112, 20, 76, "#7f7a70", quayCenterX - 4, 11, env.zEnd - 170, { roughness: 0.95 }),
        box(48, 12, 30, "#9a5d1b", quayCenterX - 104, 6, env.zEnd - 206, { roughness: 0.88 }),
        box(44, 10, 28, "#83511a", quayCenterX - 70, 5.2, env.zEnd - 154, { roughness: 0.88 }),
        box(52, 11, 32, "#256d67", quayCenterX + 110, 5.6, env.zEnd - 218, { roughness: 0.88 })
    ].forEach(item => group.add(item));

    group.add(laneStrip(env.channelHalfWidth * 2 + 48, env.zEnd - env.zStart + 160, "#74b8cf", laneCenterX, (env.zStart + env.zEnd) / 2, 0, 0.018));
    group.add(laneStrip(env.trafficHalfWidth * 2 + 180, env.zEnd - env.zStart + 120, "#dcedf7", laneCenterX, (env.zStart + env.zEnd) / 2, 0, 0.01));
    group.add(addChannelMarkerLine(laneCenterX - env.channelHalfWidth * 0.42, env.zStart, env.zEnd, "#ffffff", true));
    group.add(addChannelMarkerLine(laneCenterX + env.channelHalfWidth * 0.42, env.zStart, env.zEnd, "#ffffff", true));

    [env.zStart + 170, env.zStart + 420, env.zEnd - 440, env.zEnd - 190].forEach(z => {
        const beacon = new THREE.Group();
        beacon.position.set(shoreInnerX + 34, 0, z);
        beacon.add(cylinder(3.2, 20, beaconColor, 0, 10, 0, new THREE.Euler(0, 0, 0), { roughness: 0.34 }));
        beacon.add(cylinder(1.2, 12, "#ef4444", 0, 24, 0, new THREE.Euler(0, 0, 0), { emissive: "#ef4444", emissiveIntensity: 0.22 }));
        beacon.add(markExcludedFromCollision(new THREE.Mesh(
            new THREE.RingGeometry(20, 25, 32),
            new THREE.MeshBasicMaterial({ color: "#fecaca", transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthTest: false })
        )));
        beacon.children[2].rotation.x = -Math.PI / 2;
        beacon.children[2].position.y = 1.4;
        group.add(beacon);
    });

    state.root.add(group);
}

function addBridgeEnvironment(sceneData) {
    const env = environmentTransform(sceneData);
    const group = new THREE.Group();
    group.rotation.y = env.rotationY;

    const laneCenterX = env.laneCenterX;
    const leftChannelEdge = laneCenterX - env.channelHalfWidth;
    const rightChannelEdge = laneCenterX + env.channelHalfWidth;
    const bridgeZ = clamp(Math.max(env.maxZ * 0.5 + 120, 160), 160, 280);
    const bankCenterOffset = env.channelHalfWidth + 220;
    const bankDepth = env.zEnd - env.zStart + 160;

    group.add(laneStrip(env.channelHalfWidth * 2 + 64, env.zEnd - env.zStart + 180, "#6fa9bf", laneCenterX, (env.zStart + env.zEnd) / 2, 0, 0.018));
    group.add(laneStrip(env.trafficHalfWidth * 2 + 180, 360, "#e7efe8", laneCenterX, bridgeZ, 0, 0.06));

    group.add(createTerrainPatch({
        width: 320,
        depth: bankDepth,
        segmentsX: 14,
        segmentsZ: 24,
        colorLow: "#666b63",
        colorHigh: "#80857b",
        x: leftChannelEdge - 210,
        y: 5,
        z: (env.zStart + env.zEnd) / 2,
        materialType: "standard",
        heightFn: (localX, localZ, nx) => Math.max(0, nx * 12.5 + Math.sin(localZ * 0.014) * 0.6)
    }));
    group.add(createTerrainPatch({
        width: 320,
        depth: bankDepth,
        segmentsX: 14,
        segmentsZ: 24,
        colorLow: "#666b63",
        colorHigh: "#80857b",
        x: rightChannelEdge + 210,
        y: 5,
        z: (env.zStart + env.zEnd) / 2,
        materialType: "standard",
        heightFn: (localX, localZ, nx) => Math.max(0, (1 - nx) * 12.5 + Math.cos(localZ * 0.014) * 0.6)
    }));
    group.add(createTerrainPatch({
        width: 112,
        depth: bankDepth - 80,
        segmentsX: 6,
        segmentsZ: 20,
        colorLow: "#8e918d",
        colorHigh: "#b1b3ad",
        x: leftChannelEdge - 72,
        y: 2,
        z: (env.zStart + env.zEnd) / 2,
        materialType: "standard",
        heightFn: (localX, localZ, nx) => Math.max(0, nx * 3.8 + Math.sin(localZ * 0.019) * 0.18)
    }));
    group.add(createTerrainPatch({
        width: 112,
        depth: bankDepth - 80,
        segmentsX: 6,
        segmentsZ: 20,
        colorLow: "#8e918d",
        colorHigh: "#b1b3ad",
        x: rightChannelEdge + 72,
        y: 2,
        z: (env.zStart + env.zEnd) / 2,
        materialType: "standard",
        heightFn: (localX, localZ, nx) => Math.max(0, (1 - nx) * 3.8 + Math.cos(localZ * 0.019) * 0.18)
    }));

    const deckWidth = env.channelHalfWidth * 2 + 690;
    const deck = box(deckWidth, 12, 42, "#c4ccd4", laneCenterX, 112, bridgeZ, { roughness: 0.58, metalness: 0.18 });
    const centerSpan = box(env.channelHalfWidth * 1.8, 8, 48, "#e2e8ee", laneCenterX, 104, bridgeZ, { roughness: 0.48, metalness: 0.24 });
    group.add(deck);
    group.add(centerSpan);

    [leftChannelEdge - 86, rightChannelEdge + 86].forEach(x => {
        group.add(box(54, 18, 62, "#8a949f", x, 10, bridgeZ, { roughness: 0.8 }));
        group.add(box(34, 104, 40, "#9ca5ae", x, 62, bridgeZ, { roughness: 0.72 }));
        group.add(box(80, 10, 66, "#ced5de", x, 114, bridgeZ, { roughness: 0.55 }));
        group.add(box(18, 26, 22, "#7c8793", x, 13, bridgeZ - 54, { roughness: 0.78 }));
        group.add(box(18, 26, 22, "#7c8793", x, 13, bridgeZ + 54, { roughness: 0.78 }));
    });

    const poleXs = [];
    for (let x = laneCenterX - deckWidth / 2 + 90; x <= laneCenterX + deckWidth / 2 - 90; x += 92) {
        if (Math.abs(x - laneCenterX) < env.channelHalfWidth * 0.72) continue;
        poleXs.push(x);
    }
    poleXs.forEach(x => {
        const lightPole = new THREE.Group();
        lightPole.position.set(x, 0, bridgeZ + 18);
        lightPole.add(cylinder(1.5, 115, "#d8e0e7", 0, 57, 0, new THREE.Euler(0, 0, 0), { roughness: 0.32, metalness: 0.24 }));
        lightPole.add(cylinder(3.1, 8, "#f8fafc", 0, 115, 0, new THREE.Euler(Math.PI / 2, 0, 0), { emissive: "#fef3c7", emissiveIntensity: 0.34 }));
        group.add(lightPole);
    });

    group.add(addChannelMarkerLine(laneCenterX - env.channelHalfWidth * 0.42, env.zStart, env.zEnd, "#ffffff", true));
    group.add(addChannelMarkerLine(laneCenterX + env.channelHalfWidth * 0.42, env.zStart, env.zEnd, "#ffffff", true));
    state.root.add(group);
}

function renderSceneEnvironment(sceneData) {
    const key = sceneEnvironmentKey(sceneData);
    if (key === "nearshore") {
        addNearshoreEnvironment(sceneData);
    } else if (key === "bridge") {
        addBridgeEnvironment(sceneData);
    }
}

function applyEnvironmentCameraPreset(sceneData) {
    const key = sceneEnvironmentKey(sceneData);
    if (key === state.lastEnvironmentPresetKey) return;
    state.lastEnvironmentPresetKey = key;

    if (key === "nearshore") {
        const env = environmentTransform(sceneData);
        const target = env.toWorld(new THREE.Vector3(env.laneCenterX + 12, 0, Math.min(160, env.maxZ * 0.45 + 70)));
        const camera = env.toWorld(new THREE.Vector3(env.laneCenterX - env.channelHalfWidth * 0.82, 340, env.zStart * 0.34));
        setCameraPose(target, camera);
        return;
    }

    if (key === "bridge") {
        const env = environmentTransform(sceneData);
        const bridgeZ = clamp(Math.max(env.maxZ * 0.5 + 120, 160), 160, 280);
        const target = env.toWorld(new THREE.Vector3(env.laneCenterX, 26, bridgeZ - 16));
        const camera = env.toWorld(new THREE.Vector3(env.laneCenterX - env.channelHalfWidth * 1.05, 396, bridgeZ - 360));
        setCameraPose(target, camera);
        return;
    }

    state.theta = -0.62;
    state.phi = 0.76;
    state.radius = 620;
    state.target.set(0, 0, 0);
    updateCamera();
}

function makeShipData(index, isOwn = false) {
    const forcedTypes = ["container", "tanker", "passenger", "fishing"];
    const typeCode = isOwn ? forcedTypes[randomInt(0, forcedTypes.length - 1)] : (forcedTypes[index - 1] || forcedTypes[randomInt(0, forcedTypes.length - 1)]);
    const type = shipTypes.find(item => item.code === typeCode);
    const radius = isOwn ? 0 : randomBetween(120, 520);
    const angle = randomBetween(0, Math.PI * 2);
    return {
        id: index,
        isOwn,
        name: isOwn ? "本船" : shipNames[(index - 1) % shipNames.length],
        typeCode,
        typeName: type.name,
        speed: Number(randomBetween(isOwn ? 12 : 6, isOwn ? 18 : 16).toFixed(1)),
        heading: Number(randomBetween(0, 360).toFixed(1)),
        mmsi: isOwn ? "OWN-SHIP" : `413${String(randomInt(100000, 999999))}`,
        position: isOwn ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
    };
}

function typeCodeFromShipType(shipType = "", index = 0) {
    if (shipType.includes("集装箱")) return "container";
    if (shipType.includes("油")) return "tanker";
    if (shipType.includes("客") || shipType.includes("巡逻")) return "passenger";
    if (shipType.includes("渔") || shipType.includes("拖")) return "fishing";
    if (shipType.includes("货") || shipType.includes("散货")) return "container";
    return ["container", "tanker", "passenger", "fishing"][index % 4];
}

function positionFromGeo(point, ownShip) {
    return new THREE.Vector3(
        (point.longitude - ownShip.longitude) * 4200,
        0,
        -(point.latitude - ownShip.latitude) * 4200
    );
}

function sceneReferenceOwnShip(sceneData) {
    if (state.viewMode === "prediction" && state.currentSceneData?.ownShip) {
        return state.currentSceneData.ownShip;
    }
    return sceneData?.ownShip || state.currentSceneData?.ownShip || null;
}

function sceneStaticEnvironmentScene(sceneData) {
    if (state.viewMode === "prediction" && state.currentSceneData) {
        return state.currentSceneData;
    }
    return sceneData;
}

function bathymetryColor(normalizedDepth) {
    const depth = clamp(normalizedDepth, 0, 1);
    for (let index = 1; index < bathymetryPalette.length; index += 1) {
        const current = bathymetryPalette[index];
        const previous = bathymetryPalette[index - 1];
        if (depth > current.stop) continue;
        const local = clamp((depth - previous.stop) / Math.max(0.0001, current.stop - previous.stop), 0, 1);
        return new THREE.Color(previous.color).lerp(new THREE.Color(current.color), local);
    }
    return new THREE.Color(bathymetryPalette[bathymetryPalette.length - 1].color);
}

function formatDepthMeters(depthMeters) {
    return `${Math.max(0, Math.round(depthMeters))} m`;
}

function formatDepthPrecise(depthMeters) {
    return `${Math.max(0, depthMeters).toFixed(depthMeters >= 10 ? 0 : 1)} m`;
}

function defaultDraftMeters(ship) {
    if (ship?.typeCode === "tanker") return 11.2;
    if (ship?.typeCode === "container") return 9.8;
    if (ship?.typeCode === "passenger") return 7.2;
    if (ship?.typeCode === "fishing") return 3.6;
    return 8.2;
}

function shipDraftMeters(ship) {
    const rawDraft = Number(ship?.draft ?? ship?.raw?.draft ?? ship?.raw?.waterlineDraft ?? 0);
    return rawDraft > 0 ? rawDraft : defaultDraftMeters(ship);
}

function shipBathymetryMetrics(ship) {
    const bathymetry = state.bathymetry.data;
    if (!bathymetry?.samples?.length || !ship) return null;
    const position = ship.renderState?.position || ship.model?.position || ship.position;
    if (!position) return null;
    const depth = bathymetryDepthAt(position.x, position.z, bathymetry.samples);
    if (!(depth > 0)) return null;
    const draft = shipDraftMeters(ship);
    return {
        depth,
        draft,
        clearance: depth - draft
    };
}

function legendDepths(minDepth, maxDepth) {
    void minDepth;
    void maxDepth;
    return [0, 50, 200, 1000];
}

function updateBathymetryLegend(data) {
    if (!bathymetryLegend || !bathymetryLegendTicks) return;
    const visible = Boolean(state.bathymetry.enabled && data);
    bathymetryLegend.hidden = !visible;
    if (!visible) return;
    bathymetryLegendTicks.innerHTML = data.legend.map(depth => `<span>${formatDepthMeters(depth)}</span>`).join("");
}

function updateBathymetryStatus(text) {
    if (bathymetryStatus) bathymetryStatus.textContent = text;
}

function estimatedBathymetryPoints(sceneData) {
    const ownShip = sceneData?.ownShip || {};
    const baseLongitude = Number(ownShip.longitude || 121.88);
    const baseLatitude = Number(ownShip.latitude || 31.23);
    const draft = Number(ownShip.draft || 8.2);
    const profile = sceneEnvironmentKey(sceneData);
    const baseDepth = Math.max(12, draft * 2.2);
    const deepDepth = Math.max(24, draft * 3.6);
    const shallowDepth = Math.max(4, draft * 0.7);
    const preset = profile === "nearshore"
        ? [
            { lon: -0.145, lat: 0.080, depth: shallowDepth, name: "估算浅滩A" },
            { lon: -0.125, lat: 0.015, depth: shallowDepth + 2, name: "估算浅滩B" },
            { lon: -0.080, lat: -0.060, depth: shallowDepth + 4, name: "估算边坡A" },
            { lon: -0.020, lat: 0.070, depth: baseDepth, name: "估算航道A" },
            { lon: 0.020, lat: 0.010, depth: baseDepth + 5, name: "估算航道B" },
            { lon: 0.075, lat: -0.030, depth: deepDepth, name: "估算深槽A" },
            { lon: 0.110, lat: -0.085, depth: deepDepth + 4, name: "估算深槽B" }
        ]
        : profile === "bridge"
            ? [
                { lon: -0.130, lat: 0.070, depth: shallowDepth + 4, name: "估算桥岸A" },
                { lon: -0.085, lat: 0.010, depth: baseDepth - 1, name: "估算桥岸B" },
                { lon: -0.020, lat: 0.055, depth: baseDepth + 6, name: "估算桥区航道A" },
                { lon: 0.020, lat: 0.000, depth: deepDepth + 2, name: "估算桥区航道B" },
                { lon: 0.068, lat: -0.025, depth: deepDepth + 4, name: "估算桥区深槽" },
                { lon: 0.110, lat: 0.020, depth: baseDepth, name: "估算桥岸C" },
                { lon: 0.145, lat: -0.070, depth: shallowDepth + 5, name: "估算桥岸D" }
            ]
            : [
                { lon: -0.140, lat: 0.085, depth: shallowDepth + 2, name: "估算浅区A" },
                { lon: -0.100, lat: -0.040, depth: shallowDepth + 5, name: "估算边坡A" },
                { lon: -0.030, lat: 0.065, depth: baseDepth, name: "估算航道A" },
                { lon: 0.020, lat: 0.010, depth: baseDepth + 4, name: "估算航道B" },
                { lon: 0.075, lat: -0.025, depth: deepDepth, name: "估算深槽A" },
                { lon: 0.120, lat: -0.085, depth: deepDepth + 3, name: "估算深槽B" },
                { lon: 0.145, lat: 0.080, depth: baseDepth - 2, name: "估算过渡带" }
            ];

    return preset.map((item, index) => ({
        id: `estimated-${index + 1}`,
        name: item.name,
        objectType: "估算水深",
        longitude: Number((baseLongitude + item.lon).toFixed(6)),
        latitude: Number((baseLatitude + item.lat).toFixed(6)),
        waterDepth: Number(item.depth.toFixed(1)),
        bridgeClearance: 0,
        description: "当前场景缺少完整水深点时的轻量估算"
    }));
}

function bathymetryDepthPoints(sceneData) {
    const environmentObjects = Array.isArray(sceneData?.environmentObjects) ? sceneData.environmentObjects : [];
    const measured = environmentObjects.filter(item => Number(item?.waterDepth) > 0);
    if (measured.length >= 6) return measured;
    return measured.concat(estimatedBathymetryPoints(sceneData).slice(0, Math.max(0, 8 - measured.length)));
}

function nearestBathymetryDepth(x, z, samples) {
    let bestDistance = Infinity;
    let bestDepth = samples[0]?.depth || 0;
    samples.forEach(sample => {
        const distanceSq = (sample.x - x) ** 2 + (sample.z - z) ** 2;
        if (distanceSq < bestDistance) {
            bestDistance = distanceSq;
            bestDepth = sample.depth;
        }
    });
    return bestDepth;
}

function bathymetryDepthAt(x, z, samples) {
    let totalWeight = 0;
    let weightedDepth = 0;
    for (const sample of samples) {
        const distanceSq = (sample.x - x) ** 2 + (sample.z - z) ** 2;
        if (distanceSq < 64) return sample.depth;
        const weight = 1 / Math.pow(distanceSq + 2800, 0.75);
        weightedDepth += sample.depth * weight;
        totalWeight += weight;
    }
    return totalWeight > 0 ? weightedDepth / totalWeight : 0;
}

function bathymetryField(sceneData) {
    const staticScene = sceneStaticEnvironmentScene(sceneData);
    const referenceOwnShip = sceneReferenceOwnShip(sceneData);
    if (!referenceOwnShip) return null;

    const points = bathymetryDepthPoints(staticScene);
    if (!points.length) return null;

    const samples = points.map(point => {
        const position = positionFromGeo(point, referenceOwnShip);
        return {
            name: point.name || "",
            x: position.x,
            z: position.z,
            depth: Number(point.waterDepth || 0)
        };
    }).filter(sample => sample.depth > 0);
    if (samples.length < 3) return null;

    const ownShipPosition = sceneData?.ownShip ? positionFromGeo(sceneData.ownShip, referenceOwnShip) : new THREE.Vector3(0, 0, 0);
    const shipPositions = [{ x: ownShipPosition.x, z: ownShipPosition.z }].concat((sceneData.targets || []).map(target => {
        const position = positionFromGeo(target, referenceOwnShip);
        return { x: position.x, z: position.z };
    }));

    const allX = samples.map(sample => sample.x).concat(shipPositions.map(point => point.x));
    const allZ = samples.map(sample => sample.z).concat(shipPositions.map(point => point.z));
    const minDepth = Math.min(...samples.map(sample => sample.depth));
    const maxDepth = Math.max(...samples.map(sample => sample.depth));
    const spanX = Math.max(280, Math.max(...allX) - Math.min(...allX));
    const spanZ = Math.max(280, Math.max(...allZ) - Math.min(...allZ));
    const paddingX = Math.max(120, spanX * 0.26);
    const paddingZ = Math.max(120, spanZ * 0.26);
    const bounds = {
        minX: Math.min(...allX) - paddingX,
        maxX: Math.max(...allX) + paddingX,
        minZ: Math.min(...allZ) - paddingZ,
        maxZ: Math.max(...allZ) + paddingZ
    };
    const corners = [
        { x: bounds.minX, z: bounds.minZ },
        { x: bounds.maxX, z: bounds.minZ },
        { x: bounds.maxX, z: bounds.maxZ },
        { x: bounds.minX, z: bounds.maxZ }
    ].map((corner, index) => ({
        ...corner,
        depth: nearestBathymetryDepth(corner.x, corner.z, samples) + (maxDepth - minDepth) * (0.18 + (index % 2) * 0.06)
    }));
    const stabilizedSamples = samples.concat(corners);
    const depthCeiling = Math.max(maxDepth, ...corners.map(item => item.depth));
    const width = bounds.maxX - bounds.minX;
    const depth = bounds.maxZ - bounds.minZ;
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerZ = (bounds.minZ + bounds.maxZ) / 2;
    const segmentsX = clamp(Math.round(width / 42), 18, 32);
    const segmentsZ = clamp(Math.round(depth / 42), 18, 32);
    const verticalScale = clamp(92 / Math.max(depthCeiling, 12), 0.18, 1.4);
    return {
        samples: stabilizedSamples,
        minDepth,
        maxDepth: depthCeiling,
        width,
        depth,
        centerX,
        centerZ,
        segmentsX,
        segmentsZ,
        verticalScale,
        legend: legendDepths(minDepth, depthCeiling)
    };
}

function bathymetryDepthToWorldY(depthMeters) {
    const scale = state.bathymetry.data?.verticalScale || 1;
    return depthMeters * scale;
}

function updateBathymetryControlsSummary() {
    const data = state.bathymetry.data;
    if (!data) {
        updateBathymetryStatus("当前场景缺少可用水深点，已关闭海底地形。");
        return;
    }
    const sampleCount = data.samples.length - 4;
    const compareValue = Math.round(state.bathymetry.seaLevelOffset);
    const compareText = compareValue > 0 ? `+${compareValue} m` : `${compareValue} m`;
    updateBathymetryStatus(`样点 ${sampleCount} 个 / 水深 ${formatDepthMeters(data.minDepth)} - ${formatDepthMeters(data.maxDepth)} / 对比层 ${compareText}`);
}

function applyBathymetrySeaLevel(offsetMeters) {
    state.bathymetry.seaLevelOffset = Number(offsetMeters || 0);
    if (bathymetrySeaLevelValue) {
        bathymetrySeaLevelValue.textContent = `${Math.round(state.bathymetry.seaLevelOffset)} m`;
    }
    const worldY = bathymetryDepthToWorldY(state.bathymetry.seaLevelOffset);
    if (state.sea) {
        state.sea.position.y = worldY;
    }
    if (state.seaGrid) {
        state.seaGrid.position.y = worldY + 0.55;
    }
    if (state.bathymetry.referencePlane) {
        state.bathymetry.referencePlane.position.y = worldY;
    }
    if (state.bathymetry.clipPlane) {
        state.bathymetry.clipPlane.constant = worldY;
    }
    updateBathymetryControlsSummary();
}

function applyBathymetryVisibility() {
    const visible = Boolean(state.bathymetry.enabled && state.bathymetry.data);
    if (state.bathymetry.mesh) state.bathymetry.mesh.visible = visible;
    if (state.bathymetry.wireframe) state.bathymetry.wireframe.visible = visible;
    if (state.bathymetry.referencePlane) state.bathymetry.referencePlane.visible = visible;
    if (bathymetryLegend) bathymetryLegend.hidden = !visible;
}

function updateBathymetryVisualState() {
    if (!state.bathymetry.data || !state.camera) return;
    const direction = new THREE.Vector3();
    state.camera.getWorldDirection(direction);
    const lookDown = clamp((-direction.y - 0.08) / 0.56, 0, 1);
    const viewBlend = smoothStep(lookDown);
    state.bathymetry.viewBlend = viewBlend;
    const cameraHeightBlend = clamp((state.camera.position.y + 80) / 760, 0, 1);
    state.bathymetry.heightBlend = smoothStep(cameraHeightBlend);

    if (state.bathymetry.mesh?.material) {
        state.bathymetry.mesh.material.opacity = lerp(0.12, 0.84, viewBlend * 0.7 + cameraHeightBlend * 0.3);
        state.bathymetry.mesh.material.transparent = true;
    }
    if (state.bathymetry.wireframe?.material) {
        state.bathymetry.wireframe.material.opacity = lerp(0.03, 0.16, viewBlend);
    }
    if (state.bathymetry.referencePlane?.material) {
        state.bathymetry.referencePlane.material.opacity = lerp(0.02, 0.08, viewBlend);
    }
    updateSeaAppearance();
}

function bindBathymetryControls() {
    if (bathymetryToggle && bathymetryToggle.dataset.bound !== "true") {
        bathymetryToggle.dataset.bound = "true";
        bathymetryToggle.addEventListener("change", () => {
            state.bathymetry.enabled = bathymetryToggle.checked;
            applyBathymetryVisibility();
            updateBathymetryLegend(state.bathymetry.data);
            if (state.sceneData && state.ownShip) updatePanel(state.sceneData);
        });
    }
    if (bathymetrySeaLevel && bathymetrySeaLevel.dataset.bound !== "true") {
        bathymetrySeaLevel.dataset.bound = "true";
        bathymetrySeaLevel.addEventListener("input", () => {
            applyBathymetrySeaLevel(Number(bathymetrySeaLevel.value));
            if (state.sceneData && state.ownShip) updatePanel(state.sceneData);
        });
    }
}

function disposeMaterial(material) {
    if (!material) return;
    if (Array.isArray(material)) {
        material.forEach(disposeMaterial);
        return;
    }
    material.dispose?.();
}

function clearBathymetry() {
    [state.bathymetry.mesh, state.bathymetry.wireframe, state.bathymetry.referencePlane].forEach(object => {
        if (!object) return;
        object.geometry?.dispose?.();
        disposeMaterial(object.material);
        if (object.parent) object.parent.remove(object);
    });
    state.bathymetry.mesh = null;
    state.bathymetry.wireframe = null;
    state.bathymetry.referencePlane = null;
    state.bathymetry.clipPlane = null;
    state.bathymetry.data = null;
    updateBathymetryLegend(null);
}

function renderBathymetry(sceneData) {
    clearBathymetry();
    const data = bathymetryField(sceneData);
    state.bathymetry.data = data;
    if (!data) {
        applyBathymetryVisibility();
        updateBathymetryControlsSummary();
        return;
    }

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const geometry = new THREE.PlaneGeometry(data.width, data.depth, data.segmentsX, data.segmentsZ);
    geometry.rotateX(-Math.PI / 2);

    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 3);
    for (let index = 0; index < position.count; index += 1) {
        const localX = position.getX(index);
        const localZ = position.getZ(index);
        const worldX = data.centerX + localX;
        const worldZ = data.centerZ + localZ;
        const depthValue = bathymetryDepthAt(worldX, worldZ, data.samples);
        const normalized = (depthValue - data.minDepth) / Math.max(1, data.maxDepth - data.minDepth);
        const color = bathymetryColor(normalized);
        position.setY(index, -depthValue * data.verticalScale);
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
    }
    position.needsUpdate = true;
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const terrainMaterial = new THREE.MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        clippingPlanes: [clipPlane]
    });
    const terrainMesh = new THREE.Mesh(geometry, terrainMaterial);
    terrainMesh.position.set(data.centerX, 0, data.centerZ);
    terrainMesh.renderOrder = 0;

    const wireframe = new THREE.LineSegments(
        new THREE.WireframeGeometry(geometry),
        new THREE.LineBasicMaterial({
            color: "#0f172a",
            transparent: true,
            opacity: 0.18,
            clippingPlanes: [clipPlane]
        })
    );
    wireframe.position.copy(terrainMesh.position);
    wireframe.renderOrder = 1;

    const referencePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(data.width, data.depth),
        new THREE.MeshBasicMaterial({
            color: "#dbeafe",
            transparent: true,
            opacity: 0.08,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    referencePlane.rotation.x = -Math.PI / 2;
    referencePlane.position.set(data.centerX, 0, data.centerZ);
    referencePlane.renderOrder = 2;

    state.root.add(terrainMesh);
    state.root.add(wireframe);
    state.root.add(referencePlane);
    state.bathymetry.mesh = terrainMesh;
    state.bathymetry.wireframe = wireframe;
    state.bathymetry.referencePlane = referencePlane;
    state.bathymetry.clipPlane = clipPlane;
    if (bathymetrySeaLevel) {
        bathymetrySeaLevel.min = `${-Math.ceil(data.maxDepth)}`;
        bathymetrySeaLevel.max = "24";
        bathymetrySeaLevel.value = `${clamp(state.bathymetry.seaLevelOffset, -Math.ceil(data.maxDepth), 24)}`;
    }

    updateBathymetryLegend(data);
    applyBathymetrySeaLevel(Number(bathymetrySeaLevel?.value ?? state.bathymetry.seaLevelOffset));
    applyBathymetryVisibility();
}

function fleetFromSceneData(sceneData) {
    const own = sceneData?.ownShip;
    if (!own) {
        return [makeShipData(0, true), ...Array.from({ length: 5 }, (_, index) => makeShipData(index + 1, false))];
    }
    const referenceOwnShip = sceneReferenceOwnShip(sceneData) || own;
    const ownTypeCode = typeCodeFromShipType(own.shipType || "客轮", 2);
    const ships = [{
        id: 0,
        sourceId: own.id,
        isOwn: true,
        name: "本船",
        typeCode: ownTypeCode,
        typeName: shipTypes.find(type => type.code === ownTypeCode).name,
        speed: Number(own.speed || 0),
        heading: Number(own.heading || 0),
        mmsi: "OWN-SHIP",
        position: positionFromGeo(own, referenceOwnShip),
        draft: Number(own.draft || 0),
        raw: own
    }];

    (sceneData.targets || []).forEach((target, index) => {
        const typeCode = typeCodeFromShipType(target.shipType, index);
        ships.push({
            id: index + 1,
            sourceId: target.id,
            isOwn: false,
            name: target.name || shipNames[index % shipNames.length],
            typeCode,
            typeName: shipTypes.find(type => type.code === typeCode).name,
            speed: Number(target.speed || 0),
            heading: Number(target.heading || 0),
            mmsi: target.mmsi || `413${String(index + 1).padStart(6, "0")}`,
            position: positionFromGeo(target, referenceOwnShip),
            draft: Number(target.draft || 0),
            raw: target
        });
    });
    return ships;
}

function targetDistance(target) {
    return state.ownShip.position.distanceTo(target.position);
}

function analyzeCurrentSituation() {
    if (!state.ownShip) return [];
    const targets = state.ships.filter(ship => !ship.isOwn);
    const conditions = [];
    const nearTargets = targets.filter(target => targetDistance(target) <= warningDistanceMeters);

    const headonTargets = targets.filter(target => {
        const bearing = Math.abs(relativeBearing(target));
        return targetDistance(target) <= 430 && bearing <= 28 && angleDifference(state.ownShip.heading, target.heading) >= 135;
    });
    if (headonTargets.length) {
        conditions.push({ id: "headon", name: conditionDefinitions.headon, targetIds: headonTargets.map(target => target.id) });
    }

    const crossingTargets = targets.filter(target => {
        const bearing = Math.abs(relativeBearing(target));
        const headingDiff = angleDifference(state.ownShip.heading, target.heading);
        return targetDistance(target) <= 460 && bearing > 28 && bearing < 125 && headingDiff >= 45 && headingDiff <= 150;
    });
    if (crossingTargets.length) {
        conditions.push({ id: "crossing", name: conditionDefinitions.crossing, targetIds: crossingTargets.map(target => target.id) });
    }

    const overtakingTargets = targets.filter(target => {
        const bearing = Math.abs(relativeBearing(target));
        return targetDistance(target) <= 390 && bearing <= 42 && angleDifference(state.ownShip.heading, target.heading) <= 42 && state.ownShip.speed > target.speed + 1.8;
    });
    if (overtakingTargets.length) {
        conditions.push({ id: "overtaking", name: conditionDefinitions.overtaking, targetIds: overtakingTargets.map(target => target.id) });
    }

    const nearshoreTargets = targets.filter(target => {
        return targetDistance(target) <= 380 && (target.typeCode === "fishing" || state.ownShip.typeCode === "fishing");
    });
    if (nearshoreTargets.length) {
        conditions.push({ id: "nearshore", name: conditionDefinitions.nearshore, targetIds: nearshoreTargets.map(target => target.id) });
    }

    const bridgeTargets = targets.filter(target => {
        return Math.abs(target.position.x - state.ownShip.position.x) <= 95 && targetDistance(target) <= 430;
    });
    if (bridgeTargets.length >= 2 || bridgeTargets.some(target => targetDistance(target) <= warningDistanceMeters)) {
        conditions.push({ id: "bridge", name: conditionDefinitions.bridge, targetIds: bridgeTargets.map(target => target.id) });
    }

    if (targets.length >= 7 || nearTargets.length >= 3) {
        conditions.push({ id: "dense", name: conditionDefinitions.dense, targetIds: (nearTargets.length >= 3 ? nearTargets : targets).map(target => target.id) });
    }

    return conditions;
}

function createLabel(ship, model) {
    const label = document.createElement("div");
    label.className = `ship-label${ship.isOwn ? " own" : ""}`;
    label.dataset.kind = "ship";
    label.innerHTML = shipLabelMarkup(ship);
    state.labelLayer.appendChild(label);
    state.labels.push({ element: label, model, offset: model.userData.labelOffset.clone(), ship });
}

function createDistanceLabel() {
    const label = document.createElement("div");
    label.className = "distance-label";
    label.dataset.kind = "distance";
    state.labelLayer.appendChild(label);
    return label;
}

function createDistanceLink(ownModel, targetModel) {
    const start = ownModel.position.clone();
    const end = targetModel.position.clone();
    const distanceMeters = start.distanceTo(end);
    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const style = distanceLinkStyle(distanceMeters);
    const material = new THREE.LineDashedMaterial({
        color: style.color,
        dashSize: style.dashSize,
        gapSize: style.gapSize,
        transparent: true,
        opacity: style.opacity,
        linewidth: style.lineWidth,
        depthTest: false
    });
    const line = new THREE.Line(geometry, material);
    line.computeLineDistances();
    line.renderOrder = 5;
    state.root.add(line);

    const label = createDistanceLabel();
    label.textContent = formatDistance(distanceMeters);
    const link = {
        line,
        label,
        ownModel,
        targetModel,
        lastDisplayedDistance: distanceMeters,
        lastColor: style.color,
        lastStyleKey: style.className
    };
    label.classList.toggle("risk", style.className === "risk");
    label.classList.toggle("warning", style.className === "warning");
    state.distanceLinks.push(link);
    return link;
}

function createCriticalMarker(targetModel) {
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({
        map: createCriticalTexture(),
        color: "#ff2d2d",
        transparent: true,
        opacity: 0.95,
        depthTest: false
    }));
    marker.position.copy(targetModel.userData.labelOffset.clone().multiplyScalar(0.58)).add(new THREE.Vector3(18, 0, 0));
    marker.scale.set(24, 24, 1);
    marker.renderOrder = 20;
    targetModel.add(markExcludedFromCollision(marker));
    state.criticalMarkers.push(marker);
    return marker;
}

function clearCriticalMarkers() {
    state.criticalMarkers.forEach(marker => {
        if (marker.parent) marker.parent.remove(marker);
        marker.material.dispose();
    });
    state.criticalMarkers = [];
}

function createCriticalTexture() {
    if (state.criticalTexture) return state.criticalTexture;
    const markerCanvas = document.createElement("canvas");
    markerCanvas.width = 96;
    markerCanvas.height = 96;
    const context = markerCanvas.getContext("2d");
    const gradient = context.createRadialGradient(48, 48, 6, 48, 48, 44);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.28, "rgba(255,45,45,.98)");
    gradient.addColorStop(0.62, "rgba(255,45,45,.42)");
    gradient.addColorStop(1, "rgba(255,45,45,0)");
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(48, 48, 44, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "rgba(255,255,255,.95)";
    context.lineWidth = 5;
    context.beginPath();
    context.arc(48, 48, 18, 0, Math.PI * 2);
    context.stroke();
    state.criticalTexture = new THREE.CanvasTexture(markerCanvas);
    return state.criticalTexture;
}

function clearDynamicScene() {
    clearBathymetry();
    if (state.root) state.root.clear();
    state.labels.forEach(item => item.element.remove());
    state.distanceLinks.forEach(item => item.label.remove());
    state.labels = [];
    state.distanceLinks = [];
    state.criticalMarkers = [];
    state.alertShockwaves = [];
    state.ships = [];
    state.ownShip = null;
}

function ensurePredictionAlertLayer() {
    if (!sceneStage) return null;
    if (state.predictionAlertLayer) return state.predictionAlertLayer;

    const layer = document.createElement("div");
    layer.className = "prediction-alert-layer";
    layer.innerHTML = `
        <div class="prediction-alert-mask"></div>
        <div class="prediction-alert-frame"></div>
        <div class="prediction-alert-banner">
            <strong id="predictionAlertTitle">⚠ 预测态势：船体相撞</strong>
            <span id="predictionAlertMessage">预测播放过程中检测到两船模型发生物理重叠，请立即处置。</span>
        </div>
    `;
    sceneStage.appendChild(layer);
    state.predictionAlertLayer = layer;
    return layer;
}

function syncPredictionAlertLayer() {
    const layer = ensurePredictionAlertLayer();
    if (!layer) return;
    const alert = state.activePredictionAlert;
    layer.classList.toggle("active", Boolean(alert));
    layer.classList.toggle("extreme", alert?.severity === "extreme");
    const title = layer.querySelector("#predictionAlertTitle");
    const message = layer.querySelector("#predictionAlertMessage");
    if (title) title.textContent = alert?.title || "⚠ 预测态势：船体相撞";
    if (message) message.textContent = alert?.message || "预测播放过程中检测到两船模型发生物理重叠，请立即处置。";
}

function clearPredictionAlert() {
    state.activePredictionAlert = null;
    syncPredictionAlertLayer();
    if (state.sceneData && state.ownShip) {
        updatePanel(state.sceneData);
    }
}

function alertKey(alert) {
    if (!alert) return "";
    const shipIds = Array.isArray(alert.shipIds) ? alert.shipIds.slice().sort().join("+") : "";
    return `${alert.type}:${shipIds || alert.targetShipId || "scene"}:${alert.frameIndex}`;
}

function activatePredictionAlert(alert) {
    if (!alert) {
        clearPredictionAlert();
        return;
    }
    if (alertKey(state.activePredictionAlert) === alertKey(alert)) {
        state.activePredictionAlert = { ...state.activePredictionAlert, ...alert };
        syncPredictionAlertLayer();
        return;
    }
    state.activePredictionAlert = alert;
    syncPredictionAlertLayer();
    if (state.sceneData && state.ownShip) {
        updatePanel(state.sceneData);
    }
}

function withShipPose(ship, poseMode, callback) {
    if (!ship?.model) return null;
    const originalPosition = ship.model.position.clone();
    const originalHeading = ship.model.rotation.y;

    if (poseMode === "target" && ship.renderState) {
        ship.model.position.copy(ship.renderState.targetPosition);
        applyShipHeading(ship.model, ship.renderState.targetHeading);
    }

    ship.model.updateMatrixWorld(true);
    const result = callback();

    if (poseMode === "target" && ship.renderState) {
        ship.model.position.copy(originalPosition);
        ship.model.rotation.y = originalHeading;
        ship.model.updateMatrixWorld(true);
    }

    return result;
}

function tightenCollisionBox(box) {
    const center = box.getCenter(new THREE.Vector3());
    const halfSize = box.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(
        predictionCollisionSettings.boxTightenX * 0.5,
        predictionCollisionSettings.boxTightenY * 0.5,
        predictionCollisionSettings.boxTightenZ * 0.5
    ));
    return new THREE.Box3(center.clone().sub(halfSize), center.clone().add(halfSize));
}

function buildShipCollisionBox(ship, poseMode = "render") {
    return withShipPose(ship, poseMode, () => {
        const box = new THREE.Box3().makeEmpty();
        ship.model.traverse(node => {
            if (!node.isMesh || node.userData.excludeFromCollision || !node.geometry) return;
            if (!node.geometry.boundingBox) {
                node.geometry.computeBoundingBox();
            }
            box.union(node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld));
        });
        return box.isEmpty() ? null : tightenCollisionBox(box);
    });
}

function buildHardCollisionAlert(ownShip, targetShip, overlapBox, frameIndex, minute, poseMode) {
    return {
        type: "hard-collision",
        severity: "extreme",
        poseMode,
        frameIndex,
        minute,
        ownShipId: shipAlertId(ownShip),
        targetShipId: shipAlertId(targetShip),
        shipIds: [shipAlertId(ownShip), shipAlertId(targetShip)],
        impactPoint: overlapBox.getCenter(new THREE.Vector3()),
        title: "⚠ 预测态势：船体相撞",
        message: `${ownShip.name} 与 ${targetShip.name} 船体已发生碰撞，请立即复核推演。`
    };
}

function detectPredictionHardCollision(poseMode = "render", frameIndex = state.predictionFrameIndex) {
    if (!state.ownShip?.model) return null;
    const ownBox = buildShipCollisionBox(state.ownShip, poseMode);
    if (!ownBox) return null;

    const minute = state.predictionData?.frames?.[frameIndex]?.t ?? 0;
    let strongestCollision = null;

    state.ships.filter(ship => !ship.isOwn).forEach(targetShip => {
        const targetBox = buildShipCollisionBox(targetShip, poseMode);
        if (!targetBox || !ownBox.intersectsBox(targetBox)) return;

        const overlapBox = ownBox.clone().intersect(targetBox);
        if (overlapBox.isEmpty()) return;

        const overlapSize = overlapBox.getSize(new THREE.Vector3());
        const planarOverlap = overlapSize.x * overlapSize.z;
        if (overlapSize.y < predictionCollisionSettings.minVerticalOverlap || planarOverlap < predictionCollisionSettings.minPlanarOverlapSq) {
            return;
        }

        const collisionAlert = buildHardCollisionAlert(state.ownShip, targetShip, overlapBox, frameIndex, minute, poseMode);
        collisionAlert.overlapScore = planarOverlap * overlapSize.y;
        if (!strongestCollision || collisionAlert.overlapScore > strongestCollision.overlapScore) {
            strongestCollision = collisionAlert;
        }
    });

    return strongestCollision;
}

function shouldMaintainActivePredictionAlert(frameCollision) {
    return Boolean(state.activePredictionAlert && frameCollision && alertKey(state.activePredictionAlert) === alertKey(frameCollision));
}

function shouldClearPredictionAlertForFrame(frameCollision, source) {
    if (!state.activePredictionAlert) return false;
    if (!frameCollision) return true;
    if (source === "slider") return !shouldMaintainActivePredictionAlert(frameCollision);
    return false;
}

function monitorPredictionHardCollisionPlayback() {
    if (!state.playbackTimer || state.viewMode !== "prediction" || !state.predictionVisualAlertEnabled || state.activePredictionAlert) {
        return;
    }
    const collisionAlert = detectPredictionHardCollision("render");
    if (!collisionAlert) return;
    activatePredictionAlert(collisionAlert);
    stopPredictionPlayback();
}

function shipLabelMarkup(ship) {
    const renderState = ship.renderState;
    const displaySpeed = renderState ? renderState.speed : ship.speed;
    const displayHeading = renderState ? renderState.heading : ship.heading;
    const bathymetry = shipBathymetryMetrics(ship);
    const depthLine = bathymetry
        ? `<span>${bathymetry.clearance <= 0 ? "净深不足" : `船下净深 ${formatDepthPrecise(bathymetry.clearance)}`} · 水深 ${formatDepthPrecise(bathymetry.depth)}</span>`
        : "";
    return `
        <strong>${ship.name}</strong>
        <span>${ship.typeName}</span>
        <span>${displaySpeed.toFixed(1)} 节 · ${Math.round(displayHeading)}°</span>
        ${depthLine}
        <span>MMSI ${ship.mmsi}</span>
    `;
}

function updateShipLabel(item) {
    const nextMarkup = shipLabelMarkup(item.ship);
    if (item.lastMarkup === nextMarkup) return;
    item.element.innerHTML = nextMarkup;
    item.lastMarkup = nextMarkup;
}

function shipMotionKey(ship) {
    return `${ship.isOwn ? "own" : "target"}:${ship.sourceId ?? ship.id}`;
}

function captureShipSnapshots() {
    return new Map(state.ships.map(ship => {
        const renderState = ship.renderState;
        return [shipMotionKey(ship), {
            position: ship.model ? ship.model.position.clone() : ship.position.clone(),
            heading: normalizeHeading(renderState ? renderState.heading : ship.heading),
            speed: renderState ? renderState.speed : ship.speed
        }];
    }));
}

function shipTransitionDurationMs(startPosition, targetPosition, startSpeed, targetSpeed) {
    const distance = startPosition.distanceTo(targetPosition);
    const averageSpeed = Math.max(0, (startSpeed + targetSpeed) / 2);
    const distanceFactor = clamp(distance / 150, 0, 1);
    const speedFactor = clamp(averageSpeed / 20, 0, 1);
    return clamp(
        state.motionSettings.positionDurationMs + distanceFactor * 180 - speedFactor * 140,
        state.motionSettings.minDurationMs,
        state.motionSettings.maxDurationMs
    );
}

function applyShipHeading(model, heading) {
    model.rotation.y = -normalizeHeading(heading) * Math.PI / 180;
}

function recordShipMaterialState(model) {
    model.traverse(node => {
        if (!node.isMesh || !node.material) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach(material => {
            if (material.userData.baseAlertState) return;
            material.userData.baseAlertState = {
                emissive: material.emissive?.clone?.() || null,
                emissiveIntensity: material.emissiveIntensity ?? 0,
                opacity: material.opacity ?? 1,
                transparent: material.transparent || false
            };
        });
    });
}

function initializeShipRenderState(ship, previousSnapshot, instant = false) {
    const targetPosition = ship.position.clone();
    const targetHeading = normalizeHeading(ship.heading);
    const targetSpeed = Math.max(0, ship.speed);
    const canAnimate = state.motionEnhanced && previousSnapshot && !instant;
    const startPosition = canAnimate ? previousSnapshot.position.clone() : targetPosition.clone();
    const startHeading = canAnimate ? normalizeHeading(previousSnapshot.heading) : targetHeading;
    const startSpeed = canAnimate ? Math.max(0, previousSnapshot.speed) : targetSpeed;

    ship.renderState = {
        position: startPosition.clone(),
        heading: startHeading,
        speed: startSpeed,
        startPosition: startPosition.clone(),
        startHeading,
        startSpeed,
        targetPosition,
        targetHeading,
        targetSpeed,
        transitionStartedAt: performance.now(),
        transitionDurationMs: canAnimate ? shipTransitionDurationMs(startPosition, targetPosition, startSpeed, targetSpeed) : 0
    };

    ship.model.position.copy(startPosition);
    applyShipHeading(ship.model, startHeading);
}

function updateShipMotions(deltaSeconds) {
    if (!state.ships.length) return;
    const now = performance.now();

    state.ships.forEach(ship => {
        const renderState = ship.renderState;
        if (!ship.model || !renderState) return;

        if (!state.motionEnhanced || renderState.transitionDurationMs <= 0) {
            ship.model.position.copy(renderState.targetPosition);
            renderState.position.copy(renderState.targetPosition);
            renderState.heading = renderState.targetHeading;
            renderState.speed = renderState.targetSpeed;
            applyShipHeading(ship.model, renderState.heading);
            return;
        }

        const progress = clamp((now - renderState.transitionStartedAt) / renderState.transitionDurationMs, 0, 1);
        const eased = smoothStep(progress);
        renderState.position.lerpVectors(renderState.startPosition, renderState.targetPosition, eased);
        ship.model.position.copy(renderState.position);

        const desiredSpeed = lerp(renderState.startSpeed, renderState.targetSpeed, eased);
        const speedStep = Math.max(0.25, state.motionSettings.speedResponse * deltaSeconds);
        renderState.speed = moveValueToward(renderState.speed, desiredSpeed, speedStep);

        const pathVector = renderState.targetPosition.clone().sub(renderState.startPosition);
        const courseHeading = pathVector.lengthSq() > 1e-4 ? headingFromVector(pathVector) : renderState.targetHeading;
        const turnAmount = angleDifference(renderState.startHeading, renderState.targetHeading);
        const targetBlend = turnAmount > 10 ? 0.28 + eased * 0.62 : 0.52 + eased * 0.32;
        let desiredHeading = blendHeading(courseHeading, renderState.targetHeading, targetBlend);

        if (turnAmount > 12 && progress < 0.62) {
            const lagWeight = (1 - progress / 0.62) * clamp(turnAmount / 80, 0, 1) * state.motionSettings.turnLagFactor;
            desiredHeading = blendHeading(desiredHeading, renderState.startHeading, lagWeight);
        }

        const maxTurnRate = 18 + Math.max(renderState.speed, renderState.targetSpeed) * 0.95 + Math.min(turnAmount * 0.16, 10);
        renderState.heading = moveHeadingToward(renderState.heading, desiredHeading, maxTurnRate * deltaSeconds);

        const courseLagLimit = turnAmount > 10 && progress < 0.7
            ? Math.max(4, Math.min(state.motionSettings.maxCourseLagDeg, turnAmount * 0.28))
            : 6;
        const courseLag = shortestHeadingDelta(courseHeading, renderState.heading);
        if (Math.abs(courseLag) > courseLagLimit) {
            renderState.heading = normalizeHeading(courseHeading + Math.sign(courseLag) * courseLagLimit);
        }

        if (progress >= 1 && angleDifference(renderState.heading, renderState.targetHeading) <= 0.8) {
            renderState.heading = renderState.targetHeading;
        }

        applyShipHeading(ship.model, renderState.heading);
    });

    state.labels.forEach(updateShipLabel);
}

function boxOverlaps(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function placeLabelBox(kind, anchorX, anchorY, width, height, viewportWidth, viewportHeight, occupied) {
    const shipOffsets = [
        { left: anchorX - width / 2, top: anchorY - height - 18 },
        { left: anchorX - width / 2, top: anchorY + 14 },
        { left: anchorX + 16, top: anchorY - height / 2 },
        { left: anchorX - width - 16, top: anchorY - height / 2 },
        { left: anchorX - width / 2, top: anchorY - height - 42 }
    ];
    const distanceOffsets = [
        { left: anchorX - width / 2, top: anchorY - height / 2 },
        { left: anchorX - width / 2, top: anchorY - height - 14 },
        { left: anchorX + 12, top: anchorY - height / 2 },
        { left: anchorX - width - 12, top: anchorY - height / 2 },
        { left: anchorX - width / 2, top: anchorY + 10 }
    ];
    const candidates = kind === "distance" ? distanceOffsets : shipOffsets;

    for (const candidate of candidates) {
        const left = clamp(candidate.left, 8, Math.max(8, viewportWidth - width - 8));
        const top = clamp(candidate.top, 8, Math.max(8, viewportHeight - height - 8));
        const box = { left, top, right: left + width, bottom: top + height };
        if (occupied.some(item => boxOverlaps(item, box))) continue;
        occupied.push(box);
        return box;
    }
    return null;
}

function applyPredictionAlertToShip(ship, pulse) {
    const alertShipIds = state.activePredictionAlert?.shipIds || [];
    const highlighted = Boolean(state.activePredictionAlert && alertShipIds.includes(shipAlertId(ship)));
    if (!ship.model) return;

    ship.model.traverse(node => {
        if (!node.isMesh || !node.material) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach(material => {
            const baseState = material.userData.baseAlertState;
            if (!baseState) return;
            if (!highlighted) {
                if (baseState.emissive && material.emissive) material.emissive.copy(baseState.emissive);
                material.emissiveIntensity = baseState.emissiveIntensity;
                material.opacity = baseState.opacity;
                material.transparent = baseState.transparent;
                return;
            }

            if (material.emissive) {
                material.emissive.set("#ff1010");
            }
            material.emissiveIntensity = 0.72 + pulse * 1.12;
            material.opacity = Math.max(baseState.opacity * (0.84 + pulse * 0.18), 0.9);
            material.transparent = true;
        });
    });
}

function updatePredictionAlertEffects() {
    const pulse = 0.62 + (Math.sin(performance.now() * 0.09) + 1) * 0.28;
    state.ships.forEach(ship => applyPredictionAlertToShip(ship, pulse));

    state.alertShockwaves = state.alertShockwaves.filter(item => item.mesh?.parent);
    state.alertShockwaves.forEach((item, index) => {
        const elapsed = (performance.now() - item.startedAt) / 1000;
        const wave = (elapsed * 2.25 + index * 0.12) % 1;
        const scale = 1 + wave * 6.2;
        item.mesh.scale.set(scale, scale, scale);
        item.mesh.material.opacity = (1 - wave) * 0.9;
    });
}

function updateDistanceLinkGeometry(link) {
    const start = link.ownModel.position;
    const end = link.targetModel.position;
    const position = link.line.geometry.attributes.position;
    position.setXYZ(0, start.x, start.y, start.z);
    position.setXYZ(1, end.x, end.y, end.z);
    position.needsUpdate = true;
    link.line.geometry.computeBoundingSphere();
    link.line.computeLineDistances();

    const distanceMeters = start.distanceTo(end);
    const style = distanceLinkStyle(distanceMeters);
    if (style.className !== link.lastStyleKey) {
        link.line.material.color.set(style.color);
        link.line.material.opacity = style.opacity;
        link.line.material.dashSize = style.dashSize;
        link.line.material.gapSize = style.gapSize;
        link.line.material.linewidth = style.lineWidth;
        link.label.classList.toggle("risk", style.className === "risk");
        link.label.classList.toggle("warning", style.className === "warning");
        link.lastColor = style.color;
        link.lastStyleKey = style.className;
    } else if (style.color !== link.lastColor) {
        link.line.material.color.set(style.color);
        link.lastColor = style.color;
    }
    if (Math.abs(distanceMeters - link.lastDisplayedDistance) >= distanceTextThresholdMeters) {
        link.label.textContent = formatDistance(distanceMeters);
        link.lastDisplayedDistance = distanceMeters;
    }
    return {
        distanceMeters,
        midpoint: new THREE.Vector3(
            (start.x + end.x) / 2,
            Math.max(start.y, end.y) + 8,
            (start.z + end.z) / 2
        )
    };
}

function ensurePredictionControls() {
    if (predictionControls || !routeInfo) return predictionControls;
    predictionControls = document.createElement("div");
    predictionControls.className = "prediction-controls";
    predictionControls.innerHTML = `
        <div class="prediction-mode-tabs">
            <button class="secondary" type="button" data-prediction-mode="current">当前态势</button>
            <button class="primary" type="button" data-prediction-mode="prediction">预测态势</button>
        </div>
        <label class="prediction-slider-label">
            推演时间：<span id="predictionTimeText">0 min</span>
            <input id="predictionFrameSlider" type="range" min="0" max="0" value="0">
        </label>
        <label class="prediction-toggle-label">
            <input id="predictionVisualAlertToggle" type="checkbox" checked>
            预测态势硬碰撞视觉警报
        </label>
        <button class="secondary" type="button" id="predictionPlayButton">播放推演</button>
    `;
    routeInfo.parentElement.insertBefore(predictionControls, routeInfo);
    predictionControls.querySelectorAll("[data-prediction-mode]").forEach(button => {
        button.addEventListener("click", () => switchSituationMode(button.dataset.predictionMode));
    });
    predictionControls.querySelector("#predictionFrameSlider").addEventListener("input", event => {
        state.predictionFrameIndex = Number(event.target.value);
        showPredictionFrame(state.predictionFrameIndex, { source: "slider" });
    });
    predictionControls.querySelector("#predictionVisualAlertToggle").addEventListener("change", event => {
        state.predictionVisualAlertEnabled = event.target.checked;
        if (!state.predictionVisualAlertEnabled) {
            clearPredictionAlert();
        }
        updatePanel(state.sceneData);
    });
    predictionControls.querySelector("#predictionPlayButton").addEventListener("click", togglePredictionPlayback);
    return predictionControls;
}

function updatePredictionControls() {
    if (!state.predictionData) return;
    const controls = ensurePredictionControls();
    const frames = state.predictionData.frames || [];
    const slider = controls.querySelector("#predictionFrameSlider");
    const timeText = controls.querySelector("#predictionTimeText");
    const visualAlertToggle = controls.querySelector("#predictionVisualAlertToggle");
    slider.max = String(Math.max(0, frames.length - 1));
    slider.value = String(state.predictionFrameIndex);
    timeText.textContent = `${frames[state.predictionFrameIndex]?.t ?? 0} min`;
    if (visualAlertToggle) visualAlertToggle.checked = state.predictionVisualAlertEnabled;
    controls.querySelectorAll("[data-prediction-mode]").forEach(button => {
        const active = button.dataset.predictionMode === state.viewMode;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
    });
}

function trajectoryMaterial(color, dashed = false, opacity = null) {
    if (dashed) {
        return new THREE.LineDashedMaterial({
            color,
            dashSize: 18,
            gapSize: 10,
            transparent: true,
            opacity: opacity ?? 0.88,
            depthTest: false
        });
    }
    return new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: opacity ?? 0.95,
        depthTest: false
    });
}

function createTrajectory(points, referenceOwnShip, color, dashed = false, y = 5, opacity = null) {
    if (!points || points.length < 2 || !referenceOwnShip) return null;
    const vectors = points.map(point => {
        const position = positionFromGeo(point, referenceOwnShip);
        position.y = y;
        return position;
    });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(vectors), trajectoryMaterial(color, dashed, opacity));
    if (dashed) line.computeLineDistances();
    line.renderOrder = 12;
    state.root.add(line);
    return line;
}

function trajectoryPointsFromMinute(points, minute) {
    if (!Array.isArray(points) || points.length < 2) return [];
    const startIndex = points.findIndex(point => (point.t ?? 0) >= minute);
    if (startIndex <= 0) return points.slice();
    return points.slice(startIndex - 1);
}

function createCollisionShockwave(point, severity = "extreme") {
    if (!point || !state.root) return null;
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(38, 44, 72),
        new THREE.MeshBasicMaterial({
            color: "#ff1414",
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide,
            depthTest: false
        })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(point);
    ring.position.y = Math.max(3, point.y + 3);
    ring.renderOrder = 16;
    state.root.add(markExcludedFromCollision(ring));
    state.alertShockwaves.push({ mesh: ring, severity, startedAt: performance.now() });
    return ring;
}

function addPredictionAlertOverlays(frame, trajectories) {
    const alert = state.activePredictionAlert;
    if (!alert) return;

    const startMinute = alert.minute ?? frame?.t ?? 0;
    const referenceOwnShip = sceneReferenceOwnShip(frame) || frame?.ownShip;
    const ownRiskPoints = trajectoryPointsFromMinute(trajectories.ownShip || [], startMinute);
    createTrajectory(ownRiskPoints, referenceOwnShip, "#ff4d4f", true, 8.3, 0.96);

    const targetTrajectory = (trajectories.targets || []).find(item => String(item.targetShipId) === String(alert.targetShipId));
    if (targetTrajectory) {
        createTrajectory(trajectoryPointsFromMinute(targetTrajectory.points, startMinute), referenceOwnShip, "#ff3b30", true, 7.8, 0.98);
    }

    if (alert.impactPoint) {
        createCollisionShockwave(alert.impactPoint, alert.severity);
    }
}

function addPredictionOverlays(frame) {
    if (!state.predictionData || !frame) return;
    const referenceOwnShip = sceneReferenceOwnShip(frame) || frame.ownShip;
    const trajectories = state.predictionData.trajectories || {};
    createTrajectory(trajectories.ownShip, referenceOwnShip, "#22d3ee", false, 7);
    (trajectories.targets || []).forEach((trajectory, index) => {
        createTrajectory(trajectory.points, referenceOwnShip, index % 2 ? "#93c5fd" : "#60a5fa", true, 6);
    });
    addPredictionAlertOverlays(frame, trajectories);

    const zones = state.predictionData.riskZones || [];
    zones.forEach(zone => {
        const ship = state.ownShip;
        if (!ship?.model) return;
        const radius = zone.radiusMeters || 260;
        const color = zone.level === "紧迫危险" ? "#ef4444" : "#f97316";
        const ring = new THREE.Mesh(
            new THREE.RingGeometry(radius * 0.95, radius, 72),
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthTest: false })
        );
        ring.rotation.x = -Math.PI / 2;
        const highlightOffset = ship.model.userData.highlightOffset || new THREE.Vector3(0, 1, 0);
        ring.position.set(highlightOffset.x, Math.max(2.5, highlightOffset.y + 1.2), highlightOffset.z);
        ring.renderOrder = 10;
        ship.model.add(markExcludedFromCollision(ring));
    });
}

function predictionSceneFromFrame(frame) {
    const recommendation = state.predictionData?.recommendation || {};
    return {
        scenario: {
            id: recommendation.id || 0,
            name: `预测态势：${recommendation.title || "OOW建议"}`,
            generatedAt: frame?.ownShip?.updatedAt || ""
        },
        environmentKey: state.environmentOverrideKey || state.environmentBaseKey,
        ownShip: frame.ownShip,
        targets: frame.targets || [],
        sensors: state.currentSceneData?.sensors || [],
        environmentObjects: state.currentSceneData?.environmentObjects || [],
        risks: frame.risks || [],
        tracks: state.currentSceneData?.tracks || []
    };
}

function showPredictionFrame(index = 0, options = {}) {
    if (!state.predictionData) return;
    const frames = state.predictionData.frames || [];
    if (!frames.length) return;
    state.predictionFrameIndex = clamp(index, 0, frames.length - 1);
    state.viewMode = "prediction";
    const frame = frames[state.predictionFrameIndex];
    const sceneSnapshot = predictionSceneFromFrame(frame);
    rebuildFleet(sceneSnapshot);

    const frameCollision = detectPredictionHardCollision("target", state.predictionFrameIndex);
    if (state.activePredictionAlert && frameCollision) {
        activatePredictionAlert(frameCollision);
    } else if (shouldClearPredictionAlertForFrame(frameCollision, options.source)) {
        clearPredictionAlert();
    }

    addPredictionOverlays(frame);
    updatePredictionControls();
}

function switchSituationMode(mode) {
    if (mode === "prediction") {
        showPredictionFrame(state.predictionFrameIndex, { source: "prediction-switch" });
        return;
    }
    state.viewMode = "current";
    stopPredictionPlayback();
    clearPredictionAlert();
    rebuildFleet(state.currentSceneData || state.sceneData);
    updatePredictionControls();
}

function stopPredictionPlayback() {
    if (state.playbackTimer) {
        clearInterval(state.playbackTimer);
        state.playbackTimer = null;
    }
    if (predictionControls) {
        const button = predictionControls.querySelector("#predictionPlayButton");
        if (button) button.textContent = "播放推演";
    }
}

function togglePredictionPlayback() {
    if (!state.predictionData) return;
    if (state.playbackTimer) {
        stopPredictionPlayback();
        return;
    }
    state.viewMode = "prediction";
    showPredictionFrame(state.predictionFrameIndex, { source: "playback-start", triggerAlert: true });
    if (state.activePredictionAlert) return;
    const button = predictionControls?.querySelector("#predictionPlayButton");
    if (button) button.textContent = "暂停推演";
    state.playbackTimer = setInterval(() => {
        const frames = state.predictionData.frames || [];
        if (!frames.length) return;
        const nextIndex = state.predictionFrameIndex + 1 >= frames.length ? 0 : state.predictionFrameIndex + 1;
        showPredictionFrame(nextIndex, { source: "playback", triggerAlert: true });
    }, 900);
}

function rebuildFleet(sceneData, options = {}) {
    const previousSnapshots = captureShipSnapshots();
    clearDynamicScene();
    state.sceneData = sceneData;
    renderSceneEnvironment(sceneData);
    applyEnvironmentCameraPreset(sceneData);
    renderBathymetry(sceneData);
    state.ships = fleetFromSceneData(sceneData);
    state.ownShip = state.ships.find(ship => ship.isOwn);

    let ownModel = null;
    const targetModels = [];
    state.ships.forEach(ship => {
        const model = createShipModel(ship);
        updateShipAnchors(model);
        ship.model = model;
        model.userData.shipId = shipAlertId(ship);
        recordShipMaterialState(model);
        initializeShipRenderState(ship, previousSnapshots.get(shipMotionKey(ship)), options.instant);
        state.root.add(model);
        createLabel(ship, model);
        if (ship.isOwn) {
            ownModel = model;
            model.add(markExcludedFromCollision(createOwnShipArrow(ship)));
            const ring = markExcludedFromCollision(new THREE.Mesh(
                new THREE.RingGeometry(42, 45, 64),
                new THREE.MeshBasicMaterial({ color: "#facc15", transparent: true, opacity: 0.8, side: THREE.DoubleSide })
            ));
            ring.rotation.x = -Math.PI / 2;
            ring.position.copy(model.userData.highlightOffset || new THREE.Vector3(0, 1, 0));
            model.add(ring);
        } else {
            targetModels.push(model);
        }
    });

    targetModels.forEach(targetModel => createDistanceLink(ownModel, targetModel));
    state.detectedConditions = analyzeCurrentSituation();
    if (!state.environmentBaseKey && !state.environmentOverrideKey) {
        if (state.detectedConditions.some(condition => condition.id === "nearshore")) {
            state.environmentBaseKey = "nearshore";
            state.lastEnvironmentPresetKey = "";
            renderSceneEnvironment(sceneData);
            applyEnvironmentCameraPreset(sceneData);
        } else if (state.detectedConditions.some(condition => condition.id === "bridge")) {
            state.environmentBaseKey = "bridge";
            state.lastEnvironmentPresetKey = "";
            renderSceneEnvironment(sceneData);
            applyEnvironmentCameraPreset(sceneData);
        }
    }
    if (!state.detectedConditions.some(condition => condition.id === state.activeConditionId)) {
        state.activeConditionId = state.detectedConditions[0]?.id || "";
    }
    renderConditionButtons();
    applyConditionFocus();
    updatePanel(sceneData);
}

function updatePanel(sceneData) {
    const own = state.ownShip;
    if (!own) return;
    const counts = shipTypes.map(type => `${type.name} ${state.ships.filter(ship => ship.typeCode === type.code).length}`).join(" / ");
    const activeCondition = state.detectedConditions.find(condition => condition.id === state.activeConditionId);
    const summary = state.predictionData?.summary;
    const predictionLine = state.viewMode === "prediction" && summary
        ? `<p>预测结果：${summary.riskTrend} / DCPA ${summary.minDcpaBefore} → ${summary.minDcpaAfter} nm / TCPA ${summary.minTcpaAfter} min</p>`
        : "";
    info.innerHTML = `
        <p>场景：${sceneData?.scenario?.name || "当前随机三维态势"}</p>
        <p>当前情况：${activeCondition ? activeCondition.name : "未识别到典型会遇"}</p>
        ${predictionLine}
        <p>船舶数量：${state.ships.length} 艘</p>
        <p>${counts}</p>
        <p>关键目标：${activeCondition ? activeCondition.targetIds.length : 0} 艘</p>
        <p>本船：黄色高亮 / ${own.typeName}</p>
    `;
    if (routeInfo) {
        const recommendation = state.predictionData?.recommendation;
        const depthSummary = state.bathymetry.data
            ? `水深图层：${state.bathymetry.enabled ? "已显示" : "已隐藏"} / ${formatDepthMeters(state.bathymetry.data.minDepth)} - ${formatDepthMeters(state.bathymetry.data.maxDepth)}`
            : "水深图层：当前场景缺少可用样点";
        routeInfo.innerHTML = `
            <p>本船航速：${own.speed} 节</p>
            <p>本船航向：${own.heading} deg</p>
            <p>${depthSummary}</p>
            ${recommendation ? `<p>预测态势硬碰撞视觉警报：${state.predictionVisualAlertEnabled ? "已开启" : "已关闭"}${state.activePredictionAlert ? ` / 当前警报：${state.activePredictionAlert.title}` : ""}</p>` : ""}
            ${recommendation ? `<p>预测建议：${recommendation.title} / 航向 ${recommendation.headingDelta > 0 ? "+" : ""}${recommendation.headingDelta}° / 航速 ${recommendation.speedDelta > 0 ? "+" : ""}${recommendation.speedDelta} 节</p>` : ""}
            <p>拖动画布旋转视角，滚轮缩放</p>
        `;
    }
    updatePredictionControls();
}

function updateLabels() {
    if (!state.camera || !state.renderer) return;
    state.labelUpdateTick = (state.labelUpdateTick + 1) % 2;
    if (state.labelUpdateTick !== 0) {
        return;
    }
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const entries = [];

    state.labels.forEach(item => {
        const world = item.model.localToWorld(item.offset.clone());
        const projected = world.project(state.camera);
        if (projected.z <= -1 || projected.z >= 1) {
            item.element.style.opacity = "0";
            return;
        }
        const x = (projected.x * 0.5 + 0.5) * width;
        const y = (-projected.y * 0.5 + 0.5) * height;
        if (x <= 12 || x >= width - 12 || y <= 12 || y >= height - 12) {
            item.element.style.opacity = "0";
            return;
        }
        entries.push({
            kind: "ship",
            element: item.element,
            x,
            y,
            depth: projected.z,
            priority: item.ship.isOwn ? 3 : (item.ship.critical ? 2.5 : 2),
            width: item.element.offsetWidth,
            height: item.element.offsetHeight
        });
    });

    state.distanceLinks.forEach(link => {
        const update = updateDistanceLinkGeometry(link);
        const projected = update.midpoint.project(state.camera);
        if (projected.z <= -1 || projected.z >= 1) {
            link.label.style.opacity = "0";
            return;
        }
        const x = (projected.x * 0.5 + 0.5) * width;
        const y = (-projected.y * 0.5 + 0.5) * height;
        if (x <= 10 || x >= width - 10 || y <= 10 || y >= height - 10) {
            link.label.style.opacity = "0";
            return;
        }
        entries.push({
            kind: "distance",
            element: link.label,
            x,
            y,
            depth: projected.z,
            priority: update.distanceMeters <= safetyDistanceMeters ? 1.9 : (update.distanceMeters <= warningDistanceMeters ? 1.4 : 1),
            width: link.label.offsetWidth,
            height: link.label.offsetHeight
        });
    });

    const occupied = [];
    entries.sort((a, b) => b.priority - a.priority || a.depth - b.depth);
    entries.forEach(entry => {
        const box = placeLabelBox(entry.kind, entry.x, entry.y, entry.width, entry.height, width, height, occupied);
        if (!box) {
            entry.element.style.opacity = "0";
            return;
        }
        entry.element.style.transform = `translate(${Math.round(box.left)}px, ${Math.round(box.top)}px)`;
        entry.element.style.opacity = "1";
        entry.element.style.zIndex = `${Math.round((1 - entry.depth) * 1000 + entry.priority * 100)}`;
    });

    const pulse = 0.84 + Math.sin(performance.now() * 0.006) * 0.16;
    state.criticalMarkers.forEach(marker => {
        marker.material.opacity = 0.72 + pulse * 0.24;
        marker.scale.setScalar(22 + pulse * 9);
    });
}

function initThree() {
    if (!window.THREE) {
        canvas.replaceWith(Object.assign(document.createElement("div"), {
            className: "viz-fallback",
            textContent: "Three.js 未加载，无法显示三维船模。"
        }));
        return false;
    }

    state.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    state.renderer.localClippingEnabled = true;
    state.renderer.shadowMap.enabled = false;
    if (THREE.SRGBColorSpace) {
        state.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if (THREE.sRGBEncoding) {
        state.renderer.outputEncoding = THREE.sRGBEncoding;
    }

    state.scene = new THREE.Scene();
    state.scene.background = new THREE.Color("#062234");
    state.scene.fog = new THREE.Fog("#062234", 650, 1450);

    state.camera = new THREE.PerspectiveCamera(48, 1, 1, 2400);
    state.target = new THREE.Vector3(0, 0, 0);

    state.scene.add(new THREE.HemisphereLight(0xb8defd, 0x071625, 1.35));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(340, 520, 260);
    state.scene.add(sun);

    createSea();
    state.root = new THREE.Group();
    state.scene.add(state.root);
    ensurePredictionAlertLayer();
    syncPredictionAlertLayer();

    state.labelLayer = document.createElement("div");
    state.labelLayer.className = "ship-label-layer";
    sceneStage.appendChild(state.labelLayer);

    bindControls();
    bindBathymetryControls();
    if (bathymetryToggle) bathymetryToggle.checked = state.bathymetry.enabled;
    if (bathymetrySeaLevel) bathymetrySeaLevel.value = String(state.bathymetry.seaLevelOffset);
    applyBathymetrySeaLevel(state.bathymetry.seaLevelOffset);
    resize();
    return true;
}

function updateCamera() {
    if (!state.camera || !state.target) return;
    const horizontal = Math.cos(state.phi) * state.radius;
    state.camera.position.set(
        Math.sin(state.theta) * horizontal,
        Math.sin(state.phi) * state.radius,
        Math.cos(state.theta) * horizontal
    );
    state.camera.lookAt(state.target);
}

function setCameraPose(target, position) {
    const delta = position.clone().sub(target);
    const radius = Math.max(1, delta.length());
    const horizontal = Math.max(1, Math.hypot(delta.x, delta.z));
    state.target.copy(target);
    state.radius = radius;
    state.theta = Math.atan2(delta.x, delta.z);
    state.phi = clamp(Math.atan2(delta.y, horizontal), 0.28, 1.18);
    updateCamera();
}

function bindControls() {
    canvas.addEventListener("pointerdown", event => {
        state.dragging = true;
        state.lastPointer = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", event => {
        if (!state.dragging) return;
        const dx = event.clientX - state.lastPointer.x;
        const dy = event.clientY - state.lastPointer.y;
        state.theta -= dx * 0.006;
        state.phi = clamp(state.phi + dy * 0.004, 0.28, 1.18);
        state.lastPointer = { x: event.clientX, y: event.clientY };
        updateCamera();
    });
    canvas.addEventListener("pointerup", event => {
        state.dragging = false;
        if (canvas.hasPointerCapture(event.pointerId)) {
            canvas.releasePointerCapture(event.pointerId);
        }
    });
    canvas.addEventListener("wheel", event => {
        event.preventDefault();
        state.radius = clamp(state.radius + event.deltaY * 0.42, 330, 1050);
        updateCamera();
    }, { passive: false });
}

function resize() {
    if (!state.renderer || !state.camera) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    state.renderer.setSize(width, height, false);
    state.camera.aspect = width / height;
    state.camera.updateProjectionMatrix();
    updateCamera();
    updateLabels();
}

async function loadScene() {
    let sceneData = null;
    try {
        const params = new URLSearchParams(location.search);
        const recommendationId = params.get("recommendation_id");
        const scenarioId = params.get("scenario_id");
        const sceneUrl = scenarioId ? `/api/visualization/scene?scenario_id=${encodeURIComponent(scenarioId)}` : "/api/scenarios/latest";
        const predictionUrl = recommendationId
            ? `/api/recommendations/predict?id=${encodeURIComponent(recommendationId)}`
            : "/api/recommendations/predict";

        state.predictionData = await fetch(predictionUrl).then(r => r.json());
        sceneData = await fetch(sceneUrl).then(r => r.json());
        if (!scenarioId && state.predictionData?.baseScene) {
            sceneData = state.predictionData.baseScene;
        }
        state.currentSceneData = sceneData;
        state.environmentBaseKey = detectEnvironmentKey(sceneData) || detectEnvironmentKeyFromPrediction(state.predictionData);
        state.environmentOverrideKey = "";
        state.lastEnvironmentPresetKey = "";
        rebuildFleet(sceneData);
        ensurePredictionControls();
        if (params.get("mode") === "prediction" || recommendationId) {
            showPredictionFrame(0);
        }
        return;
    } catch (error) {
        sceneData = { scenario: { name: "随机三维态势" } };
    }
    state.currentSceneData = sceneData;
    state.environmentBaseKey = detectEnvironmentKey(sceneData) || detectEnvironmentKeyFromPrediction(state.predictionData);
    state.environmentOverrideKey = "";
    state.lastEnvironmentPresetKey = "";
    rebuildFleet(sceneData);
}

function setActiveConditionButton() {
    if (!demoScenarioButtons) return;
    demoScenarioButtons.querySelectorAll("button[data-condition-id]").forEach(button => {
        const active = button.dataset.conditionId === state.activeConditionId;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
    });
}

function renderConditionButtons() {
    if (!demoScenarioButtons) return;
    if (!state.detectedConditions.length) {
        demoScenarioButtons.innerHTML = `<p class="muted-text">当前随机态势未识别到典型情景。</p>`;
        return;
    }
    demoScenarioButtons.innerHTML = state.detectedConditions.map(condition => `
        <button class="secondary" type="button" data-condition-id="${condition.id}">${condition.name}</button>
    `).join("");
    bindConditionButtons();
}

function applyConditionFocus() {
    clearCriticalMarkers();
    const condition = state.detectedConditions.find(item => item.id === state.activeConditionId);
    if (!condition) {
        updatePanel(state.sceneData);
        setActiveConditionButton();
        return;
    }
    state.ships.forEach(ship => {
        ship.critical = condition.targetIds.includes(ship.id);
        if (ship.critical && ship.model) {
            createCriticalMarker(ship.model);
        }
    });
    setActiveConditionButton();
    updatePanel(state.sceneData);
}

function activateCondition(conditionId) {
    if (!state.detectedConditions.some(condition => condition.id === conditionId)) return;
    const nextEnvironmentOverride = conditionId === "nearshore" || conditionId === "bridge" ? conditionId : "";
    const previousEnvironmentKey = sceneEnvironmentKey(state.sceneData || state.currentSceneData || {});
    state.activeConditionId = conditionId;
    state.environmentOverrideKey = nextEnvironmentOverride;
    const nextEnvironmentKey = sceneEnvironmentKey(state.sceneData || state.currentSceneData || {});
    if (state.viewMode !== "prediction" && (previousEnvironmentKey !== nextEnvironmentKey) && (state.currentSceneData || state.sceneData)) {
        state.lastEnvironmentPresetKey = "";
        rebuildFleet(state.currentSceneData || state.sceneData, { instant: true });
        return;
    }
    applyConditionFocus();
}

function bindConditionButtons() {
    if (!demoScenarioButtons) return;
    demoScenarioButtons.querySelectorAll("button[data-condition-id]").forEach(button => {
        if (button.dataset.bound === "true") return;
        button.dataset.bound = "true";
        button.addEventListener("click", () => {
            activateCondition(button.dataset.conditionId);
        });
    });
    setActiveConditionButton();
}

async function loadScenarioHistory() {
    if (!scenarioSelect) return;
    const params = new URLSearchParams(location.search);
    const currentId = params.get("scenario_id") || "";
    try {
        const scenarios = await fetch("/api/scenarios").then(r => r.json());
        scenarioSelect.innerHTML = [
            `<option value="">当前最新态势</option>`,
            ...scenarios.map(item => `<option value="${item.id}">#${item.id} ${item.scenarioName} / ${item.roleType} / ${item.username} / ${item.createdAt}</option>`)
        ].join("");
        scenarioSelect.value = currentId;
    } catch (error) {
        scenarioSelect.innerHTML = `<option value="">当前最新态势</option>`;
    }
}

function animate() {
    if (state.renderer && state.scene && state.camera) {
        const now = performance.now();
        const deltaSeconds = state.lastAnimationTime ? Math.min(0.05, (now - state.lastAnimationTime) / 1000) : 0.016;
        state.lastAnimationTime = now;
        updateShipMotions(deltaSeconds);
        updateBathymetryVisualState();
        monitorPredictionHardCollisionPlayback();
        updatePredictionAlertEffects();
        state.renderer.render(state.scene, state.camera);
        updateLabels();
    }
    requestAnimationFrame(animate);
}

if (scenarioSelect) {
    scenarioSelect.addEventListener("change", () => {
        const id = scenarioSelect.value;
        location.href = id ? `/visualization?scenario_id=${encodeURIComponent(id)}` : "/visualization";
    });
}

window.addEventListener("resize", resize);

if (initThree()) {
    loadScenarioHistory();
    loadScene();
    animate();
}
