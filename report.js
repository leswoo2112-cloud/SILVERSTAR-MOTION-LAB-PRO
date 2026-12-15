/* =========================================================
   SILVERSTAR BASKETBALL LAB PRO
   PERFORMANCE REPORT SYSTEM
   VERSION 1.0
========================================================= */

"use strict";

export async function createReport(APP) {

    const {
        $,
        $$,
        state,
        toast,
        loading,
        hideLoading,
        setText,
        escapeHTML,
        formatTime,
        formatDate,
        activePlayer,
        selectedMotion,
        allMotions,
        saveData,
        downloadBlob,
        fillSelect,
        METRICS
    } = APP;

    /* =====================================================
       01. 리포트 상태
    ===================================================== */

    const reportState = {
        charts: new Map(),

        currentRecord: null,
        currentResult: null,

        currentComparison: null,

        mode: "individual",

        exporting: false,

        html2canvasPromise: null
    };

    const COLORS = {
        blue: "#329bff",
        cyan: "#29dfff",
        orange: "#ff843d",
        green: "#35e7a0",
        yellow: "#ffcf58",
        purple: "#a58aff",
        red: "#ff526b",

        text: "#b9cce9",
        grid: "rgba(155,185,225,0.12)",

        reportText: "#29466a",
        reportGrid: "rgba(29,66,119,0.13)"
    };

    const JOINTS = {
        shoulder: "어깨",
        elbow: "팔꿈치",
        wrist: "손목",
        hip: "고관절",
        knee: "무릎",
        ankle: "발목"
    };

    const JOINT_KEYS = Object.keys(JOINTS);

    const CATEGORY_NAMES = {
        shooting: "슈팅",
        finishing: "레이업·골밑",
        dribbling: "드리블",
        passing: "패스",
        defense: "수비",
        rebound: "리바운드",
        footwork: "풋워크",
        post: "포스트 플레이",
        agility: "민첩성",
        custom: "사용자 지정"
    };

    /* =====================================================
       02. 계산 유틸리티
    ===================================================== */

    function valid(value) {
        return Number.isFinite(value);
    }

    function round(value, digits = 1) {
        if (!valid(value)) return null;

        const factor = 10 ** digits;

        return Math.round(value * factor) / factor;
    }

    function display(value, unit = "", digits = 1) {
        return valid(value)
            ? `${round(value, digits)}${unit}`
            : "—";
    }

    function mean(values) {
        const numbers = values.filter(valid);

        if (!numbers.length) return null;

        return numbers.reduce(
            (sum, value) => sum + value,
            0
        ) / numbers.length;
    }

    function standardDeviation(values) {
        const numbers = values.filter(valid);

        if (numbers.length < 2) return null;

        const average = mean(numbers);

        return Math.sqrt(
            mean(
                numbers.map(value =>
                    (value - average) ** 2
                )
            )
        );
    }

    function difference(a, b) {
        return valid(a) && valid(b)
            ? round(a - b, 2)
            : null;
    }

    function signed(value, unit = "") {
        if (!valid(value)) return "—";

        return `${value > 0 ? "+" : ""}${round(value, 2)}${unit}`;
    }

    function percent(value) {
        return valid(value)
            ? `${round(value * 100)}%`
            : "—";
    }

    function dateLabel(date) {
        const parsed = new Date(date);

        if (Number.isNaN(parsed.getTime())) return "-";

        return parsed.toLocaleDateString("ko-KR", {
            month: "numeric",
            day: "numeric"
        });
    }

    function getMainResult() {
        return state.analysisResult ??
            reportState.currentResult;
    }

    function getComparison() {
        return state.comparisonResult ??
            reportState.currentComparison;
    }

    function getPlayer(id) {
        return state.players.find(
            player => player.id === id
        ) ?? null;
    }

    function getHand(result) {
        return result?.hand === "left"
            ? "left"
            : "right";
    }

    function getMotion(result) {
        return allMotions().find(
            motion => motion.id === result?.motionId
        ) ?? selectedMotion();
    }

    function metricCard(
        label,
        value,
        unit = "",
        description = ""
    ) {
        const shown = valid(value)
            ? round(value, 2)
            : value ?? "—";

        return `
            <article class="metric-card">

                <p>${escapeHTML(label)}</p>

                <strong class="metric-value">
                    ${escapeHTML(shown)}
                </strong>

                <span class="metric-unit">
                    ${escapeHTML(unit)}
                </span>

                ${
                    description
                        ? `<small>${escapeHTML(description)}</small>`
                        : ""
                }

            </article>
        `;
    }

    function feedbackCard(
        title,
        description,
        type = "info"
    ) {
        return `
            <div class="feedback-item ${type}">

                <div>

                    <strong>
                        ${escapeHTML(title)}
                    </strong>

                    <p>
                        ${escapeHTML(description)}
                    </p>

                </div>

            </div>
        `;
    }

    /* =====================================================
       03. Chart.js 그래프 관리
    ===================================================== */

    function destroyChart(id) {
        const chart = reportState.charts.get(id);

        if (chart) {
            chart.destroy();

            reportState.charts.delete(id);
        }

        const canvas = $(id);

        if (canvas && window.Chart) {
            window.Chart.getChart(canvas)?.destroy();
        }
    }

    function chartOptions({
        type = "line",
        unit = "",
        light = false,
        min,
        max,
        title = "",
        stacked = false
    } = {}) {
        const text = light
            ? COLORS.reportText
            : COLORS.text;

        const grid = light
            ? COLORS.reportGrid
            : COLORS.grid;

        const options = {
            responsive: true,
            maintainAspectRatio: false,

            animation: false,

            normalized: false,

            devicePixelRatio: Math.min(
                window.devicePixelRatio || 1,
                2
            ),

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {
                legend: {
                    display: true,

                    position: "bottom",

                    labels: {
                        color: text,

                        usePointStyle: true,

                        pointStyle: "circle",

                        padding: 15,

                        font: {
                            family: "Noto Sans KR",
                            size: 11
                        }
                    }
                },

                title: {
                    display: Boolean(title),

                    text: title,

                    color: text,

                    font: {
                        size: 14,
                        weight: "bold"
                    }
                },

                tooltip: {
                    backgroundColor: "#08152b",

                    titleColor: "#ffffff",

                    bodyColor: "#deebff",

                    padding: 12,

                    cornerRadius: 8,

                    callbacks: {
                        label(context) {
                            const value =
                                context.parsed?.y ??
                                context.parsed?.r ??
                                context.raw;

                            if (
                                value &&
                                typeof value === "object"
                            ) {
                                return `${context.dataset.label}`;
                            }

                            return (
                                `${context.dataset.label ?? ""} ` +
                                display(value, unit, 2)
                            );
                        }
                    }
                }
            }
        };

        if (type === "radar") {
            options.scales = {
                r: {
                    beginAtZero: true,

                    min: min ?? 0,
                    max: max ?? 180,

                    angleLines: {
                        color: grid
                    },

                    grid: {
                        color: grid
                    },

                    pointLabels: {
                        color: text,

                        font: {
                            family: "Noto Sans KR",
                            size: 11,
                            weight: "bold"
                        }
                    },

                    ticks: {
                        color: text,

                        backdropColor: "transparent",

                        stepSize: 30,

                        font: {
                            size: 9
                        }
                    }
                }
            };

        } else if (
            type !== "doughnut" &&
            type !== "pie"
        ) {
            options.scales = {
                x: {
                    stacked,

                    grid: {
                        color: grid
                    },

                    ticks: {
                        color: text,
                        maxTicksLimit: 9,

                        font: {
                            size: 10
                        }
                    }
                },

                y: {
                    stacked,

                    min,
                    max,

                    grid: {
                        color: grid
                    },

                    ticks: {
                        color: text,

                        font: {
                            size: 10
                        },

                        callback(value) {
                            return `${value}${unit}`;
                        }
                    }
                }
            };
        }

        return options;
    }

    function createChart(
        id,
        type,
        data,
        options = {}
    ) {
        const canvas = $(id);

        if (!canvas) return null;

        destroyChart(id);

        if (!window.Chart) {
            console.warn(
                "Chart.js 라이브러리가 연결되지 않았습니다."
            );

            return null;
        }

        try {
            const chart = new window.Chart(
                canvas,
                {
                    type,
                    data,
                    options
                }
            );

            reportState.charts.set(id, chart);

            return chart;

        } catch (error) {
            console.error(
                `그래프 생성 실패 ${id}`,
                error
            );

            return null;
        }
    }

    function lineDataset(
        label,
        data,
        color,
        extra = {}
    ) {
        return {
            label,
            data,

            borderColor: color,
            backgroundColor: color + "22",

            pointBackgroundColor: color,

            borderWidth: 2.5,

            pointRadius: data.length > 100 ? 0 : 2,

            pointHoverRadius: 5,

            tension: 0.12,

            spanGaps: false,
            fill: false,

            ...extra
        };
    }

    function barDataset(label, data, color) {
        return {
            label,
            data,

            backgroundColor: color + "bb",
            borderColor: color,

            borderWidth: 1,
            borderRadius: 6,

            maxBarThickness: 42
        };
    }

    function radarDataset(label, data, color) {
        return {
            label,
            data,

            backgroundColor: color + "26",
            borderColor: color,

            pointBackgroundColor: color,
            pointBorderColor: color,

            pointRadius: 3,
            pointHoverRadius: 5,

            borderWidth: 2.2,

            spanGaps: false
        };
    }

    /* =====================================================
       04. 대시보드 그래프
    ===================================================== */

    function filterByPeriod(records, period) {
        if (period === "all") return [...records];

        const days = Number(period);

        if (!valid(days) || days <= 0) {
            return [...records];
        }

        const cutoff =
            Date.now() -
            days * 24 * 60 * 60 * 1000;

        return records.filter(record =>
            new Date(record.date).getTime() >= cutoff
        );
    }

    function renderDashboard() {
        const period =
            $("dashboardPeriod")?.value ?? "30";

        let records = state.records.filter(record =>
            !state.activePlayerId ||
            record.playerId === state.activePlayerId
        );

        records = filterByPeriod(records, period);

        records.sort(
            (a, b) =>
                new Date(a.date) -
                new Date(b.date)
        );

        const daily = new Map();

        for (const record of records) {
            const date = new Date(record.date);

            if (Number.isNaN(date.getTime())) {
                continue;
            }

            const key = date.toLocaleDateString(
                "ko-KR"
            );

            daily.set(
                key,
                (daily.get(key) ?? 0) + 1
            );
        }

        const labels = [...daily.keys()];
        const counts = [...daily.values()];

        const categories = {};

        for (const record of records) {
            const category =
                record.result?.category ??
                record.result?.A?.category ??
                "custom";

            const name =
                CATEGORY_NAMES[category] ??
                "기타";

            categories[name] =
                (categories[name] ?? 0) + 1;
        }

        $("dashboardGrowthEmpty").hidden =
            records.length > 0;

        $("dashboardMotionEmpty").hidden =
            records.length > 0;

        if (!records.length) {
            destroyChart("dashboardGrowthChart");
            destroyChart("dashboardMotionChart");

            return;
        }

        createChart(
            "dashboardGrowthChart",
            "line",
            {
                labels,

                datasets: [
                    lineDataset(
                        "일별 분석 횟수",
                        counts,
                        COLORS.blue,
                        {
                            fill: true
                        }
                    )
                ]
            },
            chartOptions({
                unit: "회",
                min: 0
            })
        );

        createChart(
            "dashboardMotionChart",
            "doughnut",
            {
                labels: Object.keys(categories),

                datasets: [{
                    label: "분석 횟수",

                    data: Object.values(categories),

                    backgroundColor: [
                        COLORS.blue,
                        COLORS.orange,
                        COLORS.green,
                        COLORS.purple,
                        COLORS.cyan,
                        COLORS.yellow,
                        COLORS.red,
                        "#637aff",
                        "#eb7cc7",
                        "#43bca6"
                    ],

                    borderWidth: 2,
                    borderColor: "#101b30"
                }]
            },
            {
                ...chartOptions({
                    type: "doughnut"
                }),

                cutout: "65%"
            }
        );
    }

    /* =====================================================
       05. 관절 데이터 추출
    ===================================================== */

    function jointValues(result, joint, side) {
        return (result?.frames ?? []).map(frame => {
            if (joint === "trunk") {
                return frame.body?.trunk ?? null;
            }

            return frame.angles?.[joint]?.[side] ?? null;
        });
    }

    function jointRanges(result, side) {
        return JOINT_KEYS.map(key =>
            result?.jointStats?.[key]?.[side]?.range ??
            null
        );
    }

    function jointAverages(result, side) {
        return JOINT_KEYS.map(key =>
            result?.jointStats?.[key]?.[side]?.mean ??
            null
        );
    }

    function jointDifferences(result) {
        return JOINT_KEYS.map(key =>
            result?.jointStats?.[key]?.difference?.mean ??
            null
        );
    }

    function frameLabels(result) {
        return (result?.frames ?? []).map(frame =>
            `${round(frame.t, 2)}초`
        );
    }

    /* =====================================================
       06. 개인 자세분석 그래프
    ===================================================== */

    function renderAnalysis(result = getMainResult()) {
        if (!result?.frames?.length) return;

        reportState.currentResult = result;

        const selected = $("analysisChartJoint").value;

        const joint =
            JOINT_KEYS.includes(selected) ||
            selected === "trunk"
                ? selected
                : "knee";

        const labels = frameLabels(result);

        const datasets =
            joint === "trunk"
                ? [
                    lineDataset(
                        "몸통 기울기",
                        jointValues(result, joint, "left"),
                        COLORS.cyan
                    )
                ]
                : [
                    lineDataset(
                        "왼쪽",
                        jointValues(result, joint, "left"),
                        COLORS.blue
                    ),

                    lineDataset(
                        "오른쪽",
                        jointValues(result, joint, "right"),
                        COLORS.orange
                    )
                ];

        createChart(
            "analysisAngleChart",
            "line",
            {
                labels,
                datasets
            },
            chartOptions({
                unit: "°",

                min: joint === "trunk"
                    ? undefined
                    : 0,

                max: joint === "trunk"
                    ? undefined
                    : 180
            })
        );

        createChart(
            "analysisBalanceChart",
            "bar",
            {
                labels: Object.values(JOINTS),

                datasets: [
                    barDataset(
                        "왼쪽 평균 각도",
                        jointAverages(result, "left"),
                        COLORS.blue
                    ),

                    barDataset(
                        "오른쪽 평균 각도",
                        jointAverages(result, "right"),
                        COLORS.orange
                    )
                ]
            },
            chartOptions({
                type: "bar",
                unit: "°",
                min: 0,
                max: 180
            })
        );

        renderBiomechanics(result);
        renderTrajectory(result);
    }

    /* =====================================================
       07. 생체역학 그래프
    ===================================================== */

    function renderBiomechanics(result = getMainResult()) {
        if (!result?.frames?.length) return;

        const selected =
            $("angularVelocityJoint").value;

        const joint = JOINT_KEYS.includes(selected)
            ? selected
            : "knee";

        const velocity =
            result.angularVelocity?.[joint];

        if (velocity) {
            createChart(
                "angularVelocityChart",
                "line",
                {
                    labels: frameLabels(result),

                    datasets: [
                        lineDataset(
                            "왼쪽 각속도",
                            velocity.left.map(
                                item => item.value
                            ),
                            COLORS.blue
                        ),

                        lineDataset(
                            "오른쪽 각속도",
                            velocity.right.map(
                                item => item.value
                            ),
                            COLORS.orange
                        )
                    ]
                },
                chartOptions({
                    unit: "°/s"
                })
            );
        }

        const path =
            result.centerMovement?.path ?? [];

        const origin = path[0];

        const scale =
            result.calibration?.metersPerPixel ?? 1;

        const movementUnit =
            result.calibration?.metersPerPixel
                ? "m"
                : "px";

        createChart(
            "centerMovementChart",
            "line",
            {
                labels: path.map(
                    item => `${round(item.t, 2)}초`
                ),

                datasets: [
                    lineDataset(
                        "수평 이동",
                        path.map(item =>
                            round(
                                (item.x - origin.x) * scale,
                                3
                            )
                        ),
                        COLORS.cyan
                    ),

                    lineDataset(
                        "수직 이동",
                        path.map(item =>
                            round(
                                (origin.y - item.y) * scale,
                                3
                            )
                        ),
                        COLORS.yellow
                    )
                ]
            },
            chartOptions({
                unit: movementUnit
            })
        );

        createChart(
            "symmetryChart",
            "bar",
            {
                labels: Object.values(JOINTS),

                datasets: [
                    barDataset(
                        "평균 좌우 각도 차이",
                        jointDifferences(result),
                        COLORS.purple
                    )
                ]
            },
            chartOptions({
                type: "bar",
                unit: "°",
                min: 0
            })
        );

        createChart(
            "trunkAngleChart",
            "line",
            {
                labels: frameLabels(result),

                datasets: [
                    lineDataset(
                        "몸통 기울기",
                        result.frames.map(
                            frame =>
                                frame.body?.trunk ?? null
                        ),
                        COLORS.green
                    )
                ]
            },
            chartOptions({
                unit: "°"
            })
        );

        createChart(
            "jointRangeChart",
            "bar",
            {
                labels: Object.values(JOINTS),

                datasets: [
                    barDataset(
                        "왼쪽 가동범위",
                        jointRanges(result, "left"),
                        COLORS.blue
                    ),

                    barDataset(
                        "오른쪽 가동범위",
                        jointRanges(result, "right"),
                        COLORS.orange
                    )
                ]
            },
            chartOptions({
                type: "bar",
                unit: "°",
                min: 0,
                max: 180
            })
        );

        renderPhaseDuration(result);
    }

    /* =====================================================
       08. 동작 단계 시간
    ===================================================== */

    function calculatePhases(result) {
        if (!result?.frames?.length) return [];

        const first = result.frames[0].t;

        const last =
            result.frames[result.frames.length - 1].t;

        const events = [
            {
                name: "시작",
                t: first
            }
        ];

        if (valid(result.jump?.takeoff)) {
            events.push({
                name: "도약 추정",
                t: result.jump.takeoff
            });
        }

        if (valid(result.shot?.release?.t)) {
            events.push({
                name: "릴리스 추정",
                t: result.shot.release.t
            });
        }

        if (valid(result.jump?.peak)) {
            events.push({
                name: "점프 최고점",
                t: result.jump.peak
            });
        }

        if (valid(result.jump?.landing)) {
            events.push({
                name: "착지 추정",
                t: result.jump.landing
            });
        }

        events.push({
            name: "종료",
            t: last
        });

        events.sort((a, b) => a.t - b.t);

        const phases = [];

        for (let i = 1; i < events.length; i++) {
            const current = events[i];
            const previous = events[i - 1];

            const duration = current.t - previous.t;

            if (duration <= 0.01) continue;

            phases.push({
                name:
                    `${previous.name} → ${current.name}`,

                duration: round(duration, 3)
            });
        }

        return phases;
    }

    function renderPhaseDuration(result) {
        const phases = calculatePhases(result);

        createChart(
            "phaseDurationChart",
            "bar",
            {
                labels: phases.map(
                    phase => phase.name
                ),

                datasets: [
                    barDataset(
                        "소요 시간",
                        phases.map(
                            phase => phase.duration
                        ),
                        COLORS.orange
                    )
                ]
            },
            chartOptions({
                type: "bar",
                unit: "초",
                min: 0
            })
        );
    }

    /* =====================================================
       09. 농구공 궤적 그래프
    ===================================================== */

    function renderTrajectory(result = getMainResult()) {
        if (!result?.frames) return;

        const frames = result.frames;

        const scale =
            result.calibration?.metersPerPixel ?? 1;

        const calibrated =
            valid(result.calibration?.metersPerPixel);

        const tracked = frames
            .filter(frame => frame.ball);

        if (!tracked.length) {
            destroyChart("ballHeightChart");
            destroyChart("ballSpeedChart");
            return;
        }

        const first = tracked[0];

        const firstY =
            first.ball.y * first.height;

        const heights = frames.map(frame => {
            if (!frame.ball) return null;

            const y =
                frame.ball.y * frame.height;

            return round(
                (firstY - y) * scale,
                3
            );
        });

        const speeds = frames.map((frame, index) => {
            if (index === 0 || !frame.ball) {
                return null;
            }

            const previous = frames[index - 1];

            if (!previous.ball) return null;

            const dt = frame.t - previous.t;

            if (dt <= 0 || dt > 0.25) {
                return null;
            }

            const dx =
                (frame.ball.x - previous.ball.x) *
                frame.width;

            const dy =
                (frame.ball.y - previous.ball.y) *
                frame.height;

            return round(
                Math.hypot(dx, dy) * scale / dt,
                2
            );
        });

        createChart(
            "ballHeightChart",
            "line",
            {
                labels: frameLabels(result),

                datasets: [
                    lineDataset(
                        "첫 추적점 대비 높이",
                        heights,
                        COLORS.orange,
                        {
                            fill: true
                        }
                    )
                ]
            },
            chartOptions({
                unit: calibrated ? "m" : "px"
            })
        );

        createChart(
            "ballSpeedChart",
            "line",
            {
                labels: frameLabels(result),

                datasets: [
                    lineDataset(
                        "화면상 공 이동 속도",
                        speeds,
                        COLORS.cyan
                    )
                ]
            },
            chartOptions({
                unit: calibrated ? "m/s" : "px/s",
                min: 0
            })
        );
    }

    /* =====================================================
       10. 비교분석 시간 정규화
    ===================================================== */

    function nearestFrame(frames, time) {
        if (!frames?.length) return null;

        let low = 0;
        let high = frames.length - 1;

        while (low < high) {
            const middle =
                Math.floor((low + high) / 2);

            if (frames[middle].t < time) {
                low = middle + 1;
            } else {
                high = middle;
            }
        }

        const current = frames[low];
        const previous = frames[low - 1];

        if (!previous) return current;

        return Math.abs(previous.t - time) <
            Math.abs(current.t - time)
            ? previous
            : current;
    }

    function frameMetric(frame, key, hand) {
        if (!frame) return null;

        if (JOINT_KEYS.includes(key)) {
            return frame.angles?.[key]?.[hand] ?? null;
        }

        switch (key) {
            case "trunk":
                return frame.body?.trunk ?? null;

            case "stance":
                return frame.body?.stanceRatio ?? null;

            case "symmetry":
                return frame.angles?.knee?.difference ?? null;

            case "center":
                return valid(frame.body?.center?.y)
                    ? (1 - frame.body.center.y) * 100
                    : null;

            case "ballPath":
                return valid(frame.ball?.y)
                    ? (1 - frame.ball.y) * 100
                    : null;

            default:
                return null;
        }
    }

    function comparisonSeries(comparison, key) {
        const A = comparison.A;
        const B = comparison.B;

        const phase =
            comparison.syncMode === "phase";

        const aStart = A.frames[0].t;
        const bStart = B.frames[0].t;

        const aEnd =
            A.frames[A.frames.length - 1].t;

        const bEnd =
            B.frames[B.frames.length - 1].t;

        const offsetA = comparison.offsetA ?? 0;
        const offsetB = comparison.offsetB ?? 0;

        const start = Math.max(
            aStart - offsetA,
            bStart - offsetB
        );

        const end = Math.min(
            aEnd - offsetA,
            bEnd - offsetB
        );

        const labels = [];
        const valuesA = [];
        const valuesB = [];

        if (!phase && end <= start) {
            return {
                labels,
                valuesA,
                valuesB
            };
        }

        for (let i = 0; i <= 100; i++) {
            const ratio = i / 100;

            const t =
                start + (end - start) * ratio;

            const timeA = phase
                ? aStart + (aEnd - aStart) * ratio
                : t + offsetA;

            const timeB = phase
                ? bStart + (bEnd - bStart) * ratio
                : t + offsetB;

            const frameA = nearestFrame(
                A.frames,
                timeA
            );

            const frameB = nearestFrame(
                B.frames,
                timeB
            );

            labels.push(
                phase
                    ? `${i}%`
                    : `${round(t, 2)}초`
            );

            valuesA.push(
                frameMetric(frameA, key, getHand(A))
            );

            valuesB.push(
                frameMetric(frameB, key, getHand(B))
            );
        }

        return {
            labels,
            valuesA,
            valuesB
        };
    }

    /* =====================================================
       11. 비교분석 그래프
    ===================================================== */

    function renderComparison(
        comparison = getComparison()
    ) {
        if (
            !comparison?.A?.frames?.length ||
            !comparison?.B?.frames?.length
        ) return;

        reportState.currentComparison = comparison;

        const A = comparison.A;
        const B = comparison.B;

        const selected =
            $("comparisonMetric").value;

        const supported = [
            ...JOINT_KEYS,
            "trunk",
            "stance",
            "symmetry",
            "center",
            "ballPath"
        ];

        const key = supported.includes(selected)
            ? selected
            : "knee";

        const series = comparisonSeries(
            comparison,
            key
        );

        const unit =
            key === "stance"
                ? "배"
                : ["center", "ballPath"].includes(key)
                    ? "%"
                    : "°";

        createChart(
            "comparisonLineChart",
            "line",
            {
                labels: series.labels,

                datasets: [
                    lineDataset(
                        "선수 A",
                        series.valuesA,
                        COLORS.blue
                    ),

                    lineDataset(
                        "선수 B",
                        series.valuesB,
                        COLORS.orange
                    )
                ]
            },
            chartOptions({
                title: METRICS[key] ?? "무릎 각도",
                unit
            })
        );

        createChart(
            "comparisonBarChart",
            "bar",
            {
                labels: Object.values(JOINTS),

                datasets: [
                    barDataset(
                        "선수 A 평균 관절각",
                        jointAverages(A, getHand(A)),
                        COLORS.blue
                    ),

                    barDataset(
                        "선수 B 평균 관절각",
                        jointAverages(B, getHand(B)),
                        COLORS.orange
                    )
                ]
            },
            chartOptions({
                type: "bar",
                unit: "°",
                min: 0,
                max: 180
            })
        );

        createChart(
            "comparisonRadarChart",
            "radar",
            {
                labels: Object.values(JOINTS),

                datasets: [
                    radarDataset(
                        "선수 A",
                        jointRanges(A, getHand(A)),
                        COLORS.blue
                    ),

                    radarDataset(
                        "선수 B",
                        jointRanges(B, getHand(B)),
                        COLORS.orange
                    )
                ]
            },
            chartOptions({
                type: "radar",
                title: "6개 관절 가동범위",
                unit: "°",
                min: 0,
                max: 180
            })
        );

        renderComparisonTrajectory(comparison);

        renderComparisonPhases(comparison);
    }

    /* =====================================================
       12. 두 선수 궤적 비교
    ===================================================== */

    function trajectoryPoints(result, type) {
        const hand = getHand(result);

        const indices = {
            wrist: hand === "left" ? 15 : 16,
            hip: hand === "left" ? 23 : 24,
            ankle: hand === "left" ? 27 : 28
        };

        const points = [];

        for (const frame of result.frames) {
            let point;

            if (type === "ball") {
                point = frame.ball;
            } else if (type === "center") {
                point = frame.body?.center;
            } else {
                point = frame.landmarks?.[
                    indices[type]
                ];
            }

            if (
                !point ||
                !valid(point.x) ||
                !valid(point.y)
            ) continue;

            if (
                type !== "ball" &&
                (point.visibility ?? 1) < 0.5
            ) continue;

            points.push({
                x: round(point.x * 100, 3),
                y: round((1 - point.y) * 100, 3)
            });
        }

        return points;
    }

    function renderComparisonTrajectory(comparison) {
        const type =
            $("comparisonPathType").value;

        const a = trajectoryPoints(
            comparison.A,
            type
        );

        const b = trajectoryPoints(
            comparison.B,
            type
        );

        const options = chartOptions({
            type: "scatter",
            title: "화면 크기 대비 상대 좌표",
            unit: "%"
        });

        options.scales.x = {
            type: "linear",
            min: 0,
            max: 100,

            grid: {
                color: COLORS.grid
            },

            ticks: {
                color: COLORS.text
            },

            title: {
                display: true,
                text: "수평 위치 (%)",
                color: COLORS.text
            }
        };

        options.scales.y.min = 0;
        options.scales.y.max = 100;

        options.interaction.mode = "nearest";

        createChart(
            "comparisonTrajectoryChart",
            "scatter",
            {
                datasets: [
                    {
                        label: "선수 A",

                        data: a,

                        borderColor: COLORS.blue,
                        backgroundColor: COLORS.blue,

                        showLine: true,

                        pointRadius: 1.8,
                        borderWidth: 2.6
                    },

                    {
                        label: "선수 B",

                        data: b,

                        borderColor: COLORS.orange,
                        backgroundColor: COLORS.orange,

                        showLine: true,

                        pointRadius: 1.8,
                        borderWidth: 2.6
                    }
                ]
            },
            options
        );
    }

    /* =====================================================
       13. 동작 단계 비교
    ===================================================== */

    function renderComparisonPhases(comparison) {
        const A = comparison.A;
        const B = comparison.B;

        const items = [
            {
                label: "전체 분석 구간",
                a: A.duration,
                b: B.duration,
                unit: "초"
            },

            {
                label: "릴리스 소요 시간",
                a: A.shot?.releaseTime,
                b: B.shot?.releaseTime,
                unit: "초"
            },

            {
                label: "릴리스 각도 추정",
                a: A.shot?.releaseAngle,
                b: B.shot?.releaseAngle,
                unit: "°"
            },

            {
                label: "체공시간 추정",
                a: A.jump?.flightTime,
                b: B.jump?.flightTime,
                unit: "초"
            },

            {
                label: "평균 몸통 기울기",
                a: A.trunkStats?.mean,
                b: B.trunkStats?.mean,
                unit: "°"
            },

            {
                label: "드리블 템포",
                a: A.dribble?.tempo,
                b: B.dribble?.tempo,
                unit: "회/분"
            }
        ];

        $("comparisonPhaseResults").innerHTML =
            items.map(item => `
                <div class="diagnostic-row">

                    <span>
                        ${escapeHTML(item.label)}
                    </span>

                    <div>

                        <strong style="color:#32b6ff">
                            ${display(item.a, item.unit, 2)}
                        </strong>

                        <span> / </span>

                        <strong style="color:#ff833f">
                            ${display(item.b, item.unit, 2)}
                        </strong>

                        <p>
                            차이
                            ${signed(
                                difference(item.a, item.b),
                                item.unit
                            )}
                        </p>

                    </div>

                </div>
            `).join("");
    }

    /* =====================================================
       14. 성장 분석 지표
    ===================================================== */

    const PROGRESS_METRICS = {
        elbow: {
            name: "평균 팔꿈치 각도",
            unit: "°"
        },

        knee: {
            name: "평균 무릎 각도",
            unit: "°"
        },

        hip: {
            name: "평균 고관절 각도",
            unit: "°"
        },

        ankle: {
            name: "평균 발목 각도",
            unit: "°"
        },

        shoulder: {
            name: "평균 어깨 각도",
            unit: "°"
        },

        wrist: {
            name: "평균 손목 각도",
            unit: "°"
        },

        trunk: {
            name: "평균 몸통 기울기",
            unit: "°"
        },

        symmetry: {
            name: "무릎 좌우 평균 차이",
            unit: "°"
        },

        releaseAngle: {
            name: "릴리스 각도 추정",
            unit: "°"
        },

        releaseHeight: {
            name: "릴리스 높이 추정",
            unit: "m"
        },

        releaseTime: {
            name: "릴리스 소요 시간",
            unit: "초"
        },

        flightTime: {
            name: "체공시간 추정",
            unit: "초"
        },

        dribbleTempo: {
            name: "드리블 템포",
            unit: "회/분"
        },

        confidence: {
            name: "관절 인식 품질",
            unit: "%"
        }
    };

    function metricValue(result, key) {
        if (!result) return null;

        if (JOINT_KEYS.includes(key)) {
            return result.jointStats?.[key]?.[
                getHand(result)
            ]?.mean ?? null;
        }

        switch (key) {
            case "trunk":
                return result.trunkStats?.mean ?? null;

            case "symmetry":
                return result.jointStats?.knee
                    ?.difference?.mean ?? null;

            case "releaseAngle":
                return result.shot?.releaseAngle ?? null;

            case "releaseHeight":
                return result.shot?.releaseHeight ?? null;

            case "releaseTime":
                return result.shot?.releaseTime ?? null;

            case "flightTime":
                return result.jump?.flightTime ?? null;

            case "dribbleTempo":
                return result.dribble?.tempo ?? null;

            case "confidence":
                return valid(result.confidence)
                    ? result.confidence * 100
                    : null;

            default:
                return null;
        }
    }

    function refreshProgressMetrics() {
        const items = Object.entries(
            PROGRESS_METRICS
        ).map(([id, item]) => ({
            id,
            name: item.name
        }));

        fillSelect(
            $("progressMetric"),
            items,
            null
        );

        if (!$("progressMetric").value) {
            $("progressMetric").value = "knee";
        }
    }

    function progressRecords(
        playerId,
        motionId,
        period
    ) {
        const records = state.records.filter(record =>
            record.type === "single" &&
            record.playerId === playerId &&
            record.motionId === motionId &&
            record.result
        );

        return filterByPeriod(records, period)
            .sort(
                (a, b) =>
                    new Date(a.date) -
                    new Date(b.date)
            );
    }

    /* =====================================================
       15. 선수 성장 그래프
    ===================================================== */

    function renderProgress() {
        const playerId =
            $("progressPlayer").value;

        const motionId =
            $("progressMotion").value;

        const key =
            $("progressMetric").value;

        const period =
            $("progressPeriod").value;

        const metric = PROGRESS_METRICS[key];

        if (!playerId || !motionId || !metric) {
            setText(
                "progressFeedback",
                "선수와 동일한 농구 동작을 선택해주세요."
            );

            $("progressMetrics").replaceChildren();

            [
                "progressLineChart",
                "progressBarChart",
                "consistencyChart"
            ].forEach(destroyChart);

            return;
        }

        const records = progressRecords(
            playerId,
            motionId,
            period
        );

        const samples = records.map(record => ({
            date: record.date,
            value: metricValue(record.result, key)
        })).filter(sample => valid(sample.value));

        if (!samples.length) {
            $("progressMetrics").replaceChildren();

            [
                "progressLineChart",
                "progressBarChart",
                "consistencyChart"
            ].forEach(destroyChart);

            setText(
                "progressFeedback",
                "해당 조건에서 측정 가능한 데이터가 없습니다."
            );

            return;
        }

        const first = samples[0];

        const last =
            samples[samples.length - 1];

        const values = samples.map(
            item => item.value
        );

        const change = difference(
            last.value,
            first.value
        );

        const sd = standardDeviation(values);

        $("progressMetrics").innerHTML = [
            metricCard(
                "유효 측정 횟수",
                samples.length,
                "회"
            ),

            metricCard(
                "최초 측정",
                first.value,
                metric.unit
            ),

            metricCard(
                "최근 측정",
                last.value,
                metric.unit
            ),

            metricCard(
                "측정값 변화",
                signed(change),
                metric.unit
            ),

            metricCard(
                "전체 평균",
                mean(values),
                metric.unit
            ),

            metricCard(
                "측정값 표준편차",
                sd,
                metric.unit
            )
        ].join("");

        createChart(
            "progressLineChart",
            "line",
            {
                labels: samples.map(
                    item => dateLabel(item.date)
                ),

                datasets: [
                    lineDataset(
                        metric.name,
                        values,
                        COLORS.blue,
                        {
                            fill: true
                        }
                    )
                ]
            },
            chartOptions({
                unit: metric.unit,
                title: metric.name
            })
        );

        createChart(
            "progressBarChart",
            "bar",
            {
                labels: ["최초", "최근"],

                datasets: [{
                    label: metric.name,

                    data: [
                        first.value,
                        last.value
                    ],

                    backgroundColor: [
                        COLORS.orange,
                        COLORS.blue
                    ],

                    borderRadius: 8,
                    maxBarThickness: 80
                }]
            },
            chartOptions({
                type: "bar",
                unit: metric.unit
            })
        );

        const average = mean(values);

        createChart(
            "consistencyChart",
            "bar",
            {
                labels: samples.map(
                    item => dateLabel(item.date)
                ),

                datasets: [
                    barDataset(
                        "전체 평균과의 절대 차이",
                        values.map(value =>
                            round(
                                Math.abs(value - average),
                                2
                            )
                        ),
                        COLORS.purple
                    )
                ]
            },
            chartOptions({
                type: "bar",
                unit: metric.unit,
                min: 0
            })
        );

        $("progressFeedback").innerHTML =
            feedbackCard(
                "기간별 측정 결과",

                `${metric.name}이 최초 ${
                    display(first.value, metric.unit, 2)
                }에서 최근 ${
                    display(last.value, metric.unit, 2)
                }로 변화했습니다.`
            ) +

            feedbackCard(
                "결과 해석",

                samples.length < 3
                    ? "측정 횟수가 적어 변화 추세를 판단하기 어렵습니다. 동일한 촬영 조건에서 반복 측정해주세요."
                    : "촬영 방향, 동작 수행 속도, 분석 구간을 동일하게 맞춰 비교하세요. 각도 증가나 감소 자체가 경기력 향상을 의미하지는 않습니다.",

                "warning"
            );
    }

    /* =====================================================
       16. 동작별 추천 훈련
    ===================================================== */

    const TRAINING_LIBRARY = {
        shooting: [
            {
                name: "근거리 폼 슈팅",

                description:
                    "골대 가까이에서 팔꿈치와 손목 움직임을 촬영하고 릴리스 전후 동작을 비교합니다.",

                focus:
                    "팔꿈치 신전과 팔로스루의 반복 일관성"
            },

            {
                name: "캐치앤슛 반복 촬영",

                description:
                    "같은 위치에서 패스를 받은 후 슛을 시도하고 준비 동작부터 릴리스까지의 시간을 비교합니다.",

                focus:
                    "준비 자세와 슈팅 리듬"
            },

            {
                name: "슛 궤적 비교",

                description:
                    "동일한 위치에서 여러 번 촬영하여 공의 이동 경로와 릴리스 지점을 비교합니다.",

                focus:
                    "릴리스 위치와 궤적의 일관성"
            }
        ],

        finishing: [
            {
                name: "레이업 스텝 연습",

                description:
                    "낮은 속도에서 마지막 두 스텝과 도약 발을 확인하고 좌우 방향을 번갈아 연습합니다.",

                focus:
                    "스텝 순서와 도약 타이밍"
            },

            {
                name: "좌우 마무리 비교",

                description:
                    "오른손과 왼손 레이업 영상을 같은 각도에서 촬영하여 동작 차이를 확인합니다.",

                focus:
                    "양쪽 동작의 협응"
            }
        ],

        dribbling: [
            {
                name: "좌우 제자리 드리블",

                description:
                    "동일한 시간 동안 양손의 드리블 횟수와 공의 높이를 비교합니다.",

                focus:
                    "드리블 높이와 반복 리듬"
            },

            {
                name: "크로스오버 촬영",

                description:
                    "정면에서 공의 이동 경로와 골반의 좌우 이동을 확인합니다.",

                focus:
                    "공과 신체 중심의 이동 순서"
            }
        ],

        passing: [
            {
                name: "고정 목표 패스",

                description:
                    "같은 거리의 목표물을 향해 패스하고 팔꿈치 움직임과 공이 손을 떠나는 시점을 비교합니다.",

                focus:
                    "패스 방향과 팔의 움직임"
            }
        ],

        defense: [
            {
                name: "수비 사이드 스텝",

                description:
                    "짧은 구간을 좌우로 이동하며 스탠스 너비와 몸통 기울기의 변화를 촬영합니다.",

                focus:
                    "수비 자세 유지와 좌우 이동"
            },

            {
                name: "클로즈아웃 동작 확인",

                description:
                    "낮은 속도에서 접근과 정지 동작을 구분해 촬영합니다.",

                focus:
                    "감속 구간과 자세 회복"
            }
        ],

        rebound: [
            {
                name: "리바운드 동작 촬영",

                description:
                    "준비 자세, 도약, 공 확보, 착지 장면을 순서대로 확인합니다.",

                focus:
                    "점프 전후 자세 변화"
            }
        ],

        footwork: [
            {
                name: "피벗 및 스텝 연습",

                description:
                    "기준점을 표시하고 천천히 방향을 바꾸며 발의 이동 경로를 비교합니다.",

                focus:
                    "지지 발과 회전 방향"
            }
        ],

        post: [
            {
                name: "포스트 턴 동작 연습",

                description:
                    "수비수 없이 양방향 회전 동작을 촬영하고 골반과 어깨의 움직임을 비교합니다.",

                focus:
                    "상체 회전과 발의 위치"
            }
        ],

        agility: [
            {
                name: "저속 방향 전환 촬영",

                description:
                    "짧은 거리에서 방향을 바꾸고 감속 전후의 몸통 기울기와 발의 위치를 확인합니다.",

                focus:
                    "방향 전환 전후 자세"
            }
        ],

        custom: [
            {
                name: "동일 동작 반복 측정",

                description:
                    "같은 촬영 환경에서 여러 번 동작을 수행하고 선택한 지표의 변화를 확인합니다.",

                focus:
                    "개인별 동작 일관성"
            }
        ]
    };

    function renderTraining(result) {
        const category =
            result.category ?? "custom";

        const items =
            TRAINING_LIBRARY[category] ??
            TRAINING_LIBRARY.custom;

        $("reportTraining").innerHTML =
            items.map((item, index) => `
                <article class="training-card">

                    <h4>
                        ${index + 1}. ${escapeHTML(item.name)}
                    </h4>

                    <p>
                        ${escapeHTML(item.description)}
                    </p>

                    <strong>
                        관찰 항목
                    </strong>

                    <p>
                        ${escapeHTML(item.focus)}
                    </p>

                </article>
            `).join("");
    }

    /* =====================================================
       17. 분석 관찰 결과
    ===================================================== */

    function renderCoaching(result) {
        const observations = [];
        const checks = [];

        if (valid(result.validFrameRatio)) {
            observations.push(
                feedbackCard(
                    "자세 인식 결과",

                    `전체 ${
                        result.frameCount
                    }개 분석 프레임에서 ${
                        result.validFrameCount
                    }개의 유효 자세를 확인했습니다.`
                )
            );

            if (result.validFrameRatio < 0.75) {
                checks.push(
                    feedbackCard(
                        "재촬영 검토",

                        "선수 인식이 누락된 구간이 많아 측정값의 해석에 주의가 필요합니다.",

                        "warning"
                    )
                );
            }
        }

        const differences = JOINT_KEYS.map(key => ({
            key,
            label: JOINTS[key],

            value:
                result.jointStats?.[key]
                    ?.difference?.mean
        })).filter(
            item => valid(item.value)
        );

        differences.sort(
            (a, b) => b.value - a.value
        );

        if (differences.length) {
            const largest = differences[0];

            const smallest =
                differences[differences.length - 1];

            observations.push(
                feedbackCard(
                    "관절별 좌우 차이",

                    `측정된 관절 중 ${
                        smallest.label
                    }의 평균 좌우 각도 차이가 ${
                        display(smallest.value, "°")
                    }로 가장 작았습니다.`
                )
            );

            checks.push(
                feedbackCard(
                    "추가 관찰 항목",

                    `${largest.label}에서 평균 ${
                        display(largest.value, "°")
                    }의 좌우 각도 차이가 관측되었습니다. 동작 특성과 촬영 방향을 고려해 확인하세요.`
                )
            );
        }

        if (result.shot?.detected) {
            observations.push(
                feedbackCard(
                    "슛 릴리스 관찰",

                    `릴리스 각도 추정값은 ${
                        display(result.shot.releaseAngle, "°")
                    }이며 영상 시작부터 릴리스까지 ${
                        display(result.shot.releaseTime, "초", 3)
                    }가 소요되었습니다.`
                )
            );

            checks.push(
                feedbackCard(
                    "슈팅 반복 비교",

                    "여러 슛의 릴리스 위치와 궤적을 같은 카메라 위치에서 비교하여 반복 동작의 일관성을 확인하세요."
                )
            );
        }

        if (result.shot && !result.shot.detected) {
            checks.push(
                feedbackCard(
                    "공 인식 확인",

                    "릴리스 지점을 검출하지 못해 일부 슈팅 지표를 계산하지 않았습니다.",

                    "warning"
                )
            );
        }

        if (result.dribble) {
            observations.push(
                feedbackCard(
                    "드리블 관찰",

                    `드리블 ${
                        display(result.dribble.count, "회")
                    }가 추정되었으며 템포는 ${
                        display(result.dribble.tempo, "회/분")
                    }입니다.`
                )
            );
        }

        if (result.jump) {
            observations.push(
                feedbackCard(
                    "도약 및 착지 관찰",

                    `체공시간 추정값은 ${
                        display(result.jump.flightTime, "초", 3)
                    }입니다.`
                )
            );
        }

        $("reportStrengths").innerHTML =
            observations.join("") ||
            `<p>측정 결과가 부족합니다.</p>`;

        $("reportImprovements").innerHTML =
            checks.join("");
    }

    /* =====================================================
       18. 리포트 선수 정보
    ===================================================== */

    function renderPlayerInfo(player, result, record) {
        const handNames = {
            right: "오른손",
            left: "왼손",
            both: "양손"
        };

        const info = [
            [
                "선수명",
                record?.playerName ??
                player?.name ??
                "미등록 선수"
            ],

            ["소속", player?.team || "미입력"],

            ["포지션", player?.position || "미입력"],

            [
                "신장",
                display(player?.height, "cm")
            ],

            [
                "체중",
                display(player?.weight, "kg")
            ],

            [
                "주사용 손",
                handNames[player?.hand] ??
                handNames[result.hand] ??
                "미입력"
            ],

            [
                "분석 동작",
                result.motionName ?? "미선택"
            ],

            [
                "분석 일시",
                formatDate(
                    record?.date ??
                    result.createdAt ??
                    new Date()
                )
            ],

            [
                "분석 구간",
                display(result.duration, "초", 2)
            ]
        ];

        const container = $("reportPlayerInfo");

        container.replaceChildren();

        if (
            typeof player?.photo === "string" &&
            /^data:image\/(jpeg|png|webp);base64,/.test(
                player.photo
            )
        ) {
            const image = document.createElement("img");

            image.src = player.photo;
            image.alt = "선수 프로필";

            image.style.width = "90px";
            image.style.height = "90px";
            image.style.borderRadius = "12px";
            image.style.objectFit = "cover";

            container.appendChild(image);
        }

        for (const [label, value] of info) {
            const item = document.createElement("div");

            const title = document.createElement("small");

            title.textContent = label;

            title.style.display = "block";

            const content =
                document.createElement("strong");

            content.textContent = String(value ?? "—");

            item.append(title, content);

            container.appendChild(item);
        }
    }

    /* =====================================================
       19. 리포트 핵심 수치
    ===================================================== */

    function renderReportMetrics(result) {
        const hand = getHand(result);

        const cards = [
            metricCard(
                "분석 프레임",
                result.frameCount,
                "개"
            ),

            metricCard(
                "유효 프레임 비율",
                percent(result.validFrameRatio)
            ),

            metricCard(
                "관절 인식 품질",
                percent(result.confidence)
            )
        ];

        const selected = result.metrics ?? [];

        for (const key of JOINT_KEYS) {
            if (!selected.includes(key)) continue;

            cards.push(
                metricCard(
                    `${JOINTS[key]} 평균 각도`,
                    result.jointStats?.[key]?.[hand]?.mean,
                    "°",

                    hand === "left"
                        ? "왼쪽 기준"
                        : "오른쪽 기준"
                )
            );
        }

        if (result.shot) {
            cards.push(
                metricCard(
                    "릴리스 각도",
                    result.shot.releaseAngle,
                    "°",
                    "영상 평면 추정"
                ),

                metricCard(
                    "릴리스 높이",
                    result.shot.releaseHeight,
                    "m",
                    "거리 보정 적용 시"
                ),

                metricCard(
                    "릴리스 소요 시간",
                    result.shot.releaseTime,
                    "초"
                )
            );
        }

        if (result.jump) {
            cards.push(
                metricCard(
                    "체공시간",
                    result.jump.flightTime,
                    "초",
                    "발 위치 기반 추정"
                ),

                metricCard(
                    "착지 위치 변화",
                    result.jump.landingShift,
                    result.jump.unit
                )
            );
        }

        if (result.dribble) {
            cards.push(
                metricCard(
                    "드리블 횟수",
                    result.dribble.count,
                    "회"
                ),

                metricCard(
                    "드리블 템포",
                    result.dribble.tempo,
                    "회/분"
                )
            );
        }

        $("reportMetrics").innerHTML =
            cards.join("");
    }

    /* =====================================================
       20. 리포트 주요 사진
    ===================================================== */

    function renderReportSnapshots(result) {
        const container = $("reportSnapshots");

        container.replaceChildren();

        const snapshots =
            result.snapshots ?? [];

        if (!snapshots.length) {
            container.textContent =
                "저장된 주요 동작 사진이 없습니다.";

            return;
        }

        for (const snapshot of snapshots) {
            if (
                typeof snapshot.image !== "string" ||
                !/^data:image\/(jpeg|png|webp);base64,/.test(
                    snapshot.image
                )
            ) continue;

            const card = document.createElement("figure");

            card.className = "keyframe-card";
            card.style.margin = "0";

            const image = document.createElement("img");

            image.src = snapshot.image;
            image.alt = snapshot.label;

            const caption =
                document.createElement("figcaption");

            caption.textContent =
                `${snapshot.label} · ${
                    formatTime(snapshot.t, true)
                }`;

            card.append(image, caption);

            container.appendChild(card);
        }
    }

    /* =====================================================
       21. 리포트 관절각 표
    ===================================================== */

    function renderReportTable(result) {
        $("reportTableHead").innerHTML = `
            <tr>
                <th>측정 부위</th>
                <th>왼쪽 평균</th>
                <th>오른쪽 평균</th>
                <th>좌우 평균 차이</th>
                <th>왼쪽 가동범위</th>
                <th>오른쪽 가동범위</th>
            </tr>
        `;

        $("reportTableBody").innerHTML =
            JOINT_KEYS.map(key => {
                const data =
                    result.jointStats?.[key];

                return `
                    <tr>

                        <td>${JOINTS[key]}</td>

                        <td>
                            ${display(data?.left?.mean, "°")}
                        </td>

                        <td>
                            ${display(data?.right?.mean, "°")}
                        </td>

                        <td>
                            ${display(data?.difference?.mean, "°")}
                        </td>

                        <td>
                            ${display(data?.left?.range, "°")}
                        </td>

                        <td>
                            ${display(data?.right?.range, "°")}
                        </td>

                    </tr>
                `;
            }).join("");
    }

    /* =====================================================
       22. 리포트 전용 그래프
    ===================================================== */

    function renderReportCharts(
        result,
        comparison = null
    ) {
        const labels = Object.values(JOINTS);

        const a = comparison?.A ?? result;
        const b = comparison?.B ?? result;

        const sideA = comparison
            ? getHand(a)
            : "left";

        const sideB = comparison
            ? getHand(b)
            : "right";

        const labelA =
            comparison ? "선수 A" : "왼쪽";

        const labelB =
            comparison ? "선수 B" : "오른쪽";

        createChart(
            "reportRadarChart",
            "radar",
            {
                labels,

                datasets: [
                    radarDataset(
                        labelA,
                        jointRanges(a, sideA),
                        "#1877db"
                    ),

                    radarDataset(
                        labelB,
                        jointRanges(b, sideB),
                        "#e96d2d"
                    )
                ]
            },
            chartOptions({
                type: "radar",
                title: "6개 관절의 가동범위",
                light: true,
                unit: "°",
                min: 0,
                max: 180
            })
        );

        createChart(
            "reportBarChart",
            "bar",
            {
                labels,

                datasets: [
                    barDataset(
                        labelA,
                        jointAverages(a, sideA),
                        "#1877db"
                    ),

                    barDataset(
                        labelB,
                        jointAverages(b, sideB),
                        "#e96d2d"
                    )
                ]
            },
            chartOptions({
                type: "bar",
                title: "관절별 평균 각도",
                light: true,
                unit: "°",
                min: 0,
                max: 180
            })
        );

        const joint =
            result.metrics?.includes("elbow")
                ? "elbow"
                : "knee";

        let lineLabels;
        let first;
        let second;

        if (comparison) {
            const series = comparisonSeries(
                comparison,
                joint
            );

            lineLabels = series.labels;
            first = series.valuesA;
            second = series.valuesB;

        } else {
            lineLabels = frameLabels(result);

            first = jointValues(
                result,
                joint,
                "left"
            );

            second = jointValues(
                result,
                joint,
                "right"
            );
        }

        createChart(
            "reportLineChart",
            "line",
            {
                labels: lineLabels,

                datasets: [
                    lineDataset(
                        labelA,
                        first,
                        "#1877db"
                    ),

                    lineDataset(
                        labelB,
                        second,
                        "#e96d2d"
                    )
                ]
            },
            chartOptions({
                title: `${JOINTS[joint]} 각도 변화`,
                light: true,
                unit: "°",
                min: 0,
                max: 180
            })
        );

        const balanceDatasets = [
            barDataset(
                comparison
                    ? "선수 A 좌우 차이"
                    : "좌우 평균 차이",

                jointDifferences(a),

                "#7253d6"
            )
        ];

        if (comparison) {
            balanceDatasets.push(
                barDataset(
                    "선수 B 좌우 차이",
                    jointDifferences(b),
                    "#e96d2d"
                )
            );
        }

        createChart(
            "reportBalanceChart",
            "bar",
            {
                labels,
                datasets: balanceDatasets
            },
            chartOptions({
                type: "bar",
                title: "좌우 관절각 차이",
                light: true,
                unit: "°",
                min: 0
            })
        );
    }

    /* =====================================================
       23. 보고서 전용 궤적 그림
    ===================================================== */

    function renderReportTrajectory(
        result,
        comparison = null
    ) {
        const canvas =
            $("reportTrajectoryCanvas");

        const ctx = canvas.getContext("2d");

        const width = canvas.width;
        const height = canvas.height;

        const margin = 50;

        ctx.clearRect(0, 0, width, height);

        ctx.fillStyle = "#f0f5fc";

        ctx.fillRect(0, 0, width, height);

        ctx.strokeStyle = "#d5e2f2";
        ctx.lineWidth = 1;

        for (let i = 0; i <= 10; i++) {
            const x =
                margin +
                (width - margin * 2) *
                i / 10;

            const y =
                margin +
                (height - margin * 2) *
                i / 10;

            ctx.beginPath();

            ctx.moveTo(x, margin);
            ctx.lineTo(x, height - margin);

            ctx.moveTo(margin, y);
            ctx.lineTo(width - margin, y);

            ctx.stroke();
        }

        const hasBall =
            result.frames.some(
                frame => Boolean(frame.ball)
            );

        const type = hasBall ? "ball" : "center";

        function draw(resultData, color) {
            const points = trajectoryPoints(
                resultData,
                type
            );

            if (!points.length) return 0;

            ctx.strokeStyle = color;
            ctx.lineWidth = 4;

            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            ctx.beginPath();

            points.forEach((point, index) => {
                const x =
                    margin +
                    point.x / 100 *
                    (width - margin * 2);

                const y =
                    height - margin -
                    point.y / 100 *
                    (height - margin * 2);

                if (index === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            });

            ctx.stroke();

            return points.length;
        }

        const countA = draw(
            comparison?.A ?? result,
            "#1877db"
        );

        let countB = 0;

        if (comparison) {
            countB = draw(
                comparison.B,
                "#e96d2d"
            );
        }

        ctx.fillStyle = "#163969";
        ctx.font = "bold 22px sans-serif";

        ctx.fillText(
            type === "ball"
                ? "농구공 상대 궤적"
                : "신체 중심 상대 궤적",

            margin,
            32
        );

        setText(
            "reportTrajectoryDetails",

            comparison
                ? `선수 A ${countA}개 좌표 · 선수 B ${countB}개 좌표 · 영상 크기 기준 상대 위치`
                : `총 ${countA}개 추적 좌표 · 영상 크기 기준 상대 위치`
        );
    }

    /* =====================================================
       24. 비교분석 보고서 표
    ===================================================== */

    function renderReportComparison(comparison) {
        const container =
            $("reportComparison");

        if (!comparison?.A || !comparison?.B) {
            container.textContent =
                "개인 분석 리포트입니다.";

            return;
        }

        const A = comparison.A;
        const B = comparison.B;

        const rows = JOINT_KEYS.map(key => {
            const a =
                A.jointStats?.[key]?.[
                    getHand(A)
                ]?.mean;

            const b =
                B.jointStats?.[key]?.[
                    getHand(B)
                ]?.mean;

            return {
                label: `${JOINTS[key]} 평균 각도`,

                a,
                b,

                unit: "°"
            };
        });

        rows.push(
            {
                label: "릴리스 각도 추정",
                a: A.shot?.releaseAngle,
                b: B.shot?.releaseAngle,
                unit: "°"
            },

            {
                label: "릴리스 소요 시간",
                a: A.shot?.releaseTime,
                b: B.shot?.releaseTime,
                unit: "초"
            },

            {
                label: "체공시간 추정",
                a: A.jump?.flightTime,
                b: B.jump?.flightTime,
                unit: "초"
            },

            {
                label: "평균 몸통 기울기",
                a: A.trunkStats?.mean,
                b: B.trunkStats?.mean,
                unit: "°"
            }
        );

        container.innerHTML = `
            <div class="table-scroll">

                <table class="data-table">

                    <thead>

                        <tr>
                            <th>분석 항목</th>
                            <th>선수 A</th>
                            <th>선수 B</th>
                            <th>차이 A-B</th>
                        </tr>

                    </thead>

                    <tbody>

                        ${
                            rows.map(row => `
                                <tr>

                                    <td>
                                        ${escapeHTML(row.label)}
                                    </td>

                                    <td>
                                        ${display(row.a, row.unit, 2)}
                                    </td>

                                    <td>
                                        ${display(row.b, row.unit, 2)}
                                    </td>

                                    <td>
                                        ${signed(
                                            difference(row.a, row.b),
                                            row.unit
                                        )}
                                    </td>

                                </tr>
                            `).join("")
                        }

                    </tbody>

                </table>

            </div>

            <p style="margin-top:12px">

                관절각은 분석 구간의 평균값입니다.
                릴리스 각도는 공의 분리 시점에서 추정합니다.

            </p>
        `;
    }

    /* =====================================================
       25. 측정 신뢰도 및 연구 한계
    ===================================================== */

    function renderQuality(result, comparison) {
        const limitations = [
            "단일 카메라에서 관찰한 관절각과 AI 추정 3D 좌표를 활용했습니다.",

            "실제 신체 중심은 별도 측정 없이 몸통의 주요 관절 위치로 근사했습니다.",

            "농구공은 색상, 형태, 위치의 연속성을 이용해 추적했습니다.",

            "가려진 관절 및 농구공의 위치에는 추정 오차가 발생할 수 있습니다.",

            "거리 보정은 기준 물체와 움직임이 동일한 평면에 있을 때 해석해야 합니다.",

            "인식 품질은 측정 정확도의 검증 백분율을 의미하지 않습니다.",

            "관절각의 차이만으로 자세의 우열이나 부상 가능성을 판단할 수 없습니다."
        ];

        if (comparison) {
            limitations.push(
                "선수 간 비교에는 촬영 방향, 신체 비율 및 동작 수행 속도의 차이가 영향을 줄 수 있습니다."
            );
        }

        $("reportQuality").innerHTML = `
            <div class="report-info-grid">

                <div>
                    <small>분석 프레임</small>
                    <strong>
                        ${escapeHTML(result.frameCount ?? "—")}
                    </strong>
                </div>

                <div>
                    <small>유효 프레임 비율</small>
                    <strong>
                        ${percent(result.validFrameRatio)}
                    </strong>
                </div>

                <div>
                    <small>평균 관절 인식 지표</small>
                    <strong>
                        ${percent(result.confidence)}
                    </strong>
                </div>

            </div>

            <ul>
                ${
                    limitations.map(text =>
                        `<li>${escapeHTML(text)}</li>`
                    ).join("")
                }
            </ul>
        `;

        $("reportReferences").innerHTML = `
            <h4>분석 방법 및 사용 기술</h4>

            <p>
                MediaPipe Pose Landmarker 기반 신체 좌표 추정
            </p>

            <p>
                세 좌표 사이의 벡터 내적을 이용한 관절각 계산
            </p>

            <p>
                시간에 따른 관절각 변화량을 이용한 각속도 계산
            </p>

            <p>
                Three.js 기반 3D 관절 좌표 시각화
            </p>

            <p>
                Chart.js 기반 통계 및 그래프 시각화
            </p>
        `;
    }

    /* =====================================================
       26. 성장 리포트
    ===================================================== */

    function renderProgressReport(record, result) {
        const records = progressRecords(
            record?.playerId ??
                $("reportPlayer").value,

            result.motionId,

            "all"
        );

        if (records.length < 2) {
            setText(
                "reportComparison",
                "동일 선수와 동일 동작의 분석 기록이 2개 이상 필요합니다."
            );

            return;
        }

        const first = records[0];
        const latest = records[records.length - 1];

        const rows = Object.entries(PROGRESS_METRICS)
            .map(([key, metric]) => {
                const a = metricValue(
                    first.result,
                    key
                );

                const b = metricValue(
                    latest.result,
                    key
                );

                if (!valid(a) || !valid(b)) {
                    return "";
                }

                return `
                    <tr>

                        <td>${escapeHTML(metric.name)}</td>

                        <td>
                            ${display(a, metric.unit, 2)}
                        </td>

                        <td>
                            ${display(b, metric.unit, 2)}
                        </td>

                        <td>
                            ${signed(
                                difference(b, a),
                                metric.unit
                            )}
                        </td>

                    </tr>
                `;
            }).join("");

        $("reportComparison").innerHTML = `
            <p>
                최초 측정 ${escapeHTML(formatDate(first.date))}
            </p>

            <p>
                최근 측정 ${escapeHTML(formatDate(latest.date))}
            </p>

            <div class="table-scroll">

                <table class="data-table">

                    <thead>

                        <tr>
                            <th>항목</th>
                            <th>최초</th>
                            <th>최근</th>
                            <th>변화량</th>
                        </tr>

                    </thead>

                    <tbody>${rows}</tbody>

                </table>

            </div>
        `;
    }

    /* =====================================================
       27. 전체 리포트 생성
    ===================================================== */

    async function generateReport(
        record = null,
        explicitResult = null
    ) {
        const mode = $("reportType").value;

        const source =
            explicitResult ??
            record?.result ??
            (
                mode === "comparison"
                    ? getComparison()
                    : getMainResult()
            );

        if (!source) {
            toast("분석할 기록을 선택해주세요.", "warning");
            return;
        }

        const comparison =
            source.A && source.B
                ? source
                : null;

        const result =
            comparison?.A ?? source;

        if (!result?.frames?.length) {
            toast("유효한 분석 결과가 없습니다.", "warning");
            return;
        }

        const playerId =
            record?.playerId ??
            comparison?.playerA ??
            $("reportPlayer").value;

        const player =
            getPlayer(playerId) ??
            activePlayer();

        reportState.currentRecord = record;
        reportState.currentResult = result;
        reportState.mode = mode;

        if (comparison) {
            reportState.currentComparison = comparison;
        }

        const title =
            mode === "progress"
                ? "농구 자세 성장 분석 보고서"
                : comparison
                    ? "농구 동작 비교분석 보고서"
                    : "농구 자세분석 보고서";

        setText("reportTitle", title);

        setText(
            "reportDate",
            `발행일 ${formatDate(new Date())}`
        );

        renderPlayerInfo(
            player,
            result,
            record
        );

        renderReportMetrics(result);

        renderReportSnapshots(result);

        renderReportTable(result);

        renderReportTrajectory(
            result,
            comparison
        );

        renderReportComparison(comparison);

        renderCoaching(result);

        renderTraining(result);

        renderQuality(result, comparison);

        if (mode === "progress") {
            renderProgressReport(
                record,
                result
            );
        }

        $("coachNotes").value =
            record?.notes ?? "";

        setText(
            "printedCoachNotes",
            record?.notes || "작성된 지도자 의견이 없습니다."
        );

        await new Promise(resolve =>
            requestAnimationFrame(resolve)
        );

        renderReportCharts(
            result,
            comparison
        );

        toast("분석 리포트를 생성했습니다.", "success");
    }

    /* =====================================================
       28. 리포트 기록 선택
    ===================================================== */

    function refreshSelectors() {
        const playerId =
            $("reportPlayer").value;

        const type =
            $("reportType").value;

        const records = state.records.filter(record => {
            if (
                playerId &&
                record.playerId !== playerId
            ) return false;

            if (type === "comparison") {
                return record.type === "comparison";
            }

            return record.type === "single";
        });

        const options = records.map(record => ({
            id: record.id,

            name:
                `${record.playerName} · ` +
                `${record.motionName} · ` +
                `${formatDate(record.date)}`
        }));

        fillSelect(
            $("reportRecord"),
            options,
            "분석 기록 선택"
        );
    }

    async function openRecord(record) {
        if (!record?.result) {
            toast("저장된 분석 결과가 없습니다.", "warning");
            return;
        }

        $("reportPlayer").value =
            record.playerId;

        $("reportType").value =
            record.type === "comparison"
                ? "comparison"
                : "individual";

        refreshSelectors();

        $("reportRecord").value =
            record.id;

        await generateReport(record);
    }

    async function generateSelectedReport() {
        const id = $("reportRecord").value;

        const record = state.records.find(
            item => item.id === id
        );

        if (id && !record) {
            toast("선택한 기록이 존재하지 않습니다.", "warning");
            return;
        }

        if (!record && $("reportType").value === "progress") {
            toast("성장 분석에 사용할 기록을 선택해주세요.", "warning");
            return;
        }

        await generateReport(record ?? null);
    }

    /* =====================================================
       29. 지도자 피드백
    ===================================================== */

    async function saveCoachNotes() {
        const record =
            reportState.currentRecord;

        if (!record) {
            toast(
                "지도자 의견을 저장하려면 분석 결과를 먼저 기록으로 저장해주세요.",
                "warning"
            );

            return;
        }

        const target = state.records.find(
            item => item.id === record.id
        );

        if (!target) {
            toast("저장된 기록을 찾을 수 없습니다.", "warning");
            return;
        }

        const notes = $("coachNotes").value
            .trim()
            .slice(0, 10000);

        APP.pushHistory();

        target.notes = notes;
        target.updatedAt = new Date().toISOString();

        reportState.currentRecord = target;

        await saveData();

        setText(
            "printedCoachNotes",
            notes || "작성된 지도자 의견이 없습니다."
        );

        toast("지도자 의견을 저장했습니다.", "success");
    }

    /* =====================================================
       30. PDF 출력
    ===================================================== */

    async function prepareReportOutput() {
        if (!reportState.currentResult) {
            throw new Error(
                "리포트를 먼저 생성해주세요."
            );
        }

        setText(
            "printedCoachNotes",

            $("coachNotes").value.trim() ||
            "작성된 지도자 의견이 없습니다."
        );

        if (document.fonts?.ready) {
            await document.fonts.ready;
        }

        const images = [
            ...$("reportDocument").querySelectorAll("img")
        ];

        await Promise.all(
            images.map(image =>
                image.decode?.().catch(() => {})
            )
        );

        for (const [id, chart] of reportState.charts) {
            if (id.startsWith("report")) {
                chart.resize();
                chart.update("none");
            }
        }

        await new Promise(resolve =>
            requestAnimationFrame(() =>
                requestAnimationFrame(resolve)
            )
        );
    }

    async function printReport() {
        try {
            await prepareReportOutput();

            window.print();

        } catch (error) {
            APP.showError(
                "PDF 출력 오류",
                error.message,
                error
            );
        }
    }

    /* =====================================================
       31. PNG 이미지 저장
    ===================================================== */

    function loadHtml2Canvas() {
        if (window.html2canvas) {
            return Promise.resolve(
                window.html2canvas
            );
        }

        if (reportState.html2canvasPromise) {
            return reportState.html2canvasPromise;
        }

        reportState.html2canvasPromise =
            new Promise((resolve, reject) => {
                const script =
                    document.createElement("script");

                script.src =
                    "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";

                script.async = true;

                script.onload = () => {
                    if (window.html2canvas) {
                        resolve(window.html2canvas);
                    } else {
                        reject(
                            new Error("이미지 저장 모듈 연결 실패")
                        );
                    }
                };

                script.onerror = () => {
                    reject(
                        new Error(
                            "이미지 저장 모듈을 불러올 수 없습니다."
                        )
                    );
                };

                document.head.appendChild(script);
            });

        return reportState.html2canvasPromise;
    }

    async function exportReportImage() {
        if (reportState.exporting) return;

        reportState.exporting = true;

        try {
            loading("보고서 이미지 준비 중", 10);

            await prepareReportOutput();

            const html2canvas =
                await loadHtml2Canvas();

            const element =
                $("reportDocument");

            loading("그래프 및 사진 변환 중", 45);

            const width = element.scrollWidth;
            const height = element.scrollHeight;

            const scale = Math.min(
                2,
                8000 / Math.max(width, height),
                Math.sqrt(
                    12000000 /
                    Math.max(width * height, 1)
                )
            );

            const canvas = await html2canvas(
                element,
                {
                    backgroundColor: "#f4f7fc",

                    scale,

                    useCORS: true,
                    allowTaint: false,

                    logging: false,

                    width,
                    height,

                    windowWidth: Math.max(
                        element.clientWidth,
                        1100
                    ),

                    onclone(clonedDocument) {
                        const cloned =
                            clonedDocument.getElementById(
                                "reportDocument"
                            );

                        cloned?.querySelectorAll(
                            ".no-print"
                        ).forEach(item => {
                            item.style.display = "none";
                        });

                        const notes =
                            clonedDocument.getElementById(
                                "coachNotes"
                            );

                        const printed =
                            clonedDocument.getElementById(
                                "printedCoachNotes"
                            );

                        if (notes) {
                            notes.style.display = "none";
                        }

                        if (printed) {
                            printed.style.display = "block";
                        }
                    }
                }
            );

            loading("PNG 파일 생성 중", 90);

            const blob = await new Promise(
                (resolve, reject) => {
                    canvas.toBlob(
                        result => {
                            if (result) {
                                resolve(result);
                            } else {
                                reject(
                                    new Error("PNG 변환 실패")
                                );
                            }
                        },
                        "image/png"
                    );
                }
            );

            downloadBlob(
                blob,
                `SILVERSTAR_REPORT_${Date.now()}.png`
            );

            toast(
                "리포트 이미지 저장을 요청했습니다.",
                "success"
            );

        } catch (error) {
            reportState.html2canvasPromise = null;

            APP.showError(
                "이미지 저장 오류",
                error.message,
                error
            );

        } finally {
            reportState.exporting = false;

            hideLoading();
        }
    }

    /* =====================================================
       32. 비교 리포트 직접 생성
    ===================================================== */

    async function comparisonReport() {
        const comparison = getComparison();

        if (!comparison) {
            toast(
                "비교분석을 먼저 실행해주세요.",
                "warning"
            );

            return;
        }

        APP.navigate("reports");

        $("reportType").value = "comparison";

        $("reportPlayer").value =
            comparison.playerA ??
            state.activePlayerId;

        refreshSelectors();

        $("reportRecord").value = "";

        await generateReport(
            null,
            comparison
        );
    }

    /* =====================================================
       33. 그래프 크기 재조정
    ===================================================== */

    function resize() {
        for (const chart of reportState.charts.values()) {
            const canvas = chart.canvas;

            if (
                canvas &&
                canvas.clientWidth > 0 &&
                canvas.clientHeight > 0
            ) {
                chart.resize();
            }
        }
    }

    /* =====================================================
       34. 페이지별 자동 렌더링
    ===================================================== */

    function onPageChange(page) {
        switch (page) {
            case "dashboard":
                renderDashboard();
                break;

            case "analysis":
                if (state.analysisResult) {
                    renderAnalysis(
                        state.analysisResult
                    );
                }
                break;

            case "comparison":
                if (state.comparisonResult) {
                    renderComparison(
                        state.comparisonResult
                    );
                }
                break;

            case "biomechanics":
                renderBiomechanics();
                break;

            case "trajectory":
                renderTrajectory();
                break;

            case "progress":
                refreshProgressMetrics();

                if (
                    !$("progressPlayer").value &&
                    state.activePlayerId
                ) {
                    $("progressPlayer").value =
                        state.activePlayerId;
                }

                if (
                    !$("progressMotion").value &&
                    state.selectedMotionId
                ) {
                    $("progressMotion").value =
                        state.selectedMotionId;
                }

                renderProgress();
                break;

            case "reports":
                refreshSelectors();
                break;
        }

        requestAnimationFrame(resize);
    }

    /* =====================================================
       35. 기능 버튼 연결
    ===================================================== */

    async function handleAction(action) {
        switch (action) {
            case "generate-report":
                await generateSelectedReport();
                break;

            case "comparison-report":
                await comparisonReport();
                break;

            case "save-coach-notes":
                await saveCoachNotes();
                break;

            case "print-report":
                await printReport();
                break;

            case "export-report-image":
                await exportReportImage();
                break;

            default:
                console.warn(
                    "알 수 없는 리포트 기능",
                    action
                );
        }
    }

    /* =====================================================
       36. 이벤트 등록
    ===================================================== */

    $("dashboardPeriod").addEventListener(
        "change",
        renderDashboard
    );

    $("analysisChartJoint").addEventListener(
        "change",
        () => renderAnalysis()
    );

    $("angularVelocityJoint").addEventListener(
        "change",
        () => renderBiomechanics()
    );

    $("comparisonMetric").addEventListener(
        "change",
        () => renderComparison()
    );

    $("comparisonPathType").addEventListener(
        "change",
        () => {
            const comparison = getComparison();

            if (comparison) {
                renderComparisonTrajectory(
                    comparison
                );
            }
        }
    );

    [
        "progressPlayer",
        "progressMotion",
        "progressPeriod",
        "progressMetric"
    ].forEach(id => {
        $(id).addEventListener(
            "change",
            renderProgress
        );
    });

    $("reportPlayer").addEventListener(
        "change",
        refreshSelectors
    );

    $("reportType").addEventListener(
        "change",
        refreshSelectors
    );

    $("coachNotes").addEventListener(
        "input",
        event => {
            setText(
                "printedCoachNotes",
                event.target.value
            );
        }
    );

    window.addEventListener("beforeprint", () => {
        for (const [id, chart] of reportState.charts) {
            if (id.startsWith("report")) {
                chart.resize(305, 210);
            }
        }
    });

    window.addEventListener("afterprint", () => {
        resize();
    });

    /* =====================================================
       37. 정리 및 초기화
    ===================================================== */

    function destroy() {
        for (const chart of reportState.charts.values()) {
            chart.destroy();
        }

        reportState.charts.clear();
    }

    window.addEventListener(
        "pagehide",
        event => {
            if (!event.persisted) {
                destroy();
            }
        }
    );

    refreshSelectors();
    refreshProgressMetrics();

    console.info(
        "[SILVERSTAR] 리포트 시스템 연결 완료"
    );

    /* =====================================================
       38. 외부 모듈 API
    ===================================================== */

    return {
        reportState,

        renderDashboard,

        renderAnalysis,
        renderBiomechanics,
        renderTrajectory,

        renderComparison,
        renderComparisonTrajectory,

        renderProgress,

        generateReport,

        openRecord,

        refreshSelectors,

        printReport,
        exportReportImage,

        saveCoachNotes,

        handleAction,
        onPageChange,

        resize,
        destroy
    };

}

/* =========================================================
   END OF REPORT.JS

   SILVERSTAR BASKETBALL LAB PRO
   SPORTS SCIENCE & MOTION ANALYSIS
========================================================= */