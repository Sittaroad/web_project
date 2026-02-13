"""
Custom Ergonomic Pose API
รองรับ:
- side.pt  (7 keypoints)
- back.pt  (8 keypoints)
เพิ่ม tag + metadata
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Path
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from ultralytics import YOLO
from typing import Optional, Literal
import numpy as np
import cv2
import base64
import os
import time


# ==============================
# CONFIG
# ==============================

BASE_DIR = os.path.dirname(__file__)
SIDE_MODEL_PATH = os.path.join(BASE_DIR, "side.pt")
BACK_MODEL_PATH = os.path.join(BASE_DIR, "back.pt")

ALPHA = 0.5


# ==============================
# KEYPOINT DEFINITIONS
# ==============================

SIDE_KEYPOINT_NAMES = [
    "head",
    "shoulder",
    "elbow",
    "wrist",
    "hip",
    "knee",
    "ankle"
]

BACK_KEYPOINT_NAMES = [
    "left_ear",
    "head",
    "right_ear",
    "neck",
    "left_shoulder",
    "right_shoulder",
    "left_elbow",
    "right_elbow"
]


# ==============================
# GLOBAL STATE
# ==============================

models = {"side": None, "back": None}
previous_keypoints = {"side": None, "back": None}


# ==============================
# FASTAPI INIT
# ==============================

@asynccontextmanager
async def lifespan(app: FastAPI):
    load_models()
    yield

app = FastAPI(
    title="Custom Ergonomic Pose API",
    version="4.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==============================
# REQUEST / RESPONSE MODELS
# ==============================

class ImageRequest(BaseModel):
    image: str
    apply_smoothing: bool = True


class PoseResponse(BaseModel):
    success: bool
    view_mode: str
    total_keypoints: Optional[int] = None
    keypoints: Optional[list] = None
    model_info: Optional[dict] = None
    timestamp: float
    message: str = ""


# ==============================
# UTIL FUNCTIONS
# ==============================

def load_models():
    if os.path.exists(SIDE_MODEL_PATH):
        models["side"] = YOLO(SIDE_MODEL_PATH)
        print("✅ side.pt loaded")

    if os.path.exists(BACK_MODEL_PATH):
        models["back"] = YOLO(BACK_MODEL_PATH)
        print("✅ back.pt loaded")


def decode_base64_image(base64_string: str) -> np.ndarray:
    if "," in base64_string:
        base64_string = base64_string.split(",")[1]

    img_bytes = base64.b64decode(base64_string)
    img_array = np.frombuffer(img_bytes, dtype=np.uint8)
    img = cv2.imdecode(img_array, cv2.IMREAD_COLOR)

    if img is None:
        raise ValueError("Failed to decode image")

    return img


def apply_ema_smoothing(current: np.ndarray, view_mode: str):
    global previous_keypoints

    if previous_keypoints[view_mode] is None:
        previous_keypoints[view_mode] = current.copy()
        return current

    if len(previous_keypoints[view_mode]) != len(current):
        previous_keypoints[view_mode] = current.copy()
        return current

    smoothed = ALPHA * current + (1 - ALPHA) * previous_keypoints[view_mode]
    previous_keypoints[view_mode] = smoothed.copy()
    return smoothed


def get_keypoint_names(view_mode: str):
    return SIDE_KEYPOINT_NAMES if view_mode == "side" else BACK_KEYPOINT_NAMES


# ==============================
# API ENDPOINTS
# ==============================

@app.get("/api/health")
async def health():
    return {
        "status": "healthy",
        "models": {
            "side": models["side"] is not None,
            "back": models["back"] is not None
        }
    }


@app.post("/api/detect/{view_mode}", response_model=PoseResponse)
async def detect_pose(
    request: ImageRequest,
    view_mode: Literal["side", "back"] = Path(...)
):
    if models[view_mode] is None:
        raise HTTPException(
            status_code=500,
            detail=f"{view_mode} model not loaded"
        )

    img = decode_base64_image(request.image)
    results = models[view_mode](img, verbose=False)

    if not results or results[0].keypoints is None:
        return PoseResponse(
            success=False,
            view_mode=view_mode,
            timestamp=time.time(),
            message="No pose detected"
        )

    keypoints_data = results[0].keypoints

    if keypoints_data.xy is None or len(keypoints_data.xy) == 0:
        return PoseResponse(
            success=False,
            view_mode=view_mode,
            timestamp=time.time(),
            message="No keypoints detected"
        )

    raw_kpts = keypoints_data.xy[0].cpu().numpy()

    if request.apply_smoothing:
        raw_kpts = apply_ema_smoothing(raw_kpts, view_mode)
    else:
        previous_keypoints[view_mode] = None

    confidences = (
        keypoints_data.conf[0].cpu().numpy()
        if keypoints_data.conf is not None
        else np.ones(len(raw_kpts))
    )

    kp_names = get_keypoint_names(view_mode)

    keypoints = []

    for i in range(min(len(raw_kpts), len(kp_names))):
        keypoints.append({
            "index": i,
            "tag": kp_names[i],
            "x": float(raw_kpts[i][0]),
            "y": float(raw_kpts[i][1]),
            "confidence": float(confidences[i])
        })

    return PoseResponse(
        success=True,
        view_mode=view_mode,
        total_keypoints=len(keypoints),
        keypoints=keypoints,
        model_info={
            "model_type": view_mode,
            "expected_keypoints": len(kp_names),
            "smoothing": request.apply_smoothing
        },
        timestamp=time.time(),
        message="Pose detected successfully"
    )


@app.post("/api/reset-smoothing/{view_mode}")
async def reset_smoothing(view_mode: Literal["side", "back", "all"]):
    global previous_keypoints

    if view_mode == "all":
        previous_keypoints = {"side": None, "back": None}
    else:
        previous_keypoints[view_mode] = None

    return {"message": "Smoothing reset"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=True)
