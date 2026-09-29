# CurrencyAI ML

The primary model is MobileNetV3Small transfer learning at 224×224 RGB with eight ordered classes from `config/classes.json`. Stage 1 freezes ImageNet features; stage 2 unfreezes only upper layers at a much lower learning rate. No accuracy is claimed until a real grouped test set is evaluated.

Windows setup: run `powershell -ExecutionPolicy Bypass -File scripts\setup-ml.ps1` from `D:\CurrencyAI`. Then add `ml\dataset\raw\manifest.csv`, run dataset inspection/preparation, train, fine-tune, evaluate, export and benchmark in that order. Exact commands are in the root README.

Training and mobile preprocessing both use RGB float32 pixels in `[0,255]`; Keras MobileNetV3Small includes its own preprocessing. Changing this requires updating model metadata and mobile preprocessing together.
