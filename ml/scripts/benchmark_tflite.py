import argparse, json, time
from pathlib import Path
import numpy as np
import tensorflow as tf
from PIL import Image
from common import CLASSES, ROOT
parser = argparse.ArgumentParser(); parser.add_argument("model"); parser.add_argument("--images", default=str(ROOT / "dataset/prepared/test")); parser.add_argument("--limit", type=int, default=200); args = parser.parse_args()
interpreter = tf.lite.Interpreter(model_path=args.model); interpreter.allocate_tensors(); inp, out = interpreter.get_input_details()[0], interpreter.get_output_details()[0]
correct = total = 0; times = []
for class_name in CLASSES:
    for path in list((Path(args.images)/class_name).glob("*"))[:args.limit]:
        try: image = np.asarray(Image.open(path).convert("RGB").resize((224,224)), dtype=inp["dtype"])[None,...]
        except Exception: continue
        interpreter.set_tensor(inp["index"], image); start=time.perf_counter(); interpreter.invoke(); times.append((time.perf_counter()-start)*1000); prediction=int(np.argmax(interpreter.get_tensor(out["index"])[0])); correct += prediction == CLASSES.index(class_name); total += 1
print(json.dumps({"model": args.model, "samples": total, "accuracy": correct/total if total else None, "mean_inference_ms": float(np.mean(times)) if times else None, "p95_inference_ms": float(np.percentile(times,95)) if times else None}, indent=2))
