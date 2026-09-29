import csv, hashlib, shutil
from pathlib import Path
from common import CLASSES, CONFIG, ROOT
source, target = ROOT / "dataset/raw", ROOT / "dataset/prepared"
def split_for(group_id: str) -> str:
    n = int(hashlib.sha256(f"{CONFIG['seed']}:{group_id}".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    train = CONFIG["split_percentages"]["train"]; val = train + CONFIG["split_percentages"]["validation"]
    return "train" if n < train else "validation" if n < val else "test"
with (source / "manifest.csv").open(newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))
for split in ("train","validation","test"):
    for cls in CLASSES: (target / split / cls).mkdir(parents=True, exist_ok=True)
for row in rows:
    cls, group = row["class_name"], row["group_id"]
    if cls not in CLASSES or not group: raise ValueError(f"Invalid manifest row: {row}")
    src = source / row["path"]; split = split_for(group); suffix = src.suffix.lower(); name = f"{hashlib.sha1((group+row['path']).encode()).hexdigest()}{suffix}"
    shutil.copy2(src, target / split / cls / name)
print(f"Prepared {len(rows)} images with group-preserving deterministic splits.")
