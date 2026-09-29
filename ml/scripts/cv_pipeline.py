from __future__ import annotations
from dataclasses import asdict, dataclass
from pathlib import Path
import cv2, numpy as np
from PIL import Image, ImageOps

@dataclass
class QualityReport:
    acceptable: bool; blur_score: float; brightness: float; contrast: float; glare_ratio: float; note_coverage: float; rectangular_regions: int; multiple_notes_likely: bool; reason_codes: list[str]

def decode_oriented(path: str | Path) -> np.ndarray:
    with Image.open(path) as image: rgb = np.asarray(ImageOps.exif_transpose(image).convert("RGB"))
    return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)

def order_points(points: np.ndarray) -> np.ndarray:
    points = points.reshape(4, 2).astype("float32"); sums, diffs = points.sum(1), np.diff(points, axis=1).ravel()
    return np.array([points[np.argmin(sums)], points[np.argmin(diffs)], points[np.argmax(sums)], points[np.argmax(diffs)]], dtype="float32")

def perspective_crop(image: np.ndarray, contour: np.ndarray) -> np.ndarray:
    rect = order_points(contour); tl, tr, br, bl = rect; width = int(max(np.linalg.norm(br-bl), np.linalg.norm(tr-tl))); height = int(max(np.linalg.norm(tr-br), np.linalg.norm(tl-bl)))
    destination = np.array([[0,0],[width-1,0],[width-1,height-1],[0,height-1]], dtype="float32"); matrix = cv2.getPerspectiveTransform(rect, destination)
    return cv2.warpPerspective(image, matrix, (max(width,1), max(height,1)))

def analyze(image: np.ndarray) -> tuple[QualityReport, np.ndarray | None]:
    h, w = image.shape[:2]; scale = min(1.0, 1280 / max(h,w)); work = cv2.resize(image, None, fx=scale, fy=scale) if scale < 1 else image.copy()
    gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY); blur = float(cv2.Laplacian(gray, cv2.CV_64F).var()); brightness = float(gray.mean()); contrast = float(gray.std()); glare = float((gray > 245).mean())
    edges = cv2.Canny(cv2.GaussianBlur(gray, (5,5), 0), 55, 160); edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, np.ones((5,5), np.uint8))
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); candidates = []
    for contour in contours:
        area = cv2.contourArea(contour); perimeter = cv2.arcLength(contour, True); approx = cv2.approxPolyDP(contour, 0.025 * perimeter, True)
        if len(approx) == 4 and area > work.shape[0] * work.shape[1] * 0.08:
            x,y,cw,ch = cv2.boundingRect(approx); ratio = max(cw,ch) / max(1,min(cw,ch))
            if 1.5 <= ratio <= 3.5: candidates.append((area, approx))
    candidates.sort(key=lambda item: item[0], reverse=True); coverage = candidates[0][0] / (work.shape[0]*work.shape[1]) if candidates else 0.0; multiple = len([c for c in candidates if c[0] > work.shape[0]*work.shape[1]*0.12]) > 1
    reasons = []
    if blur < 65: reasons.append("BLUR")
    if brightness < 55: reasons.append("UNDEREXPOSED")
    if brightness > 215: reasons.append("OVEREXPOSED")
    if contrast < 25: reasons.append("LOW_CONTRAST")
    if glare > 0.07: reasons.append("GLARE")
    if coverage < 0.18: reasons.append("NOTE_TOO_SMALL_OR_NOT_FOUND")
    if coverage > 0.92: reasons.append("NOTE_CROPPED")
    if multiple: reasons.append("MULTIPLE_NOTES")
    report = QualityReport(not reasons, blur, brightness, contrast, glare, coverage, len(candidates), multiple, reasons)
    crop = perspective_crop(work, candidates[0][1]) if candidates else None
    return report, crop

if __name__ == "__main__":
    import argparse, json
    parser = argparse.ArgumentParser(); parser.add_argument("image"); parser.add_argument("--crop-output"); args = parser.parse_args()
    report, crop = analyze(decode_oriented(args.image)); print(json.dumps(asdict(report), indent=2))
    if crop is not None and args.crop_output: cv2.imwrite(args.crop_output, crop)
