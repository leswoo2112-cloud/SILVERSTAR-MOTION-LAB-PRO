/* =========================================================
   SILVERSTAR BASKETBALL LAB PRO
   AI MOTION ANALYSIS ENGINE
   PART 1 / 2
========================================================= */

"use strict";

export async function createAnalysis(APP) {

    const {
        $,
        $$,
        state,
        clamp,
        toast,
        loading,
        hideLoading,
        setText,
        escapeHTML,
        formatTime,
        selectedMotion,
        activePlayer,
        METRICS,
        downloadBlob
    } = APP;

    /* =====================================================
       01. AI 모델 및 라이브러리 설정
    ===================================================== */

    const VISION_VERSION = "0.10.14";

    const WASM_PATH =
        `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/wasm`;

    const MODEL_PATHS = {
        lite:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",

        full:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",

        heavy:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task"
    };

    const COLORS = {
        skeleton: "#00d9ff",
        joint: "#ffffff",

        left: "#36a5ff",
        right: "#ff843d",

        center: "#ffda54",
        angle: "#ffffff",
        ball: "#ff843d",

        good: "#36e5a1",
        warning: "#ffcb58",
        bad: "#ff526b",

        playerA: "#32b6ff",
        playerB: "#ff833f"
    };

    /* =====================================================
       02. 신체 랜드마크 33개
    ===================================================== */

    const LM = {
        NOSE: 0,

        LEFT_EYE_INNER: 1,
        LEFT_EYE: 2,
        LEFT_EYE_OUTER: 3,

        RIGHT_EYE_INNER: 4,
        RIGHT_EYE: 5,
        RIGHT_EYE_OUTER: 6,

        LEFT_EAR: 7,
        RIGHT_EAR: 8,

        MOUTH_LEFT: 9,
        MOUTH_RIGHT: 10,

        LEFT_SHOULDER: 11,
        RIGHT_SHOULDER: 12,

        LEFT_ELBOW: 13,
        RIGHT_ELBOW: 14,

        LEFT_WRIST: 15,
        RIGHT_WRIST: 16,

        LEFT_PINKY: 17,
        RIGHT_PINKY: 18,

        LEFT_INDEX: 19,
        RIGHT_INDEX: 20,

        LEFT_THUMB: 21,
        RIGHT_THUMB: 22,

        LEFT_HIP: 23,
        RIGHT_HIP: 24,

        LEFT_KNEE: 25,
        RIGHT_KNEE: 26,

        LEFT_ANKLE: 27,
        RIGHT_ANKLE: 28,

        LEFT_HEEL: 29,
        RIGHT_HEEL: 30,

        LEFT_FOOT_INDEX: 31,
        RIGHT_FOOT_INDEX: 32
    };

    /* =====================================================
       03. 스켈레톤 연결 구조
    ===================================================== */

    const CONNECTIONS = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 7],

        [0, 4],
        [4, 5],
        [5, 6],
        [6, 8],

        [9, 10],

        [11, 12],

        [11, 13],
        [13, 15],
        [15, 17],
        [15, 19],
        [15, 21],
        [17, 19],

        [12, 14],
        [14, 16],
        [16, 18],
        [16, 20],
        [16, 22],
        [18, 20],

        [11, 23],
        [12, 24],
        [23, 24],

        [23, 25],
        [25, 27],
        [27, 29],
        [29, 31],
        [27, 31],

        [24, 26],
        [26, 28],
        [28, 30],
        [30, 32],
        [28, 32]
    ];

    const JOINTS = {
        shoulder: {
            label: "어깨",
            left: [13, 11, 23],
            right: [14, 12, 24]
        },

        elbow: {
            label: "팔꿈치",
            left: [11, 13, 15],
            right: [12, 14, 16]
        },

        wrist: {
            label: "손목",
            left: [13, 15, 19],
            right: [14, 16, 20]
        },

        hip: {
            label: "고관절",
            left: [11, 23, 25],
            right: [12, 24, 26]
        },

        knee: {
            label: "무릎",
            left: [23, 25, 27],
            right: [24, 26, 28]
        },

        ankle: {
            label: "발목",
            left: [25, 27, 31],
            right: [26, 28, 32]
        }
    };

    /* =====================================================
       04. 분석 엔진 상태
    ===================================================== */

    const engine = {
        pose: null,
        vision: null,

        modelName: null,
        modelPromise: null,

        running: false,
        cancelled: false,
        processing: false,

        liveRAF: null,

        frames: [],
        currentFrame: null,

        comparisonA: null,
        comparisonB: null,

        comparisonView: "split",

        fps: 0,
        frameCounter: 0,
        fpsStart: 0,

        sourceFPS: new WeakMap(),

        lastAnalysisTime: -Infinity,

        tracking: {
            main: null,
            A: null,
            B: null
        },

        smoothed: {
            main: null,
            A: null,
            B: null
        },

        manualTarget: {
            main: null,
            A: null,
            B: null
        },

        ballTrack: {
            main: null,
            A: null,
            B: null
        },

        paths: {
            ball: [],
            leftWrist: [],
            rightWrist: [],
            leftHip: [],
            rightHip: [],
            leftAnkle: [],
            rightAnkle: [],
            center: []
        },

        snapshots: [],

        corrections: new Map(),

        editMode: null,
        selectedJoint: null,

        hoop: null,

        calibration: {
            points: [],
            metersPerPixel: null
        },

        motion: null,

        three: null,
        comparisonThree: null,

        threeFrame: 0,
        threePlaying: false,

        sessionStart: 0,

        lastResult: null,

        currentSourceKey: "main"
    };

    const mainVideo = $("analysisVideo");

    const layers = {
        grid: $("analysisGridCanvas"),
        trajectory: $("analysisTrajectoryCanvas"),
        pose: $("analysisPoseCanvas"),
        angle: $("analysisAngleCanvas"),
        ball: $("analysisBallCanvas"),
        edit: $("analysisEditCanvas")
    };

    const ballCanvas = $("ballProcessingCanvas");

    const ballContext = ballCanvas.getContext(
        "2d",
        {
            willReadFrequently: true
        }
    );

    /* =====================================================
       05. 수학 및 통계 함수
    ===================================================== */

    function validNumber(value) {
        return Number.isFinite(value);
    }

    function round(value, decimals = 1) {
        if (!validNumber(value)) return null;

        const factor = 10 ** decimals;

        return Math.round(value * factor) / factor;
    }

    function mean(values) {
        const valid = values.filter(validNumber);

        if (!valid.length) return null;

        return valid.reduce(
            (sum, value) => sum + value,
            0
        ) / valid.length;
    }

    function median(values) {
        const valid = values
            .filter(validNumber)
            .sort((a, b) => a - b);

        if (!valid.length) return null;

        const middle = Math.floor(valid.length / 2);

        return valid.length % 2
            ? valid[middle]
            : (valid[middle - 1] + valid[middle]) / 2;
    }

    function standardDeviation(values) {
        const valid = values.filter(validNumber);

        if (valid.length < 2) return null;

        const average = mean(valid);

        const variance = mean(
            valid.map(value => (value - average) ** 2)
        );

        return Math.sqrt(variance);
    }

    function summarize(values) {
        const valid = values.filter(validNumber);

        if (!valid.length) {
            return {
                min: null,
                max: null,
                mean: null,
                range: null,
                sd: null,
                count: 0
            };
        }

        let min = Infinity;
        let max = -Infinity;

        for (const value of valid) {
            min = Math.min(min, value);
            max = Math.max(max, value);
        }

        return {
            min: round(min),
            max: round(max),
            mean: round(mean(valid)),
            range: round(max - min),
            sd: round(standardDeviation(valid)),
            count: valid.length
        };
    }

    function distance(a, b) {
        if (!a || !b) return null;

        return Math.hypot(
            b.x - a.x,
            b.y - a.y
        );
    }

    function midpoint(a, b) {
        if (!a || !b) return null;

        return {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            z: ((a.z ?? 0) + (b.z ?? 0)) / 2,

            visibility: Math.min(
                a.visibility ?? 1,
                b.visibility ?? 1
            )
        };
    }

    function visibility(point) {
        if (!point) return 0;

        return Math.min(
            point.visibility ?? 1,
            point.presence ?? 1
        );
    }

    function threshold() {
        return Number(
            $("confidenceThreshold")?.value ?? 0.6
        );
    }

    function visible(point, minimum = threshold()) {
        return Boolean(
            point &&
            validNumber(point.x) &&
            validNumber(point.y) &&
            visibility(point) >= minimum
        );
    }

    function pixelPoint(point, width, height) {
        if (!point) return null;

        return {
            x: point.x * width,
            y: point.y * height,
            z: (point.z ?? 0) * width,
            visibility: visibility(point)
        };
    }

    function angle2D(a, b, c) {
        if (!a || !b || !c) return null;

        const ax = a.x - b.x;
        const ay = a.y - b.y;

        const cx = c.x - b.x;
        const cy = c.y - b.y;

        const first = Math.hypot(ax, ay);
        const second = Math.hypot(cx, cy);

        if (first < 0.001 || second < 0.001) {
            return null;
        }

        const cosine = clamp(
            (ax * cx + ay * cy) / (first * second),
            -1,
            1
        );

        return Math.acos(cosine) * 180 / Math.PI;
    }

    function angle3D(a, b, c) {
        if (!a || !b || !c) return null;

        const ab = [
            a.x - b.x,
            a.y - b.y,
            a.z - b.z
        ];

        const cb = [
            c.x - b.x,
            c.y - b.y,
            c.z - b.z
        ];

        const first = Math.hypot(...ab);
        const second = Math.hypot(...cb);

        if (first < 0.00001 || second < 0.00001) {
            return null;
        }

        const dot =
            ab[0] * cb[0] +
            ab[1] * cb[1] +
            ab[2] * cb[2];

        return Math.acos(
            clamp(dot / (first * second), -1, 1)
        ) * 180 / Math.PI;
    }

    function verticalAngle(top, bottom) {
        if (!top || !bottom) return null;

        return Math.atan2(
            top.x - bottom.x,
            bottom.y - top.y
        ) * 180 / Math.PI;
    }

    function difference(left, right) {
        if (!validNumber(left) || !validNumber(right)) {
            return null;
        }

        return Math.abs(left - right);
    }

    function displayValue(value, unit = "") {
        return validNumber(value)
            ? `${round(value)}${unit}`
            : "—";
    }

    /* =====================================================
       06. AI 모델 불러오기
    ===================================================== */

    async function initializePose() {
        const requestedModel = $("poseModel").value;

        if (
            engine.pose &&
            engine.modelName === requestedModel
        ) {
            return engine.pose;
        }

        if (engine.modelPromise) {
            await engine.modelPromise;

            if (engine.modelName === requestedModel) {
                return engine.pose;
            }

            return initializePose();
        }

        engine.modelPromise = (async () => {
            setText("aiStatusText", "AI 모델 불러오는 중");

            $("aiStatusDot").className =
                "status-dot loading";

            const {
                FilesetResolver,
                PoseLandmarker
            } = await import("@mediapipe/tasks-vision");

            if (!engine.vision) {
                engine.vision =
                    await FilesetResolver.forVisionTasks(
                        WASM_PATH
                    );
            }

            const modelAssetPath =
                MODEL_PATHS[requestedModel] ??
                MODEL_PATHS.full;

            const createModel = delegate =>
                PoseLandmarker.createFromOptions(
                    engine.vision,
                    {
                        baseOptions: {
                            modelAssetPath,
                            delegate
                        },

                        runningMode: "IMAGE",

                        numPoses:
                            $("lowPowerMode").checked
                                ? 1
                                : 3,

                        minPoseDetectionConfidence: 0.5,
                        minPosePresenceConfidence: 0.5,

                        outputSegmentationMasks: false
                    }
                );

            let nextModel;

            try {
                nextModel = await createModel("GPU");
            } catch (gpuError) {
                console.warn(
                    "GPU 초기화 실패, CPU 전환",
                    gpuError
                );

                nextModel = await createModel("CPU");
            }

            engine.pose?.close();

            engine.pose = nextModel;
            engine.modelName = requestedModel;

            $("aiStatusDot").className =
                "status-dot ready";

            setText("aiStatusText", "AI 모델 준비 완료");

            return nextModel;
        })();

        try {
            return await engine.modelPromise;

        } catch (error) {
            $("aiStatusDot").className =
                "status-dot error";

            setText("aiStatusText", "AI 연결 실패");

            throw new Error(
                `AI 모델을 불러오지 못했습니다. ${error.message}`
            );

        } finally {
            engine.modelPromise = null;
        }
    }

    /* =====================================================
       07. 자세 인식 품질
    ===================================================== */

    function poseQuality(landmarks) {
        if (!landmarks?.length) return 0;

        const important = [
            11, 12,
            13, 14,
            15, 16,
            23, 24,
            25, 26,
            27, 28
        ];

        return mean(
            important.map(index =>
                visibility(landmarks[index])
            )
        ) ?? 0;
    }

    function bodyBounds(landmarks) {
        const valid = landmarks.filter(
            point => visible(point, 0.35)
        );

        if (valid.length < 4) return null;

        const xs = valid.map(point => point.x);
        const ys = valid.map(point => point.y);

        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);

        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);

        return {
            minX,
            maxX,
            minY,
            maxY,

            width: maxX - minX,
            height: maxY - minY,

            area:
                (maxX - minX) *
                (maxY - minY),

            center: {
                x: (minX + maxX) / 2,
                y: (minY + maxY) / 2
            }
        };
    }

    function selectPerson(result, key = "main") {
        const poses = result.landmarks ?? [];

        if (!poses.length) return null;

        const previous = engine.tracking[key];

        const mode = $("targetSelection").value;

        const target =
            engine.manualTarget[key] ??
            { x: 0.5, y: 0.5 };

        const candidates = poses.map((landmarks, index) => {
            const bounds = bodyBounds(landmarks);

            if (!bounds) return null;

            const quality = poseQuality(landmarks);

            const centerDistance =
                distance(bounds.center, {
                    x: 0.5,
                    y: 0.5
                });

            const previousDistance = previous
                ? distance(
                    bounds.center,
                    previous.center
                )
                : 0;

            const targetDistance =
                distance(bounds.center, target);

            let score =
                quality * 0.5 +
                Math.min(bounds.area * 2, 1) * 0.3 +
                (1 - centerDistance) * 0.2;

            if (mode === "largest") {
                score =
                    bounds.area * 2 +
                    quality * 0.2;
            }

            if (mode === "center") {
                score =
                    1 - centerDistance +
                    quality * 0.2;
            }

            if (mode === "manual") {
                score =
                    1 - targetDistance +
                    quality * 0.15;
            }

            if (previous) {
                score -= previousDistance * 1.2;
            }

            return {
                index,
                landmarks,

                world:
                    result.worldLandmarks?.[index] ?? null,

                bounds,
                quality,
                score
            };

        }).filter(Boolean);

        if (!candidates.length) return null;

        candidates.sort((a, b) => b.score - a.score);

        const best = candidates[0];

        if (best.quality < 0.25) return null;

        engine.tracking[key] = best.bounds;

        return best;
    }

    /* =====================================================
       08. 관절 흔들림 보정
    ===================================================== */

    function smoothPose(landmarks, key, time) {
        const previous = engine.smoothed[key];

        const level = clamp(
            Number($("smoothingLevel").value),
            0,
            0.95
        );

        if (
            !previous ||
            time <= previous.time ||
            time - previous.time > 0.3
        ) {
            engine.smoothed[key] = {
                time,
                landmarks
            };

            return landmarks;
        }

        const next = landmarks.map((point, index) => {
            const old = previous.landmarks[index];

            if (
                !old ||
                !visible(point, 0.35) ||
                !visible(old, 0.35)
            ) {
                return { ...point };
            }

            const movement = distance(point, old);

            const adaptiveLevel =
                level * Math.exp(-movement * 15);

            const alpha = 1 - adaptiveLevel;

            return {
                ...point,

                x: old.x + (point.x - old.x) * alpha,

                y: old.y + (point.y - old.y) * alpha,

                z:
                    (old.z ?? 0) +
                    ((point.z ?? 0) - (old.z ?? 0)) *
                    alpha
            };
        });

        engine.smoothed[key] = {
            time,
            landmarks: next
        };

        return next;
    }

    /* =====================================================
       09. 관절각 계산
    ===================================================== */

    function calculateAngles(
        landmarks,
        world,
        width,
        height
    ) {
        const angles = {};

        for (const [name, definition] of Object.entries(JOINTS)) {
            angles[name] = {};

            for (const side of ["left", "right"]) {
                const indices = definition[side];

                const points = indices.map(
                    index => landmarks[index]
                );

                const confidence = Math.min(
                    ...points.map(visibility)
                );

                if (!points.every(point => visible(point))) {
                    angles[name][side] = null;
                    angles[name][`${side}3D`] = null;

                    angles[name][`${side}Confidence`] =
                        round(confidence, 3);

                    continue;
                }

                const pixels = points.map(point =>
                    pixelPoint(point, width, height)
                );

                angles[name][side] = round(
                    angle2D(...pixels)
                );

                angles[name][`${side}3D`] = world
                    ? round(
                        angle3D(
                            ...indices.map(index => world[index])
                        )
                    )
                    : null;

                angles[name][`${side}Confidence`] =
                    round(confidence, 3);
            }

            angles[name].difference = round(
                difference(
                    angles[name].left,
                    angles[name].right
                )
            );
        }

        return angles;
    }

    /* =====================================================
       10. 신체 중심 추정
    ===================================================== */

    function estimateCenter(landmarks) {
        const shoulders = midpoint(
            landmarks[11],
            landmarks[12]
        );

        const hips = midpoint(
            landmarks[23],
            landmarks[24]
        );

        if (!visible(shoulders) || !visible(hips)) {
            return null;
        }

        return {
            x: hips.x * 0.7 + shoulders.x * 0.3,
            y: hips.y * 0.7 + shoulders.y * 0.3,

            z:
                (hips.z ?? 0) * 0.7 +
                (shoulders.z ?? 0) * 0.3,

            visibility: Math.min(
                visibility(hips),
                visibility(shoulders)
            )
        };
    }

    function calculateBodyMetrics(
        landmarks,
        width,
        height
    ) {
        const shoulder = midpoint(
            landmarks[11],
            landmarks[12]
        );

        const hip = midpoint(
            landmarks[23],
            landmarks[24]
        );

        const leftAnkle = landmarks[27];
        const rightAnkle = landmarks[28];

        const center = estimateCenter(landmarks);

        const shoulderPixels = pixelPoint(
            shoulder,
            width,
            height
        );

        const hipPixels = pixelPoint(
            hip,
            width,
            height
        );

        const trunk =
            visible(shoulder) && visible(hip)
                ? verticalAngle(
                    shoulderPixels,
                    hipPixels
                )
                : null;

        const stance =
            visible(leftAnkle) && visible(rightAnkle)
                ? Math.abs(
                    leftAnkle.x - rightAnkle.x
                ) * width
                : null;

        const shoulderWidth =
            visible(landmarks[11]) &&
            visible(landmarks[12])
                ? distance(
                    pixelPoint(landmarks[11], width, height),
                    pixelPoint(landmarks[12], width, height)
                )
                : null;

        const stanceRatio =
            validNumber(stance) &&
            validNumber(shoulderWidth) &&
            shoulderWidth > 10
                ? stance / shoulderWidth
                : null;

        const shoulderTilt =
            visible(landmarks[11]) &&
            visible(landmarks[12])
                ? Math.atan2(
                    Math.abs(
                        landmarks[11].y -
                        landmarks[12].y
                    ) * height,

                    Math.abs(
                        landmarks[11].x -
                        landmarks[12].x
                    ) * width
                ) * 180 / Math.PI
                : null;

        const hipTilt =
            visible(landmarks[23]) &&
            visible(landmarks[24])
                ? Math.atan2(
                    Math.abs(
                        landmarks[23].y -
                        landmarks[24].y
                    ) * height,

                    Math.abs(
                        landmarks[23].x -
                        landmarks[24].x
                    ) * width
                ) * 180 / Math.PI
                : null;

        return {
            center,
            shoulder,
            hip,

            trunk: round(trunk),

            stancePixels: round(stance),
            stanceRatio: round(stanceRatio, 2),

            shoulderTilt: round(shoulderTilt),
            hipTilt: round(hipTilt)
        };
    }

    /* =====================================================
       11. 농구공 색상 판별
    ===================================================== */

    function isBasketballColor(red, green, blue) {
        if (red < 85) return false;

        const max = Math.max(red, green, blue);
        const min = Math.min(red, green, blue);

        const saturation =
            max === 0 ? 0 : (max - min) / max;

        return (
            red > green * 1.13 &&
            green > blue * 1.08 &&
            red - blue > 38 &&
            saturation > 0.32 &&
            green > 28 &&
            green < 215
        );
    }

    /* =====================================================
       12. 농구공 후보 검출
    ===================================================== */

    function detectBasketball(video, key, time, landmarks) {
        if (!$("showBall").checked) return null;

        if (!video.videoWidth || video.readyState < 2) {
            return null;
        }

        const scale =
            $("lowPowerMode").checked ? 240 : 400;

        const width = Math.min(
            scale,
            video.videoWidth
        );

        const height = Math.max(
            1,
            Math.round(
                video.videoHeight *
                width /
                video.videoWidth
            )
        );

        if (
            ballCanvas.width !== width ||
            ballCanvas.height !== height
        ) {
            ballCanvas.width = width;
            ballCanvas.height = height;
        }

        ballContext.drawImage(
            video,
            0,
            0,
            width,
            height
        );

        const pixels = ballContext.getImageData(
            0,
            0,
            width,
            height
        ).data;

        const size = width * height;

        const mask = new Uint8Array(size);

        for (let i = 0; i < size; i++) {
            const index = i * 4;

            if (
                isBasketballColor(
                    pixels[index],
                    pixels[index + 1],
                    pixels[index + 2]
                )
            ) {
                mask[i] = 1;
            }
        }

        const queue = new Int32Array(size);

        const candidates = [];

        const previous = engine.ballTrack[key];

        const previousValid =
            previous &&
            time > previous.t &&
            time - previous.t < 0.4;

        for (let i = 0; i < size; i++) {
            if (!mask[i]) continue;

            let head = 0;
            let tail = 0;

            queue[tail++] = i;
            mask[i] = 0;

            let minX = width;
            let maxX = 0;
            let minY = height;
            let maxY = 0;

            let sumX = 0;
            let sumY = 0;
            let area = 0;

            while (head < tail) {
                const position = queue[head++];

                const x = position % width;
                const y = Math.floor(position / width);

                minX = Math.min(minX, x);
                maxX = Math.max(maxX, x);

                minY = Math.min(minY, y);
                maxY = Math.max(maxY, y);

                sumX += x;
                sumY += y;

                area++;

                if (x > 0 && mask[position - 1]) {
                    mask[position - 1] = 0;
                    queue[tail++] = position - 1;
                }

                if (x < width - 1 && mask[position + 1]) {
                    mask[position + 1] = 0;
                    queue[tail++] = position + 1;
                }

                if (y > 0 && mask[position - width]) {
                    mask[position - width] = 0;
                    queue[tail++] = position - width;
                }

                if (
                    y < height - 1 &&
                    mask[position + width]
                ) {
                    mask[position + width] = 0;
                    queue[tail++] = position + width;
                }
            }

            if (area < 8 || area > size * 0.035) {
                continue;
            }

            const boxWidth = maxX - minX + 1;
            const boxHeight = maxY - minY + 1;

            const ratio = boxWidth / boxHeight;

            if (ratio < 0.55 || ratio > 1.8) {
                continue;
            }

            const fill = area / (boxWidth * boxHeight);

            if (fill < 0.27) continue;

            const point = {
                x: sumX / area / width,
                y: sumY / area / height,

                radius:
                    (boxWidth + boxHeight) /
                    4 /
                    width,

                t: time
            };

            const roundness =
                Math.min(boxWidth, boxHeight) /
                Math.max(boxWidth, boxHeight);

            const shapeScore =
                roundness * 0.6 +
                (1 - Math.abs(fill - 0.75)) * 0.4;

            let trackingScore = 0;

            if (previousValid) {
                const dt = time - previous.t;

                const predicted = {
                    x: previous.x + (previous.vx ?? 0) * dt,
                    y: previous.y + (previous.vy ?? 0) * dt
                };

                const d = distance(point, predicted);

                trackingScore = Math.exp(-d * 13);
            }

            let handScore = 0;

            if (landmarks) {
                const wrists = [
                    landmarks[15],
                    landmarks[16]
                ].filter(point => visible(point, 0.4));

                if (wrists.length) {
                    const nearest = Math.min(
                        ...wrists.map(wrist =>
                            distance(point, wrist)
                        )
                    );

                    handScore = Math.exp(-nearest * 9);
                }
            }

            let score;

            if (previousValid) {
                score =
                    shapeScore * 0.4 +
                    trackingScore * 0.5 +
                    handScore * 0.1;
            } else {
                score =
                    shapeScore * 0.55 +
                    handScore * 0.45;
            }

            candidates.push({
                ...point,
                score,
                area
            });
        }

        candidates.sort((a, b) => b.score - a.score);

        const best = candidates[0];

        if (!best || best.score < 0.52) {
            return null;
        }

        if (previousValid) {
            const dt = Math.max(
                time - previous.t,
                0.001
            );

            best.vx =
                (best.x - previous.x) / dt;

            best.vy =
                (best.y - previous.y) / dt;
        }

        engine.ballTrack[key] = best;

        return {
            x: best.x,
            y: best.y,

            radius: best.radius,
            t: time,

            confidence: round(best.score, 3),

            method: "color-shape-tracking"
        };
    }

    /* =====================================================
       13. 캔버스 화면 크기
    ===================================================== */

    function resizeCanvas(canvas) {
        if (!canvas) return null;

        const rect = canvas.getBoundingClientRect();

        if (!rect.width || !rect.height) return null;

        const dpr = Math.min(
            window.devicePixelRatio || 1,
            $("lowPowerMode").checked ? 1 : 2
        );

        const width = Math.round(rect.width * dpr);
        const height = Math.round(rect.height * dpr);

        if (
            canvas.width !== width ||
            canvas.height !== height
        ) {
            canvas.width = width;
            canvas.height = height;
        }

        const ctx = canvas.getContext("2d");

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        return {
            ctx,
            width: rect.width,
            height: rect.height,
            dpr
        };
    }

    function videoRect(video, canvas) {
        const rect = canvas.getBoundingClientRect();

        const sourceWidth = video.videoWidth || 1280;
        const sourceHeight = video.videoHeight || 720;

        const scale = Math.min(
            rect.width / sourceWidth,
            rect.height / sourceHeight
        );

        const width = sourceWidth * scale;
        const height = sourceHeight * scale;

        return {
            x: (rect.width - width) / 2,
            y: (rect.height - height) / 2,

            width,
            height,

            scale,

            mirrored:
                video.classList.contains("mirrored")
        };
    }

    function screenPoint(point, rect) {
        if (!point) return null;

        return {
            x:
                rect.x +
                (rect.mirrored
                    ? 1 - point.x
                    : point.x) *
                rect.width,

            y:
                rect.y +
                point.y *
                rect.height
        };
    }

    function normalizedPointer(event, video, canvas) {
        const bounds = canvas.getBoundingClientRect();

        const rect = videoRect(video, canvas);

        if (!rect.width || !rect.height) return null;

        let x =
            (event.clientX - bounds.left - rect.x) /
            rect.width;

        const y =
            (event.clientY - bounds.top - rect.y) /
            rect.height;

        if (x < 0 || x > 1 || y < 0 || y > 1) {
            return null;
        }

        if (rect.mirrored) x = 1 - x;

        return {
            x,
            y,
            visibility: 1,
            presence: 1
        };
    }

    function prepareLayer(canvas) {
        const surface = resizeCanvas(canvas);

        if (!surface) return null;

        surface.ctx.clearRect(
            0,
            0,
            surface.width,
            surface.height
        );

        return surface;
    }

    function clearLayers() {
        for (const canvas of Object.values(layers)) {
            prepareLayer(canvas);
        }
    }

    /* =====================================================
       14. 스켈레톤 렌더링
    ===================================================== */

    function drawLine(
        ctx,
        start,
        end,
        color,
        width = 3
    ) {
        if (!start || !end) return;

        ctx.beginPath();

        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);

        ctx.strokeStyle = color;
        ctx.lineWidth = width;

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        ctx.stroke();
    }

    function drawCircle(
        ctx,
        point,
        radius,
        fill,
        border = null
    ) {
        if (!point) return;

        ctx.beginPath();

        ctx.arc(
            point.x,
            point.y,
            radius,
            0,
            Math.PI * 2
        );

        ctx.fillStyle = fill;
        ctx.fill();

        if (border) {
            ctx.strokeStyle = border;
            ctx.lineWidth = 1.5;

            ctx.stroke();
        }
    }

    function drawLabel(
        ctx,
        text,
        x,
        y,
        color = "#ffffff",
        fontSize = 13
    ) {
        ctx.save();

        ctx.font =
            `700 ${fontSize}px Arial, sans-serif`;

        ctx.textBaseline = "middle";

        const width = ctx.measureText(text).width + 14;
        const height = fontSize + 10;

        const canvasWidth =
            ctx.canvas.clientWidth ||
            ctx.canvas.width;

        const canvasHeight =
            ctx.canvas.clientHeight ||
            ctx.canvas.height;

        x = clamp(
            x,
            2,
            Math.max(2, canvasWidth - width - 2)
        );

        y = clamp(
            y,
            height / 2 + 2,
            canvasHeight - height / 2 - 2
        );

        ctx.fillStyle = "rgba(3, 10, 22, 0.84)";

        ctx.beginPath();

        if (ctx.roundRect) {
            ctx.roundRect(
                x,
                y - height / 2,
                width,
                height,
                5
            );
        } else {
            ctx.rect(
                x,
                y - height / 2,
                width,
                height
            );
        }

        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = 0.8;

        ctx.stroke();

        ctx.fillStyle = color;
        ctx.fillText(text, x + 7, y);

        ctx.restore();
    }

    function drawSkeleton(
        ctx,
        landmarks,
        rect,
        options = {}
    ) {
        if (!landmarks?.length) return;

        const skeletonColor =
            options.color ??
            $("skeletonColor").value ??
            COLORS.skeleton;

        const jointColor =
            options.jointColor ??
            $("jointColor").value ??
            COLORS.joint;

        const lineWidth = Number(
            $("lineThickness").value
        );

        const radius = Number(
            $("jointRadius").value
        );

        const scale = clamp(
            rect.width / 850,
            0.6,
            1.35
        );

        ctx.save();

        ctx.globalAlpha = options.opacity ?? 1;

        if ($("showSkeleton").checked || options.force) {
            for (const [a, b] of CONNECTIONS) {
                if (
                    !visible(landmarks[a]) ||
                    !visible(landmarks[b])
                ) continue;

                const start = screenPoint(
                    landmarks[a],
                    rect
                );

                const end = screenPoint(
                    landmarks[b],
                    rect
                );

                drawLine(
                    ctx,
                    start,
                    end,
                    skeletonColor,
                    lineWidth * scale
                );
            }
        }

        if ($("showJoints").checked || options.force) {
            landmarks.forEach((point, index) => {
                if (!visible(point)) return;

                const position = screenPoint(
                    point,
                    rect
                );

                const pointRadius =
                    index < 11
                        ? radius * scale * 0.45
                        : radius * scale;

                drawCircle(
                    ctx,
                    position,
                    pointRadius,
                    jointColor,
                    skeletonColor
                );
            });
        }

        ctx.restore();
    }

    /* =====================================================
       15. 관절각 호 및 숫자 표시
    ===================================================== */

    function drawAngleArc(
        ctx,
        a,
        b,
        c,
        value,
        color
    ) {
        if (!a || !b || !c || !validNumber(value)) {
            return;
        }

        const start = Math.atan2(
            a.y - b.y,
            a.x - b.x
        );

        const end = Math.atan2(
            c.y - b.y,
            c.x - b.x
        );

        let delta = end - start;

        while (delta > Math.PI) {
            delta -= Math.PI * 2;
        }

        while (delta < -Math.PI) {
            delta += Math.PI * 2;
        }

        const radius = clamp(
            Math.min(
                distance(a, b),
                distance(b, c)
            ) * 0.28,
            8,
            26
        );

        ctx.save();

        ctx.beginPath();

        ctx.arc(
            b.x,
            b.y,
            radius,
            start,
            start + delta,
            delta < 0
        );

        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;

        ctx.stroke();

        const middle = start + delta / 2;

        const labelX =
            b.x + Math.cos(middle) * (radius + 14);

        const labelY =
            b.y + Math.sin(middle) * (radius + 14);

        drawLabel(
            ctx,
            `${Math.round(value)}°`,
            labelX,
            labelY,
            color,
            12
        );

        ctx.restore();
    }

    function drawAngles(ctx, frame, rect) {
        if (!$("showAngles").checked) return;

        if (!frame?.angles || !frame.landmarks) return;

        const mode = $("jointDisplayMode").value;

        const motion = engine.motion ?? selectedMotion();

        for (const [key, definition] of Object.entries(JOINTS)) {
            if (
                mode === "auto" &&
                motion &&
                !motion.metrics.includes(key)
            ) continue;

            for (const side of ["left", "right"]) {
                if (mode === "left" && side !== "left") {
                    continue;
                }

                if (mode === "right" && side !== "right") {
                    continue;
                }

                const value = frame.angles[key]?.[side];

                if (!validNumber(value)) continue;

                const [a, b, c] = definition[side].map(
                    index =>
                        screenPoint(
                            frame.landmarks[index],
                            rect
                        )
                );

                drawAngleArc(
                    ctx,
                    a,
                    b,
                    c,
                    value,
                    side === "left"
                        ? COLORS.left
                        : COLORS.orange ?? COLORS.right
                );
            }
        }
    }

    /* =====================================================
       16. 신체 중심 표시
    ===================================================== */

    function drawCenter(ctx, frame, rect) {
        if (!$("showCenter").checked) return;

        const center = frame.body?.center;

        if (!center) return;

        const point = screenPoint(center, rect);

        ctx.save();

        ctx.setLineDash([5, 6]);

        drawLine(
            ctx,
            point,
            {
                x: point.x,
                y: rect.y + rect.height
            },
            "rgba(255, 218, 84, 0.7)",
            1.6
        );

        ctx.setLineDash([]);

        drawCircle(
            ctx,
            point,
            7,
            COLORS.center,
            "#ffffff"
        );

        drawCircle(
            ctx,
            point,
            12,
            "rgba(255, 218, 84, 0.12)",
            COLORS.center
        );

        drawLabel(
            ctx,
            "중심 추정",
            point.x + 15,
            point.y,
            COLORS.center,
            11
        );

        ctx.restore();
    }

    /* =====================================================
       17. 수평·수직 기준선
    ===================================================== */

    function drawGrid() {
        const surface = prepareLayer(layers.grid);

        if (!surface || !$("showGrid").checked) return;

        const { ctx } = surface;

        const rect = videoRect(
            mainVideo,
            layers.grid
        );

        ctx.save();

        ctx.strokeStyle = "rgba(255,255,255,0.17)";
        ctx.lineWidth = 1;

        for (let i = 1; i < 10; i++) {
            const x = rect.x + rect.width * i / 10;
            const y = rect.y + rect.height * i / 10;

            drawLine(
                ctx,
                { x, y: rect.y },
                { x, y: rect.y + rect.height },
                "rgba(255,255,255,0.13)",
                1
            );

            drawLine(
                ctx,
                { x: rect.x, y },
                { x: rect.x + rect.width, y },
                "rgba(255,255,255,0.13)",
                1
            );
        }

        ctx.setLineDash([8, 6]);

        const midX = rect.x + rect.width / 2;
        const midY = rect.y + rect.height / 2;

        drawLine(
            ctx,
            { x: midX, y: rect.y },
            { x: midX, y: rect.y + rect.height },
            "#3bcfff",
            1.5
        );

        drawLine(
            ctx,
            { x: rect.x, y: midY },
            { x: rect.x + rect.width, y: midY },
            "#3bcfff",
            1.5
        );

        ctx.restore();
    }

    /* =====================================================
       18. 농구공 표시
    ===================================================== */

    function drawBall(ctx, frame, rect) {
        if (!$("showBall").checked) return;

        if (frame.ball) {
            const point = screenPoint(
                frame.ball,
                rect
            );

            const radius = clamp(
                frame.ball.radius * rect.width,
                5,
                65
            );

            ctx.save();

            ctx.shadowColor = COLORS.ball;
            ctx.shadowBlur = 10;

            drawCircle(
                ctx,
                point,
                radius + 3,
                "rgba(255,132,61,0.09)",
                COLORS.ball
            );

            ctx.shadowBlur = 0;

            drawCircle(
                ctx,
                point,
                2.5,
                "#ffffff"
            );

            drawLabel(
                ctx,
                frame.ball.manual
                    ? "BALL · 수동"
                    : "BALL",
                point.x + radius + 7,
                point.y - radius,
                COLORS.ball,
                11
            );

            ctx.restore();
        }

        if (engine.hoop) {
            const hoop = screenPoint(
                engine.hoop,
                rect
            );

            ctx.save();

            ctx.beginPath();

            ctx.ellipse(
                hoop.x,
                hoop.y,
                engine.hoop.radius * rect.width,
                engine.hoop.radius * rect.width * 0.28,
                0,
                0,
                Math.PI * 2
            );

            ctx.strokeStyle = "#ff5347";
            ctx.lineWidth = 3;

            ctx.stroke();

            drawLabel(
                ctx,
                "RIM",
                hoop.x + 12,
                hoop.y - 18,
                "#ff7366",
                11
            );

            ctx.restore();
        }
    }

    /* =====================================================
       19. 궤적 데이터
    ===================================================== */

    function resetPaths() {
        for (const key of Object.keys(engine.paths)) {
            engine.paths[key] = [];
        }
    }

    function addPathPoint(key, point, time) {
        if (!point) return;

        const path = engine.paths[key];

        if (!path) return;

        const previous = path[path.length - 1];

        if (previous && time <= previous.t) return;

        path.push({
            x: point.x,
            y: point.y,
            t: time
        });

        if (path.length > 450) {
            path.shift();
        }
    }

    function updatePaths(frame) {
        const landmarks = frame.landmarks;

        if (frame.ball) {
            addPathPoint(
                "ball",
                frame.ball,
                frame.t
            );
        }

        if (!landmarks) return;

        const points = {
            leftWrist: landmarks[15],
            rightWrist: landmarks[16],

            leftHip: landmarks[23],
            rightHip: landmarks[24],

            leftAnkle: landmarks[27],
            rightAnkle: landmarks[28],

            center: frame.body?.center
        };

        for (const [key, point] of Object.entries(points)) {
            if (visible(point)) {
                addPathPoint(key, point, frame.t);
            }
        }
    }

    function drawPath(
        ctx,
        path,
        rect,
        color,
        width = 3,
        maxGap = 0.25
    ) {
        if (!path || path.length < 2) return;

        ctx.save();

        ctx.strokeStyle = color;
        ctx.lineWidth = width;

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        ctx.beginPath();

        let previous = null;

        for (const point of path) {
            const screen = screenPoint(point, rect);

            if (
                !previous ||
                point.t - previous.t > maxGap
            ) {
                ctx.moveTo(screen.x, screen.y);
            } else {
                ctx.lineTo(screen.x, screen.y);
            }

            previous = point;
        }

        ctx.stroke();
        ctx.restore();
    }

    function drawTrajectories() {
        const surface = prepareLayer(
            layers.trajectory
        );

        if (!surface) return;

        const { ctx } = surface;

        const rect = videoRect(
            mainVideo,
            layers.trajectory
        );

        if ($("showShotPath").checked) {
            drawPath(
                ctx,
                engine.paths.ball,
                rect,
                $("ballPathColor").value,
                3.5
            );
        }

        if ($("showWristPath").checked) {
            drawPath(
                ctx,
                engine.paths.leftWrist,
                rect,
                COLORS.left,
                2.5
            );

            drawPath(
                ctx,
                engine.paths.rightWrist,
                rect,
                COLORS.right,
                2.5
            );
        }

        if ($("showHipPath").checked) {
            drawPath(
                ctx,
                engine.paths.leftHip,
                rect,
                "#a58aff",
                2.5
            );

            drawPath(
                ctx,
                engine.paths.rightHip,
                rect,
                "#f387ff",
                2.5
            );
        }

        if ($("showAnklePath").checked) {
            drawPath(
                ctx,
                engine.paths.leftAnkle,
                rect,
                "#32e6ae",
                2.5
            );

            drawPath(
                ctx,
                engine.paths.rightAnkle,
                rect,
                "#c5ff65",
                2.5
            );
        }

        if ($("showCenter").checked) {
            drawPath(
                ctx,
                engine.paths.center,
                rect,
                COLORS.center,
                2
            );
        }
    }

    /* =====================================================
       20. 관절각 실시간 표
    ===================================================== */

    function renderAngleTable(frame) {
        const motion = engine.motion ?? selectedMotion();

        const mode = $("jointDisplayMode").value;

        const html = Object.entries(JOINTS)
            .filter(([key]) => {
                return (
                    mode !== "auto" ||
                    !motion ||
                    motion.metrics.includes(key)
                );
            })
            .map(([key, joint]) => {
                const data = frame?.angles?.[key];

                const left = data?.left;
                const right = data?.right;

                const confidence = mean([
                    data?.leftConfidence,
                    data?.rightConfidence
                ]);

                const quality =
                    confidence === null
                        ? "low"
                        : confidence >= 0.8
                            ? "high"
                            : confidence >= 0.6
                                ? "medium"
                                : "low";

                const label =
                    validNumber(confidence)
                        ? `${Math.round(confidence * 100)}%`
                        : "인식 대기";

                return `
                    <tr>

                        <td>
                            ${escapeHTML(joint.label)}
                        </td>

                        <td style="color:#32b6ff">
                            ${
                                mode === "right"
                                    ? "—"
                                    : displayValue(left, "°")
                            }
                        </td>

                        <td style="color:#ff833f">
                            ${
                                mode === "left"
                                    ? "—"
                                    : displayValue(right, "°")
                            }
                        </td>

                        <td>
                            ${displayValue(data?.difference, "°")}
                        </td>

                        <td>
                            <span class="quality-badge ${quality}">
                                ${label}
                            </span>
                        </td>

                    </tr>
                `;
            }).join("");

        $("jointAngleTable").innerHTML = html;
    }

    /* =====================================================
       21. 실시간 분석 수치 카드
    ===================================================== */

    function metricCard(label, value, unit, note = "") {
        return `
            <article class="metric-card">

                <p>${escapeHTML(label)}</p>

                <strong class="metric-value">
                    ${validNumber(value) ? round(value) : "—"}
                </strong>

                <span class="metric-unit">
                    ${escapeHTML(unit)}
                </span>

                ${
                    note
                        ? `<small>${escapeHTML(note)}</small>`
                        : ""
                }

            </article>
        `;
    }

    function renderLiveMetrics(frame) {
        const body = frame?.body ?? {};

        const hand =
            $("motionHand").value === "left"
                ? "left"
                : "right";

        const cards = [
            metricCard(
                "몸통 기울기",
                body.trunk,
                "°",
                "화면 수직선 기준"
            ),

            metricCard(
                "어깨 기울기",
                body.shoulderTilt,
                "°",
                "화면 수평선 기준"
            ),

            metricCard(
                "골반 기울기",
                body.hipTilt,
                "°",
                "화면 수평선 기준"
            ),

            metricCard(
                "스탠스 비율",
                body.stanceRatio,
                "배",
                "화면상 어깨 너비 기준"
            )
        ];

        const motion = engine.motion ?? selectedMotion();

        if (motion?.metrics.includes("elbow")) {
            cards.push(
                metricCard(
                    "팔꿈치 각도",
                    frame?.angles?.elbow?.[hand],
                    "°",
                    hand === "left" ? "왼쪽" : "오른쪽"
                )
            );
        }

        if (motion?.metrics.includes("knee")) {
            cards.push(
                metricCard(
                    "무릎 좌우 차이",
                    frame?.angles?.knee?.difference,
                    "°"
                )
            );
        }

        if (motion?.metrics.includes("ballPath")) {
            cards.push(
                metricCard(
                    "농구공 추적점",
                    engine.paths.ball.length,
                    "개"
                )
            );
        }

        $("analysisMetrics").innerHTML = cards.join("");
    }

    /* =====================================================
       22. 분석 프레임 표시
    ===================================================== */

    function renderFrame(frame) {
        if (!frame) return;

        engine.currentFrame = frame;

        const poseSurface = prepareLayer(layers.pose);
        const angleSurface = prepareLayer(layers.angle);
        const ballSurface = prepareLayer(layers.ball);

        drawGrid();

        if (
            poseSurface &&
            angleSurface &&
            ballSurface
        ) {
            const rect = videoRect(
                mainVideo,
                layers.pose
            );

            if (frame.landmarks) {
                drawSkeleton(
                    poseSurface.ctx,
                    frame.landmarks,
                    rect
                );

                drawAngles(
                    angleSurface.ctx,
                    frame,
                    rect
                );

                drawCenter(
                    poseSurface.ctx,
                    frame,
                    rect
                );
            }

            drawBall(
                ballSurface.ctx,
                frame,
                rect
            );
        }

        drawTrajectories();

        setText(
            "personTrackingStatus",
            frame.landmarks
                ? "선수 인식"
                : "선수 미인식"
        );

        setText(
            "ballTrackingStatus",
            frame.ball
                ? "농구공 추적"
                : "농구공 미인식"
        );

        setText(
            "poseConfidence",
            frame.landmarks
                ? `인식 품질 ${Math.round(frame.confidence * 100)}%`
                : "인식 품질 —"
        );

        $("personTrackingStatus").className =
            frame.landmarks
                ? "detected"
                : "lost";

        $("ballTrackingStatus").className =
            frame.ball
                ? "detected"
                : "warning";

        renderAngleTable(frame);
        renderLiveMetrics(frame);
    }

    /* =====================================================
       23. 프레임 보정 데이터
    ===================================================== */

    function correctionKey(key, time) {
        return `${key}-${Math.round(time * 1000)}`;
    }

    function applyCorrections(
        key,
        time,
        landmarks,
        ball
    ) {
        const correction = engine.corrections.get(
            correctionKey(key, time)
        );

        if (!correction) {
            return { landmarks, ball };
        }

        let correctedLandmarks = landmarks;

        if (landmarks && correction.joints) {
            correctedLandmarks =
                landmarks.map(point => ({ ...point }));

            for (const [index, point] of Object.entries(
                correction.joints
            )) {
                correctedLandmarks[Number(index)] = {
                    ...correctedLandmarks[Number(index)],
                    ...point,

                    visibility: 1,
                    presence: 1,

                    manual: true
                };
            }
        }

        return {
            landmarks: correctedLandmarks,
            ball: correction.ball ?? ball
        };
    }

    /* =====================================================
       24. AI 단일 프레임 분석
    ===================================================== */

    function analyzeFrame(
        video,
        key = "main",
        time = video.currentTime
    ) {
        if (!engine.pose) {
            throw new Error("AI 모델이 준비되지 않았습니다.");
        }

        if (
            !video.videoWidth ||
            !video.videoHeight ||
            video.readyState < 2
        ) {
            return null;
        }

        const width = video.videoWidth;
        const height = video.videoHeight;

        const result = engine.pose.detect(video);

        const person = selectPerson(result, key);

        let landmarks = person
            ? smoothPose(
                person.landmarks,
                key,
                time
            )
            : null;

        let ball = detectBasketball(
            video,
            key,
            time,
            landmarks
        );

        const corrected = applyCorrections(
            key,
            time,
            landmarks,
            ball
        );

        landmarks = corrected.landmarks;
        ball = corrected.ball;

        const world = person?.world ?? null;

        const hasManualJoints =
            landmarks?.some(point => point.manual);

        const angles = landmarks
            ? calculateAngles(
                landmarks,
                hasManualJoints ? null : world,
                width,
                height
            )
            : null;

        const body = landmarks
            ? calculateBodyMetrics(
                landmarks,
                width,
                height
            )
            : null;

        const frame = {
            t: round(time, 4),

            width,
            height,

            landmarks,

            world: hasManualJoints ? null : world,

            confidence: round(
                person?.quality ?? 0,
                3
            ),

            angles,
            body,
            ball,

            corrected: Boolean(
                hasManualJoints || ball?.manual
            )
        };

        return frame;
    }

    /* =====================================================
       25. 실시간 카메라 분석
    ===================================================== */

    function updateFPS() {
        engine.frameCounter++;

        const time = performance.now();

        const elapsed = time - engine.fpsStart;

        if (elapsed >= 1000) {
            engine.fps =
                engine.frameCounter * 1000 / elapsed;

            setText(
                "analysisFPS",
                `${Math.round(engine.fps)} FPS`
            );

            engine.frameCounter = 0;
            engine.fpsStart = time;
        }
    }

    function liveLoop() {
        if (!engine.running || engine.cancelled) {
            return;
        }

        const video = mainVideo;

        if (!state.stream || !video.srcObject) {
            engine.running = false;
            return;
        }

        const requestedFPS = Number(
            $("analysisRate").value
        );

        const targetFPS = $("lowPowerMode").checked
            ? Math.min(12, requestedFPS)
            : requestedFPS;

        const interval = 1000 / targetFPS;

        const current = performance.now();

        if (
            video.readyState >= 2 &&
            current - engine.lastAnalysisTime >= interval
        ) {
            engine.lastAnalysisTime = current;

            const time =
                (current - engine.sessionStart) / 1000;

            try {
                const frame = analyzeFrame(
                    video,
                    "main",
                    time
                );

                if (frame) {
                    engine.frames.push(frame);

                    updatePaths(frame);
                    renderFrame(frame);
                    updateFPS();

                    setText(
                        "analysisTimer",
                        formatTime(time, true)
                    );

                    if (engine.frames.length >= 6000) {
                        engine.running = false;

                        toast(
                            "분석 프레임 한도에 도달했습니다. 분석 종료를 눌러 결과를 저장하세요.",
                            "warning",
                            6000
                        );

                        return;
                    }
                }

            } catch (error) {
                engine.running = false;

                APP.showError(
                    "실시간 분석 오류",
                    "카메라와 AI 모델 상태를 확인해주세요.",
                    error
                );

                return;
            }
        }

        engine.liveRAF = requestAnimationFrame(liveLoop);
    }

    async function startLiveAnalysis() {
        if (!state.stream) {
            throw new Error("카메라를 먼저 실행해주세요.");
        }

        await initializePose();

        reset();

        engine.motion = selectedMotion();

        engine.running = true;
        engine.cancelled = false;

        engine.sessionStart = performance.now();
        engine.fpsStart = engine.sessionStart;

        engine.lastAnalysisTime = -Infinity;

        setText("analysisLiveStatus", "AI LIVE");

        toast("실시간 AI 자세분석을 시작했습니다.", "success");

        liveLoop();

        return null;
    }

    /* =====================================================
       26. 정밀 영상 프레임 탐색
    ===================================================== */

    function seekExact(video, time) {
        return new Promise((resolve, reject) => {
            if (!Number.isFinite(video.duration)) {
                reject(new Error("영상 재생 시간을 확인할 수 없습니다."));
                return;
            }

            const target = clamp(
                time,
                0,
                Math.max(0, video.duration - 0.001)
            );

            let timeout;

            function cleanup() {
                clearTimeout(timeout);

                video.removeEventListener("seeked", ready);
                video.removeEventListener("error", fail);
                video.removeEventListener("loadeddata", ready);
            }

            function ready() {
                if (video.seeking || video.readyState < 2) {
                    return;
                }

                cleanup();
                resolve();
            }

            function fail() {
                cleanup();

                reject(new Error(
                    "영상 프레임을 불러오지 못했습니다."
                ));
            }

            timeout = setTimeout(() => {
                cleanup();

                reject(new Error(
                    "영상 프레임 탐색 시간이 초과되었습니다."
                ));
            }, 10000);

            video.addEventListener("seeked", ready);
            video.addEventListener("loadeddata", ready);
            video.addEventListener("error", fail);

            if (
                Math.abs(video.currentTime - target) < 0.0001 &&
                video.readyState >= 2 &&
                !video.seeking
            ) {
                cleanup();
                resolve();
                return;
            }

            video.currentTime = target;
        });
    }

    /* =====================================================
       27. 영상 전체 정밀 분석
    ===================================================== */

    async function analyzeUploadedVideo(
        video,
        key = "main",
        progressStart = 0,
        progressEnd = 100
    ) {
        if (
            !video ||
            !Number.isFinite(video.duration) ||
            video.duration <= 0
        ) {
            throw new Error("유효한 영상이 필요합니다.");
        }

        video.pause();

        const originalTime = video.currentTime;

        const requestedRate = Number(
            $("analysisRate").value
        );

        const requested = $("lowPowerMode").checked
            ? Math.min(requestedRate, 12)
            : requestedRate;

        const maxFrames = 3000;

        const rate = Math.min(
            requested,
            maxFrames / video.duration
        );

        const totalFrames = Math.max(
            1,
            Math.ceil(video.duration * rate)
        );

        const frames = [];

        engine.tracking[key] = null;
        engine.smoothed[key] = null;
        engine.ballTrack[key] = null;

        $("cancelLoading").hidden = false;

        try {
            for (let index = 0; index < totalFrames; index++) {
                if (engine.cancelled) {
                    throw new DOMException(
                        "분석 취소",
                        "AbortError"
                    );
                }

                const time = Math.min(
                    index / rate,
                    Math.max(0, video.duration - 0.001)
                );

                await seekExact(video, time);

                if (engine.cancelled) {
                    throw new DOMException(
                        "분석 취소",
                        "AbortError"
                    );
                }

                const frame = analyzeFrame(
                    video,
                    key,
                    video.currentTime
                );

                if (frame) {
                    frames.push(frame);

                    if (key === "main") {
                        updatePaths(frame);

                        if (
                            index % 5 === 0 ||
                            index === totalFrames - 1
                        ) {
                            renderFrame(frame);
                        }
                    }
                }

                if (index % 3 === 0) {
                    const progress =
                        progressStart +
                        (progressEnd - progressStart) *
                        (index + 1) /
                        totalFrames;

                    loading(
                        `${
                            key === "main"
                                ? "영상"
                                : `선수 ${key}`
                        } 분석 중 · ${index + 1}/${totalFrames}`,
                        progress
                    );

                    await new Promise(resolve =>
                        requestAnimationFrame(resolve)
                    );
                }
            }

        } finally {
            $("cancelLoading").hidden = true;

            try {
                await seekExact(video, originalTime);
            } catch {
                // 영상이 변경되었을 때 복원 생략
            }
        }

        if (!frames.length) {
            throw new Error("분석 가능한 영상 프레임이 없습니다.");
        }

        return {
            frames,
            duration: video.duration,
            sampleRate: rate,
            sourceWidth: video.videoWidth,
            sourceHeight: video.videoHeight
        };
    }

    /* =====================================================
       28. 관절각속도
    ===================================================== */

    function calculateAngularVelocities(frames) {
        const output = {};

        for (const joint of Object.keys(JOINTS)) {
            output[joint] = {
                left: [],
                right: []
            };

            for (const side of ["left", "right"]) {
                for (let i = 0; i < frames.length; i++) {
                    const previous =
                        frames[Math.max(0, i - 1)];

                    const next =
                        frames[Math.min(frames.length - 1, i + 1)];

                    const a = previous.angles?.[joint]?.[side];
                    const b = next.angles?.[joint]?.[side];

                    const dt = next.t - previous.t;

                    const velocity =
                        validNumber(a) &&
                        validNumber(b) &&
                        dt > 0 &&
                        dt <= 0.5
                            ? (b - a) / dt
                            : null;

                    output[joint][side].push({
                        t: frames[i].t,
                        value: round(velocity)
                    });
                }
            }
        }

        return output;
    }

    /* =====================================================
       29. 관절 가동범위 통계
    ===================================================== */

    function calculateJointStatistics(frames) {
        const output = {};

        for (const joint of Object.keys(JOINTS)) {
            const left = frames.map(
                frame => frame.angles?.[joint]?.left
            );

            const right = frames.map(
                frame => frame.angles?.[joint]?.right
            );

            const differences = frames.map(
                frame => frame.angles?.[joint]?.difference
            );

            output[joint] = {
                name: JOINTS[joint].label,

                left: summarize(left),
                right: summarize(right),

                difference: summarize(differences),

                left3D: summarize(
                    frames.map(
                        frame => frame.angles?.[joint]?.left3D
                    )
                ),

                right3D: summarize(
                    frames.map(
                        frame => frame.angles?.[joint]?.right3D
                    )
                )
            };
        }

        return output;
    }

    /* =====================================================
       30. 신체 중심 이동 분석
    ===================================================== */

    function calculateCenterMovement(frames) {
        const path = [];

        const lateralSpeeds = [];
        const verticalSpeeds = [];

        let totalDistance = 0;
        let previous = null;

        const scale =
            engine.calibration.metersPerPixel;

        for (const frame of frames) {
            const center = frame.body?.center;

            if (!center) {
                previous = null;
                continue;
            }

            const point = {
                t: frame.t,

                x: center.x * frame.width,
                y: center.y * frame.height
            };

            path.push(point);

            if (previous) {
                const dt = point.t - previous.t;

                if (dt > 0 && dt < 0.3) {
                    const dx = point.x - previous.x;
                    const dy = point.y - previous.y;

                    totalDistance += Math.hypot(dx, dy);

                    lateralSpeeds.push(
                        Math.abs(dx / dt)
                    );

                    verticalSpeeds.push(
                        Math.abs(dy / dt)
                    );
                }
            }

            previous = point;
        }

        const xValues = path.map(point => point.x);
        const yValues = path.map(point => point.y);

        const xStats = summarize(xValues);
        const yStats = summarize(yValues);

        const convert = value =>
            validNumber(value)
                ? round(
                    value * (scale ?? 1),
                    scale ? 3 : 1
                )
                : null;

        return {
            path,

            unit: scale ? "m" : "px",

            totalDistance:
                path.length > 1
                    ? convert(totalDistance)
                    : null,

            horizontalRange: convert(xStats.range),
            verticalRange: convert(yStats.range),

            averageLateralSpeed:
                convert(mean(lateralSpeeds)),

            averageVerticalSpeed:
                convert(mean(verticalSpeeds)),

            speedUnit: scale ? "m/s" : "px/s",

            method: "torso-center-proxy"
        };
    }

    /* =====================================================
       31. 반복 동작의 최고점 탐색
    ===================================================== */

    function findPeaks(
        samples,
        minimumInterval = 0.25,
        minimumProminence = 0
    ) {
        const peaks = [];

        for (let i = 2; i < samples.length - 2; i++) {
            const current = samples[i];

            const before = samples[i - 1];
            const after = samples[i + 1];

            if (
                !validNumber(current.value) ||
                !validNumber(before.value) ||
                !validNumber(after.value)
            ) continue;

            if (
                current.value <= before.value ||
                current.value < after.value
            ) continue;

            const left = samples[i - 2].value;
            const right = samples[i + 2].value;

            if (!validNumber(left) || !validNumber(right)) {
                continue;
            }

            const prominence =
                current.value -
                Math.max(left, right);

            if (prominence < minimumProminence) continue;

            const previous = peaks[peaks.length - 1];

            if (
                previous &&
                current.t - previous.t < minimumInterval
            ) {
                if (current.value > previous.value) {
                    peaks[peaks.length - 1] = current;
                }

                continue;
            }

            peaks.push(current);
        }

        return peaks;
    }

    /* =====================================================
       32. 드리블 분석
    ===================================================== */

    function analyzeDribble(frames) {
        const points = frames
            .filter(frame => frame.ball)
            .map(frame => ({
                t: frame.t,
                value: frame.ball.y,
                height: frame.height
            }));

        if (points.length < 8) return null;

        const peaks = findPeaks(
            points,
            0.23,
            0.009
        );

        if (peaks.length < 2) {
            return {
                count: peaks.length,
                tempo: null,
                height: null,
                consistency: null
            };
        }

        const intervals = [];

        for (let i = 1; i < peaks.length; i++) {
            const dt = peaks[i].t - peaks[i - 1].t;

            if (dt >= 0.18 && dt <= 2) {
                intervals.push(dt);
            }
        }

        const heights = [];

        for (let i = 1; i < peaks.length; i++) {
            const start = peaks[i - 1];
            const end = peaks[i];

            const segment = points.filter(
                point =>
                    point.t >= start.t &&
                    point.t <= end.t
            );

            if (segment.length < 3) continue;

            const highest = Math.min(
                ...segment.map(point => point.value)
            );

            const baseline =
                (start.value + end.value) / 2;

            heights.push(
                (baseline - highest) *
                start.height
            );
        }

        const averageInterval = mean(intervals);

        const averageHeight = mean(heights);

        const scale =
            engine.calibration.metersPerPixel;

        return {
            count: peaks.length,

            tempo:
                averageInterval > 0
                    ? round(60 / averageInterval)
                    : null,

            interval: round(averageInterval, 3),

            height:
                validNumber(averageHeight)
                    ? round(
                        averageHeight * (scale ?? 1),
                        2
                    )
                    : null,

            heightUnit: scale ? "m" : "px",

            intervalSD: round(
                standardDeviation(intervals),
                3
            ),

            peaks
        };
    }

    /* =====================================================
       33. 슛 릴리스 시점 추정
    ===================================================== */

    function detectRelease(frames, hand = "right") {
        const wristIndex =
            hand === "left" ? 15 : 16;

        let nearHand = false;

        let best = null;

        for (let i = 1; i < frames.length - 2; i++) {
            const frame = frames[i];

            const wrist =
                frame.landmarks?.[wristIndex];

            const ball = frame.ball;

            if (!visible(wrist, 0.45) || !ball) {
                continue;
            }

            const ballPixel = pixelPoint(
                ball,
                frame.width,
                frame.height
            );

            const wristPixel = pixelPoint(
                wrist,
                frame.width,
                frame.height
            );

            const separation =
                distance(ballPixel, wristPixel);

            const ballRadius =
                ball.radius * frame.width;

            const nearThreshold = Math.max(
                14,
                ballRadius * 2.6
            );

            if (separation <= nearThreshold) {
                nearHand = true;
                continue;
            }

            if (!nearHand) continue;

            const next = frames[i + 1];
            const after = frames[i + 2];

            if (!next.ball || !after.ball) continue;

            const dt = after.t - frame.t;

            if (dt <= 0 || dt > 0.25) continue;

            const verticalVelocity =
                (ball.y - after.ball.y) *
                frame.height /
                dt;

            if (verticalVelocity <= 0) continue;

            const nextWrist =
                next.landmarks?.[wristIndex];

            if (!visible(nextWrist, 0.4)) continue;

            const nextSeparation = distance(
                pixelPoint(
                    next.ball,
                    frame.width,
                    frame.height
                ),
                pixelPoint(
                    nextWrist,
                    frame.width,
                    frame.height
                )
            );

            if (nextSeparation <= separation) continue;

            best = {
                index: i,
                t: frame.t,
                ball: frame.ball,

                angles: frame.angles,
                body: frame.body,

                method: "hand-ball-separation"
            };

            break;
        }

        return best;
    }

    /* =====================================================
       34. 슛 궤적 및 릴리스 각도
    ===================================================== */

    function linearSlope(samples, key) {
        if (samples.length < 3) return null;

        const tx = mean(
            samples.map(point => point.t)
        );

        const ty = mean(
            samples.map(point => point[key])
        );

        let numerator = 0;
        let denominator = 0;

        for (const point of samples) {
            numerator +=
                (point.t - tx) *
                (point[key] - ty);

            denominator += (point.t - tx) ** 2;
        }

        return denominator > 0
            ? numerator / denominator
            : null;
    }

    function analyzeShot(frames, hand) {
        const release = detectRelease(
            frames,
            hand
        );

        const trackedPoints = frames
            .filter(frame => frame.ball)
            .map(frame => ({
                t: frame.t,

                x: frame.ball.x,
                y: frame.ball.y,

                px: frame.ball.x * frame.width,
                py: frame.ball.y * frame.height,

                confidence: frame.ball.confidence
            }));

        if (!release) {
            return {
                detected: false,
                release: null,
                trajectory: trackedPoints,

                releaseAngle: null,
                releaseHeight: null,
                peak: null,

                message: "릴리스 순간을 확인할 수 없습니다."
            };
        }

        const trajectory = [];

        let previousTime = release.t;

        for (const point of trackedPoints) {
            if (point.t < release.t) continue;

            if (
                point.t - previousTime > 0.25 ||
                point.t - release.t > 3
            ) break;

            trajectory.push(point);
            previousTime = point.t;
        }

        const initial = trajectory.filter(
            point => point.t - release.t <= 0.18
        );

        const vx = linearSlope(initial, "px");
        const vy = linearSlope(initial, "py");

        const releaseAngle =
            validNumber(vx) &&
            validNumber(vy) &&
            vy < 0
                ? Math.atan2(
                    -vy,
                    Math.abs(vx)
                ) * 180 / Math.PI
                : null;

        const peak = trajectory.length
            ? trajectory.reduce(
                (best, point) =>
                    point.y < best.y
                        ? point
                        : best
            )
            : null;

        const frame = frames[release.index];

        const scale =
            engine.calibration.metersPerPixel;

        const visibleFeet = frames
            .slice(0, release.index + 1)
            .flatMap(item => [
                item.landmarks?.[31],
                item.landmarks?.[32]
            ])
            .filter(point =>
                visible(point, 0.7)
            );

        const groundY = visibleFeet.length
            ? Math.max(
                ...visibleFeet.map(point => point.y)
            )
            : null;

        const releaseHeight =
            scale &&
            validNumber(groundY) &&
            groundY > release.ball.y
                ? (
                    groundY - release.ball.y
                ) * frame.height * scale
                : null;

        const speed =
            validNumber(vx) && validNumber(vy)
                ? Math.hypot(vx, vy)
                : null;

        return {
            detected: true,
            release,

            trajectory,

            releaseAngle: round(releaseAngle),
            releaseHeight: round(releaseHeight, 2),

            releaseTime: round(
                release.t - frames[0].t,
                3
            ),

            initialSpeed:
                validNumber(speed)
                    ? round(speed * (scale ?? 1), 2)
                    : null,

            speedUnit: scale ? "m/s" : "px/s",

            peak,

            peakConfirmed: Boolean(
                peak &&
                trajectory.some(
                    point =>
                        point.t > peak.t &&
                        point.y > peak.y + 0.01
                )
            ),

            hoop: engine.hoop,

            measurement: "2D 영상 투영 추정"
        };
    }

    /* =====================================================
       35. 점프 및 착지 추정
    ===================================================== */

    function analyzeJump(frames) {
        const points = [];

        for (const frame of frames) {
            const left = frame.landmarks?.[31];
            const right = frame.landmarks?.[32];

            if (
                !visible(left, 0.6) ||
                !visible(right, 0.6)
            ) continue;

            points.push({
                t: frame.t,

                y: Math.max(left.y, right.y),

                x: (left.x + right.x) / 2,

                frame
            });
        }

        if (points.length < 8) return null;

        const baseline = median(
            points
                .slice(0, Math.max(
                    3,
                    Math.floor(points.length * 0.15)
                ))
                .map(point => point.y)
        );

        if (!validNumber(baseline)) return null;

        const peak = points.reduce(
            (best, point) =>
                point.y < best.y ? point : best
        );

        const rise = baseline - peak.y;

        if (rise < 0.018) return null;

        const liftThreshold =
            Math.max(0.012, rise * 0.18);

        const takeoff = points.find(
            point =>
                point.t < peak.t &&
                baseline - point.y > liftThreshold
        );

        const landing = points.find(
            point =>
                point.t > peak.t &&
                baseline - point.y < liftThreshold
        );

        if (!takeoff || !landing) return null;

        const flightTime = landing.t - takeoff.t;

        if (flightTime < 0.1 || flightTime > 1.4) {
            return null;
        }

        const width = peak.frame.width;
        const height = peak.frame.height;

        const scale =
            engine.calibration.metersPerPixel;

        const landingShift =
            Math.abs(landing.x - takeoff.x) *
            width;

        return {
            takeoff: takeoff.t,
            peak: peak.t,
            landing: landing.t,

            flightTime: round(flightTime, 3),

            footRise: round(
                rise * height * (scale ?? 1),
                3
            ),

            landingShift: round(
                landingShift * (scale ?? 1),
                3
            ),

            unit: scale ? "m" : "px",

            landingKneeDifference:
                landing.frame.angles?.knee?.difference ?? null,

            method: "foot-position-estimate"
        };
    }

    /* =====================================================
       36. 종합 생체역학 분석 결과 생성
    ===================================================== */

    function buildResult(
        frames,
        motion,
        hand,
        options = {}
    ) {
        if (!frames?.length) {
            throw new Error("분석 프레임이 없습니다.");
        }

        const validFrames = frames.filter(
            frame => frame.landmarks
        );

        if (validFrames.length < 2) {
            throw new Error(
                "선수를 충분히 인식하지 못했습니다. 전신이 보이는 영상으로 다시 시도해주세요."
            );
        }

        const jointStats =
            calculateJointStatistics(frames);

        const angularVelocity =
            calculateAngularVelocities(frames);

        const centerMovement =
            calculateCenterMovement(frames);

        const shot =
            motion.metrics.includes("releaseAngle") ||
            motion.metrics.includes("releaseTime")
                ? analyzeShot(
                    frames,
                    hand === "left" ? "left" : "right"
                )
                : null;

        const jump =
            motion.metrics.includes("jumpHeight") ||
            motion.metrics.includes("landing")
                ? analyzeJump(frames)
                : null;

        const dribble =
            motion.metrics.includes("dribbleHeight")
                ? analyzeDribble(frames)
                : null;

        const quality = mean(
            frames.map(frame => frame.confidence)
        );

        const result = {
            version: 1,

            motionId: motion.id,
            motionName: motion.name,

            category: motion.category,

            hand,

            createdAt: new Date().toISOString(),

            duration: round(
                frames[frames.length - 1].t -
                frames[0].t,
                3
            ),

            frameCount: frames.length,

            validFrameCount: validFrames.length,

            validFrameRatio: round(
                validFrames.length / frames.length,
                3
            ),

            confidence: round(quality, 3),

            width: frames[0].width,
            height: frames[0].height,

            sampleRate: options.sampleRate ?? null,

            metrics: [...motion.metrics],

            frames,

            jointStats,
            angularVelocity,

            centerMovement,

            trunkStats: summarize(
                frames.map(frame => frame.body?.trunk)
            ),

            stanceStats: summarize(
                frames.map(frame => frame.body?.stanceRatio)
            ),

            shoulderTiltStats: summarize(
                frames.map(frame => frame.body?.shoulderTilt)
            ),

            hipTiltStats: summarize(
                frames.map(frame => frame.body?.hipTilt)
            ),

            shot,
            jump,
            dribble,

            calibration: {
                metersPerPixel:
                    engine.calibration.metersPerPixel
            },

            snapshots: [],

            limitations: [
                "단일 카메라 기반 좌표 추정",
                "관절각은 촬영 방향의 영향을 받음",
                "신체 중심은 몸통 랜드마크 기반 근사값",
                "농구공은 색상 및 형태 기반 추적",
                "거리 보정은 동일 평면에서만 유효"
            ]
        };

        return result;
    }

    /* =====================================================
       37. 실시간 및 영상 분석 실행
    ===================================================== */

    async function run({
        video,
        source,
        motion,
        player,
        hand
    }) {
        if (engine.processing || engine.running) {
            toast("이미 분석이 진행 중입니다.", "warning");
            return null;
        }

        if (!motion) {
            throw new Error("분석 동작을 선택해주세요.");
        }

        engine.processing = true;
        engine.cancelled = false;

        try {
            loading("AI 자세 인식 모델 준비 중", 5);

            await initializePose();

            if (engine.cancelled) return null;

            if (source === "camera") {
                hideLoading();

                await startLiveAnalysis();

                return null;
            }

            engine.motion = motion;

            engine.frames = [];
            engine.snapshots = [];

            resetPaths();

            loading("영상 정밀 분석 준비 중", 10);

            const videoData =
                await analyzeUploadedVideo(
                    video,
                    "main",
                    10,
                    88
                );

            if (engine.cancelled) return null;

            engine.frames = videoData.frames;

            loading("생체역학 지표 계산 중", 91);

            const result = buildResult(
                videoData.frames,
                motion,
                hand,
                {
                    sampleRate: videoData.sampleRate
                }
            );

            engine.lastResult = result;

            if ($("autoCapture").checked) {
                loading("주요 동작 장면 추출 중", 95);

                result.snapshots =
                    await captureKeyframes(
                        video,
                        result
                    );
            }

            state.analysisResult = result;

            renderResult(result);

            loading("분석 완료", 100);

            toast(
                `${result.validFrameCount}개 유효 프레임 분석 완료`,
                "success"
            );

            return result;

        } catch (error) {
            if (error.name === "AbortError") {
                toast("분석을 취소했습니다.");
                return null;
            }

            throw error;

        } finally {
            engine.processing = false;
            hideLoading();

            $("cancelLoading").hidden = true;
        }
    }

    /* =====================================================
       PART 1 END

       다음 코드를 바로 아래에 이어 붙여주세요.
       createAnalysis 함수는 아직 닫지 않습니다.
    ===================================================== */
    /* =====================================================
       SILVERSTAR BASKETBALL LAB PRO
       AI MOTION ANALYSIS ENGINE
       PART 2 / 2
    ===================================================== */

    /* =====================================================
       38. 특정 시간의 분석 프레임 검색
    ===================================================== */

    function nearestFrame(frames, time) {
        if (!frames?.length) return null;

        let left = 0;
        let right = frames.length - 1;

        while (left < right) {
            const middle = Math.floor(
                (left + right) / 2
            );

            if (frames[middle].t < time) {
                left = middle + 1;
            } else {
                right = middle;
            }
        }

        const current = frames[left];
        const previous = frames[left - 1];

        if (!previous) return current;

        return Math.abs(previous.t - time) <
            Math.abs(current.t - time)
            ? previous
            : current;
    }

    function currentAnalysisFrame() {
        if (!engine.frames.length) {
            return engine.currentFrame;
        }

        return nearestFrame(
            engine.frames,
            mainVideo.currentTime
        );
    }

    function rebuildPaths(frames, endTime = Infinity) {
        resetPaths();

        for (const frame of frames ?? []) {
            if (frame.t > endTime) break;

            updatePaths(frame);
        }
    }

    function renderCurrentFrame() {
        if (
            engine.processing ||
            engine.running ||
            !engine.frames.length
        ) return;

        const frame = currentAnalysisFrame();

        if (!frame) return;

        rebuildPaths(
            engine.frames,
            frame.t
        );

        renderFrame(frame);
    }

    /* =====================================================
       39. 주요 동작 구간 추출
    ===================================================== */

    function findKeyframes(result) {
        const frames = result.frames ?? [];

        if (!frames.length) return [];

        const valid = frames.filter(
            frame => frame.landmarks
        );

        if (!valid.length) return [];

        const keys = [];

        function add(label, frame) {
            if (!frame) return;

            const existing = keys.find(
                item => Math.abs(item.t - frame.t) < 0.04
            );

            if (existing) {
                if (!existing.label.includes(label)) {
                    existing.label += ` / ${label}`;
                }

                return;
            }

            keys.push({
                label,
                t: frame.t,
                frame
            });
        }

        add("준비 자세", valid[0]);

        const kneeFrames = valid.filter(frame =>
            validNumber(frame.angles?.knee?.left) ||
            validNumber(frame.angles?.knee?.right)
        );

        if (kneeFrames.length) {
            const kneeValue = frame =>
                mean([
                    frame.angles?.knee?.left,
                    frame.angles?.knee?.right
                ]);

            const deepest = kneeFrames.reduce(
                (best, current) =>
                    kneeValue(current) < kneeValue(best)
                        ? current
                        : best
            );

            add("최대 무릎 굽힘", deepest);
        }

        if (result.jump) {
            add(
                "도약",
                nearestFrame(frames, result.jump.takeoff)
            );

            add(
                "점프 최고점 추정",
                nearestFrame(frames, result.jump.peak)
            );

            add(
                "착지",
                nearestFrame(frames, result.jump.landing)
            );
        }

        if (result.shot?.release) {
            add(
                "릴리스",
                nearestFrame(
                    frames,
                    result.shot.release.t
                )
            );

            add(
                "팔로스루",
                nearestFrame(
                    frames,
                    result.shot.release.t + 0.2
                )
            );
        }

        if (result.dribble?.peaks?.length) {
            add(
                "드리블 최저점",
                nearestFrame(
                    frames,
                    result.dribble.peaks[0].t
                )
            );
        }

        add("마무리 자세", valid[valid.length - 1]);

        return keys
            .sort((a, b) => a.t - b.t)
            .slice(0, 10);
    }

    /* =====================================================
       40. 분석 화면 캡처
    ===================================================== */

    function makeSnapshot(
        video,
        frame,
        label = "분석 장면"
    ) {
        if (
            !video?.videoWidth ||
            video.readyState < 2 ||
            !frame
        ) return null;

        const canvas = document.createElement("canvas");

        const ratio = Math.min(
            1,
            960 / video.videoWidth
        );

        canvas.width = Math.round(
            video.videoWidth * ratio
        );

        canvas.height = Math.round(
            video.videoHeight * ratio
        );

        const ctx = canvas.getContext("2d");

        const mirrored =
            video.classList.contains("mirrored");

        ctx.save();

        if (mirrored) {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
        }

        ctx.drawImage(
            video,
            0,
            0,
            canvas.width,
            canvas.height
        );

        ctx.restore();

        const rect = {
            x: 0,
            y: 0,

            width: canvas.width,
            height: canvas.height,

            mirrored
        };

        if (frame.landmarks) {
            drawSkeleton(
                ctx,
                frame.landmarks,
                rect
            );

            drawAngles(
                ctx,
                frame,
                rect
            );

            drawCenter(
                ctx,
                frame,
                rect
            );
        }

        drawBall(ctx, frame, rect);

        ctx.fillStyle = "rgba(3,10,24,0.85)";

        ctx.fillRect(
            0,
            canvas.height - 46,
            canvas.width,
            46
        );

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 15px Arial";

        ctx.fillText(
            `★ SILVERSTAR  |  ${label}`,
            14,
            canvas.height - 18
        );

        ctx.textAlign = "right";
        ctx.fillStyle = "#53ceff";

        ctx.fillText(
            formatTime(frame.t, true),
            canvas.width - 14,
            canvas.height - 18
        );

        return {
            id: APP.uid(),
            label,
            t: frame.t,

            image: canvas.toDataURL(
                "image/jpeg",
                0.84
            ),

            angles: frame.angles,
            confidence: frame.confidence
        };
    }

    async function captureKeyframes(video, result) {
        if (video.srcObject) return [];

        const originalTime = video.currentTime;

        const keys = findKeyframes(result);

        const snapshots = [];

        try {
            for (const key of keys) {
                if (engine.cancelled) break;

                await seekExact(
                    video,
                    key.t
                );

                const snapshot = makeSnapshot(
                    video,
                    key.frame,
                    key.label
                );

                if (snapshot) {
                    snapshots.push(snapshot);
                }
            }

        } finally {
            await seekExact(
                video,
                originalTime
            ).catch(() => {});
        }

        engine.snapshots = snapshots;

        renderSnapshots();

        return snapshots;
    }

    function renderSnapshots() {
        const container = $("analysisKeyframes");

        container.replaceChildren();

        if (!engine.snapshots.length) {
            container.innerHTML = `
                <p class="empty-message">
                    저장된 주요 장면이 없습니다.
                </p>
            `;

            return;
        }

        for (const snapshot of engine.snapshots) {
            const card = document.createElement("article");

            card.className = "keyframe-card";

            const image = document.createElement("img");

            image.src = snapshot.image;
            image.alt = snapshot.label;
            image.loading = "lazy";

            const info = document.createElement("div");

            info.className = "keyframe-info";

            info.innerHTML = `
                <strong>
                    ${escapeHTML(snapshot.label)}
                </strong>

                <small>
                    ${formatTime(snapshot.t, true)}
                </small>
            `;

            card.append(image, info);

            card.addEventListener("click", () => {
                openSnapshot(snapshot);
            });

            container.appendChild(card);
        }
    }

    function openSnapshot(snapshot) {
        engine.selectedSnapshot = snapshot;

        $("snapshotImage").src = snapshot.image;

        setText(
            "snapshotTitle",
            snapshot.label
        );

        const metrics = Object.entries(
            snapshot.angles ?? {}
        ).map(([key, data]) => `
            <div class="record-item">

                <strong>
                    ${escapeHTML(JOINTS[key]?.label ?? key)}
                </strong>

                <span>
                    좌 ${displayValue(data.left, "°")}
                    /
                    우 ${displayValue(data.right, "°")}
                </span>

            </div>
        `);

        $("snapshotMetrics").innerHTML =
            metrics.join("");

        $("snapshotDialog").showModal();
    }

    function captureCurrentFrame() {
        const frame = engine.running
            ? engine.currentFrame
            : currentAnalysisFrame();

        if (!frame) {
            toast(
                "분석한 장면을 먼저 선택해주세요.",
                "warning"
            );

            return;
        }

        const snapshot = makeSnapshot(
            mainVideo,
            frame,
            `직접 저장 ${engine.snapshots.length + 1}`
        );

        if (!snapshot) return;

        engine.snapshots.push(snapshot);

        if (engine.lastResult) {
            engine.lastResult.snapshots =
                engine.snapshots;
        }

        renderSnapshots();

        toast("현재 장면을 저장했습니다.", "success");
    }

    function downloadSnapshot() {
        const snapshot = engine.selectedSnapshot;

        if (!snapshot?.image) return;

        const link = document.createElement("a");

        link.href = snapshot.image;

        link.download =
            `SILVERSTAR_FRAME_${Date.now()}.jpg`;

        link.click();
    }

    /* =====================================================
       41. 분석 결과 표시
    ===================================================== */

    function renderResult(result) {
        if (!result) return;

        engine.lastResult = result;
        engine.frames = result.frames ?? [];
        engine.snapshots = result.snapshots ?? [];

        const cards = [];

        cards.push(
            metricCard(
                "평균 인식 품질",
                result.confidence * 100,
                "%",
                "주요 관절 가시성 기반"
            )
        );

        cards.push(
            metricCard(
                "유효 프레임 비율",
                result.validFrameRatio * 100,
                "%"
            )
        );

        cards.push(
            metricCard(
                "분석 시간",
                result.duration,
                "초"
            )
        );

        cards.push(
            metricCard(
                "분석 프레임",
                result.frameCount,
                "개"
            )
        );

        if (result.shot) {
            cards.push(
                metricCard(
                    "릴리스 각도",
                    result.shot.releaseAngle,
                    "°",
                    "화면상 추정값"
                ),

                metricCard(
                    "릴리스 높이",
                    result.shot.releaseHeight,
                    "m",
                    "거리 보정 필요"
                ),

                metricCard(
                    "릴리스 시점",
                    result.shot.releaseTime,
                    "초",
                    "영상 시작 기준"
                )
            );
        }

        if (result.jump) {
            cards.push(
                metricCard(
                    "체공 시간 추정",
                    result.jump.flightTime,
                    "초"
                ),

                metricCard(
                    "착지 위치 변화",
                    result.jump.landingShift,
                    result.jump.unit
                ),

                metricCard(
                    "착지 무릎 좌우 차이",
                    result.jump.landingKneeDifference,
                    "°"
                )
            );
        }

        if (result.dribble) {
            cards.push(
                metricCard(
                    "드리블 추정 횟수",
                    result.dribble.count,
                    "회"
                ),

                metricCard(
                    "드리블 템포",
                    result.dribble.tempo,
                    "회/분"
                ),

                metricCard(
                    "공의 상하 이동폭",
                    result.dribble.height,
                    result.dribble.heightUnit ?? "px"
                )
            );
        }

        const frame = nearestFrame(
            engine.frames,
            mainVideo.currentTime
        );

        if (frame) {
            rebuildPaths(
                engine.frames,
                frame.t
            );

            renderFrame(frame);
        }

        $("analysisMetrics").innerHTML =
            cards.join("");

        renderSnapshots();

        renderBiomechanics(result);
        renderTrajectoryResult(result);
        renderObservations(result);

        state.report?.renderAnalysis?.(result);
    }

    /* =====================================================
       42. 생체역학 상세 결과
    ===================================================== */

    function renderBiomechanics(result) {
        const center = result.centerMovement ?? {};

        const cards = [
            metricCard(
                "몸통 평균 기울기",
                result.trunkStats?.mean,
                "°"
            ),

            metricCard(
                "몸통 기울기 변화폭",
                result.trunkStats?.range,
                "°"
            ),

            metricCard(
                "좌우 중심 이동폭",
                center.horizontalRange,
                center.unit ?? "px"
            ),

            metricCard(
                "수직 중심 이동폭",
                center.verticalRange,
                center.unit ?? "px"
            ),

            metricCard(
                "평균 좌우 이동 속도",
                center.averageLateralSpeed,
                center.speedUnit ?? "px/s"
            ),

            metricCard(
                "평균 스탠스 너비 비율",
                result.stanceStats?.mean,
                "배"
            )
        ];

        $("biomechanicsMetrics").innerHTML =
            cards.join("");

        const rows = [];

        for (const [joint, stats] of Object.entries(
            result.jointStats ?? {}
        )) {
            for (const side of ["left", "right"]) {
                const values = stats[side];

                if (!values) continue;

                rows.push(`
                    <tr>

                        <td>
                            ${side === "left" ? "왼쪽" : "오른쪽"}
                            ${escapeHTML(stats.name)}
                        </td>

                        <td>
                            ${displayValue(values.min)}
                        </td>

                        <td>
                            ${displayValue(values.max)}
                        </td>

                        <td>
                            ${displayValue(values.mean)}
                        </td>

                        <td>
                            ${displayValue(values.range)}
                        </td>

                        <td>°</td>

                    </tr>
                `);

                const velocity =
                    result.angularVelocity?.[joint]?.[side];

                if (!velocity) continue;

                const summary = summarize(
                    velocity.map(item =>
                        validNumber(item.value)
                            ? Math.abs(item.value)
                            : null
                    )
                );

                rows.push(`
                    <tr>

                        <td>
                            ${side === "left" ? "왼쪽" : "오른쪽"}
                            ${escapeHTML(stats.name)} 각속도 크기
                        </td>

                        <td>${displayValue(summary.min)}</td>
                        <td>${displayValue(summary.max)}</td>
                        <td>${displayValue(summary.mean)}</td>
                        <td>${displayValue(summary.range)}</td>

                        <td>°/s</td>

                    </tr>
                `);
            }
        }

        $("biomechanicsTable").innerHTML =
            rows.join("");

        const phases = findKeyframes(result);

        $("kineticChain").innerHTML =
            phases.map(phase => `
                <div class="phase-item">

                    <strong>
                        ${escapeHTML(phase.label)}
                    </strong>

                    <span>
                        ${formatTime(phase.t, true)}
                    </span>

                </div>
            `).join("");
    }

    /* =====================================================
       43. 기본 측정 피드백
    ===================================================== */

    function renderObservations(result) {
        const observations = [];

        if (result.validFrameRatio < 0.7) {
            observations.push({
                type: "warning",

                title: "영상 인식 품질 확인",

                message:
                    "선수가 인식되지 않은 구간이 많습니다. 전신이 보이는 고정된 화면에서 다시 촬영해보세요."
            });
        }

        if (result.validFrameRatio >= 0.9) {
            observations.push({
                type: "good",

                title: "선수 인식 유지",

                message:
                    `전체 프레임의 ${round(
                        result.validFrameRatio * 100
                    )}%에서 선수를 인식했습니다.`
            });
        }

        if (result.shot?.detected) {
            observations.push({
                type: "info",

                title: "슈팅 릴리스 관찰",

                message:
                    `릴리스 추정 시점은 ${
                        displayValue(
                            result.shot.releaseTime,
                            "초"
                        )
                    }이며 화면상 발사 각도는 ${
                        displayValue(
                            result.shot.releaseAngle,
                            "°"
                        )
                    }입니다.`
            });
        }

        if (
            result.shot &&
            !result.shot.detected
        ) {
            observations.push({
                type: "warning",

                title: "릴리스 시점 미확인",

                message:
                    "농구공과 손목이 분리되는 순간을 확인하지 못했습니다. 측면 영상과 농구공 위치를 확인해주세요."
            });
        }

        const kneeDifference =
            result.jointStats?.knee?.difference?.mean;

        if (validNumber(kneeDifference)) {
            observations.push({
                type: "info",

                title: "무릎 좌우 움직임",

                message:
                    `측정된 무릎 각도의 평균 좌우 차이는 ${round(
                        kneeDifference
                    )}°입니다. 촬영 방향과 동작 특성을 고려해 비교하세요.`
            });
        }

        if (result.jump) {
            observations.push({
                type: "info",

                title: "도약 및 착지 관찰",

                message:
                    `추정 체공 시간은 ${
                        result.jump.flightTime
                    }초입니다. 착지 전후의 무릎과 골반 위치를 함께 확인하세요.`
            });
        }

        if (!observations.length) {
            observations.push({
                type: "info",

                title: "분석 완료",

                message:
                    "동일한 촬영 방향에서 반복 측정한 기록과 비교해보세요."
            });
        }

        $("analysisFeedback").innerHTML =
            observations.map(item => `
                <div class="feedback-item ${item.type}">

                    <div>

                        <strong>
                            ${escapeHTML(item.title)}
                        </strong>

                        <p>
                            ${escapeHTML(item.message)}
                        </p>

                    </div>

                </div>
            `).join("");

        result.observations = observations;
    }

    /* =====================================================
       44. 궤적 데이터 추출
    ===================================================== */

    function getTrajectory(result, type = "ball") {
        const frames = result?.frames ?? [];

        const indices = {
            leftWrist: 15,
            rightWrist: 16,

            leftHip: 23,
            rightHip: 24,

            leftAnkle: 27,
            rightAnkle: 28
        };

        const output = [];

        for (const frame of frames) {
            let point;

            if (type === "ball") {
                point = frame.ball;
            } else if (type === "center") {
                point = frame.body?.center;
            } else {
                point =
                    frame.landmarks?.[indices[type]];
            }

            if (!point) continue;

            if (
                type !== "ball" &&
                !visible(point, 0.45)
            ) continue;

            output.push({
                x: point.x,
                y: point.y,
                t: frame.t
            });
        }

        return output;
    }

    function smoothPath(points, radius = 2) {
        return points.map((point, index) => {
            const neighborhood = points
                .slice(
                    Math.max(0, index - radius),
                    index + radius + 1
                )
                .filter(item =>
                    Math.abs(item.t - point.t) <= 0.15
                );

            return {
                t: point.t,

                x: mean(
                    neighborhood.map(item => item.x)
                ),

                y: mean(
                    neighborhood.map(item => item.y)
                )
            };
        });
    }

    /* =====================================================
       45. 포물선 근사
    ===================================================== */

    function quadraticFit(points) {
        if (points.length < 5) return null;

        const start = points[0].t;

        let s0 = 0;
        let s1 = 0;
        let s2 = 0;
        let s3 = 0;
        let s4 = 0;

        let y0 = 0;
        let y1 = 0;
        let y2 = 0;

        for (const point of points) {
            const t = point.t - start;

            s0 += 1;
            s1 += t;
            s2 += t ** 2;
            s3 += t ** 3;
            s4 += t ** 4;

            y0 += point.y;
            y1 += t * point.y;
            y2 += t ** 2 * point.y;
        }

        const matrix = [
            [s4, s3, s2, y2],
            [s3, s2, s1, y1],
            [s2, s1, s0, y0]
        ];

        for (let i = 0; i < 3; i++) {
            let pivot = i;

            for (let j = i + 1; j < 3; j++) {
                if (
                    Math.abs(matrix[j][i]) >
                    Math.abs(matrix[pivot][i])
                ) {
                    pivot = j;
                }
            }

            [matrix[i], matrix[pivot]] =
                [matrix[pivot], matrix[i]];

            const divisor = matrix[i][i];

            if (Math.abs(divisor) < 1e-10) {
                return null;
            }

            for (let j = i; j < 4; j++) {
                matrix[i][j] /= divisor;
            }

            for (let row = 0; row < 3; row++) {
                if (row === i) continue;

                const factor = matrix[row][i];

                for (let col = i; col < 4; col++) {
                    matrix[row][col] -=
                        factor * matrix[i][col];
                }
            }
        }

        const a = matrix[0][3];
        const b = matrix[1][3];
        const c = matrix[2][3];

        const slopeX = linearSlope(points, "x");

        if (!validNumber(slopeX)) return null;

        const averageX = mean(
            points.map(point => point.x)
        );

        const averageT = mean(
            points.map(point => point.t)
        );

        return points.map(point => {
            const t = point.t - start;

            return {
                t: point.t,

                x:
                    averageX +
                    slopeX * (point.t - averageT),

                y: a * t * t + b * t + c
            };
        });
    }

    /* =====================================================
       46. 슛 궤적 전용 화면
    ===================================================== */

    function renderTrajectoryResult(result) {
        if (!result?.frames?.length) return;

        const canvas = $("trajectoryDisplay");

        const ctx = canvas.getContext("2d");

        const width = canvas.width;
        const height = canvas.height;

        ctx.clearRect(0, 0, width, height);

        const background = ctx.createLinearGradient(
            0, 0, 0, height
        );

        background.addColorStop(0, "#10274a");
        background.addColorStop(1, "#030914");

        ctx.fillStyle = background;
        ctx.fillRect(0, 0, width, height);

        const sourceWidth = result.width || 1280;
        const sourceHeight = result.height || 720;

        const scale = Math.min(
            (width - 100) / sourceWidth,
            (height - 100) / sourceHeight
        );

        const rect = {
            width: sourceWidth * scale,
            height: sourceHeight * scale,

            x: (width - sourceWidth * scale) / 2,
            y: (height - sourceHeight * scale) / 2,

            mirrored: false
        };

        for (let i = 0; i <= 10; i++) {
            const x = rect.x + rect.width * i / 10;
            const y = rect.y + rect.height * i / 10;

            drawLine(
                ctx,
                { x, y: rect.y },
                { x, y: rect.y + rect.height },
                "rgba(137,177,230,0.15)",
                1
            );

            drawLine(
                ctx,
                { x: rect.x, y },
                { x: rect.x + rect.width, y },
                "rgba(137,177,230,0.15)",
                1
            );
        }

        const type = $("trajectoryType").value;

        const path = getTrajectory(result, type);

        if ($("trajectoryRaw").checked) {
            for (const point of path) {
                drawCircle(
                    ctx,
                    screenPoint(point, rect),
                    3,
                    "rgba(255,255,255,0.68)"
                );
            }
        }

        if ($("trajectorySmooth").checked) {
            drawPath(
                ctx,
                smoothPath(path),
                rect,
                type === "ball"
                    ? COLORS.ball
                    : COLORS.skeleton,
                4
            );
        }

        const shot = result.shot;

        if (
            type === "ball" &&
            $("trajectoryFit").checked &&
            shot?.detected
        ) {
            const fit = quadraticFit(
                shot.trajectory ?? []
            );

            if (fit) {
                ctx.save();

                ctx.setLineDash([10, 8]);

                drawPath(
                    ctx,
                    fit,
                    rect,
                    "#51e5ff",
                    3
                );

                ctx.restore();
            }
        }

        if (
            type === "ball" &&
            $("trajectoryRelease").checked &&
            shot?.release?.ball
        ) {
            drawCircle(
                ctx,
                screenPoint(
                    shot.release.ball,
                    rect
                ),
                9,
                COLORS.good,
                "#ffffff"
            );
        }

        if (
            type === "ball" &&
            $("trajectoryPeak").checked &&
            shot?.peak
        ) {
            drawCircle(
                ctx,
                screenPoint(shot.peak, rect),
                9,
                COLORS.center,
                "#ffffff"
            );
        }

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 22px Arial";

        ctx.fillText(
            "SILVERSTAR  /  TRAJECTORY ANALYSIS",
            24,
            32
        );

        if (!path.length) {
            ctx.textAlign = "center";

            ctx.fillStyle = "#a9c0df";

            ctx.fillText(
                "선택한 궤적 데이터가 없습니다.",
                width / 2,
                height / 2
            );

            ctx.textAlign = "left";
        }

        $("trajectoryMetrics").innerHTML = [
            metricCard(
                "추적 지점",
                path.length,
                "개"
            ),

            metricCard(
                "릴리스 각도",
                shot?.releaseAngle,
                "°"
            ),

            metricCard(
                "릴리스 높이",
                shot?.releaseHeight,
                "m"
            ),

            metricCard(
                "초기 이동 속도",
                shot?.initialSpeed,
                shot?.speedUnit ?? "px/s"
            )
        ].join("");

        $("shotDetails").innerHTML = `
            <div>
                <span>릴리스 시점</span>

                <strong>
                    ${displayValue(shot?.releaseTime, "초")}
                </strong>
            </div>

            <div>
                <span>최고점 관찰</span>

                <strong>
                    ${shot?.peakConfirmed ? "확인" : "미확인"}
                </strong>
            </div>

            <div>
                <span>거리 보정</span>

                <strong>
                    ${
                        result.calibration?.metersPerPixel
                            ? "적용"
                            : "미적용"
                    }
                </strong>
            </div>

            <div>
                <span>분석 방식</span>
                <strong>2D 추정</strong>
            </div>
        `;
    }

    /* =====================================================
       47. 비교분석 기준점 검색
    ===================================================== */

    function syncReference(result, mode) {
        if (!result) return null;

        switch (mode) {
            case "release":
                return result.shot?.release?.t ?? null;

            case "takeoff":
                return result.jump?.takeoff ?? null;

            case "landing":
                return result.jump?.landing ?? null;

            case "start":
                return result.frames?.[0]?.t ?? 0;

            default:
                return null;
        }
    }

    function autoSync() {
        const A = engine.comparisonA;
        const B = engine.comparisonB;

        if (!A || !B) {
            toast(
                "먼저 두 영상의 비교분석을 실행해주세요.",
                "warning"
            );

            return;
        }

        const mode = $("comparisonSyncMode").value;

        APP.pauseSync();

        if (mode === "manual") {
            toast("각 영상에서 기준점을 직접 지정해주세요.");
            return;
        }

        if (mode === "phase") {
            state.sync.offsetA = 0;
            state.sync.offsetB = 0;

            APP.setSyncPosition(0);

            setText(
                "syncStatus",
                "전체 동작 길이를 0~100%로 정규화해 비교합니다."
            );

            return;
        }

        const a = syncReference(A, mode);
        const b = syncReference(B, mode);

        if (!validNumber(a) || !validNumber(b)) {
            toast(
                "기준 동작을 찾지 못했습니다. 기준점을 직접 지정해주세요.",
                "warning"
            );

            return;
        }

        state.sync.offsetA = a;
        state.sync.offsetB = b;

        APP.seekVideo(state.videos.A, a);
        APP.seekVideo(state.videos.B, b);

        setText(
            "syncStatus",
            `동기화 완료 · A ${formatTime(a, true)} / B ${formatTime(b, true)}`
        );

        toast("동작 기준점을 정렬했습니다.", "success");

        renderComparison();
    }

    /* =====================================================
       48. 두 선수 정밀 비교분석
    ===================================================== */

    async function compare(options) {
        if (engine.processing || engine.running) {
            toast("다른 분석이 진행 중입니다.", "warning");
            return null;
        }

        engine.processing = true;
        engine.cancelled = false;

        const previousCalibration =
            engine.calibration.metersPerPixel;

        const previousMotion = engine.motion;

        const {
            videoA,
            videoB,
            motion
        } = options;

        try {
            loading("비교분석 AI 모델 준비 중", 3);

            await initializePose();

            engine.motion = motion;

            // 영상 A와 B는 서로 다른 촬영 환경일 수 있으므로
            // 개인 분석의 거리 보정값을 자동 공유하지 않는다.

            engine.calibration.metersPerPixel = null;

            const handA =
                state.players.find(
                    player => player.id === options.playerA
                )?.hand ?? "right";

            const handB =
                state.players.find(
                    player => player.id === options.playerB
                )?.hand ?? "right";

            const dataA = await analyzeUploadedVideo(
                videoA,
                "A",
                5,
                46
            );

            const resultA = buildResult(
                dataA.frames,
                motion,
                handA,
                {
                    sampleRate: dataA.sampleRate
                }
            );

            if (engine.cancelled) return null;

            const dataB = await analyzeUploadedVideo(
                videoB,
                "B",
                48,
                90
            );

            const resultB = buildResult(
                dataB.frames,
                motion,
                handB,
                {
                    sampleRate: dataB.sampleRate
                }
            );

            if (engine.cancelled) return null;

            engine.comparisonA = resultA;
            engine.comparisonB = resultB;

            loading("두 선수 동작 차이 계산 중", 94);

            const differences = compareStatistics(
                resultA,
                resultB
            );

            const result = {
                version: 1,

                type: "comparison",

                motionId: motion.id,
                motionName: motion.name,

                playerAId: options.playerA,
                playerBId: options.playerB,

                A: resultA,
                B: resultB,

                differences,

                confidence: round(
                    mean([
                        resultA.confidence,
                        resultB.confidence
                    ]),
                    3
                ),

                duration: Math.min(
                    resultA.duration,
                    resultB.duration
                ),

                syncMode: options.syncMode,

                createdAt: new Date().toISOString()
            };

            state.comparisonResult = result;

            if (options.syncMode !== "manual") {
                autoSync();
            }

            result.offsetA = state.sync.offsetA;
            result.offsetB = state.sync.offsetB;

            renderComparison();
            renderComparisonSummary(result);

            loading("비교분석 완료", 100);

            return result;

        } catch (error) {
            if (error.name === "AbortError") {
                toast("비교분석을 취소했습니다.");
                return null;
            }

            throw error;

        } finally {
            engine.processing = false;

            engine.motion = previousMotion;

            engine.calibration.metersPerPixel =
                previousCalibration;

            hideLoading();
        }
    }

    /* =====================================================
       49. 관절각 및 통계 비교
    ===================================================== */

    function compareStatistics(A, B) {
        const output = [];

        function add(name, a, b, unit) {
            output.push({
                name,

                a: validNumber(a) ? round(a) : null,
                b: validNumber(b) ? round(b) : null,

                difference:
                    validNumber(a) && validNumber(b)
                        ? round(a - b)
                        : null,

                unit
            });
        }

        for (const [key, definition] of Object.entries(
            JOINTS
        )) {
            if (!A.metrics?.includes(key)) continue;

            for (const side of ["left", "right"]) {
                const label =
                    side === "left"
                        ? "왼쪽"
                        : "오른쪽";

                add(
                    `${label} ${definition.label} 평균`,
                    A.jointStats?.[key]?.[side]?.mean,
                    B.jointStats?.[key]?.[side]?.mean,
                    "°"
                );

                add(
                    `${label} ${definition.label} 가동범위`,
                    A.jointStats?.[key]?.[side]?.range,
                    B.jointStats?.[key]?.[side]?.range,
                    "°"
                );
            }
        }

        add(
            "몸통 평균 기울기",
            A.trunkStats?.mean,
            B.trunkStats?.mean,
            "°"
        );

        add(
            "스탠스 비율",
            A.stanceStats?.mean,
            B.stanceStats?.mean,
            "배"
        );

        if (A.shot || B.shot) {
            add(
                "릴리스 각도",
                A.shot?.releaseAngle,
                B.shot?.releaseAngle,
                "°"
            );

            add(
                "릴리스 시점",
                A.shot?.releaseTime,
                B.shot?.releaseTime,
                "초"
            );

            add(
                "릴리스 높이",
                A.shot?.releaseHeight,
                B.shot?.releaseHeight,
                "m"
            );
        }

        if (A.jump || B.jump) {
            add(
                "체공 시간",
                A.jump?.flightTime,
                B.jump?.flightTime,
                "초"
            );
        }

        if (A.dribble || B.dribble) {
            add(
                "드리블 템포",
                A.dribble?.tempo,
                B.dribble?.tempo,
                "회/분"
            );
        }

        return output;
    }

    function renderComparisonSummary(result) {
        const differences = result.differences ?? [];

        $("comparisonPhaseResults").innerHTML =
            differences.map(item => `
                <div class="record-item">

                    <strong>
                        ${escapeHTML(item.name)}
                    </strong>

                    <span>
                        ${displayValue(
                            item.difference,
                            item.unit
                        )}
                    </span>

                </div>
            `).join("");

        const angularDifferences = differences
            .filter(item =>
                item.unit === "°" &&
                validNumber(item.difference)
            )
            .sort(
                (a, b) =>
                    Math.abs(b.difference) -
                    Math.abs(a.difference)
            )
            .slice(0, 4);

        const feedback = angularDifferences.map(item => `
            <div class="feedback-item">

                <div>

                    <strong>
                        ${escapeHTML(item.name)}
                    </strong>

                    <p>
                        선수 A ${displayValue(item.a, item.unit)},
                        선수 B ${displayValue(item.b, item.unit)}.
                        측정값의 차이는
                        ${displayValue(
                            Math.abs(item.difference),
                            item.unit
                        )}입니다.
                    </p>

                </div>

            </div>
        `);

        feedback.push(`
            <div class="feedback-item warning">

                <div>

                    <strong>비교 결과 해석</strong>

                    <p>
                        선수의 체격, 촬영 방향, 슈팅 스타일에 따라
                        관절각이 달라질 수 있습니다.
                        차이가 큰 항목은 해당 장면을 다시 확인하세요.
                    </p>

                </div>

            </div>
        `);

        $("comparisonFeedback").innerHTML =
            feedback.join("");
    }

    /* =====================================================
       50. 비교분석 영상 프레임
    ===================================================== */

    function getComparisonFrames() {
        const A = engine.comparisonA;
        const B = engine.comparisonB;

        if (!A || !B) return null;

        const videoA = state.videos.A;
        const videoB = state.videos.B;

        let timeA = videoA.currentTime;
        let timeB = videoB.currentTime;

        if ($("comparisonSyncMode").value === "phase") {
            const durationA =
                A.frames[A.frames.length - 1]?.t || 1;

            const durationB =
                B.frames[B.frames.length - 1]?.t || 1;

            const progress = clamp(
                timeA / durationA,
                0,
                1
            );

            timeB = progress * durationB;
        }

        return {
            A: nearestFrame(A.frames, timeA),
            B: nearestFrame(B.frames, timeB)
        };
    }

    function drawCompareVideo(key, frame) {
        const canvas = $(`compareCanvas${key}`);
        const pathCanvas = $(`comparePath${key}`);

        const surface = prepareLayer(canvas);
        const pathSurface = prepareLayer(pathCanvas);

        if (!surface || !pathSurface || !frame) {
            return;
        }

        const video = state.videos[key];

        const rect = videoRect(video, canvas);

        const color =
            key === "A"
                ? COLORS.playerA
                : COLORS.playerB;

        if (frame.landmarks) {
            drawSkeleton(
                surface.ctx,
                frame.landmarks,
                rect,
                {
                    color,
                    force: true
                }
            );

            drawAngles(
                surface.ctx,
                frame,
                rect
            );
        }

        if (frame.ball) {
            const point = screenPoint(
                frame.ball,
                rect
            );

            drawCircle(
                surface.ctx,
                point,
                clamp(
                    frame.ball.radius * rect.width,
                    4,
                    45
                ),
                "rgba(255,255,255,0.05)",
                color
            );
        }

        const result =
            key === "A"
                ? engine.comparisonA
                : engine.comparisonB;

        if (result && $("showShotPath").checked) {
            const path = getTrajectory(
                result,
                "ball"
            ).filter(point =>
                point.t <= frame.t &&
                point.t >= frame.t - 2
            );

            drawPath(
                pathSurface.ctx,
                path,
                rect,
                color,
                3
            );
        }

        const side =
            result?.hand === "left"
                ? "left"
                : "right";

        $(`compareMetrics${key}`).innerHTML = `
            <span>
                팔꿈치
                ${displayValue(
                    frame.angles?.elbow?.[side],
                    "°"
                )}
            </span>

            <span>
                무릎
                ${displayValue(
                    frame.angles?.knee?.[side],
                    "°"
                )}
            </span>

            <span>
                몸통
                ${displayValue(
                    frame.body?.trunk,
                    "°"
                )}
            </span>
        `;
    }

    function renderComparisonTable(A, B) {
        const rows = [];

        for (const [key, definition] of Object.entries(
            JOINTS
        )) {
            if (
                engine.comparisonA?.metrics &&
                !engine.comparisonA.metrics.includes(key)
            ) continue;

            for (const side of ["left", "right"]) {
                const a = A?.angles?.[key]?.[side];
                const b = B?.angles?.[key]?.[side];

                const delta =
                    validNumber(a) && validNumber(b)
                        ? round(a - b)
                        : null;

                const quality = Math.min(
                    A?.angles?.[key]?.[
                        `${side}Confidence`
                    ] ?? 0,

                    B?.angles?.[key]?.[
                        `${side}Confidence`
                    ] ?? 0
                );

                rows.push(`
                    <tr>

                        <td>
                            ${side === "left" ? "좌" : "우"}
                            ${escapeHTML(definition.label)}
                        </td>

                        <td>${displayValue(a, "°")}</td>

                        <td>${displayValue(b, "°")}</td>

                        <td>
                            ${
                                validNumber(delta) && delta > 0
                                    ? "+"
                                    : ""
                            }${displayValue(delta, "°")}
                        </td>

                        <td>
                            ${Math.round(quality * 100)}%
                        </td>

                    </tr>
                `);
            }
        }

        $("comparisonTable").innerHTML = rows.join("");
    }

    /* =====================================================
       51. 신체 중심 정렬 및 크기 정규화
    ===================================================== */

    function normalizedSkeleton(
        frame,
        width,
        height,
        mirrored = false
    ) {
        const landmarks = frame?.landmarks;

        if (!landmarks) return null;

        const alignment = $("comparisonAlignment").value;

        const hip = midpoint(
            landmarks[23],
            landmarks[24]
        );

        const shoulder = midpoint(
            landmarks[11],
            landmarks[12]
        );

        const ankle = midpoint(
            landmarks[27],
            landmarks[28]
        );

        let anchor = hip;

        if (alignment === "shoulder") {
            anchor = shoulder;
        }

        if (alignment === "ankle") {
            anchor = ankle;
        }

        if (alignment === "none") {
            anchor = {
                x: 0.5,
                y: 0.5
            };
        }

        if (!anchor) return null;

        const torsoLength = distance(
            pixelPoint(
                shoulder,
                frame.width,
                frame.height
            ),

            pixelPoint(
                hip,
                frame.width,
                frame.height
            )
        );

        let scale = Math.min(
            width / frame.width,
            height / frame.height
        );

        if (
            $("normalizeBody").checked &&
            torsoLength > 5 &&
            alignment !== "none"
        ) {
            scale = height * 0.23 / torsoLength;
        }

        const centerY =
            alignment === "ankle"
                ? height * 0.87
                : alignment === "shoulder"
                    ? height * 0.31
                    : height * 0.53;

        return landmarks.map(point => {
            const x =
                (point.x - anchor.x) *
                frame.width *
                scale;

            const y =
                (point.y - anchor.y) *
                frame.height *
                scale;

            return {
                ...point,

                x:
                    (
                        width / 2 +
                        (mirrored ? -x : x)
                    ) / width,

                y:
                    (centerY + y) / height
            };
        });
    }

    /* =====================================================
       52. 스켈레톤 겹쳐보기
    ===================================================== */

    function renderOverlay(frameA, frameB) {
        const canvas = $("comparisonOverlayCanvas");

        const surface = prepareLayer(canvas);

        if (!surface) return;

        const {
            ctx,
            width,
            height
        } = surface;

        ctx.fillStyle = "#071224";
        ctx.fillRect(0, 0, width, height);

        const A = normalizedSkeleton(
            frameA,
            width,
            height,
            $("mirrorA").checked
        );

        const B = normalizedSkeleton(
            frameB,
            width,
            height,
            $("mirrorB").checked
        );

        if (!A || !B) return;

        const rect = {
            x: 0,
            y: 0,
            width,
            height,
            mirrored: false
        };

        ctx.save();

        ctx.setLineDash([5, 7]);

        drawLine(
            ctx,
            { x: width / 2, y: 0 },
            { x: width / 2, y: height },
            "rgba(255,255,255,0.24)",
            1
        );

        ctx.restore();

        drawSkeleton(
            ctx,
            A,
            rect,
            {
                color: COLORS.playerA,
                jointColor: "#bceaff",
                opacity: Number(
                    $("overlayOpacityA").value
                ),
                force: true
            }
        );

        drawSkeleton(
            ctx,
            B,
            rect,
            {
                color: COLORS.playerB,
                jointColor: "#ffddc9",
                opacity: Number(
                    $("overlayOpacityB").value
                ),
                force: true
            }
        );

        if ($("showDifferenceLines").checked) {
            const indices = [
                11, 12,
                13, 14,
                15, 16,
                23, 24,
                25, 26,
                27, 28
            ];

            ctx.save();

            ctx.setLineDash([3, 5]);

            for (const index of indices) {
                if (
                    !visible(A[index]) ||
                    !visible(B[index])
                ) continue;

                const a = screenPoint(
                    A[index],
                    rect
                );

                const b = screenPoint(
                    B[index],
                    rect
                );

                drawLine(
                    ctx,
                    a,
                    b,
                    "#ffe17e",
                    1.2
                );
            }

            ctx.restore();
        }

        drawLabel(
            ctx,
            "A",
            14,
            23,
            COLORS.playerA
        );

        drawLabel(
            ctx,
            "B",
            60,
            23,
            COLORS.playerB
        );
    }

    function renderComparison() {
        const frames = getComparisonFrames();

        if (!frames) return;

        drawCompareVideo("A", frames.A);
        drawCompareVideo("B", frames.B);

        renderComparisonTable(
            frames.A,
            frames.B
        );

        if (engine.comparisonView === "overlay") {
            renderOverlay(
                frames.A,
                frames.B
            );
        }

        if (
            engine.comparisonView === "three" &&
            engine.comparisonThree
        ) {
            updateThreeSkeleton(
                engine.comparisonThree,
                frames.A,
                frames.B
            );
        }
    }

    /* =====================================================
       53. 3D 라이브러리
    ===================================================== */

    let THREE = null;
    let OrbitControls = null;

    async function loadThreeLibrary() {
        if (THREE && OrbitControls) return;

        THREE = await import("three");

        const module = await import(
            "three/addons/controls/OrbitControls.js"
        );

        OrbitControls = module.OrbitControls;
    }

    /* =====================================================
       54. 3D 스켈레톤 생성
    ===================================================== */

    function createThreePerson(color) {
        const group = new THREE.Group();

        const joints = [];
        const bones = [];

        const sphereGeometry =
            new THREE.SphereGeometry(
                0.028,
                14,
                10
            );

        const sphereMaterial =
            new THREE.MeshStandardMaterial({
                color,
                roughness: 0.3,
                metalness: 0.2,
                emissive: color,
                emissiveIntensity: 0.19
            });

        const boneGeometry =
            new THREE.CylinderGeometry(
                0.015,
                0.015,
                1,
                10
            );

        const boneMaterial =
            new THREE.MeshStandardMaterial({
                color,
                roughness: 0.45,
                metalness: 0.1
            });

        for (let i = 0; i < 33; i++) {
            const joint = new THREE.Mesh(
                sphereGeometry,
                sphereMaterial
            );

            if (i < 11) {
                joint.scale.setScalar(0.55);
            }

            joint.visible = false;

            group.add(joint);
            joints.push(joint);
        }

        for (const connection of CONNECTIONS) {
            const bone = new THREE.Mesh(
                boneGeometry,
                boneMaterial
            );

            bone.visible = false;

            group.add(bone);

            bones.push({
                mesh: bone,
                connection
            });
        }

        return {
            group,
            joints,
            bones
        };
    }

    function positionThreePerson(person, frame, offsetX = 0) {
        if (!person) return;

        if (!frame?.world?.length) {
            person.group.visible = false;
            return;
        }

        person.group.visible = true;

        const points = frame.world.map(point =>
            new THREE.Vector3(
                point.x,
                -point.y,
                -point.z
            )
        );

        const hips = points[23]
            .clone()
            .add(points[24])
            .multiplyScalar(0.5);

        for (const point of points) {
            point.sub(hips);
        }

        const feet = [27, 28, 29, 30, 31, 32]
            .filter(index =>
                visible(frame.landmarks?.[index], 0.4)
            )
            .map(index => points[index].y);

        const floor = feet.length
            ? Math.min(...feet)
            : -0.9;

        person.group.position.set(
            offsetX,
            -floor,
            0
        );

        person.joints.forEach((joint, index) => {
            const point = points[index];

            const valid = visible(
                frame.landmarks?.[index],
                0.4
            );

            joint.visible =
                valid && $("threeJoints").checked;

            if (valid) {
                joint.position.copy(point);
            }
        });

        const up = new THREE.Vector3(0, 1, 0);

        for (const bone of person.bones) {
            const [a, b] = bone.connection;

            const start = points[a];
            const end = points[b];

            const valid =
                visible(frame.landmarks?.[a], 0.4) &&
                visible(frame.landmarks?.[b], 0.4);

            bone.mesh.visible =
                valid && $("threeBones").checked;

            if (!valid) continue;

            const direction = new THREE.Vector3()
                .subVectors(end, start);

            const length = direction.length();

            if (length < 0.0001) {
                bone.mesh.visible = false;
                continue;
            }

            bone.mesh.position
                .copy(start)
                .add(end)
                .multiplyScalar(0.5);

            bone.mesh.scale.set(1, length, 1);

            bone.mesh.quaternion.setFromUnitVectors(
                up,
                direction.normalize()
            );
        }
    }

    /* =====================================================
       55. 3D 장면 생성
    ===================================================== */

    async function initializeThree(comparison = false) {
        const property = comparison
            ? "comparisonThree"
            : "three";

        if (engine[property]) {
            return engine[property];
        }

        await loadThreeLibrary();

        if (engine[property]) {
            return engine[property];
        }

        const container = $(
            comparison
                ? "comparisonThreeViewport"
                : "threeViewport"
        );

        const width = Math.max(
            container.clientWidth,
            320
        );

        const height = Math.max(
            container.clientHeight,
            320
        );

        const scene = new THREE.Scene();

        scene.background =
            new THREE.Color(0x071329);

        const camera =
            new THREE.PerspectiveCamera(
                40,
                width / height,
                0.01,
                100
            );

        camera.position.set(
            0,
            1.15,
            comparison ? 4.5 : 3.6
        );

        const renderer = new THREE.WebGLRenderer({
            antialias: !$("lowPowerMode").checked,
            alpha: false
        });

        renderer.setPixelRatio(
            Math.min(
                window.devicePixelRatio || 1,
                2
            )
        );

        renderer.setSize(width, height);

        renderer.outputColorSpace =
            THREE.SRGBColorSpace;

        container.replaceChildren(
            renderer.domElement
        );

        const controls = new OrbitControls(
            camera,
            renderer.domElement
        );

        controls.target.set(0, 0.95, 0);

        controls.enableDamping = true;
        controls.dampingFactor = 0.08;

        controls.minDistance = 0.6;
        controls.maxDistance = 15;

        controls.update();

        const ambient = new THREE.HemisphereLight(
            0xffffff,
            0x183d6b,
            2
        );

        scene.add(ambient);

        const light = new THREE.DirectionalLight(
            0xffffff,
            2.5
        );

        light.position.set(3, 5, 4);

        scene.add(light);

        const backLight = new THREE.DirectionalLight(
            0x3388ff,
            1.8
        );

        backLight.position.set(-3, 2, -3);

        scene.add(backLight);

        const grid = new THREE.GridHelper(
            6,
            30,
            0x3073bb,
            0x183557
        );

        scene.add(grid);

        const axes = new THREE.AxesHelper(0.6);

        scene.add(axes);

        const personA = createThreePerson(
            comparison
                ? 0x32b6ff
                : 0x24d9ff
        );

        scene.add(personA.group);

        let personB = null;

        if (comparison) {
            personB = createThreePerson(
                0xff833f
            );

            scene.add(personB.group);
        }

        const centerMarker = new THREE.Mesh(
            new THREE.SphereGeometry(0.042, 18, 14),

            new THREE.MeshBasicMaterial({
                color: 0xffda54
            })
        );

        centerMarker.visible = false;

        scene.add(centerMarker);

        const instance = {
            scene,
            renderer,
            camera,
            controls,
            container,
            grid,
            axes,

            personA,
            personB,
            centerMarker,

            comparison,
            raf: null
        };

        engine[property] = instance;

        function animate() {
            instance.raf = requestAnimationFrame(animate);

            if (
                !container.isConnected ||
                container.clientWidth === 0 ||
                container.clientHeight === 0 ||
                document.hidden
            ) return;

            controls.autoRotate =
                $("threeRotate").checked;

            controls.autoRotateSpeed = 1.6;

            controls.update();

            grid.visible = $("threeGrid").checked;
            axes.visible = $("threeAxes").checked;

            renderer.render(scene, camera);
        }

        animate();

        return instance;
    }

    /* =====================================================
       56. 3D 자세 업데이트
    ===================================================== */

    function updateThreeSkeleton(
        instance,
        frameA,
        frameB = null
    ) {
        if (!instance) return;

        positionThreePerson(
            instance.personA,
            frameA,
            instance.comparison ? -0.55 : 0
        );

        if (instance.personB) {
            positionThreePerson(
                instance.personB,
                frameB,
                0.55
            );
        }

        const marker = instance.centerMarker;

        marker.visible = false;

        if (
            !instance.comparison &&
            $("threeCenter").checked &&
            frameA?.world?.length &&
            instance.personA.group.visible
        ) {
            const w = frameA.world;

            const shoulder = midpoint(w[11], w[12]);
            const hip = midpoint(w[23], w[24]);

            if (shoulder && hip) {
                marker.position.set(
                    (shoulder.x - hip.x) * 0.3,

                    instance.personA.group.position.y -
                    (shoulder.y - hip.y) * 0.3,

                    -(shoulder.z - hip.z) * 0.3
                );

                marker.visible = true;
            }
        }
    }

    function getThreeResult() {
        switch ($("threeSource").value) {
            case "A":
                return engine.comparisonA;

            case "B":
                return engine.comparisonB;

            default:
                return engine.lastResult ??
                    state.analysisResult;
        }
    }

    async function renderThree() {
        const result = getThreeResult();

        if (!result?.frames?.length) {
            $("threeMetrics").innerHTML = `
                <p class="empty-message">
                    먼저 AI 자세분석을 실행해주세요.
                </p>
            `;

            return;
        }

        const instance = await initializeThree(false);

        engine.threeFrame = clamp(
            engine.threeFrame,
            0,
            result.frames.length - 1
        );

        const frame = result.frames[engine.threeFrame];

        $("threeTimeline").max =
            result.frames.length - 1;

        $("threeTimeline").value =
            engine.threeFrame;

        updateThreeSkeleton(
            instance,
            frame
        );

        const cards = [];

        if (!frame.world) {
            cards.push(`
                <p class="empty-message">
                    현재 프레임의 3D 좌표가 없습니다.
                </p>
            `);
        }

        if ($("threeAngles").checked) {
            for (const [key, definition] of Object.entries(
                JOINTS
            )) {
                if (
                    result.metrics &&
                    !result.metrics.includes(key)
                ) continue;

                cards.push(
                    metricCard(
                        `왼쪽 ${definition.label}`,
                        frame.angles?.[key]?.left3D,
                        "°",
                        "3D 추정"
                    ),

                    metricCard(
                        `오른쪽 ${definition.label}`,
                        frame.angles?.[key]?.right3D,
                        "°",
                        "3D 추정"
                    )
                );
            }
        }

        $("threeMetrics").innerHTML =
            cards.join("");

        renderThreePaths(instance, result);
    }

    function renderThreePaths(instance, result) {
        if (!instance || !THREE) return;

        if (instance.pathGroup) {
            instance.scene.remove(instance.pathGroup);

            instance.pathGroup.traverse(object => {
                object.geometry?.dispose();
                object.material?.dispose();
            });

            instance.pathGroup = null;
        }

        if (!$("threePaths").checked) return;

        const group = new THREE.Group();

        const start = Math.max(
            0,
            engine.threeFrame - 70
        );

        const end = engine.threeFrame;

        for (const index of [15, 16]) {
            const points = [];

            for (let i = start; i <= end; i++) {
                const frame = result.frames[i];

                if (!frame?.world?.[index]) continue;

                const hip = midpoint(
                    frame.world[23],
                    frame.world[24]
                );

                const point = frame.world[index];

                points.push(
                    new THREE.Vector3(
                        point.x - hip.x,

                        -(point.y - hip.y) +
                        instance.personA.group.position.y,

                        -(point.z - hip.z)
                    )
                );
            }

            if (points.length < 2) continue;

            const geometry =
                new THREE.BufferGeometry()
                    .setFromPoints(points);

            const material =
                new THREE.LineBasicMaterial({
                    color:
                        index === 15
                            ? 0x32b6ff
                            : 0xff833f
                });

            group.add(
                new THREE.Line(
                    geometry,
                    material
                )
            );
        }

        instance.scene.add(group);
        instance.pathGroup = group;
    }

    /* =====================================================
       57. 3D 시점 변경
    ===================================================== */

    function setThreeView(
        view,
        comparison = false
    ) {
        const instance = comparison
            ? engine.comparisonThree
            : engine.three;

        if (!instance) return;

        const distance = comparison ? 4.5 : 3.5;

        const positions = {
            front: [0, 1, distance],

            back: [0, 1, -distance],

            left: [-distance, 1, 0],

            right: [distance, 1, 0],

            side: [distance, 1, 0],

            top: [0, distance + 1, 0.01],

            diagonal: [
                distance * 0.7,
                1.7,
                distance * 0.7
            ],

            reset: [0, 1.15, distance]
        };

        const position =
            positions[view] ?? positions.front;

        instance.camera.position.set(...position);

        instance.controls.target.set(
            0,
            0.95,
            0
        );

        instance.controls.update();

        $$("[data-three-view]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.threeView === view
            );
        });
    }

    function stepThree(direction) {
        const result = getThreeResult();

        if (!result?.frames?.length) return;

        engine.threePlaying = false;

        engine.threeFrame = clamp(
            engine.threeFrame + direction,
            0,
            result.frames.length - 1
        );

        renderThree().catch(console.error);
    }

    function toggleThreePlayback() {
        const result = getThreeResult();

        if (!result?.frames?.length) {
            toast("3D 분석 기록을 선택해주세요.", "warning");
            return;
        }

        engine.threePlaying = !engine.threePlaying;

        if (!engine.threePlaying) return;

        if (
            engine.threeFrame >=
            result.frames.length - 1
        ) {
            engine.threeFrame = 0;
        }

        let last = performance.now();

        function loop(time) {
            if (
                !engine.threePlaying ||
                state.page !== "three"
            ) return;

            const speed = Number(
                $("threeSpeed").value
            );

            const current = result.frames[
                engine.threeFrame
            ];

            const next = result.frames[
                engine.threeFrame + 1
            ];

            if (!next) {
                engine.threePlaying = false;
                return;
            }

            const interval = Math.max(
                8,
                (next.t - current.t) * 1000 / speed
            );

            if (time - last >= interval) {
                engine.threeFrame++;

                renderThree().catch(console.error);

                last = time;
            }

            requestAnimationFrame(loop);
        }

        requestAnimationFrame(loop);
    }

    /* =====================================================
       58. 수동 위치 보정
    ===================================================== */

    function setEditMode(mode) {
        mainVideo.pause();

        engine.editMode =
            engine.editMode === mode
                ? null
                : mode;

        engine.selectedJoint = null;

        layers.edit.classList.toggle(
            "active",
            Boolean(engine.editMode)
        );

        prepareLayer(layers.edit);

        const messages = {
            joints:
                "수정할 관절점을 누른 뒤 새로운 위치를 눌러주세요.",

            ball:
                "농구공의 중심을 눌러주세요.",

            hoop:
                "림의 중심을 눌러주세요.",

            person:
                "추적할 선수를 눌러주세요."
        };

        if (engine.editMode) {
            toast(
                messages[engine.editMode],
                "info",
                4500
            );
        } else {
            toast("수동 보정을 종료했습니다.");
        }
    }

    function nearestJoint(landmarks, point) {
        let best = null;
        let bestDistance = Infinity;

        landmarks.forEach((landmark, index) => {
            if (!visible(landmark, 0.15)) return;

            const d = distance(
                landmark,
                point
            );

            if (d < bestDistance) {
                bestDistance = d;
                best = index;
            }
        });

        return bestDistance < 0.1
            ? best
            : null;
    }

    function recalculateFrame(frame) {
        if (!frame.landmarks) return;

        frame.angles = calculateAngles(
            frame.landmarks,
            frame.world,
            frame.width,
            frame.height
        );

        frame.body = calculateBodyMetrics(
            frame.landmarks,
            frame.width,
            frame.height
        );

        frame.corrected = true;

        rebuildPaths(
            engine.frames,
            frame.t
        );

        renderFrame(frame);

        recalculateResult();
    }

    function recalculateResult() {
        if (
            engine.frames.length < 2 ||
            !engine.lastResult
        ) return;

        const motion =
            engine.motion ?? selectedMotion();

        if (!motion) return;

        const result = buildResult(
            engine.frames,
            motion,
            engine.lastResult.hand ?? "right",
            {
                sampleRate:
                    engine.lastResult.sampleRate
            }
        );

        result.snapshots = engine.snapshots;

        engine.lastResult = result;
        state.analysisResult = result;

        renderBiomechanics(result);
        renderTrajectoryResult(result);
        renderObservations(result);

        state.report?.renderAnalysis?.(result);
    }

    function handleEditPointer(event) {
        if (!engine.editMode) return;

        const point = normalizedPointer(
            event,
            mainVideo,
            layers.edit
        );

        if (!point) return;

        if (engine.editMode === "person") {
            engine.manualTarget.main = point;

            engine.tracking.main = null;
            engine.smoothed.main = null;

            engine.editMode = null;

            layers.edit.classList.remove("active");

            toast(
                "추적 대상 위치를 지정했습니다.",
                "success"
            );

            return;
        }

        if (engine.editMode === "hoop") {
            engine.hoop = {
                ...point,
                radius: 0.045
            };

            engine.editMode = null;

            layers.edit.classList.remove("active");

            renderCurrentFrame();

            toast("골대 중심을 지정했습니다.", "success");

            return;
        }

        const frame = currentAnalysisFrame();

        if (!frame) {
            toast("먼저 영상 분석을 실행해주세요.", "warning");
            return;
        }

        const key = correctionKey(
            "main",
            frame.t
        );

        const correction =
            engine.corrections.get(key) ?? {
                joints: {}
            };

        if (engine.editMode === "ball") {
            if (!correction.originalBallSaved) {
                correction.originalBall =
                    frame.ball
                        ? structuredClone(frame.ball)
                        : null;

                correction.originalBallSaved = true;
            }

            correction.ball = {
                ...point,

                t: frame.t,

                radius:
                    frame.ball?.radius ?? 0.018,

                confidence: 1,
                manual: true
            };

            frame.ball = correction.ball;

            engine.corrections.set(
                key,
                correction
            );

            frame.corrected = true;

            rebuildPaths(
                engine.frames,
                frame.t
            );

            renderFrame(frame);
            recalculateResult();

            toast("농구공 위치를 수정했습니다.", "success");

            return;
        }

        if (engine.editMode === "joints") {
            if (!frame.landmarks) {
                toast(
                    "관절이 인식된 프레임을 선택해주세요.",
                    "warning"
                );

                return;
            }

            if (engine.selectedJoint === null) {
                const joint = nearestJoint(
                    frame.landmarks,
                    point
                );

                if (joint === null) {
                    toast(
                        "수정할 관절점 가까이를 눌러주세요.",
                        "warning"
                    );

                    return;
                }

                engine.selectedJoint = joint;

                const surface = prepareLayer(layers.edit);

                const rect = videoRect(
                    mainVideo,
                    layers.edit
                );

                if (surface) {
                    drawCircle(
                        surface.ctx,

                        screenPoint(
                            frame.landmarks[joint],
                            rect
                        ),

                        12,
                        "rgba(255,218,84,0.2)",
                        "#ffda54"
                    );
                }

                toast("새로운 관절 위치를 눌러주세요.");

                return;
            }

            const index = engine.selectedJoint;

            correction.originalJoints ??= {};

            if (!correction.originalJoints[index]) {
                correction.originalJoints[index] =
                    structuredClone(
                        frame.landmarks[index]
                    );
            }

            if (!("originalWorld" in correction)) {
                correction.originalWorld =
                    frame.world
                        ? structuredClone(frame.world)
                        : null;
            }

            correction.joints[index] = {
                ...point,
                manual: true
            };

            frame.landmarks[index] = {
                ...frame.landmarks[index],
                ...point,
                manual: true
            };

            // 2D 수정 이후 기존 3D 좌표의 정확성을
            // 보장할 수 없으므로 해당 프레임은 제외한다.

            frame.world = null;

            engine.corrections.set(
                key,
                correction
            );

            engine.selectedJoint = null;

            prepareLayer(layers.edit);

            recalculateFrame(frame);

            toast("관절 위치를 수정했습니다.", "success");
        }
    }

    function clearCorrections() {
        for (const frame of engine.frames) {
            const correction = engine.corrections.get(
                correctionKey("main", frame.t)
            );

            if (!correction) continue;

            if (correction.originalBallSaved) {
                frame.ball = correction.originalBall;
            }

            if (
                frame.landmarks &&
                correction.originalJoints
            ) {
                for (const [index, original] of Object.entries(
                    correction.originalJoints
                )) {
                    frame.landmarks[Number(index)] =
                        original;
                }
            }

            if ("originalWorld" in correction) {
                frame.world = correction.originalWorld;
            }

            if (frame.landmarks) {
                frame.angles = calculateAngles(
                    frame.landmarks,
                    frame.world,
                    frame.width,
                    frame.height
                );

                frame.body = calculateBodyMetrics(
                    frame.landmarks,
                    frame.width,
                    frame.height
                );
            }

            frame.corrected = false;
        }

        engine.corrections.clear();

        engine.editMode = null;
        engine.selectedJoint = null;
        engine.hoop = null;

        layers.edit.classList.remove("active");

        prepareLayer(layers.edit);

        recalculateResult();
        renderCurrentFrame();

        toast("수동 위치 보정을 초기화했습니다.");
    }

    /* =====================================================
       59. 실제 거리 보정
    ===================================================== */

    function openCalibration() {
        if (
            !mainVideo.videoWidth ||
            mainVideo.readyState < 2
        ) {
            toast("영상을 먼저 불러와주세요.", "warning");
            return;
        }

        mainVideo.pause();

        engine.calibration.points = [];

        $("calibrationLength").value = "";

        $("calibrationDialog").showModal();

        redrawCalibration();
    }

    function redrawCalibration() {
        const canvas = $("calibrationCanvas");

        if (!mainVideo.videoWidth) return;

        canvas.width = mainVideo.videoWidth;
        canvas.height = mainVideo.videoHeight;

        const ctx = canvas.getContext("2d");

        ctx.drawImage(
            mainVideo,
            0,
            0,
            canvas.width,
            canvas.height
        );

        const points = engine.calibration.points;

        const radius = Math.max(
            5,
            canvas.width / 160
        );

        for (const point of points) {
            drawCircle(
                ctx,
                point,
                radius,
                "#ffda54",
                "#ffffff"
            );
        }

        if (points.length === 2) {
            drawLine(
                ctx,
                points[0],
                points[1],
                "#ffda54",
                Math.max(3, canvas.width / 350)
            );

            const pixels = distance(
                points[0],
                points[1]
            );

            setText(
                "calibrationStatus",
                `기준 거리 ${round(pixels)}px · 실제 거리를 입력하세요.`
            );
        } else {
            setText(
                "calibrationStatus",
                `기준점 ${points.length}/2 선택`
            );
        }
    }

    function calibrationPointer(event) {
        const canvas = $("calibrationCanvas");

        const bounds = canvas.getBoundingClientRect();

        const point = {
            x:
                (event.clientX - bounds.left) *
                canvas.width /
                bounds.width,

            y:
                (event.clientY - bounds.top) *
                canvas.height /
                bounds.height
        };

        if (engine.calibration.points.length >= 2) {
            engine.calibration.points = [];
        }

        engine.calibration.points.push(point);

        redrawCalibration();
    }

    function applyCalibration(event) {
        event.preventDefault();

        const points = engine.calibration.points;

        if (points.length !== 2) {
            toast("두 기준점을 선택해주세요.", "warning");
            return;
        }

        const centimeters = Number(
            $("calibrationLength").value
        );

        const pixels = distance(
            points[0],
            points[1]
        );

        if (
            !validNumber(centimeters) ||
            centimeters <= 0 ||
            pixels < 10
        ) {
            toast("기준 거리와 입력값을 확인해주세요.", "warning");
            return;
        }

        engine.calibration.metersPerPixel =
            centimeters / 100 / pixels;

        $("calibrationDialog").close();

        recalculateResult();

        toast("거리 보정을 적용했습니다.", "success");
    }

    /* =====================================================
       60. 기존 분석 기록 불러오기
    ===================================================== */

    function openRecordPicker(key) {
        engine.recordPickerTarget = key;

        $("recordPickerSearch").value = "";

        renderRecordPicker();

        $("recordPickerDialog").showModal();
    }

    function renderRecordPicker() {
        const search = $("recordPickerSearch").value
            .trim()
            .toLowerCase();

        const records = state.records.filter(record => {
            return (
                record.type === "single" &&
                record.result?.frames?.length &&
                `${record.playerName} ${record.motionName}`
                    .toLowerCase()
                    .includes(search)
            );
        });

        const container = $("recordPickerList");

        container.replaceChildren();

        if (!records.length) {
            container.innerHTML = `
                <p class="empty-message">
                    불러올 개인 분석 기록이 없습니다.
                </p>
            `;

            return;
        }

        for (const record of records) {
            const button = document.createElement("button");

            button.className = "record-item";

            button.textContent =
                `${record.playerName} · ${record.motionName} · ` +
                APP.formatDate(record.date);

            button.addEventListener("click", () => {
                loadSavedComparison(
                    engine.recordPickerTarget,
                    record
                );
            });

            container.appendChild(button);
        }
    }

    function loadSavedComparison(key, record) {
        const property =
            key === "A"
                ? "comparisonA"
                : "comparisonB";

        const other =
            key === "A"
                ? engine.comparisonB
                : engine.comparisonA;

        if (
            other &&
            other.motionId !== record.motionId
        ) {
            toast(
                "동일한 농구 동작의 기록을 선택해주세요.",
                "warning"
            );

            return;
        }

        engine[property] =
            structuredClone(record.result);

        $(`comparePlayer${key}`).value =
            record.playerId;

        $("comparisonMotion").value =
            record.motionId;

        $("recordPickerDialog").close();

        toast(
            "분석 좌표를 불러왔습니다. 원본 영상은 별도로 선택해야 합니다.",
            "success",
            4500
        );

        if (
            engine.comparisonA &&
            engine.comparisonB
        ) {
            const A = engine.comparisonA;
            const B = engine.comparisonB;

            const result = {
                type: "comparison",

                motionId: A.motionId,
                motionName: A.motionName,

                A,
                B,

                differences: compareStatistics(A, B),

                confidence: mean([
                    A.confidence,
                    B.confidence
                ]),

                duration: Math.min(
                    A.duration,
                    B.duration
                )
            };

            state.comparisonResult = result;

            renderComparisonSummary(result);

            renderComparisonTable(
                A.frames[0],
                B.frames[0]
            );

            renderOverlay(
                A.frames[0],
                B.frames[0]
            );

            state.report?.renderComparison?.(result);
        }
    }

    /* =====================================================
       61. 분석 종료
    ===================================================== */

    function pause() {
        engine.running = false;

        cancelAnimationFrame(engine.liveRAF);

        engine.liveRAF = null;
    }

    async function stop() {
        pause();

        if (engine.processing) {
            engine.cancelled = true;
            return null;
        }

        if (engine.frames.length < 2) {
            return engine.lastResult;
        }

        const motion =
            engine.motion ?? selectedMotion();

        if (!motion) return null;

        const result = buildResult(
            engine.frames,
            motion,
            $("motionHand").value,
            {
                sampleRate:
                    engine.fps || null
            }
        );

        result.snapshots = engine.snapshots;

        engine.lastResult = result;
        state.analysisResult = result;

        renderResult(result);

        setText("analysisLiveStatus", "COMPLETE");

        toast(
            "자