import json
from datetime import date
import tensorflow as tf
from common import CLASSES, CONFIG, ROOT
model_path = ROOT / "models/currencyai_mobilenetv3.keras"
if not model_path.exists(): raise SystemExit("Train a real model first; no fake model will be exported.")
model = tf.keras.models.load_model(model_path)
converter = tf.lite.TFLiteConverter.from_keras_model(model); float32 = converter.convert(); (ROOT / "models/currencyai_mobilenetv3_float32.tflite").write_bytes(float32)
converter = tf.lite.TFLiteConverter.from_keras_model(model); converter.optimizations = [tf.lite.Optimize.DEFAULT]; converter.target_spec.supported_types = [tf.float16]; float16 = converter.convert(); (ROOT / "models/currencyai_mobilenetv3_float16.tflite").write_bytes(float16)
metadata_path = ROOT / "config/model_metadata.json"; metadata = json.loads(metadata_path.read_text()); metadata.update({"version": "1.0.0", "class_order": CLASSES, "training_date": date.today().isoformat(), "trained": True}); metadata_path.write_text(json.dumps(metadata, indent=2)); print("Exported float32 and float16. Evaluate both before choosing a mobile default.")
