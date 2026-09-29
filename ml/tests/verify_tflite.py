import argparse, json
import numpy as np, tensorflow as tf
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; classes=json.loads((ROOT/"config/classes.json").read_text())["classes"]
parser=argparse.ArgumentParser(); parser.add_argument("model"); args=parser.parse_args(); interpreter=tf.lite.Interpreter(model_path=args.model); interpreter.allocate_tensors(); inp=interpreter.get_input_details()[0]; out=interpreter.get_output_details()[0]
assert list(inp["shape"]) == [1,224,224,3]; assert list(out["shape"]) == [1,len(classes)]; sample=np.zeros(inp["shape"],dtype=inp["dtype"]); interpreter.set_tensor(inp["index"],sample); interpreter.invoke(); prediction=interpreter.get_tensor(out["index"]); assert prediction.shape == (1,8); print("TFLite contract verified", inp["dtype"], out["dtype"])
