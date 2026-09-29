import json
import matplotlib.pyplot as plt
import numpy as np
import tensorflow as tf
from sklearn.metrics import ConfusionMatrixDisplay, classification_report, confusion_matrix
from common import CLASSES, ROOT, load_dataset, set_seeds
set_seeds(); model = tf.keras.models.load_model(ROOT / "models/currencyai_mobilenetv3.keras"); dataset = load_dataset("test", False)
y_true, y_pred = [], []
for images, labels in dataset:
    y_true.extend(np.argmax(labels.numpy(), axis=1)); y_pred.extend(np.argmax(model.predict(images, verbose=0), axis=1))
report = classification_report(y_true, y_pred, labels=range(len(CLASSES)), target_names=CLASSES, output_dict=True, zero_division=0); matrix = confusion_matrix(y_true, y_pred, labels=range(len(CLASSES)))
(ROOT / "reports").mkdir(exist_ok=True); (ROOT / "reports/classification_report.json").write_text(json.dumps(report, indent=2)); np.savetxt(ROOT / "reports/confusion_matrix.csv", matrix, delimiter=",", fmt="%d")
fig, ax = plt.subplots(figsize=(11,11)); ConfusionMatrixDisplay(matrix, display_labels=CLASSES).plot(ax=ax, xticks_rotation=45, colorbar=False); fig.tight_layout(); fig.savefig(ROOT / "reports/confusion_matrix.png", dpi=180); plt.close(fig)
focus = {}
for a,b in [("500","UNSUPPORTED_2000"),("200","UNSUPPORTED_2000"),("100","UNSUPPORTED_2000")]: focus[f"{a}_predicted_as_{b}"] = int(matrix[CLASSES.index(a), CLASSES.index(b)]); focus[f"{b}_predicted_as_{a}"] = int(matrix[CLASSES.index(b), CLASSES.index(a)])
invalid = CLASSES.index("OTHER_INVALID"); focus["OTHER_INVALID_predicted_as_valid"] = int(matrix[invalid,:6].sum()); focus["valid_predicted_as_OTHER_INVALID"] = int(matrix[:6,invalid].sum()); (ROOT / "reports/safety_confusions.json").write_text(json.dumps(focus, indent=2)); print(json.dumps({"accuracy": report["accuracy"], "safety_confusions": focus}, indent=2))
