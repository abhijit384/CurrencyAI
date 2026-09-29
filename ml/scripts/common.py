from __future__ import annotations
import json, os, random
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / "config/training_config.json").read_text())
CLASSES = json.loads((ROOT / "config/classes.json").read_text())["classes"]
def set_seeds(seed: int | None = None) -> int:
    seed = seed or int(CONFIG["seed"]); os.environ["PYTHONHASHSEED"] = str(seed); random.seed(seed); np.random.seed(seed)
    try:
        import tensorflow as tf
        tf.keras.utils.set_random_seed(seed); tf.config.experimental.enable_op_determinism()
    except Exception: pass
    return seed
def load_dataset(split: str, shuffle: bool):
    import tensorflow as tf
    return tf.keras.utils.image_dataset_from_directory(ROOT / "dataset/prepared" / split, labels="inferred", label_mode="categorical", class_names=CLASSES, image_size=(CONFIG["input_height"], CONFIG["input_width"]), batch_size=CONFIG["batch_size"], shuffle=shuffle, seed=CONFIG["seed"])
def build_model():
    import tensorflow as tf
    inputs = tf.keras.Input((CONFIG["input_height"], CONFIG["input_width"], CONFIG["channels"]), name="image_rgb_0_255")
    aug = tf.keras.Sequential([tf.keras.layers.RandomRotation(0.04), tf.keras.layers.RandomTranslation(0.05, 0.05), tf.keras.layers.RandomZoom(0.08), tf.keras.layers.RandomContrast(0.15)], name="realistic_augmentation")
    x = aug(inputs); base = tf.keras.applications.MobileNetV3Small(include_top=False, weights="imagenet", input_shape=(224,224,3)); base.trainable = False
    x = base(x, training=False); x = tf.keras.layers.GlobalAveragePooling2D()(x); x = tf.keras.layers.Dropout(CONFIG["dropout"])(x); outputs = tf.keras.layers.Dense(len(CLASSES), activation="softmax", name="denomination")(x)
    return tf.keras.Model(inputs, outputs), base
