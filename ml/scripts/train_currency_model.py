import tensorflow as tf
from common import CONFIG, ROOT, build_model, load_dataset, set_seeds
set_seeds(); train = load_dataset("train", True).prefetch(tf.data.AUTOTUNE); validation = load_dataset("validation", False).prefetch(tf.data.AUTOTUNE)
model, _ = build_model(); model.compile(optimizer=tf.keras.optimizers.Adam(CONFIG["stage1_learning_rate"]), loss="categorical_crossentropy", metrics=["accuracy"])
callbacks = [tf.keras.callbacks.EarlyStopping(patience=5, restore_best_weights=True), tf.keras.callbacks.ReduceLROnPlateau(patience=2, factor=0.3), tf.keras.callbacks.ModelCheckpoint(ROOT / "models/stage1_best.keras", save_best_only=True)]
model.fit(train, validation_data=validation, epochs=CONFIG["stage1_epochs"], callbacks=callbacks); model.save(ROOT / "models/stage1_final.keras")
