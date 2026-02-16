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
from typing import Optional, Literal
from pymongo import MongoClient
from pymongo.errors import PyMongoError, DuplicateKeyError
import numpy as np
import cv2
import base64
import os
import time
import bcrypt


# ==============================
# CONFIG
# ==============================

BASE_DIR = os.path.dirname(__file__)
SIDE_MODEL_PATH = os.path.join(BASE_DIR, "side.pt")
BACK_MODEL_PATH = os.path.join(BASE_DIR, "back.pt")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "ergonomics_db")
ENABLE_POSE = os.getenv("ENABLE_POSE", "false").lower() == "true"
PRELOAD_POSE_MODELS = os.getenv("PRELOAD_POSE_MODELS", "false").lower() == "true"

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
mongo_client = None
db = None
users_collection = None
yolo_class = None
yolo_import_error = None


# ==============================
# FASTAPI INIT
# ==============================

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_mongo()
    if ENABLE_POSE and PRELOAD_POSE_MODELS:
        load_models()
    yield
    if mongo_client is not None:
        mongo_client.close()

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


class UserRegisterRequest(BaseModel):
    name: str
    email: str
    password: str


class UserLoginRequest(BaseModel):
    email: str
    password: str


class AuthResponse(BaseModel):
    success: bool
    message: str
    user: Optional[dict] = None


# ==============================
# UTIL FUNCTIONS
# ==============================

def load_models():
    if not ENABLE_POSE:
        print("ℹ️ Pose detection disabled (ENABLE_POSE=false)")
        return

    yolo_cls = get_yolo_class()
    if yolo_cls is None:
        print(f"❌ Ultralytics import failed: {yolo_import_error}")
        return

    if os.path.exists(SIDE_MODEL_PATH):
        models["side"] = yolo_cls(SIDE_MODEL_PATH)
        print("✅ side.pt loaded")

    if os.path.exists(BACK_MODEL_PATH):
        models["back"] = yolo_cls(BACK_MODEL_PATH)
        print("✅ back.pt loaded")


def get_yolo_class():
    global yolo_class, yolo_import_error

    if yolo_class is not None:
        return yolo_class

    try:
        from ultralytics import YOLO
        yolo_class = YOLO
        return yolo_class
    except Exception as exc:
        yolo_import_error = str(exc)
        return None


def init_mongo():
    global mongo_client, db, users_collection

    try:
        mongo_client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
        mongo_client.admin.command("ping")
        db = mongo_client[MONGO_DB_NAME]
        users_collection = db["users"]
        users_collection.create_index("email", unique=True)
        print(f"✅ MongoDB connected ({MONGO_DB_NAME})")
    except PyMongoError as exc:
        mongo_client = None
        db = None
        users_collection = None
        print(f"❌ MongoDB connection failed: {exc}")


def require_mongo():
    if users_collection is not None:
        return

    # Try reconnect once in case MongoDB started after API boot.
    init_mongo()
    if users_collection is None:
        raise HTTPException(status_code=503, detail="MongoDB is not connected")


def hash_password(plain_password: str) -> str:
    return bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))


def sanitize_user(user_doc: dict) -> dict:
    return {
        "id": str(user_doc["_id"]),
        "name": user_doc["name"],
        "email": user_doc["email"],
        "created_at": user_doc.get("created_at")
    }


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
        "mongo_connected": users_collection is not None,
        "pose_enabled": ENABLE_POSE,
        "pose_preload": PRELOAD_POSE_MODELS,
        "models": {
            "side": models["side"] is not None,
            "back": models["back"] is not None
        }
    }


@app.post("/api/auth/register", response_model=AuthResponse)
async def register_user(payload: UserRegisterRequest):
    require_mongo()

    name = payload.name.strip()
    email = payload.email.strip().lower()
    password = payload.password

    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Name must be at least 2 characters")
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Invalid email")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    existing_user = users_collection.find_one({"email": email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    user_doc = {
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "created_at": time.time()
    }

    try:
        result = users_collection.insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=400, detail="Email already registered")

    created_user = users_collection.find_one({"_id": result.inserted_id})

    return AuthResponse(
        success=True,
        message="Register successful",
        user=sanitize_user(created_user)
    )


@app.post("/api/auth/login", response_model=AuthResponse)
async def login_user(payload: UserLoginRequest):
    require_mongo()

    email = payload.email.strip().lower()
    password = payload.password

    user_doc = users_collection.find_one({"email": email})
    if not user_doc or not verify_password(password, user_doc["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    return AuthResponse(
        success=True,
        message="Login successful",
        user=sanitize_user(user_doc)
    )


@app.post("/api/detect/{view_mode}", response_model=PoseResponse)
async def detect_pose(
    request: ImageRequest,
    view_mode: Literal["side", "back"] = Path(...)
):
    if not ENABLE_POSE:
        raise HTTPException(
            status_code=503,
            detail="Pose detection disabled. Set ENABLE_POSE=true to enable this endpoint"
        )

    if models["side"] is None and models["back"] is None:
        load_models()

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
