"""Local & Cloud Edge Computer Vision Segmentation Service.

Executes real instance segmentation inference using the project-owned trained
YOLO26n-seg model weights (`waterlogging_yolo26n_seg/best.onnx` via lightweight
ONNX Runtime + Pillow/NumPy for zero-PyTorch cloud deployment, with automatic
PyTorch `best.pt` Ultralytics support if ONNX is unavailable).

Outputs structured CV inference metadata:
- estimated_depth_band: "normal" | "shallow" | "knee" | "severe"
- water_surface_coverage_ratio: float (0.0 to 1.0)
- confidence: float (0.0 to 1.0)
- debris_detected: bool
- drain_inlet_blockage_detected: bool
- road_obstruction_detected: bool
- detected_masks: list of polygon coordinates for UI overlay
- inference_latency_ms: float
- runtime_engine: "onnxruntime-cpu" | "ultralytics-pytorch" | "fallback"
- simulation_disclaimer: "Synthetic-trained simulation model — not field validated."
"""

from __future__ import annotations

import logging
import time
from pathlib import Path
from typing import Any, Literal

import numpy as np

from backend.app.config import settings

logger = logging.getLogger(__name__)

DepthBand = Literal["normal", "shallow", "knee", "severe"]

CLASS_NAMES = [
    "water_shallow",
    "water_knee",
    "water_severe",
    "debris",
    "drain_inlet_blockage",
    "road_obstruction",
]


def _nms_boxes(boxes: np.ndarray, scores: np.ndarray, iou_threshold: float = 0.45) -> list[int]:
    """Pure-NumPy axis-aligned Non-Maximum Suppression."""
    if len(boxes) == 0:
        return []
    x1 = boxes[:, 0]
    y1 = boxes[:, 1]
    x2 = boxes[:, 2]
    y2 = boxes[:, 3]
    areas = np.maximum(0.0, x2 - x1) * np.maximum(0.0, y2 - y1)
    order = scores.argsort()[::-1]
    keep: list[int] = []
    while order.size > 0:
        i = int(order[0])
        keep.append(i)
        if order.size == 1:
            break
        xx1 = np.maximum(x1[i], x1[order[1:]])
        yy1 = np.maximum(y1[i], y1[order[1:]])
        xx2 = np.minimum(x2[i], x2[order[1:]])
        yy2 = np.minimum(y2[i], y2[order[1:]])
        w = np.maximum(0.0, xx2 - xx1)
        h = np.maximum(0.0, yy2 - yy1)
        inter = w * h
        union = areas[i] + areas[order[1:]] - inter + 1e-6
        iou = inter / union
        inds = np.where(iou <= iou_threshold)[0]
        order = order[inds + 1]
    return keep


def _mask_to_polygon(
    mask_160: np.ndarray,
    box_orig: tuple[float, float, float, float],
    scale: float,
    pad_w: int,
    pad_h: int,
    orig_w: int,
    orig_h: int,
) -> list[list[float]]:
    """Convert a 160x160 prototype crop mask into clean polygon vertices in original image coords."""
    x1, y1, x2, y2 = box_orig
    # Map original box to 160x160 proto coordinates (stride = 4 from 640)
    px1 = max(0, int(np.floor((x1 * scale + pad_w) / 4.0)))
    py1 = max(0, int(np.floor((y1 * scale + pad_h) / 4.0)))
    px2 = min(160, int(np.ceil((x2 * scale + pad_w) / 4.0)))
    py2 = min(160, int(np.ceil((y2 * scale + pad_h) / 4.0)))

    if px2 <= px1 or py2 <= py1:
        return [
            [round(x1, 1), round(y1, 1)],
            [round(x2, 1), round(y1, 1)],
            [round(x2, 1), round(y2, 1)],
            [round(x1, 1), round(y2, 1)],
        ]

    crop = mask_160[py1:py2, px1:px2] > 0.5
    ys, xs = np.where(crop)
    if len(xs) < 4:
        return [
            [round(x1, 1), round(y1, 1)],
            [round(x2, 1), round(y1, 1)],
            [round(x2, 1), round(y2, 1)],
            [round(x1, 1), round(y2, 1)],
        ]

    # Sample clean perimeter scanline envelope (left edge down + right edge up)
    unique_rows = np.unique(ys)
    if len(unique_rows) > 10:
        row_indices = np.linspace(0, len(unique_rows) - 1, 10, dtype=int)
        sampled_rows = unique_rows[row_indices]
    else:
        sampled_rows = unique_rows

    left_pts: list[list[float]] = []
    right_pts: list[list[float]] = []
    for r in sampled_rows:
        row_xs = xs[ys == r]
        lx = ((float(px1 + row_xs.min()) * 4.0) - pad_w) / scale
        rx = ((float(px1 + row_xs.max()) * 4.0) - pad_w) / scale
        oy = ((float(py1 + r) * 4.0) - pad_h) / scale
        oy = float(np.clip(oy, 0.0, float(orig_h)))
        left_pts.append([round(float(np.clip(lx, 0.0, float(orig_w))), 1), round(oy, 1)])
        right_pts.append([round(float(np.clip(rx, 0.0, float(orig_w))), 1), round(oy, 1)])

    return left_pts + list(reversed(right_pts))


class VisionModelService:
    """Singleton service wrapping ONNX Runtime & local YOLO segmentation weights."""

    _instance: VisionModelService | None = None
    _ort_session: Any = None
    _model: Any = None
    _runtime_engine: str = "fallback"

    def __init__(self) -> None:
        self.model_dir = (
            Path(settings.BASE_DIR)
            / "backend"
            / "app"
            / "models"
            / "saved_models"
            / "waterlogging_yolo26n_seg"
        )
        self.weights_path = self.model_dir / "best.pt"
        self.onnx_path = self.model_dir / "best.onnx"
        self._load_model()

    def _load_model(self) -> None:
        """Load ONNX Runtime session first (lightweight/cloud-ready), else PyTorch Ultralytics."""
        if self.onnx_path.exists():
            try:
                import onnxruntime as ort

                self._ort_session = ort.InferenceSession(
                    str(self.onnx_path),
                    providers=["CPUExecutionProvider"],
                )
                self._runtime_engine = "onnxruntime-cpu"
                return
            except Exception as exc:
                logger.warning("Failed to load ONNX vision model: %s", exc)
                self._ort_session = None

        if self.weights_path.exists():
            try:
                from ultralytics import YOLO

                self._model = YOLO(str(self.weights_path))
                self._runtime_engine = "ultralytics-pytorch"
                return
            except Exception as exc:
                logger.warning("Failed to load PyTorch YOLO model: %s", exc)
                self._model = None

        self._runtime_engine = "fallback"

    @classmethod
    def get_instance(cls) -> VisionModelService:
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def is_model_loaded(self) -> bool:
        return self._ort_session is not None or self._model is not None

    def get_engine_info(self) -> dict[str, Any]:
        return {
            "model_loaded": self.is_model_loaded(),
            "runtime_engine": self._runtime_engine,
            "model_version": "waterlogging_yolo26n_seg-1.0",
            "onnx_available": self.onnx_path.exists(),
            "pt_available": self.weights_path.exists(),
            "classes": CLASS_NAMES,
        }

    def _predict_onnx(self, img_p: Path, conf_threshold: float) -> list[dict[str, Any]]:
        from PIL import Image

        with Image.open(img_p) as im:
            rgb = im.convert("RGB")
            orig_w, orig_h = rgb.size
            scale = min(640.0 / orig_w, 640.0 / orig_h)
            nw, nh = int(round(orig_w * scale)), int(round(orig_h * scale))
            pad_w, pad_h = (640 - nw) // 2, (640 - nh) // 2
            canvas = Image.new("RGB", (640, 640), (114, 114, 114))
            canvas.paste(rgb.resize((nw, nh), Image.BILINEAR), (pad_w, pad_h))
            arr = (np.asarray(canvas, dtype=np.float32) / 255.0).transpose(2, 0, 1)[None, ...]

        input_name = self._ort_session.get_inputs()[0].name
        output0, output1 = self._ort_session.run(None, {input_name: arr})

        preds = output0[0].T  # (8400, 42)
        num_cls = len(CLASS_NAMES)
        cls_scores = preds[:, 4 : 4 + num_cls]
        cls_ids = np.argmax(cls_scores, axis=1)
        confs = cls_scores[np.arange(len(preds)), cls_ids]

        valid = confs >= conf_threshold
        if not np.any(valid):
            return []

        v_preds = preds[valid]
        v_cls = cls_ids[valid]
        v_confs = confs[valid]

        # Convert cx, cy, w, h -> x1, y1, x2, y2 in 640 space
        cx, cy, bw, bh = v_preds[:, 0], v_preds[:, 1], v_preds[:, 2], v_preds[:, 3]
        boxes_640 = np.stack([cx - bw / 2.0, cy - bh / 2.0, cx + bw / 2.0, cy + bh / 2.0], axis=1)
        mask_coeffs = v_preds[:, 4 + num_cls :]  # (N, 32)
        protos = output1[0].reshape(32, -1)  # (32, 25600)

        keep_indices: list[int] = []
        for c in np.unique(v_cls):
            c_idx = np.where(v_cls == c)[0]
            kept = _nms_boxes(boxes_640[c_idx], v_confs[c_idx], iou_threshold=0.45)
            keep_indices.extend(c_idx[k] for k in kept)

        # Sort kept indices by highest confidence first
        keep_indices.sort(key=lambda idx: float(v_confs[idx]), reverse=True)
        detections: list[dict[str, Any]] = []

        for idx in keep_indices[:25]:
            cls_int = int(v_cls[idx])
            conf_val = float(v_confs[idx])
            b640 = boxes_640[idx]
            x1 = float(np.clip((b640[0] - pad_w) / scale, 0.0, float(orig_w)))
            y1 = float(np.clip((b640[1] - pad_h) / scale, 0.0, float(orig_h)))
            x2 = float(np.clip((b640[2] - pad_w) / scale, 0.0, float(orig_w)))
            y2 = float(np.clip((b640[3] - pad_h) / scale, 0.0, float(orig_h)))

            raw_logits = np.clip(mask_coeffs[idx] @ protos, -20.0, 20.0)
            mask_160 = (1.0 / (1.0 + np.exp(-raw_logits))).reshape(160, 160)
            poly_list = _mask_to_polygon(mask_160, (x1, y1, x2, y2), scale, pad_w, pad_h, orig_w, orig_h)
            cname = CLASS_NAMES[cls_int] if cls_int < len(CLASS_NAMES) else f"class_{cls_int}"
            detections.append(
                {
                    "class_id": cls_int,
                    "class_name": cname,
                    "confidence": round(conf_val, 3),
                    "points": poly_list,
                }
            )
        return detections

    def _predict_pytorch(self, img_p: Path, conf_threshold: float) -> list[dict[str, Any]]:
        results = self._model.predict(
            source=str(img_p),
            conf=conf_threshold,
            imgsz=640,
            device="cpu",
            verbose=False,
        )
        r = results[0]
        detected_masks: list[dict[str, Any]] = []
        if r.masks is not None and len(r.masks) > 0:
            classes = r.boxes.cls.cpu().numpy()
            confs = r.boxes.conf.cpu().numpy()
            polys = r.masks.xy
            for cls_id, conf, poly in zip(classes, confs, polys):
                cls_int = int(cls_id)
                cname = CLASS_NAMES[cls_int] if cls_int < len(CLASS_NAMES) else f"class_{cls_int}"
                poly_list = [[round(float(pt[0]), 1), round(float(pt[1]), 1)] for pt in poly]
                detected_masks.append(
                    {
                        "class_id": cls_int,
                        "class_name": cname,
                        "confidence": round(float(conf), 3),
                        "points": poly_list,
                    }
                )
        return detected_masks

    def predict_frame(self, image_path: Path | str, conf_threshold: float = 0.25) -> dict[str, Any]:
        """Run segmentation inference on an image and return structured prediction."""
        img_p = Path(image_path)
        if not img_p.exists():
            raise FileNotFoundError(f"Frame image not found: {img_p}")

        start_time = time.time()

        if not self.is_model_loaded():
            self._load_model()

        if not self.is_model_loaded():
            return {
                "model_loaded": False,
                "runtime_engine": "fallback",
                "estimated_depth_band": "normal",
                "water_surface_coverage_ratio": 0.0,
                "confidence": 0.50,
                "debris_detected": False,
                "drain_inlet_blockage_detected": False,
                "road_obstruction_detected": False,
                "detected_masks": [],
                "detections_count": 0,
                "inference_latency_ms": 0.0,
                "simulation_disclaimer": "Synthetic-trained simulation model — not field validated.",
            }

        if self._ort_session is not None:
            detected_masks = self._predict_onnx(img_p, conf_threshold)
        else:
            detected_masks = self._predict_pytorch(img_p, conf_threshold)

        latency_ms = round((time.time() - start_time) * 1000, 2)

        water_scores = {"shallow": 0.0, "knee": 0.0, "severe": 0.0}
        debris_conf = 0.0
        blockage_conf = 0.0
        obstruction_conf = 0.0
        total_water_area_ratio = 0.0

        for det in detected_masks:
            cls_int = det["class_id"]
            conf_val = float(det["confidence"])
            if cls_int == 0:
                water_scores["shallow"] = max(water_scores["shallow"], conf_val)
                total_water_area_ratio += 0.25
            elif cls_int == 1:
                water_scores["knee"] = max(water_scores["knee"], conf_val)
                total_water_area_ratio += 0.55
            elif cls_int == 2:
                water_scores["severe"] = max(water_scores["severe"], conf_val)
                total_water_area_ratio += 0.85
            elif cls_int == 3:
                debris_conf = max(debris_conf, conf_val)
            elif cls_int == 4:
                blockage_conf = max(blockage_conf, conf_val)
            elif cls_int == 5:
                obstruction_conf = max(obstruction_conf, conf_val)

        if water_scores["severe"] > 0.3:
            depth_band: DepthBand = "severe"
            overall_conf = water_scores["severe"]
        elif water_scores["knee"] > 0.3:
            depth_band = "knee"
            overall_conf = water_scores["knee"]
        elif water_scores["shallow"] > 0.3:
            depth_band = "shallow"
            overall_conf = water_scores["shallow"]
        else:
            depth_band = "normal"
            overall_conf = 0.92

        water_coverage = min(1.0, round(total_water_area_ratio, 2))

        return {
            "model_loaded": True,
            "runtime_engine": self._runtime_engine,
            "model_version": "waterlogging_yolo26n_seg-1.0",
            "frame_id": img_p.stem,
            "estimated_depth_band": depth_band,
            "water_surface_coverage_ratio": water_coverage,
            "confidence": round(overall_conf, 3),
            "debris_detected": (debris_conf > 0.25),
            "debris_confidence": round(debris_conf, 3),
            "drain_inlet_blockage_detected": (blockage_conf > 0.25),
            "drain_inlet_blockage_confidence": round(blockage_conf, 3),
            "road_obstruction_detected": (obstruction_conf > 0.25),
            "road_obstruction_confidence": round(obstruction_conf, 3),
            "detected_masks": detected_masks,
            "detections_count": len(detected_masks),
            "inference_latency_ms": latency_ms,
            "raw_media_offchain": True,
            "simulation_disclaimer": "Synthetic-trained simulation model — not field validated.",
        }
