/**
 * Custom Pose Detection (7 / 8 Keypoints Version)
 * รองรับ:
 *  - Side view  : 7 keypoints
 *  - Back view  : 8 keypoints
 */

// ===============================
// KEYPOINT DEFINITIONS
// ===============================

// ---- SIDE (7 keypoints)
const KEYPOINT_SIDE = {
    HEAD: 0,
    SHOULDER: 1,
    ELBOW: 2,
    WRIST: 3,
    HIP: 4,
    KNEE: 5,
    ANKLE: 6
};

const SKELETON_SIDE = [
    [0, 1],
    [1, 2],
    [2, 3],
    [1, 4],
    [4, 5],
    [5, 6]
];

// ---- BACK (8 keypoints)
const KEYPOINT_BACK = {
    LEFT_EAR: 0,
    HEAD: 1,
    RIGHT_EAR: 2,
    NECK: 3,
    LEFT_SHOULDER: 4,
    RIGHT_SHOULDER: 5,
    LEFT_ELBOW: 6,
    RIGHT_ELBOW: 7
};

const SKELETON_BACK = [
    [0, 1],
    [1, 2],
    [1, 3],
    [3, 4],
    [3, 5],
    [4, 6],
    [5, 7]
];

// ===============================
// Backend Pose Detector
// ===============================

class BackendPoseDetector {
    constructor(apiUrl = (window.BACKEND_API_URL || 'https://YOUR_BACKEND_URL.onrender.com')) {
        this.apiUrl = apiUrl;
        this.viewMode = 'side';
        this.isReady = false;
    }

    setViewMode(mode) {
        this.viewMode = mode;
    }

    async load() {
        const res = await fetch(`${this.apiUrl}/api/health`);
        const data = await res.json();
        this.isReady = data.models[this.viewMode];
    }

    async detect(source) {
        const base64 = await this.sourceToBase64(source);

        const response = await fetch(`${this.apiUrl}/api/detect/${this.viewMode}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                image: base64,
                apply_smoothing: true
            })
        });

        const data = await response.json();
        if (!data.success) return null;

        return {
            keypoints: data.keypoints.map(k => ({
                x: k.x,
                y: k.y,
                score: k.confidence
            }))
        };
    }

    async sourceToBase64(source) {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        canvas.width = source.videoWidth || source.width;
        canvas.height = source.videoHeight || source.height;

        ctx.drawImage(source, 0, 0);
        return canvas.toDataURL('image/jpeg', 0.8);
    }

    drawSkeleton(canvas, pose) {
        if (!pose) return;

        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const keypoints = pose.keypoints;
        const connections = this.viewMode === 'back'
            ? SKELETON_BACK
            : SKELETON_SIDE;

        ctx.lineWidth = 3;
        ctx.strokeStyle = '#10b981';

        for (const [i, j] of connections) {
            if (!keypoints[i] || !keypoints[j]) continue;

            ctx.beginPath();
            ctx.moveTo(keypoints[i].x, keypoints[i].y);
            ctx.lineTo(keypoints[j].x, keypoints[j].y);
            ctx.stroke();
        }

        for (const kp of keypoints) {
            ctx.beginPath();
            ctx.arc(kp.x, kp.y, 6, 0, 2 * Math.PI);
            ctx.fillStyle = '#34d399';
            ctx.fill();
        }
    }
}

// ===============================
// Posture Analyzer
// ===============================

class PostureAnalyzer {

    constructor() {
        this.viewMode = 'side';
    }

    setViewMode(mode) {
        this.viewMode = mode;
    }

    analyze(pose) {
        if (!pose) {
            return { status: 'idle', message: 'ไม่พบท่าทาง' };
        }

        if (this.viewMode === 'side') {
            return this.analyzeSide(pose.keypoints);
        }

        return this.analyzeBack(pose.keypoints);
    }

    analyzeSide(kp) {

        const shoulder = kp[KEYPOINT_SIDE.SHOULDER];
        const hip = kp[KEYPOINT_SIDE.HIP];
        const head = kp[KEYPOINT_SIDE.HEAD];

        if (!shoulder || !hip) {
            return { status: 'idle', message: 'มองไม่เห็นลำตัวชัดเจน' };
        }

        const torsoAngle =
            Math.abs(Math.atan2(shoulder.x - hip.x,
                shoulder.y - hip.y) * 180 / Math.PI);

        if (torsoAngle > 20) {
            return { status: 'bad', message: 'หลังเอนมากเกินไป' };
        }

        return { status: 'good', message: 'ท่านั่งดี' };
    }

    analyzeBack(kp) {

        const leftShoulder = kp[KEYPOINT_BACK.LEFT_SHOULDER];
        const rightShoulder = kp[KEYPOINT_BACK.RIGHT_SHOULDER];

        if (!leftShoulder || !rightShoulder) {
            return { status: 'idle', message: 'มองไม่เห็นไหล่ชัดเจน' };
        }

        const diff = Math.abs(leftShoulder.y - rightShoulder.y);

        if (diff > 20) {
            return { status: 'bad', message: 'ไหล่เอียง' };
        }

        return { status: 'good', message: 'ไหล่สมดุลดี' };
    }
}

window.BackendPoseDetector = BackendPoseDetector;
window.PostureAnalyzer = PostureAnalyzer;
