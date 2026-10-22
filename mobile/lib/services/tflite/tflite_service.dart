import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as img;
import 'package:tflite_flutter/tflite_flutter.dart';

import '../../core/constants/recognition_constants.dart';

class TFLitePrediction {
  final String predictedClass;
  final double confidence;
  final List<double> scores;
  final double margin;

  TFLitePrediction({
    required this.predictedClass,
    required this.confidence,
    required this.scores,
    required this.margin,
  });
}

class TFLiteService {
  static final TFLiteService instance = TFLiteService._();
  TFLiteService._();

  Interpreter? _interpreter;
  bool _isLoaded = false;

  bool get isLoaded => _isLoaded;

  Future<bool> loadModel() async {
    if (_isLoaded && _interpreter != null) return true;
    try {
      final options = InterpreterOptions()..threads = 4;
      _interpreter = await Interpreter.fromAsset(
        RecognitionConstants.modelAssetPath,
        options: options,
      );
      _isLoaded = true;
      debugPrint(
        '[TFLiteService] Model loaded successfully: ${RecognitionConstants.modelAssetPath}',
      );
      return true;
    } catch (e) {
      debugPrint('[TFLiteService] Failed to load model: $e');
      _isLoaded = false;
      return false;
    }
  }

  /// Preprocess image and run inference
  /// Input contract: [1, 224, 224, 3], float32, RGB channel order, pixel range 0..255.
  /// IMPORTANT: Do NOT normalize pixels to 0..1! Keep as 0..255.
  Future<TFLitePrediction?> predict(String imagePath) async {
    if (!_isLoaded || _interpreter == null) {
      final loaded = await loadModel();
      if (!loaded) return null;
    }

    try {
      final file = File(imagePath);
      if (!await file.exists()) {
        debugPrint('[TFLiteService] Image file does not exist: $imagePath');
        return null;
      }

      final bytes = await file.readAsBytes();
      final decodedImage = img.decodeImage(bytes);
      if (decodedImage == null) {
        debugPrint('[TFLiteService] Unable to decode image');
        return null;
      }

      // Resize to 224x224
      final resizedImage = img.copyResize(
        decodedImage,
        width: RecognitionConstants.inputWidth,
        height: RecognitionConstants.inputHeight,
      );

      // Create input buffer [1, 224, 224, 3] in float32, RGB order, range 0..255
      final input = List.generate(
        1,
        (_) => List.generate(
          RecognitionConstants.inputHeight,
          (y) => List.generate(RecognitionConstants.inputWidth, (x) {
            final pixel = resizedImage.getPixel(x, y);
            return [
              pixel.r.toDouble(), // Red: 0..255
              pixel.g.toDouble(), // Green: 0..255
              pixel.b.toDouble(), // Blue: 0..255
            ];
          }),
        ),
      );

      // Output buffer [1, 8]
      final output = List.filled(
        1 * RecognitionConstants.modelClasses.length,
        0.0,
      ).reshape([1, RecognitionConstants.modelClasses.length]);

      // Run inference
      _interpreter!.run(input, output);

      final outputList = (output[0] as List<dynamic>)
          .map((e) => (e as num).toDouble())
          .toList();

      // Find top class and margin
      int topIndex = 0;
      double topScore = -1.0;
      for (int i = 0; i < outputList.length; i++) {
        if (outputList[i] > topScore) {
          topScore = outputList[i];
          topIndex = i;
        }
      }

      final sortedScores = List<double>.from(outputList)
        ..sort((a, b) => b.compareTo(a));
      final secondScore = sortedScores.length > 1 ? sortedScores[1] : 0.0;
      final margin = topScore - secondScore;

      final predictedClass = RecognitionConstants.modelClasses[topIndex];

      debugPrint(
        '[TFLiteService] Inference result: $predictedClass ($topScore), margin: $margin',
      );

      return TFLitePrediction(
        predictedClass: predictedClass,
        confidence: topScore,
        scores: outputList,
        margin: margin,
      );
    } catch (e) {
      debugPrint('[TFLiteService] Prediction failed: $e');
      return null;
    }
  }

  void dispose() {
    _interpreter?.close();
    _interpreter = null;
    _isLoaded = false;
  }
}
