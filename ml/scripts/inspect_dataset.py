import csv, sys
from collections import Counter, defaultdict
from pathlib import Path
from PIL import Image
from common import CLASSES, ROOT
manifest = ROOT / "dataset/raw/manifest.csv"
if not manifest.exists(): sys.exit(f"Missing {manifest}. See dataset/README.md")
counts, groups, bad = Counter(), defaultdict(set), []
with manifest.open(newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        cls, group, path = row.get("class_name"), row.get("group_id"), ROOT / "dataset/raw" / row.get("path", "")
        if cls not in CLASSES or not group or not path.is_file(): bad.append(row); continue
        try:
            with Image.open(path) as im: im.verify()
        except Exception: bad.append(row); continue
        counts[cls] += 1; groups[cls].add(group)
print("Images per class:", dict(counts)); print("Groups per class:", {k: len(v) for k,v in groups.items()}); print("Invalid rows:", len(bad))
if bad or any(counts[c] == 0 for c in CLASSES): sys.exit(1)
