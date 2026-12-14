/* =========================================================
   SILVERSTAR BASKETBALL LAB PRO
   MAIN APPLICATION
   VERSION 1.0
========================================================= */

"use strict";

/* =========================================================
   01. 기본 유틸리티
========================================================= */

const $ = id => document.getElementById(id);

const $$ = selector => [
    ...document.querySelectorAll(selector)
];

const clamp = (value, min, max) =>
    Math.max(min, Math.min(max, value));

const uid = () =>
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const clone = value => structuredClone(value);

const now = () => new Date().toISOString();

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

function formatDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "-";

    return new Intl.DateTimeFormat("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
    }).format(date);
}

function formatTime(seconds = 0, precise = false) {
    if (!Number.isFinite(seconds)) return "00:00";

    seconds = Math.max(0, seconds);

    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const fraction = Math.floor((seconds % 1) * 100);

    return (
        String(minutes).padStart(2, "0") +
        ":" +
        String(secs).padStart(2, "0") +
        (precise
            ? "." + String(fraction).padStart(2, "0")
            : "")
    );
}

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function setText(id, value) {
    const element = $(id);

    if (element) {
        element.textContent = String(value ?? "");
    }
}

function refreshIcons() {
    window.lucide?.createIcons();
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");

    a.href = url;
    a.download = filename;

    document.body.appendChild(a);

    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function downloadJSON(data, filename) {
    downloadBlob(
        new Blob(
            [JSON.stringify(data, null, 2)],
            { type: "application/json;charset=utf-8" }
        ),
        filename
    );
}

/* =========================================================
   02. 알림 시스템
========================================================= */

function toast(message, type = "info", duration = 3000) {
    const element = document.createElement("div");

    element.className = `toast ${type}`;
    element.textContent = message;

    $("toastContainer").appendChild(element);

    setTimeout(() => {
        element.classList.add("removing");

        setTimeout(() => element.remove(), 250);
    }, duration);
}

function showError(title, message, error = null) {
    setText("errorTitle", title);
    setText("errorMessage", message);

    setText(
        "errorDetails",
        error?.message ?? String(error ?? "")
    );

    const dialog = $("errorDialog");

    if (!dialog.open) {
        dialog.showModal();
    }

    if (error) console.error(error);
}

function loading(message = "처리 중입니다.", progress = 0) {
    $("loadingScreen").hidden = false;

    setText("loadingMessage", message);

    $("loadingProgress").style.width =
        `${clamp(progress, 0, 100)}%`;
}

function hideLoading() {
    $("loadingScreen").hidden = true;
}

function confirmAction(title, message) {
    return new Promise(resolve => {
        const dialog = $("confirmDialog");

        setText("confirmTitle", title);
        setText("confirmMessage", message);

        function finish(result) {
            dialog.removeEventListener("cancel", cancel);

            $("confirmAccept").onclick = null;
            $("confirmCancel").onclick = null;

            dialog.close();

            resolve(result);
        }

        function cancel(event) {
            event.preventDefault();
            finish(false);
        }

        $("confirmAccept").onclick = () => finish(true);
        $("confirmCancel").onclick = () => finish(false);

        dialog.addEventListener("cancel", cancel);
        dialog.showModal();
    });
}

/* =========================================================
   03. 농구 동작 분류
========================================================= */

const CATEGORIES = {
    shooting: {
        name: "슈팅",
        icon: "target",
        motions: [
            "자유투",
            "점프슛",
            "3점슛",
            "미드레인지",
            "페이드어웨이",
            "스텝백 슛",
            "풀업 점퍼",
            "턴어라운드 슛",
            "플로터",
            "뱅크슛",
            "훅슛",
            "캐치앤슛"
        ]
    },

    finishing: {
        name: "레이업·골밑",
        icon: "arrow-up-right",
        motions: [
            "오른손 레이업",
            "왼손 레이업",
            "리버스 레이업",
            "유로스텝",
            "파워 레이업",
            "덩크",
            "투핸드 덩크",
            "핑거롤"
        ]
    },

    dribbling: {
        name: "드리블",
        icon: "move",
        motions: [
            "기본 드리블",
            "크로스오버",
            "비하인드백",
            "레그스루",
            "인앤아웃",
            "헤지테이션",
            "스핀무브",
            "더블 크로스오버",
            "드리블 돌파",
            "리트리트 드리블"
        ]
    },

    passing: {
        name: "패스",
        icon: "send",
        motions: [
            "체스트 패스",
            "바운드 패스",
            "오버헤드 패스",
            "원핸드 패스",
            "베이스볼 패스",
            "노룩 패스",
            "킥아웃 패스",
            "앨리웁 패스"
        ]
    },

    defense: {
        name: "수비",
        icon: "shield",
        motions: [
            "기본 수비 자세",
            "사이드 스텝",
            "클로즈아웃",
            "백페달",
            "샷 블록",
            "스틸 동작",
            "헬프 디펜스",
            "스위치 수비"
        ]
    },

    rebound: {
        name: "리바운드",
        icon: "arrow-up",
        motions: [
            "공격 리바운드",
            "수비 리바운드",
            "박스아웃",
            "원핸드 리바운드",
            "투핸드 리바운드"
        ]
    },

    footwork: {
        name: "풋워크",
        icon: "footprints",
        motions: [
            "점프스톱",
            "스트라이드 스톱",
            "피벗",
            "잽스텝",
            "드롭스텝",
            "스핀 스텝",
            "트리플 스렛",
            "컷인",
            "V컷",
            "백도어 컷"
        ]
    },

    post: {
        name: "포스트 플레이",
        icon: "rotate-3d",
        motions: [
            "포스트업",
            "백다운",
            "포스트 턴",
            "드림셰이크",
            "업앤언더"
        ]
    },

    agility: {
        name: "민첩성",
        icon: "zap",
        motions: [
            "가속",
            "감속",
            "방향 전환",
            "급정지",
            "점프",
            "착지"
        ]
    }
};

/* =========================================================
   04. 측정 지표
========================================================= */

const METRICS = {
    shoulder: "어깨 관절각",
    elbow: "팔꿈치 관절각",
    wrist: "손목 관절각",
    hip: "고관절 각도",
    knee: "무릎 관절각",
    ankle: "발목 관절각",

    trunk: "몸통 기울기",
    center: "신체 중심 이동 추정",
    symmetry: "좌우 대칭성",
    stance: "스탠스 너비",

    releaseAngle: "릴리스 각도 추정",
    releaseHeight: "릴리스 높이 추정",
    releaseTime: "릴리스 시간",

    ballPath: "농구공 궤적",
    wristPath: "손목 궤적",
    hipPath: "고관절 궤적",
    anklePath: "발목 궤적",

    jumpHeight: "점프 높이 추정",
    landing: "착지 균형",
    contactTime: "지면 접촉 시간 추정",

    dribbleHeight: "드리블 높이",
    dribbleTempo: "드리블 템포",

    lateralSpeed: "좌우 이동 속도",
    movementSpeed: "이동 속도",
    angularVelocity: "관절각속도",

    rotation: "몸통 회전 추정",
    rhythm: "동작 리듬",
    consistency: "반복 동작 일관성",
    stepLength: "보폭 추정",
    stepFrequency: "스텝 빈도",
    phaseDuration: "동작 구간 시간"
};

const MOTION_PROFILES = {
    shooting: {
        metrics: [
            "shoulder", "elbow", "wrist",
            "hip", "knee", "ankle",
            "trunk", "center", "symmetry",
            "releaseAngle", "releaseHeight",
            "releaseTime", "ballPath",
            "wristPath", "landing",
            "angularVelocity", "rhythm"
        ],
        view: "right",
        phases: [
            "준비",
            "무릎 굽힘",
            "상승",
            "릴리스",
            "팔로스루",
            "착지"
        ],
        guide: "측면에서 전신과 농구공의 이동 경로가 보이도록 촬영하세요."
    },

    finishing: {
        metrics: [
            "shoulder", "elbow", "wrist",
            "hip", "knee", "ankle",
            "center", "stepLength",
            "jumpHeight", "landing",
            "releaseAngle", "ballPath"
        ],
        view: "diagonal",
        phases: [
            "접근",
            "스텝",
            "도약",
            "마무리",
            "착지"
        ],
        guide: "마지막 두 스텝과 도약, 착지까지 포함해 촬영하세요."
    },

    dribbling: {
        metrics: [
            "elbow", "wrist", "hip",
            "knee", "ankle", "trunk",
            "center", "stance", "ballPath",
            "dribbleHeight", "dribbleTempo",
            "lateralSpeed", "wristPath"
        ],
        view: "front",
        phases: [
            "준비",
            "공 하강",
            "바닥 접촉",
            "공 상승",
            "방향 전환"
        ],
        guide: "정면에서 양손과 양발, 농구공이 모두 보이도록 촬영하세요."
    },

    passing: {
        metrics: [
            "shoulder", "elbow", "wrist",
            "trunk", "rotation", "center",
            "ballPath", "wristPath",
            "releaseTime", "angularVelocity"
        ],
        view: "diagonal",
        phases: [
            "준비",
            "체중 이동",
            "팔 뻗기",
            "릴리스",
            "마무리"
        ],
        guide: "팔을 뻗는 방향과 공이 손에서 떨어지는 장면을 포함하세요."
    },

    defense: {
        metrics: [
            "hip", "knee", "ankle",
            "trunk", "center", "stance",
            "symmetry", "lateralSpeed",
            "stepFrequency", "hipPath"
        ],
        view: "front",
        phases: [
            "준비",
            "이동 시작",
            "측면 이동",
            "정지",
            "자세 회복"
        ],
        guide: "정면에서 좌우 이동 공간을 충분히 확보하세요."
    },

    rebound: {
        metrics: [
            "shoulder", "elbow", "hip",
            "knee", "ankle", "center",
            "jumpHeight", "landing",
            "symmetry", "contactTime"
        ],
        view: "front",
        phases: [
            "준비",
            "도약 준비",
            "점프",
            "공 확보",
            "착지"
        ],
        guide: "점프 최고점에서도 손이 화면 밖으로 벗어나지 않게 촬영하세요."
    },

    footwork: {
        metrics: [
            "hip", "knee", "ankle",
            "center", "stance", "rotation",
            "anklePath", "stepLength",
            "stepFrequency", "symmetry"
        ],
        view: "front",
        phases: [
            "준비",
            "체중 이동",
            "스텝",
            "지지",
            "회복"
        ],
        guide: "발의 위치와 이동 방향이 명확하게 보이도록 촬영하세요."
    },

    post: {
        metrics: [
            "shoulder", "hip", "knee",
            "ankle", "trunk", "rotation",
            "center", "stance", "hipPath"
        ],
        view: "diagonal",
        phases: [
            "준비",
            "중심 이동",
            "회전",
            "마무리",
            "회복"
        ],
        guide: "상체 회전과 발의 지지 위치가 동시에 보이도록 촬영하세요."
    },

    agility: {
        metrics: [
            "hip", "knee", "ankle",
            "trunk", "center", "movementSpeed",
            "stepLength", "stepFrequency",
            "contactTime", "landing",
            "angularVelocity"
        ],
        view: "right",
        phases: [
            "준비",
            "이동 시작",
            "최대 움직임",
            "감속",
            "회복"
        ],
        guide: "이동 시작부터 종료까지 고정된 카메라로 촬영하세요."
    }
};

const MOTION_OVERRIDES = {
    "자유투": {
        phases: [
            "준비", "무릎 굽힘",
            "상승", "릴리스", "팔로스루"
        ],
        remove: ["landing"]
    },

    "점프슛": {
        add: ["jumpHeight", "contactTime"]
    },

    "3점슛": {
        add: ["jumpHeight", "phaseDuration"]
    },

    "페이드어웨이": {
        add: ["jumpHeight", "hipPath", "rotation"]
    },

    "스텝백 슛": {
        add: ["stepLength", "movementSpeed", "anklePath"]
    },

    "풀업 점퍼": {
        add: ["movementSpeed", "jumpHeight"]
    },

    "턴어라운드 슛": {
        add: ["rotation", "anklePath"]
    },

    "오른손 레이업": {
        hand: "right"
    },

    "왼손 레이업": {
        hand: "left"
    },

    "유로스텝": {
        add: ["lateralSpeed", "anklePath"]
    },

    "크로스오버": {
        add: ["symmetry", "hipPath"]
    },

    "스핀무브": {
        add: ["rotation", "angularVelocity"]
    },

    "샷 블록": {
        add: ["jumpHeight", "landing", "shoulder"]
    },

    "박스아웃": {
        add: ["stance", "rotation"]
    },

    "피벗": {
        add: ["angularVelocity"]
    },

    "점프": {
        add: ["jumpHeight", "symmetry"]
    },

    "착지": {
        add: ["symmetry", "stance"],
        phases: ["공중", "초기 접촉", "충격 흡수", "안정화"]
    }
};

const MOTIONS = Object.entries(CATEGORIES).flatMap(
    ([category, group]) =>
        group.motions.map((name, index) => {
            const profile = MOTION_PROFILES[category];
            const override = MOTION_OVERRIDES[name] ?? {};

            const metrics = [
                ...new Set([
                    ...profile.metrics,
                    ...(override.add ?? [])
                ])
            ].filter(
                metric => !(override.remove ?? []).includes(metric)
            );

            return {
                id: `${category}-${index + 1}`,
                name,
                category,
                categoryName: group.name,
                icon: group.icon,

                metrics,

                view: override.view ?? profile.view,
                hand: override.hand ?? null,
                phases: override.phases ?? profile.phases,
                guide: profile.guide
            };
        })
);

if (MOTIONS.length !== 72) {
    throw new Error("농구 동작 데이터 개수를 확인하세요.");
}

/* =========================================================
   05. 프로그램 상태
========================================================= */

const DEFAULT_SETTINGS = {
    defaultCamera: "environment",
    cameraQuality: "1080",
    analysisRate: "30",
    countdownSeconds: "3",

    autoSave: true,
    autoCapture: true,
    voiceGuide: false,
    lowPowerMode: false,

    skeletonColor: "#00d9ff",
    jointColor: "#ffffff",
    ballPathColor: "#ff843d",

    lineThickness: "4",
    jointRadius: "6",

    poseModel: "full",
    confidenceThreshold: "0.6",
    smoothingLevel: "0.5",

    showSkeleton: true,
    showJoints: true,
    showAngles: true,
    showCenter: true,
    showBall: true,
    showShotPath: true,
    showWristPath: false,
    showHipPath: false,
    showAnklePath: false,
    showGrid: false
};

const state = {
    page: "dashboard",

    players: [],
    records: [],

    activePlayerId: "",
    selectedMotionId: "",

    favorites: [],
    recentMotions: [],
    customMotions: [],

    category: "all",

    settings: { ...DEFAULT_SETTINGS },

    stream: null,
    cameraFacing: "environment",
    cameraRequest: 0,

    source: null,

    recorder: null,
    recordingChunks: [],

    analysisResult: null,
    comparisonResult: null,

    videoURLs: {},

    videos: {
        main: $("analysisVideo"),
        A: $("compareVideoA"),
        B: $("compareVideoB")
    },

    sync: {
        offsetA: 0,
        offsetB: 0,
        playing: false,
        raf: null
    },

    undoStack: [],
    redoStack: [],

    analysis: null,
    report: null,

    initialized: false,
    busy: false
};

function allMotions() {
    return [...MOTIONS, ...state.customMotions];
}

function selectedMotion() {
    return allMotions().find(
        motion => motion.id === state.selectedMotionId
    ) ?? null;
}

function activePlayer() {
    return state.players.find(
        player => player.id === state.activePlayerId
    ) ?? null;
}

/* =========================================================
   06. IndexedDB 데이터베이스
========================================================= */

const DB_NAME = "SilverstarBasketballLabPro";
const DB_VERSION = 1;

let database = null;

function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = event => {
            const db = event.target.result;

            if (!db.objectStoreNames.contains("data")) {
                db.createObjectStore("data");
            }

            if (!db.objectStoreNames.contains("videos")) {
                db.createObjectStore("videos");
            }
        };

        request.onsuccess = () => {
            database = request.result;

            database.onversionchange = () => {
                database.close();
            };

            resolve(database);
        };

        request.onerror = () => reject(request.error);

        request.onblocked = () => {
            toast("다른 탭을 닫고 다시 실행해주세요.", "warning");
        };
    });
}

function dbOperation(store, mode, operation) {
    return new Promise((resolve, reject) => {
        if (!database) {
            reject(new Error("데이터베이스 연결 실패"));
            return;
        }

        const transaction = database.transaction(store, mode);
        const objectStore = transaction.objectStore(store);

        let request;

        try {
            request = operation(objectStore);
        } catch (error) {
            reject(error);
            return;
        }

        transaction.oncomplete = () => {
            resolve(request?.result);
        };

        transaction.onabort = () => {
            reject(transaction.error ?? new Error("저장 작업 취소"));
        };

        transaction.onerror = () => {
            reject(transaction.error);
        };
    });
}

const dbGet = (key, store = "data") =>
    dbOperation(
        store,
        "readonly",
        objectStore => objectStore.get(key)
    );

const dbSet = (key, value, store = "data") =>
    dbOperation(
        store,
        "readwrite",
        objectStore => objectStore.put(value, key)
    );

const dbDelete = (key, store = "data") =>
    dbOperation(
        store,
        "readwrite",
        objectStore => objectStore.delete(key)
    );

function persistentData() {
    return {
        version: 1,
        savedAt: now(),

        players: state.players,
        records: state.records,

        activePlayerId: state.activePlayerId,
        selectedMotionId: state.selectedMotionId,

        favorites: state.favorites,
        recentMotions: state.recentMotions,
        customMotions: state.customMotions,

        settings: state.settings
    };
}

let saveQueue = Promise.resolve();

function saveData() {
    const snapshot = clone(persistentData());

    saveQueue = saveQueue
        .catch(() => {})
        .then(() => dbSet("application", snapshot));

    return saveQueue;
}

function applyData(data) {
    if (!data) return;

    state.players = data.players ?? [];
    state.records = data.records ?? [];

    state.activePlayerId = data.activePlayerId ?? "";
    state.selectedMotionId = data.selectedMotionId ?? "";

    state.favorites = data.favorites ?? [];
    state.recentMotions = data.recentMotions ?? [];
    state.customMotions = data.customMotions ?? [];

    state.settings = {
        ...DEFAULT_SETTINGS,
        ...(data.settings ?? {})
    };

    if (!activePlayer()) {
        state.activePlayerId = "";
    }

    if (!selectedMotion()) {
        state.selectedMotionId = "";
    }
}

async function loadData() {
    const data = await dbGet("application");

    applyData(data);
}

/* =========================================================
   07. 실행취소 및 다시 실행
========================================================= */

function historySnapshot() {
    return clone({
        players: state.players,
        records: state.records,
        activePlayerId: state.activePlayerId,
        favorites: state.favorites,
        customMotions: state.customMotions
    });
}

function pushHistory() {
    state.undoStack.push(historySnapshot());

    if (state.undoStack.length > 15) {
        state.undoStack.shift();
    }

    state.redoStack.length = 0;

    updateHistoryButtons();
}

function updateHistoryButtons() {
    $("undoButton").disabled = !state.undoStack.length;
    $("redoButton").disabled = !state.redoStack.length;
}

async function undo() {
    if (!state.undoStack.length) return;

    state.redoStack.push(historySnapshot());

    Object.assign(state, state.undoStack.pop());

    await saveData();

    renderAll();

    toast("이전 상태로 복원했습니다.");
}

async function redo() {
    if (!state.redoStack.length) return;

    state.undoStack.push(historySnapshot());

    Object.assign(state, state.redoStack.pop());

    await saveData();

    renderAll();

    toast("다시 실행했습니다.");
}

/* =========================================================
   08. 페이지 이동
========================================================= */

const PAGES = {
    dashboard: ["대시보드", "PERFORMANCE CENTER"],
    players: ["선수 관리", "ATHLETE MANAGEMENT"],
    motions: ["동작 선택", "MOTION LIBRARY"],
    analysis: ["AI 자세분석", "MOTION ANALYSIS"],
    comparison: ["비교분석", "ELITE COMPARISON"],
    three: ["3D 동작분석", "3D MOTION LAB"],
    biomechanics: ["생체역학", "BIOMECHANICS"],
    trajectory: ["궤적 분석", "TRAJECTORY"],
    records: ["분석 기록", "ANALYSIS ARCHIVE"],
    progress: ["성장 분석", "PERFORMANCE"],
    reports: ["분석 리포트", "REPORT CENTER"],
    settings: ["환경설정", "SYSTEM SETTINGS"]
};

function closeSidebar() {
    document.body.classList.remove("sidebar-open");

    $("sidebar").classList.remove("open");
    $("sidebarBackdrop").hidden = true;
}

function toggleSidebar() {
    const open = document.body.classList.toggle("sidebar-open");

    $("sidebar").classList.toggle("open", open);
    $("sidebarBackdrop").hidden = !open;
}

function navigate(page) {
    if (!PAGES[page]) return;

    const previousPage = state.page;

    if (previousPage === "comparison" && page !== "comparison") {
        pauseSync();
    }

    if (previousPage === "analysis" && page !== "analysis") {
        if (state.stream) {
            stopCamera();
        }

        state.videos.main.pause();
        state.analysis?.pause?.();
    }

    state.page = page;

    $$("[data-view]").forEach(element => {
        const active = element.dataset.view === page;

        element.hidden = !active;
        element.classList.toggle("active", active);
    });

    $$("[data-page]").forEach(element => {
        const active = element.dataset.page === page;

        element.classList.toggle("active", active);

        if (active) {
            element.setAttribute("aria-current", "page");
        } else {
            element.removeAttribute("aria-current");
        }
    });

    setText("pageTitle", PAGES[page][0]);
    setText("pageSubtitle", PAGES[page][1]);

    closeSidebar();

    window.scrollTo({
        top: 0,
        behavior: "instant"
    });

    if (page === "players") renderPlayers();
    if (page === "motions") renderMotions();
    if (page === "records") renderRecords();
    if (page === "dashboard") renderDashboard();
    if (page === "settings") updateStorageInfo();

    requestAnimationFrame(() => {
        state.analysis?.onPageChange?.(page);
        state.report?.onPageChange?.(page);

        refreshIcons();
    });
}

/* =========================================================
   09. 대시보드
========================================================= */

function renderDashboard() {
    setText("statPlayers", state.players.length);
    setText("statAnalyses", state.records.length);

    setText(
        "statComparisons",
        state.records.filter(
            record => record.type === "comparison"
        ).length
    );

    setText("statMotions", MOTIONS.length);

    const records = state.records
        .filter(record =>
            !state.activePlayerId ||
            record.playerId === state.activePlayerId
        )
        .slice(0, 5);

    $("recentRecords").innerHTML = records.length
        ? records.map(record => `
            <div class="record-item">
                <div class="record-info">
                    <div class="record-icon">
                        <i data-lucide="activity"></i>
                    </div>

                    <div>
                        <strong>
                            ${escapeHTML(record.motionName)}
                        </strong>

                        <p>
                            ${escapeHTML(record.playerName)}
                            · ${escapeHTML(formatDate(record.date))}
                        </p>
                    </div>
                </div>

                <button
                    data-action="open-record"
                    data-id="${escapeHTML(record.id)}"
                >
                    결과 보기
                </button>
            </div>
        `).join("")
        : `<p class="empty-message">분석 기록이 없습니다.</p>`;

    const favorites = allMotions().filter(
        motion => state.favorites.includes(motion.id)
    );

    $("dashboardFavorites").innerHTML = favorites.length
        ? favorites.map(motionCard).join("")
        : `<p class="empty-message">즐겨찾는 동작을 등록해주세요.</p>`;

    state.report?.renderDashboard?.();

    refreshIcons();
}

/* =========================================================
   10. 선수 관리
========================================================= */

function fillSelect(element, items, placeholder) {
    if (!element) return;

    const previous = element.value;

    element.replaceChildren();

    if (placeholder !== null) {
        element.add(new Option(placeholder, ""));
    }

    for (const item of items) {
        element.add(new Option(item.name, item.id));
    }

    if ([...element.options].some(
        option => option.value === previous
    )) {
        element.value = previous;
    }
}

function updateSelectors() {
    const players = state.players.map(player => ({
        id: player.id,

        name: player.number
            ? `${player.name} #${player.number}`
            : player.name
    }));

    [
        "activePlayer",
        "comparePlayerA",
        "comparePlayerB",
        "progressPlayer",
        "reportPlayer"
    ].forEach(id => {
        fillSelect($(id), players, "선수 선택");
    });

    fillSelect(
        $("recordPlayerFilter"),
        players,
        "전체 선수"
    );

    $("activePlayer").value = state.activePlayerId;

    const motions = allMotions();

    fillSelect(
        $("comparisonMotion"),
        motions,
        "동작 선택"
    );

    fillSelect(
        $("recordMotionFilter"),
        motions,
        "전체 동작"
    );

    fillSelect(
        $("progressMotion"),
        motions,
        "동작 선택"
    );

    if (state.selectedMotionId) {
        $("comparisonMotion").value = state.selectedMotionId;
    }
}

function renderPlayers() {
    const search = $("playerSearch").value
        .trim()
        .toLowerCase();

    const position = $("playerPositionFilter").value;

    const filtered = state.players.filter(player => {
        const text =
            `${player.name} ${player.team} ${player.number}`
                .toLowerCase();

        return (
            text.includes(search) &&
            (!position || player.position === position)
        );
    });

    $("playerEmpty").hidden = filtered.length > 0;

    $("playerGrid").innerHTML = filtered.map(player => {
        const photo =
            typeof player.photo === "string" &&
            /^data:image\/(jpeg|png|webp);base64,/.test(player.photo);

        return `
            <article class="player-card ${
                player.id === state.activePlayerId
                    ? "selected"
                    : ""
            }">

                <span class="player-number">
                    ${escapeHTML(player.number)}
                </span>

                <div class="player-card-header">

                    <div class="player-avatar">
                        ${
                            photo
                                ? `<img
                                    src="${escapeHTML(player.photo)}"
                                    alt="선수 사진"
                                >`
                                : escapeHTML(player.name.slice(0, 1))
                        }
                    </div>

                    <div>
                        <h3>${escapeHTML(player.name)}</h3>

                        <p>
                            ${escapeHTML(player.team || "소속 미입력")}
                        </p>

                        <small>
                            ${escapeHTML(player.position)}
                        </small>
                    </div>

                </div>

                <div class="player-details">

                    <div>
                        <small>신장</small>
                        <strong>
                            ${escapeHTML(player.height || "-")}
                            cm
                        </strong>
                    </div>

                    <div>
                        <small>체중</small>
                        <strong>
                            ${escapeHTML(player.weight || "-")}
                            kg
                        </strong>
                    </div>

                    <div>
                        <small>분석 횟수</small>
                        <strong>
                            ${
                                state.records.filter(
                                    r => r.playerId === player.id
                                ).length
                            }
                        </strong>
                    </div>

                </div>

                <div class="player-actions">

                    <button
                        class="btn btn-primary"
                        data-action="select-player"
                        data-id="${escapeHTML(player.id)}"
                    >
                        선택
                    </button>

                    <button
                        data-action="edit-player"
                        data-id="${escapeHTML(player.id)}"
                    >
                        수정
                    </button>

                    <button
                        data-action="delete-player"
                        data-id="${escapeHTML(player.id)}"
                    >
                        삭제
                    </button>

                </div>

            </article>
        `;
    }).join("");

    refreshIcons();
}

function openPlayerForm(id = null) {
    $("playerForm").reset();

    const player = state.players.find(
        item => item.id === id
    );

    setText(
        "playerDialogTitle",
        player ? "선수 정보 수정" : "선수 등록"
    );

    $("playerId").value = player?.id ?? "";
    $("playerName").value = player?.name ?? "";
    $("playerTeam").value = player?.team ?? "";
    $("playerNumber").value = player?.number ?? "";
    $("playerPosition").value = player?.position ?? "PG";
    $("playerHeight").value = player?.height ?? "";
    $("playerWeight").value = player?.weight ?? "";
    $("playerHand").value = player?.hand ?? "right";
    $("playerMemo").value = player?.memo ?? "";

    $("playerDialog").showModal();
}

async function compressPhoto(file) {
    if (!file) return "";

    if (!file.type.startsWith("image/")) {
        throw new Error("이미지 파일을 선택해주세요.");
    }

    if (file.size > 15 * 1024 * 1024) {
        throw new Error("15MB 이하의 사진을 사용해주세요.");
    }

    const url = URL.createObjectURL(file);

    try {
        const image = new Image();

        image.src = url;

        await image.decode();

        const size = Math.min(
            image.naturalWidth,
            image.naturalHeight
        );

        const canvas = document.createElement("canvas");

        canvas.width = 350;
        canvas.height = 350;

        const ctx = canvas.getContext("2d");

        ctx.drawImage(
            image,
            (image.naturalWidth - size) / 2,
            (image.naturalHeight - size) / 2,
            size,
            size,
            0,
            0,
            350,
            350
        );

        return canvas.toDataURL("image/jpeg", 0.86);

    } finally {
        URL.revokeObjectURL(url);
    }
}

async function savePlayer(event) {
    event.preventDefault();

    const id = $("playerId").value || uid();

    const existing = state.players.find(
        player => player.id === id
    );

    const name = $("playerName").value.trim();

    if (!name) {
        toast("선수 이름을 입력해주세요.", "warning");
        return;
    }

    const photoFile = $("playerPhoto").files[0];

    const photo = photoFile
        ? await compressPhoto(photoFile)
        : existing?.photo ?? "";

    const player = {
        id,
        name,

        team: $("playerTeam").value.trim(),
        number: $("playerNumber").value.trim(),
        position: $("playerPosition").value,

        height: $("playerHeight").value
            ? Number($("playerHeight").value)
            : null,

        weight: $("playerWeight").value
            ? Number($("playerWeight").value)
            : null,

        hand: $("playerHand").value,
        memo: $("playerMemo").value.trim(),

        photo,

        createdAt: existing?.createdAt ?? now(),
        updatedAt: now()
    };

    pushHistory();

    if (existing) {
        Object.assign(existing, player);
    } else {
        state.players.push(player);
    }

    state.activePlayerId = id;

    await saveData();

    $("playerDialog").close();

    renderAll();

    toast("선수를 저장했습니다.", "success");
}

async function selectPlayer(id) {
    state.activePlayerId = id;

    const player = activePlayer();

    if (player) {
        $("motionHand").value = player.hand;
    }

    $("comparePlayerA").value = id;
    $("progressPlayer").value = id;
    $("reportPlayer").value = id;

    await saveData();

    renderAll();

    if (player) {
        toast(`${player.name} 선수를 선택했습니다.`, "success");
    }
}

async function deletePlayer(id) {
    const player = state.players.find(
        item => item.id === id
    );

    if (!player) return;

    const confirmed = await confirmAction(
        "선수 삭제",
        `${player.name} 선수와 관련 분석 기록을 삭제할까요?`
    );

    if (!confirmed) return;

    pushHistory();

    state.players = state.players.filter(
        item => item.id !== id
    );

    state.records = state.records.filter(
        record =>
            record.playerId !== id &&
            record.playerBId !== id
    );

    if (state.activePlayerId === id) {
        state.activePlayerId = "";
    }

    await saveData();

    renderAll();

    toast("선수를 삭제했습니다.");
}

/* =========================================================
   11. 동작 검색 및 맞춤 분석
========================================================= */

function motionCard(motion) {
    const favorite = state.favorites.includes(motion.id);

    return `
        <article
            class="motion-card ${
                motion.id === state.selectedMotionId
                    ? "selected"
                    : ""
            }"

            data-category="${escapeHTML(motion.category)}"
        >

            <div class="motion-icon">
                <i data-lucide="${escapeHTML(motion.icon)}"></i>
            </div>

            <button
                class="favorite-button ${favorite ? "active" : ""}"

                data-action="toggle-favorite"
                data-id="${escapeHTML(motion.id)}"

                aria-label="즐겨찾기 변경"
            >
                <i data-lucide="star"></i>
            </button>

            <h3>${escapeHTML(motion.name)}</h3>

            <p>
                ${escapeHTML(motion.categoryName)}
                · ${motion.metrics.length}개 분석 항목
            </p>

            <button
                class="text-button"
                data-action="select-motion"
                data-id="${escapeHTML(motion.id)}"
            >
                동작 선택 →
            </button>

        </article>
    `;
}

function renderMotions() {
    const search = $("motionSearch").value
        .trim()
        .toLowerCase();

    let motions = allMotions();

    if (state.category === "favorite") {
        motions = motions.filter(
            motion => state.favorites.includes(motion.id)
        );
    } else if (state.category === "recent") {
        motions = state.recentMotions
            .map(id => motions.find(motion => motion.id === id))
            .filter(Boolean);
    } else if (state.category !== "all") {
        motions = motions.filter(
            motion => motion.category === state.category
        );
    }

    motions = motions.filter(motion =>
        `${motion.name} ${motion.categoryName}`
            .toLowerCase()
            .includes(search)
    );

    $("motionGrid").innerHTML = motions
        .map(motionCard)
        .join("");

    $("motionEmpty").hidden = motions.length > 0;

    $$("#motionCategories button").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.category === state.category
        );
    });

    refreshIcons();
}

function renderSelectedMotion() {
    const motion = selectedMotion();

    $("selectedMotionPanel").hidden = !motion;

    if (!motion) return;

    setText("selectedMotionName", motion.name);
    setText("analysisMotionTitle", `${motion.name} 분석`);

    setText(
        "selectedMotionDescription",
        `${motion.categoryName} · ${motion.metrics.length}개 맞춤 분석 항목`
    );

    setText("analysisMotionDescription", motion.guide);
    setText("motionCameraGuide", motion.guide);
    setText("cameraGuideContent", motion.guide);

    $("selectedMotionMetrics").innerHTML =
        motion.metrics.map(metric => `
            <span>${escapeHTML(METRICS[metric] ?? metric)}</span>
        `).join("");

    $("comparisonMotion").value = motion.id;

    const metricItems = motion.metrics.map(metric => ({
        id: metric,
        name: METRICS[metric] ?? metric
    }));

    fillSelect(
        $("comparisonMetric"),
        metricItems,
        null
    );

    fillSelect(
        $("progressMetric"),
        metricItems,
        "분석 지표 선택"
    );

    const joints = metricItems.filter(item =>
        [
            "shoulder", "elbow", "wrist",
            "hip", "knee", "ankle", "trunk"
        ].includes(item.id)
    );

    fillSelect($("analysisChartJoint"), joints, null);
    fillSelect($("angularVelocityJoint"), joints, null);
}

async function selectMotion(id, scroll = true) {
    const motion = allMotions().find(
        item => item.id === id
    );

    if (!motion) return;

    if (state.selectedMotionId !== id) {
        state.analysisResult = null;
        state.comparisonResult = null;

        state.analysis?.reset?.();
    }

    state.selectedMotionId = id;

    state.recentMotions = [
        id,
        ...state.recentMotions.filter(item => item !== id)
    ].slice(0, 12);

    $("cameraView").value = motion.view;

    $("motionHand").value =
        motion.hand ?? activePlayer()?.hand ?? "right";

    $("showBall").checked =
        motion.metrics.includes("ballPath");

    $("showShotPath").checked =
        motion.metrics.includes("ballPath");

    $("showWristPath").checked =
        motion.metrics.includes("wristPath");

    $("showHipPath").checked =
        motion.metrics.includes("hipPath");

    $("showAnklePath").checked =
        motion.metrics.includes("anklePath");

    renderMotions();
    renderSelectedMotion();

    await saveData();

    if (state.page !== "motions" && scroll) {
        navigate("motions");
    }

    if (scroll) {
        $("selectedMotionPanel").scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    state.analysis?.setMotion?.(motion);
}

async function toggleFavorite(id) {
    if (!id) return;

    pushHistory();

    if (state.favorites.includes(id)) {
        state.favorites = state.favorites.filter(
            item => item !== id
        );
    } else {
        state.favorites.push(id);
    }

    await saveData();

    renderMotions();
    renderDashboard();
}

function openCustomMotion() {
    $("customMotionForm").reset();

    $("customMetricOptions").innerHTML =
        Object.entries(METRICS).map(([id, name]) => `
            <label>
                <input
                    type="checkbox"
                    name="metric"
                    value="${escapeHTML(id)}"
                >
                ${escapeHTML(name)}
            </label>
        `).join("");

    $("customMotionDialog").showModal();
}

async function saveCustomMotion(event) {
    event.preventDefault();

    const metrics = [
        ...$("customMetricOptions")
            .querySelectorAll("input:checked")
    ].map(input => input.value);

    const name = $("customMotionName").value.trim();

    if (!name || !metrics.length) {
        toast("이름과 분석 항목을 선택해주세요.", "warning");
        return;
    }

    const motion = {
        id: `custom-${uid()}`,
        name,
        metrics,

        category: "custom",
        categoryName: "사용자 지정",
        icon: "sliders-horizontal",

        view: "front",
        phases: ["준비", "수행", "종료"],

        guide: "분석할 관절이 화면에 충분히 보이도록 촬영하세요."
    };

    pushHistory();

    state.customMotions.push(motion);

    $("customMotionDialog").close();

    state.category = "all";

    updateSelectors();

    await selectMotion(motion.id);

    toast("사용자 지정 분석을 추가했습니다.", "success");
}

/* =========================================================
   12. 카메라 제어
========================================================= */

function setVideoAspect(video) {
    const stage = video.closest(".video-stage");

    if (!stage || !video.videoWidth) return;

    const ratio = video.videoWidth / video.videoHeight;

    stage.classList.toggle("portrait", ratio < 0.9);

    stage.classList.toggle(
        "square",
        ratio >= 0.9 && ratio <= 1.1
    );

    state.analysis?.resize?.();
}

function releaseURL(key) {
    if (state.videoURLs[key]) {
        URL.revokeObjectURL(state.videoURLs[key]);
        delete state.videoURLs[key];
    }
}

function stopCamera() {
    state.cameraRequest++;

    if (state.recorder?.state === "recording") {
        state.recorder.stop();
    }

    if (state.stream) {
        state.stream.getTracks().forEach(
            track => track.stop()
        );

        state.stream = null;
    }

    const video = state.videos.main;

    if (video.srcObject) {
        video.srcObject = null;
    }

    if (state.source === "camera") {
        state.source = null;
        $("analysisPlaceholder").hidden = false;
    }

    setText("analysisLiveStatus", "READY");
}

async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
            "HTTPS 환경에서 카메라를 사용할 수 있습니다."
        );
    }

    stopCamera();

    const requestId = ++state.cameraRequest;

    const quality = Number($("cameraQuality").value);

    const presets = {
        720: [1280, 720],
        1080: [1920, 1080],
        2160: [3840, 2160]
    };

    const [width, height] = presets[quality] ?? presets[1080];

    const constraints = {
        video: {
            facingMode: {
                ideal: state.cameraFacing
            },
            width: { ideal: width },
            height: { ideal: height },
            frameRate: {
                ideal: Number($("analysisRate").value)
            }
        },
        audio: false
    };

    let stream;

    try {
        stream = await navigator.mediaDevices.getUserMedia(
            constraints
        );
    } catch (error) {
        if (error.name !== "OverconstrainedError") {
            throw error;
        }

        stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
        });
    }

    if (requestId !== state.cameraRequest) {
        stream.getTracks().forEach(track => track.stop());
        return;
    }

    const video = state.videos.main;

    releaseURL("main");

    video.removeAttribute("src");
    video.srcObject = stream;
    video.muted = true;

    state.stream = stream;
    state.source = "camera";

    try {
        await video.play();
    } catch (error) {
        stopCamera();
        throw error;
    }

    $("analysisPlaceholder").hidden = true;

    setVideoAspect(video);

    const settings = stream
        .getVideoTracks()[0]
        .getSettings();

    setText("analysisLiveStatus", "LIVE");

    toast(
        `카메라 연결 완료 · ${settings.width ?? "-"} × ${settings.height ?? "-"}`,
        "success"
    );

    state.analysis?.onSourceChange?.("main", video);
}

async function switchCamera() {
    state.cameraFacing =
        state.cameraFacing === "environment"
            ? "user"
            : "environment";

    await startCamera();
}

/* =========================================================
   13. 영상 불러오기
========================================================= */

async function loadVideo(key, file) {
    if (!file) return;

    if (file.type && !file.type.startsWith("video/")) {
        throw new Error("영상 파일을 선택해주세요.");
    }

    const video = state.videos[key];

    if (key === "main") {
        stopCamera();

        state.source = "upload";
        state.analysisResult = null;

        state.analysis?.reset?.();
    } else {
        pauseSync();

        state.comparisonResult = null;

        state.sync[`offset${key}`] = 0;
    }

    video.pause();
    video.srcObject = null;

    releaseURL(key);

    const url = URL.createObjectURL(file);

    state.videoURLs[key] = url;

    await new Promise((resolve, reject) => {
        function cleanup() {
            video.removeEventListener("loadedmetadata", ready);
            video.removeEventListener("error", fail);
        }

        function ready() {
            cleanup();
            resolve();
        }

        function fail() {
            cleanup();
            reject(new Error(
                "지원하지 않는 영상 형식이거나 파일을 읽을 수 없습니다."
            ));
        }

        video.addEventListener("loadedmetadata", ready);
        video.addEventListener("error", fail);

        video.src = url;
        video.load();
    });

    setVideoAspect(video);

    if (key === "main") {
        $("analysisPlaceholder").hidden = true;

        $("analysisTimeline").max =
            Number.isFinite(video.duration)
                ? video.duration
                : 0;

        setText("analysisLiveStatus", "VIDEO");

        updateVideoTime();
    } else {
        $(`comparePlaceholder${key}`).hidden = true;

        $(`compareTimeline${key}`).max =
            Number.isFinite(video.duration)
                ? video.duration
                : 0;

        updateCompareTime(key);
    }

    state.analysis?.onSourceChange?.(key, video);

    toast("영상을 불러왔습니다.", "success");
}

function updateVideoTime() {
    const video = state.videos.main;

    $("analysisTimeline").value =
        Number.isFinite(video.currentTime)
            ? video.currentTime
            : 0;

    setText(
        "analysisTime",
        `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`
    );

    setText(
        "analysisTimer",
        formatTime(video.currentTime, true)
    );
}

async function playPause() {
    const video = state.videos.main;

    if (!video.srcObject && !video.currentSrc) {
        toast("카메라 또는 영상을 먼저 선택해주세요.", "warning");
        return;
    }

    if (video.paused) {
        await video.play();
    } else {
        video.pause();
    }
}

function seekVideo(video, time) {
    if (!Number.isFinite(video.duration)) return;

    video.currentTime = clamp(
        time,
        0,
        video.duration
    );
}

function stepFrame(video, direction) {
    video.pause();

    const fps =
        state.analysis?.getVideoFPS?.(video) ?? 30;

    seekVideo(
        video,
        video.currentTime + direction / Math.max(1, fps)
    );
}

/* =========================================================
   14. 영상 녹화
========================================================= */

async function toggleRecording() {
    if (state.recorder?.state === "recording") {
        state.recorder.stop();
        return;
    }

    if (!state.stream) {
        toast("카메라를 먼저 실행해주세요.", "warning");
        return;
    }

    if (!window.MediaRecorder) {
        throw new Error("이 기기는 브라우저 녹화를 지원하지 않습니다.");
    }

    const stream = state.stream;
    const seconds = Number($("countdownSeconds").value);

    $("recordButton").disabled = true;

    try {
        for (let i = seconds; i > 0; i--) {
            if (state.stream !== stream) return;

            $("analysisCountdown").hidden = false;
            setText("analysisCountdown", i);

            await sleep(1000);
        }

        if (state.stream !== stream) return;

        const mimeType = [
            "video/webm;codecs=vp9",
            "video/webm;codecs=vp8",
            "video/mp4",
            "video/webm"
        ].find(type => MediaRecorder.isTypeSupported(type));

        const recorder = new MediaRecorder(
            stream,
            mimeType ? { mimeType } : {}
        );

        const chunks = [];

        state.recorder = recorder;
        state.recordingChunks = chunks;

        recorder.ondataavailable = event => {
            if (event.data.size > 0) {
                chunks.push(event.data);
            }
        };

        recorder.onstop = () => {
            const blob = new Blob(chunks, {
                type: recorder.mimeType
            });

            const extension =
                recorder.mimeType.includes("mp4")
                    ? "mp4"
                    : "webm";

            if (blob.size) {
                downloadBlob(
                    blob,
                    `SILVERSTAR_${Date.now()}.${extension}`
                );
            }

            if (state.recorder === recorder) {
                state.recorder = null;

                $("recordButton").classList.remove("recording");
                setText("recordButton", "녹화 시작");
            }

            toast("촬영 영상 저장을 요청했습니다.", "success");
        };

        recorder.onerror = event => {
            showError(
                "녹화 오류",
                "영상 녹화에 실패했습니다.",
                event.error
            );
        };

        recorder.start(1000);

        $("recordButton").classList.add("recording");

        setText("recordButton", "녹화 종료");

        toast("영상 녹화를 시작합니다.");

    } finally {
        $("analysisCountdown").hidden = true;
        $("recordButton").disabled = false;
    }
}

/* =========================================================
   15. 비교분석 동시 재생
========================================================= */

function updateCompareTime(key) {
    const video = state.videos[key];

    setText(
        `compareTime${key}`,
        formatTime(video.currentTime, true)
    );

    $(`compareTimeline${key}`).value = video.currentTime;
}

function getSyncRange() {
    const A = state.videos.A;
    const B = state.videos.B;

    const offsetA = state.sync.offsetA;
    const offsetB = state.sync.offsetB;

    const start = Math.max(-offsetA, -offsetB);

    const end = Math.min(
        A.duration - offsetA,
        B.duration - offsetB
    );

    return {
        start,
        end,
        duration: end - start
    };
}

function videosReady() {
    return ["A", "B"].every(key => {
        const video = state.videos[key];

        return (
            video.readyState >= 1 &&
            Number.isFinite(video.duration) &&
            video.duration > 0
        );
    });
}

function pauseSync() {
    state.sync.playing = false;

    cancelAnimationFrame(state.sync.raf);

    state.videos.A.pause();
    state.videos.B.pause();
}

function setSyncPosition(progress) {
    if (!videosReady()) return;

    const range = getSyncRange();

    if (range.duration <= 0) return;

    const time =
        range.start +
        clamp(progress, 0, 1) * range.duration;

    seekVideo(
        state.videos.A,
        time + state.sync.offsetA
    );

    seekVideo(
        state.videos.B,
        time + state.sync.offsetB
    );

    $("syncTimeline").value = progress * 1000;
}

function syncLoop() {
    if (!state.sync.playing) return;

    const A = state.videos.A;
    const B = state.videos.B;

    const range = getSyncRange();

    const relativeTime =
        A.currentTime - state.sync.offsetA;

    const targetTime =
        relativeTime + state.sync.offsetB;

    if (
        relativeTime >= range.end - 0.015 ||
        A.ended ||
        B.ended
    ) {
        pauseSync();
        return;
    }

    if (
        $("syncEnabled").checked &&
        !B.seeking &&
        Math.abs(B.currentTime - targetTime) > 0.075
    ) {
        seekVideo(B, targetTime);
    }

    $("syncTimeline").value = clamp(
        (relativeTime - range.start) /
        Math.max(range.duration, 0.001) * 1000,
        0,
        1000
    );

    state.analysis?.renderComparison?.();

    state.sync.raf = requestAnimationFrame(syncLoop);
}

async function toggleSync() {
    if (!videosReady()) {
        toast("두 영상을 먼저 불러와주세요.", "warning");
        return;
    }

    if (state.sync.playing) {
        pauseSync();
        return;
    }

    const A = state.videos.A;
    const B = state.videos.B;

    const range = getSyncRange();

    if (range.duration <= 0) {
        toast("동기화 기준점을 다시 지정해주세요.", "warning");
        return;
    }

    if (
        A.currentTime - state.sync.offsetA >= range.end - 0.02 ||
        A.currentTime - state.sync.offsetA < range.start
    ) {
        setSyncPosition(0);
    } else if ($("syncEnabled").checked) {
        seekVideo(
            B,
            A.currentTime -
            state.sync.offsetA +
            state.sync.offsetB
        );
    }

    const speed = Number($("syncSpeed").value);

    A.playbackRate = speed;
    B.playbackRate = speed;

    try {
        await Promise.all([
            A.play(),
            B.play()
        ]);

        state.sync.playing = true;

        syncLoop();

    } catch (error) {
        pauseSync();
        throw error;
    }
}

function setSyncPoint(key) {
    const video = state.videos[key];

    if (!Number.isFinite(video.duration)) {
        toast("영상을 먼저 불러와주세요.", "warning");
        return;
    }

    pauseSync();

    state.sync[`offset${key}`] = video.currentTime;

    setText(
        "syncStatus",
        `A ${formatTime(state.sync.offsetA, true)} · ` +
        `B ${formatTime(state.sync.offsetB, true)}`
    );

    toast(`선수 ${key} 기준점을 지정했습니다.`, "success");
}

function resetSync() {
    pauseSync();

    state.sync.offsetA = 0;
    state.sync.offsetB = 0;

    setSyncPosition(0);

    setText("syncStatus", "시작점 기준으로 초기화했습니다.");
}

function stepSync(direction) {
    if (!videosReady()) return;

    pauseSync();

    const range = getSyncRange();

    if (range.duration <= 0) return;

    const current =
        state.videos.A.currentTime - state.sync.offsetA;

    const fps =
        state.analysis?.getVideoFPS?.(state.videos.A) ?? 30;

    const progress =
        (current + direction / fps - range.start) /
        range.duration;

    setSyncPosition(clamp(progress, 0, 1));
}

function changeComparisonView(view) {
    $$(".comparison-tabs button").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.compareView === view
        );
    });

    const panels = {
        overlay: "comparisonOverlayPanel",
        three: "comparisonThreePanel",
        angles: "comparisonAnglePanel",
        trajectory: "comparisonPathPanel",
        graphs: "comparisonGraphPanel"
    };

    Object.entries(panels).forEach(([key, id]) => {
        $(id).hidden =
            view !== key &&
            !(view === "split" && key === "angles");
    });

    state.analysis?.setComparisonView?.(view);
    state.report?.renderComparison?.();
}

/* =========================================================
   16. 유튜브 참고 영상
========================================================= */

function getYoutubeId(value) {
    try {
        const url = new URL(value.trim());

        const host = url.hostname
            .toLowerCase()
            .replace(/^www\./, "");

        let id = "";

        if (host === "youtu.be") {
            id = url.pathname.split("/")[1];
        } else if ([
            "youtube.com",
            "m.youtube.com",
            "youtube-nocookie.com"
        ].includes(host)) {
            const parts = url.pathname.split("/");

            if (["shorts", "embed", "live"].includes(parts[1])) {
                id = parts[2];
            } else {
                id = url.searchParams.get("v");
            }
        }

        return /^[A-Za-z0-9_-]{11}$/.test(id ?? "")
            ? id
            : null;

    } catch {
        return null;
    }
}

function loadYoutube() {
    const id = getYoutubeId($("youtubeUrl").value);

    if (!id) {
        toast("올바른 유튜브 링크를 입력해주세요.", "warning");
        return;
    }

    const frame = document.createElement("iframe");

    frame.src =
        `https://www.youtube-nocookie.com/embed/${id}?playsinline=1`;

    frame.title = "프로 선수 참고 영상";

    frame.allow =
        "accelerometer; autoplay; encrypted-media; picture-in-picture";

    frame.allowFullscreen = true;

    frame.referrerPolicy = "strict-origin-when-cross-origin";

    $("youtubePlayer").replaceChildren(frame);

    toast("참고 영상을 불러왔습니다.");
}

function searchYoutube() {
    const query =
        $("youtubeSearch").value.trim() ||
        `${selectedMotion()?.name ?? "농구"} slow motion`;

    window.open(
        "https://www.youtube.com/results?search_query=" +
        encodeURIComponent(query),
        "_blank",
        "noopener,noreferrer"
    );
}

/* =========================================================
   17. AI 분석 모듈 연결
========================================================= */

async function requireAnalysis() {
    if (state.analysis) return state.analysis;

    try {
        const module = await import("./analysis.js");

        state.analysis = await module.createAnalysis(APP);

        return state.analysis;

    } catch (error) {
        console.error(error);

        throw new Error(
            "analysis.js 파일 또는 AI 라이브러리를 확인해주세요."
        );
    }
}

async function requireReport() {
    if (state.report) return state.report;

    try {
        const module = await import("./report.js");

        state.report = await module.createReport(APP);

        return state.report;

    } catch (error) {
        console.error(error);

        throw new Error(
            "report.js 파일 또는 그래프 라이브러리를 확인해주세요."
        );
    }
}

async function runAnalysis() {
    if (!selectedMotion()) {
        navigate("motions");

        toast("분석할 농구 동작을 선택해주세요.", "warning");
        return;
    }

    if (!state.source) {
        toast("카메라 또는 영상을 먼저 선택해주세요.", "warning");
        return;
    }

    const analysis = await requireAnalysis();

    const result = await analysis.run({
        video: state.videos.main,
        source: state.source,
        motion: selectedMotion(),
        player: activePlayer(),
        hand: $("motionHand").value
    });

    if (result) {
        state.analysisResult = result;

        if ($("autoSave").checked) {
            await dbSet("lastSession", {
                type: "single",
                motionId: state.selectedMotionId,
                playerId: state.activePlayerId,
                result,
                date: now()
            });
        }

        state.report?.renderAnalysis?.(result);
    }
}

async function runComparison() {
    if (!videosReady()) {
        toast("비교할 영상 두 개가 필요합니다.", "warning");
        return;
    }

    const motion = allMotions().find(
        item => item.id === $("comparisonMotion").value
    );

    if (!motion) {
        toast("비교 동작을 선택해주세요.", "warning");
        return;
    }

    pauseSync();

    const analysis = await requireAnalysis();

    const result = await analysis.compare({
        videoA: state.videos.A,
        videoB: state.videos.B,

        playerA: $("comparePlayerA").value,
        playerB: $("comparePlayerB").value,

        motion,

        syncMode: $("comparisonSyncMode").value,
        alignment: $("comparisonAlignment").value,

        offsetA: state.sync.offsetA,
        offsetB: state.sync.offsetB
    });

    if (!result) return;

    state.comparisonResult = result;

    if ($("autoSave").checked) {
        await dbSet("lastSession", {
            type: "comparison",
            motionId: motion.id,
            playerId: $("comparePlayerA").value,
            result,
            date: now()
        });
    }

    const report = await requireReport();

    report.renderComparison?.(result);

    toast("비교분석이 완료되었습니다.", "success");
}

/* =========================================================
   18. 분석 결과 저장
========================================================= */

async function saveAnalysisRecord(type = "single") {
    const comparison = type === "comparison";

    const result = comparison
        ? state.comparisonResult
        : state.analysisResult;

    if (!result) {
        toast("저장할 분석 결과가 없습니다.", "warning");
        return;
    }

    const playerId = comparison
        ? $("comparePlayerA").value || state.activePlayerId
        : state.activePlayerId;

    const player = state.players.find(
        item => item.id === playerId
    );

    if (!player) {
        toast("결과를 저장할 선수를 선택해주세요.", "warning");
        return;
    }

    const motion = allMotions().find(
        item => item.id === (
            result.motionId ||
            (comparison
                ? $("comparisonMotion").value
                : state.selectedMotionId)
        )
    );

    if (!motion) {
        throw new Error("분석 동작 정보를 확인해주세요.");
    }

    const playerBId = comparison
        ? $("comparePlayerB").value
        : "";

    const playerB = state.players.find(
        item => item.id === playerBId
    );

    const record = {
        id: uid(),
        date: now(),

        type,

        playerId,
        playerName: player.name,

        playerBId,
        playerBName: playerB?.name ?? "",

        motionId: motion.id,
        motionName: motion.name,

        duration: result.duration ?? null,
        confidence: result.confidence ?? null,

        result: clone(result),

        notes: ""
    };

    pushHistory();

    state.records.unshift(record);

    try {
        await saveData();
    } catch (error) {
        state.records = state.records.filter(
            item => item.id !== record.id
        );

        throw error;
    }

    renderAll();

    toast("분석 결과를 저장했습니다.", "success");
}

function renderRecords() {
    const query = $("recordSearch").value
        .trim()
        .toLowerCase();

    const playerId = $("recordPlayerFilter").value;
    const motionId = $("recordMotionFilter").value;
    const type = $("recordTypeFilter").value;

    const start = $("recordStartDate").value;
    const end = $("recordEndDate").value;

    const records = state.records.filter(record => {
        const text =
            `${record.playerName} ${record.motionName}`
                .toLowerCase();

        const date = new Date(record.date);

        const localDate = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        return (
            text.includes(query) &&
            (!playerId || record.playerId === playerId) &&
            (!motionId || record.motionId === motionId) &&
            (!type || record.type === type) &&
            (!start || localDate >= start) &&
            (!end || localDate <= end)
        );
    });

    $("recordsEmpty").hidden = records.length > 0;

    $("recordsTable").innerHTML = records.map(record => {
        const quality = Number.isFinite(record.confidence)
            ? `${Math.round(record.confidence * 100)}%`
            : "-";

        return `
            <tr>

                <td>${escapeHTML(formatDate(record.date))}</td>

                <td>${escapeHTML(record.playerName)}</td>

                <td>${escapeHTML(record.motionName)}</td>

                <td>
                    ${
                        record.type === "comparison"
                            ? "비교분석"
                            : "개인 분석"
                    }
                </td>

                <td>
                    ${
                        Number.isFinite(record.duration)
                            ? formatTime(record.duration, true)
                            : "-"
                    }
                </td>

                <td>${quality}</td>

                <td>

                    <button
                        data-action="open-record"
                        data-id="${escapeHTML(record.id)}"
                    >
                        보기
                    </button>

                    <button
                        data-action="delete-record"
                        data-id="${escapeHTML(record.id)}"
                    >
                        삭제
                    </button>

                </td>

            </tr>
        `;
    }).join("");
}

async function openRecord(id) {
    const record = state.records.find(
        item => item.id === id
    );

    if (!record) return;

    const report = await requireReport();

    navigate("reports");

    $("reportPlayer").value = record.playerId;

    $("reportType").value =
        record.type === "comparison"
            ? "comparison"
            : "individual";

    await report.openRecord(record);
}

async function deleteRecord(id) {
    if (!await confirmAction(
        "기록 삭제",
        "선택한 분석 기록을 삭제할까요?"
    )) return;

    pushHistory();

    state.records = state.records.filter(
        record => record.id !== id
    );

    await saveData();

    renderAll();

    toast("분석 기록을 삭제했습니다.");
}

/* =========================================================
   19. 백업 및 복구
========================================================= */

function backupData() {
    downloadJSON(
        persistentData(),
        `SILVERSTAR_BACKUP_${Date.now()}.json`
    );

    toast("분석 데이터 백업을 요청했습니다.", "success");
}

function validateBackup(data) {
    if (
        !data ||
        typeof data !== "object" ||
        data.version !== 1 ||
        !Array.isArray(data.players) ||
        !Array.isArray(data.records)
    ) {
        throw new Error("올바른 실버스타 백업 파일이 아닙니다.");
    }

    if (
        data.players.some(player =>
            !player ||
            typeof player.id !== "string" ||
            typeof player.name !== "string"
        )
    ) {
        throw new Error("선수 정보가 올바르지 않습니다.");
    }

    if (
        data.records.some(record =>
            !record ||
            typeof record.id !== "string" ||
            typeof record.motionName !== "string" ||
            !record.result
        )
    ) {
        throw new Error("분석 기록이 올바르지 않습니다.");
    }

    for (const key of [
        "favorites",
        "recentMotions",
        "customMotions"
    ]) {
        if (data[key] !== undefined && !Array.isArray(data[key])) {
            throw new Error("백업 데이터 구성이 올바르지 않습니다.");
        }
    }

    for (const motion of data.customMotions ?? []) {
        if (
            !motion ||
            typeof motion.id !== "string" ||
            typeof motion.name !== "string" ||
            !Array.isArray(motion.metrics) ||
            motion.metrics.some(key =>
                !Object.hasOwn(METRICS, key)
            )
        ) {
            throw new Error("사용자 지정 동작 정보 오류");
        }
    }
}

async function restoreBackup(file) {
    if (!file) return;

    const data = JSON.parse(await file.text());

    validateBackup(data);

    if (!await confirmAction(
        "백업 복구",
        "현재 데이터를 백업 파일의 내용으로 교체할까요?"
    )) return;

    const previous = clone(persistentData());

    try {
        await dbSet("beforeRestore", previous);

        applyData(data);

        await saveData();

        state.undoStack.length = 0;
        state.redoStack.length = 0;

        renderAll();
        applySettings();

        toast("데이터 복구가 완료되었습니다.", "success");

    } catch (error) {
        applyData(previous);
        renderAll();

        throw error;
    }
}

async function recoverSession() {
    const session = await dbGet("lastSession");

    if (!session) {
        toast("복구할 분석 결과가 없습니다.", "warning");
        return;
    }

    state.activePlayerId = session.playerId ?? "";
    state.selectedMotionId = session.motionId ?? "";

    if (session.type === "comparison") {
        state.comparisonResult = session.result;

        navigate("comparison");

        const report = await requireReport();

        report.renderComparison?.(session.result);

    } else {
        state.analysisResult = session.result;

        navigate("analysis");

        const report = await requireReport();

        report.renderAnalysis?.(session.result);
    }

    renderAll();

    toast("마지막 분석 결과를 복구했습니다.", "success");
}

function exportCSV() {
    function cell(value) {
        let text = String(value ?? "");

        if (/^[\s]*[=+\-@]/.test(text)) {
            text = "'" + text;
        }

        return `"${text.replace(/"/g, '""')}"`;
    }

    const rows = [
        [
            "측정일",
            "선수",
            "동작",
            "분석 유형",
            "분석 시간(초)",
            "인식 품질(%)",
            "지도자 의견"
        ],

        ...state.records.map(record => [
            formatDate(record.date),
            record.playerName,
            record.motionName,

            record.type === "comparison"
                ? "비교분석"
                : "개인분석",

            record.duration ?? "",

            Number.isFinite(record.confidence)
                ? Math.round(record.confidence * 100)
                : "",

            record.notes ?? ""
        ])
    ];

    const csv = rows
        .map(row => row.map(cell).join(","))
        .join("\r\n");

    downloadBlob(
        new Blob(
            ["\uFEFF", csv],
            { type: "text/csv;charset=utf-8" }
        ),
        `SILVERSTAR_RECORDS_${Date.now()}.csv`
    );
}

async function clearData() {
    if (!await confirmAction(
        "전체 데이터 삭제",
        "모든 선수, 분석 기록, 설정을 삭제합니다. 백업이 없다면 복구할 수 없습니다."
    )) return;

    stopCamera();
    pauseSync();

    await saveQueue.catch(() => {});

    await new Promise((resolve, reject) => {
        const transaction = database.transaction(
            ["data", "videos"],
            "readwrite"
        );

        transaction.objectStore("data").clear();
        transaction.objectStore("videos").clear();

        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
    });

    location.reload();
}

/* =========================================================
   20. 환경설정
========================================================= */

function readSettings() {
    const settings = {};

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
        const element = $(key);

        if (!element) continue;

        settings[key] =
            element.type === "checkbox"
                ? element.checked
                : element.value;
    }

    return settings;
}

function applySettings() {
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
        const value =
            state.settings[key] ?? DEFAULT_SETTINGS[key];

        const element = $(key);

        if (!element) continue;

        if (element.type === "checkbox") {
            element.checked = Boolean(value);
        } else {
            element.value = value;
        }
    }

    state.cameraFacing = $("defaultCamera").value;

    document.body.classList.toggle(
        "low-power",
        $("lowPowerMode").checked
    );

    setText(
        "confidenceValue",
        `${Math.round(
            Number($("confidenceThreshold").value) * 100
        )}%`
    );
}

async function saveSettings() {
    state.settings = readSettings();

    applySettings();

    await saveData();

    state.analysis?.updateSettings?.(state.settings);

    toast("환경설정을 저장했습니다.", "success");
}

async function resetSettings() {
    state.settings = { ...DEFAULT_SETTINGS };

    applySettings();

    await saveData();

    state.analysis?.updateSettings?.(state.settings);

    toast("기본 설정을 복원했습니다.");
}

async function updateStorageInfo() {
    if (!navigator.storage?.estimate) {
        setText("storageInfo", "저장 공간 정보를 확인할 수 없습니다.");
        return;
    }

    const estimate = await navigator.storage.estimate();

    const usage =
        ((estimate.usage ?? 0) / 1024 / 1024).toFixed(1);

    const quota =
        ((estimate.quota ?? 0) / 1024 / 1024).toFixed(0);

    setText(
        "storageInfo",
        `현재 사용량 ${usage} MB · 브라우저 할당 한도 약 ${quota} MB`
    );
}

async function diagnostics() {
    const canvas = document.createElement("canvas");

    const webgl = canvas.getContext("webgl2");

    const results = [
        ["보안 연결", window.isSecureContext],
        ["카메라 API", Boolean(navigator.mediaDevices?.getUserMedia)],
        ["브라우저 녹화", Boolean(window.MediaRecorder)],
        ["WebGL 2", Boolean(webgl)],
        ["IndexedDB", Boolean(database)],
        ["전체화면", Boolean(document.fullscreenEnabled)],
        ["그래프 라이브러리", Boolean(window.Chart)],
        ["아이콘 라이브러리", Boolean(window.lucide)]
    ];

    $("systemDiagnostics").innerHTML =
        results.map(([name, supported]) => `
            <div class="diagnostic-row">
                <span>${escapeHTML(name)}</span>

                <strong class="${supported ? "positive" : "negative"}">
                    ${supported ? "지원" : "미지원 또는 미연결"}
                </strong>
            </div>
        `).join("");

    webgl?.getExtension("WEBGL_lose_context")?.loseContext();

    await updateStorageInfo();

    toast("기기 호환성 확인을 완료했습니다.");
}

/* =========================================================
   21. 전체화면
========================================================= */

async function fullscreen(element = document.documentElement) {
    if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
    }

    if (element.requestFullscreen) {
        await element.requestFullscreen();
        return;
    }

    document.body.classList.toggle("presentation-mode");

    state.analysis?.resize?.();
}

/* =========================================================
   22. 모듈 공통 API
========================================================= */

const APP = {
    $,
    $$,

    state,

    CATEGORIES,
    MOTIONS,
    METRICS,
    MOTION_PROFILES,

    uid,
    now,
    clone,
    sleep,
    clamp,

    toast,
    loading,
    hideLoading,
    showError,

    formatTime,
    formatDate,
    escapeHTML,
    setText,

    refreshIcons,
    navigate,

    selectedMotion,
    activePlayer,
    allMotions,

    fillSelect,

    saveData,
    dbGet,
    dbSet,
    dbDelete,

    pushHistory,

    downloadBlob,
    downloadJSON,

    confirmAction,

    renderAll,
    renderRecords,

    setSyncPosition,
    pauseSync,
    seekVideo,

    requireAnalysis,
    requireReport,

    saveAnalysisRecord
};

/* =========================================================
   23. 통합 버튼 이벤트
========================================================= */

const actions = {

    "toggle-sidebar": toggleSidebar,
    "close-sidebar": closeSidebar,

    "undo": undo,
    "redo": redo,

    "fullscreen": () => fullscreen(),

    "fullscreen-analysis": () =>
        fullscreen($("analysisStage")),

    "add-player": () => openPlayerForm(),

    "edit-player": button =>
        openPlayerForm(button.dataset.id),

    "select-player": button =>
        selectPlayer(button.dataset.id),

    "delete-player": button =>
        deletePlayer(button.dataset.id),

    "select-motion": button =>
        selectMotion(button.dataset.id),

    "toggle-favorite": button =>
        toggleFavorite(button.dataset.id),

    "favorite-motion": () =>
        toggleFavorite(state.selectedMotionId),

    "custom-motion": openCustomMotion,

    "start-selected-motion": () => navigate("analysis"),

    "compare-selected-motion": () => navigate("comparison"),

    "start-camera": startCamera,

    "switch-camera": switchCamera,

    "upload-video": () =>
        $("analysisVideoInput").click(),

    "camera-guide": () =>
        $("cameraGuideDialog").showModal(),

    "play-pause": playPause,

    "previous-frame": () =>
        stepFrame(state.videos.main, -1),

    "next-frame": () =>
        stepFrame(state.videos.main, 1),

    "toggle-loop": button => {
        const video = state.videos.main;

        video.loop = !video.loop;

        button.classList.toggle("active", video.loop);

        toast(video.loop ? "반복 재생 켜짐" : "반복 재생 꺼짐");
    },

    "record-video": toggleRecording,

    "run-analysis": runAnalysis,

    "stop-analysis": async () => {
        const result = await state.analysis?.stop?.();

        if (result) {
            state.analysisResult = result;

            if ($("autoSave").checked) {
                await dbSet("lastSession", {
                    type: "single",
                    motionId: state.selectedMotionId,
                    playerId: state.activePlayerId,
                    result,
                    date: now()
                });
            }
        }

        stopCamera();

        state.videos.main.pause();
    },

    "save-analysis": () =>
        saveAnalysisRecord("single"),

    "upload-compare-a": () =>
        $("compareInputA").click(),

    "upload-compare-b": () =>
        $("compareInputB").click(),

    "set-sync-a": () => setSyncPoint("A"),
    "set-sync-b": () => setSyncPoint("B"),

    "compare-prev-a": () => {
        pauseSync();
        stepFrame(state.videos.A, -1);
    },

    "compare-next-a": () => {
        pauseSync();
        stepFrame(state.videos.A, 1);
    },

    "compare-prev-b": () => {
        pauseSync();
        stepFrame(state.videos.B, -1);
    },

    "compare-next-b": () => {
        pauseSync();
        stepFrame(state.videos.B, 1);
    },

    "sync-play": toggleSync,

    "sync-previous": () => stepSync(-1),
    "sync-next": () => stepSync(1),

    "reset-sync": resetSync,

    "run-comparison": runComparison,

    "save-comparison": () =>
        saveAnalysisRecord("comparison"),

    "load-youtube": loadYoutube,
    "search-youtube": searchYoutube,

    "open-record": button =>
        openRecord(button.dataset.id),

    "delete-record": button =>
        deleteRecord(button.dataset.id),

    "reset-record-filter": () => {
        [
            "recordSearch",
            "recordPlayerFilter",
            "recordMotionFilter",
            "recordTypeFilter",
            "recordStartDate",
            "recordEndDate"
        ].forEach(id => {
            $(id).value = "";
        });

        renderRecords();
    },

    "export-csv": exportCSV,

    "backup-data": backupData,

    "restore-data": () =>
        $("backupInput").click(),

    "recover-session": recoverSession,

    "clear-data": clearData,

    "save-settings": saveSettings,
    "reset-settings": resetSettings,

    "run-diagnostics": diagnostics,

    "close-dialog": button => {
        button.closest("dialog")?.close();
    },

    "cancel-loading": () => {
        state.analysis?.cancel?.();
        hideLoading();
    }
};

const analysisActions = new Set([
    "capture-frame",
    "reset-tracking",
    "edit-joints",
    "edit-ball",
    "set-hoop",
    "calibrate-distance",
    "clear-corrections",
    "add-keyframe",

    "load-record-a",
    "load-record-b",
    "auto-sync",

    "compare-3d-front",
    "compare-3d-side",
    "compare-3d-top",
    "compare-3d-reset",

    "three-previous",
    "three-play",
    "three-next",

    "reset-calibration",
    "download-snapshot"
]);

const reportActions = new Set([
    "comparison-report",
    "generate-report",
    "print-report",
    "export-report-image",
    "save-coach-notes"
]);

async function handleClick(event) {
    const button = event.target.closest(
        "[data-action], [data-page], [data-compare-view], [data-three-view]"
    );

    if (!button || button.disabled) return;

    if (button.dataset.page) {
        navigate(button.dataset.page);
        return;
    }

    if (button.dataset.compareView) {
        changeComparisonView(button.dataset.compareView);
        return;
    }

    if (button.dataset.threeView) {
        const analysis = await requireAnalysis();

        analysis.setThreeView(button.dataset.threeView);
        return;
    }

    const action = button.dataset.action;

    if (Object.hasOwn(actions, action)) {
        await actions[action](button);
        return;
    }

    if (analysisActions.has(action)) {
        const analysis = await requireAnalysis();

        await analysis.handleAction(action, button);
        return;
    }

    if (reportActions.has(action)) {
        const report = await requireReport();

        await report.handleAction(action, button);
    }
}

/* =========================================================
   24. 이벤트 등록
========================================================= */

function safe(handler) {
    return async (...args) => {
        try {
            return await handler(...args);
        } catch (error) {
            hideLoading();

            showError(
                "작업을 완료하지 못했습니다.",
                error.message || "다시 시도해주세요.",
                error
            );
        }
    };
}

function bindEvents() {
    document.addEventListener("click", safe(handleClick));

    $("playerForm").addEventListener(
        "submit",
        safe(savePlayer)
    );

    $("customMotionForm").addEventListener(
        "submit",
        safe(saveCustomMotion)
    );

    $("activePlayer").addEventListener(
        "change",
        safe(event => selectPlayer(event.target.value))
    );

    $("playerSearch").addEventListener(
        "input",
        renderPlayers
    );

    $("playerPositionFilter").addEventListener(
        "change",
        renderPlayers
    );

    $("motionSearch").addEventListener(
        "input",
        renderMotions
    );

    $("motionCategories").addEventListener("click", event => {
        const button = event.target.closest("button[data-category]");

        if (!button) return;

        state.category = button.dataset.category;

        renderMotions();
    });

    $("analysisVideoInput").addEventListener(
        "change",
        safe(async event => {
            const file = event.target.files[0];

            event.target.value = "";

            await loadVideo("main", file);
        })
    );

    for (const key of ["A", "B"]) {
        $(`compareInput${key}`).addEventListener(
            "change",
            safe(async event => {
                const file = event.target.files[0];

                event.target.value = "";

                await loadVideo(key, file);
            })
        );

        $(`compareTimeline${key}`).addEventListener(
            "input",
            event => {
                pauseSync();

                seekVideo(
                    state.videos[key],
                    Number(event.target.value)
                );
            }
        );

        state.videos[key].addEventListener(
            "timeupdate",
            () => updateCompareTime(key)
        );

        $(`mirror${key}`).addEventListener("change", event => {
            state.videos[key].classList.toggle(
                "mirrored",
                event.target.checked
            );

            state.analysis?.renderComparison?.();
        });
    }

    $("analysisVideo").addEventListener(
        "timeupdate",
        updateVideoTime
    );

    $("analysisVideo").addEventListener(
        "loadedmetadata",
        () => setVideoAspect(state.videos.main)
    );

    $("analysisTimeline").addEventListener("input", event => {
        seekVideo(
            state.videos.main,
            Number(event.target.value)
        );
    });

    $("analysisSpeed").addEventListener("change", event => {
        state.videos.main.playbackRate =
            Number(event.target.value);
    });

    $("mirrorVideo").addEventListener("change", event => {
        state.videos.main.classList.toggle(
            "mirrored",
            event.target.checked
        );

        state.analysis?.resize?.();
    });

    $("syncTimeline").addEventListener("input", event => {
        pauseSync();

        setSyncPosition(
            Number(event.target.value) / 1000
        );
    });

    $("syncSpeed").addEventListener("change", event => {
        const speed = Number(event.target.value);

        state.videos.A.playbackRate = speed;
        state.videos.B.playbackRate = speed;
    });

    $("comparisonMotion").addEventListener("change", event => {
        state.comparisonResult = null;

        const motion = allMotions().find(
            item => item.id === event.target.value
        );

        if (!motion) return;

        fillSelect(
            $("comparisonMetric"),
            motion.metrics.map(id => ({
                id,
                name: METRICS[id]
            })),
            null
        );
    });

    $("confidenceThreshold").addEventListener("input", event => {
        setText(
            "confidenceValue",
            `${Math.round(Number(event.target.value) * 100)}%`
        );
    });

    $("lowPowerMode").addEventListener("change", event => {
        document.body.classList.toggle(
            "low-power",
            event.target.checked
        );
    });

    $("backupInput").addEventListener(
        "change",
        safe(async event => {
            const file = event.target.files[0];

            event.target.value = "";

            await restoreBackup(file);
        })
    );

    [
        "recordSearch",
        "recordPlayerFilter",
        "recordMotionFilter",
        "recordTypeFilter",
        "recordStartDate",
        "recordEndDate"
    ].forEach(id => {
        $(id).addEventListener(
            id === "recordSearch" ? "input" : "change",
            renderRecords
        );
    });

    document.addEventListener("keydown", safe(async event => {
        if (
            event.target.matches(
                "input, textarea, select, [contenteditable]"
            ) ||
            document.querySelector("dialog[open]")
        ) return;

        if (event.key === "Escape") {
            closeSidebar();

            document.body.classList.remove("presentation-mode");
        }

        if (event.ctrlKey || event.metaKey) {
            if (event.key.toLowerCase() === "z") {
                event.preventDefault();

                if (event.shiftKey) {
                    await redo();
                } else {
                    await undo();
                }
            }

            if (event.key.toLowerCase() === "y") {
                event.preventDefault();
                await redo();
            }
        }

        if (state.page === "analysis") {
            if (
                event.code === "Space" &&
                !event.target.closest("button")
            ) {
                event.preventDefault();
                await playPause();
            }

            if (event.key === "ArrowLeft") {
                event.preventDefault();
                stepFrame(state.videos.main, -1);
            }

            if (event.key === "ArrowRight") {
                event.preventDefault();
                stepFrame(state.videos.main, 1);
            }
        }

        if (
            state.page === "comparison" &&
            event.code === "Space" &&
            !event.target.closest("button")
        ) {
            event.preventDefault();
            await toggleSync();
        }
    }));

    window.addEventListener("resize", () => {
        if (window.innerWidth > 1024) {
            closeSidebar();
        }

        state.analysis?.resize?.();
        state.report?.resize?.();
    });

    document.addEventListener("fullscreenchange", () => {
        state.analysis?.resize?.();
        state.report?.resize?.();
    });

    window.addEventListener("pagehide", () => {
        pauseSync();
        stopCamera();

        state.analysis?.pause?.();
    });
}

/* =========================================================
   25. 전체 화면 갱신
========================================================= */

function renderAll() {
    updateSelectors();

    renderPlayers();
    renderMotions();
    renderSelectedMotion();
    renderDashboard();
    renderRecords();

    updateHistoryButtons();

    state.report?.refreshSelectors?.();

    refreshIcons();
}

/* =========================================================
   26. 프로그램 초기화
========================================================= */

async function initializeApp() {
    loading("실버스타 시스템 준비 중", 10);

    try {
        await openDatabase();

        loading("선수 및 분석 기록 불러오는 중", 35);

        await loadData();

        loading("농구 동작 설정 불러오는 중", 55);

        applySettings();

        bindEvents();

        renderAll();

        changeComparisonView("split");

        loading("화면 구성 중", 80);

        navigate("dashboard");

        state.initialized = true;

        setText("aiStatusText", "AI 분석 대기");

        loading("시스템 준비 완료", 100);

        await sleep(250);

        hideLoading();

        console.info(
            "[SILVERSTAR] Basketball Lab Pro 시작"
        );

        console.info(
            `[SILVERSTAR] 농구 동작 ${MOTIONS.length}개 등록`
        );

        // 분석 모듈은 필요한 모델을 실제 분석 시점에 불러온다.
        // 추가 파일이 아직 없어도 기본 화면은 실행된다.

        requireAnalysis()
            .then(() => {
                setText("aiStatusText", "분석 모듈 연결");

                $("aiStatusDot").classList.add("ready");
            })
            .catch(error => {
                setText("aiStatusText", "분석 모듈 미연결");

                console.warn(error.message);
            });

        requireReport()
            .then(report => {
                report.renderDashboard?.();
            })
            .catch(error => {
                console.warn(error.message);
            });

    } catch (error) {
        hideLoading();

        showError(
            "초기화 오류",
            "저장 공간과 브라우저 설정을 확인해주세요.",
            error
        );
    }
}

/* =========================================================
   27. 실행
========================================================= */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeApp,
        { once: true }
    );
} else {
    initializeApp();
}

export {
    APP,
    state,
    MOTIONS,
    METRICS,
    CATEGORIES,
    MOTION_PROFILES
};