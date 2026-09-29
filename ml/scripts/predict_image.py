import argparse, json
import numpy as np
import tensorflow as tf
from PIL import Image, ImageOps
from common import CLASSES, CONFIG, ROOT
parser = argparse.ArgumentParser(); parser.add_argument("image"); parser.add_argument("--model", default=str(ROOT / "models/currencyai_mobilenetv3.keras")); args = parser.parse_args()
image = ImageOps.exif_transpose(Image.open(args.image)).convert("RGB").resize((CONFIG["input_width"], CONFIG["input_height"])); tensor = np.asarray(image, dtype=np.float32)[None,...]
prob = tf.keras.models.load_model(args.model).predict(tensor, verbose=0)[0]; index = int(np.argmax(prob)); print(json.dumps({"class": CLASSES[index], "probability": float(prob[index]), "all_probabilities": dict(zip(CLASSES, map(float, prob)))}, indent=2))
