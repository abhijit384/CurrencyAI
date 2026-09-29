import tensorflow as tf
from common import CONFIG, ROOT, load_dataset, set_seeds
set_seeds(); model = tf.keras.models.load_model(ROOT / "models/stage1_best.keras"); base = next(layer for layer in model.layers if isinstance(layer, tf.keras.Model) and "MobileNetV3" in layer.name)
base.trainable = True
for layer in base.layers[:-int(CONFIG["unfreeze_last_layers"])]: layer.trainable = False
for layer in base.layers:
    if isinstance(layer, tf.keras.layers.BatchNormalization): layer.trainable = False
model.compile(optimizer=tf.keras.optimizers.Adam(CONFIG["stage2_learning_rate"]), loss="categorical_crossentropy", metrics=["accuracy"])
callbacks = [tf.keras.callbacks.EarlyStopping(patience=6, restore_best_weights=True), tf.keras.callbacks.ReduceLROnPlateau(patience=2, factor=0.3), tf.keras.callbacks.ModelCheckpoint(ROOT / "models/currencyai_mobilenetv3.keras", save_best_only=True)]
model.fit(load_dataset("train", True).prefetch(tf.data.AUTOTUNE), validation_data=load_dataset("validation", False).prefetch(tf.data.AUTOTUNE), epochs=CONFIG["stage2_epochs"], callbacks=callbacks)
