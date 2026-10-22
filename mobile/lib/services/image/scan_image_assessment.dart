import 'dart:io';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as img;
import 'package:path_provider/path_provider.dart';

class ScanImageAssessment {
  final String analysisImagePath;
  final int width;
  final int height;
  final bool multipleNotesLikely;
  final bool acceptable;
  final List<String> reasonCodes;
  final Map<String, dynamic> quality;

  const ScanImageAssessment({
    required this.analysisImagePath,
    required this.width,
    required this.height,
    required this.multipleNotesLikely,
    required this.acceptable,
    required this.reasonCodes,
    required this.quality,
  });

  static Future<ScanImageAssessment> prepare(String imagePath) async {
    final bytes = Uint8List.fromList(await File(imagePath).readAsBytes());
    final output = await compute(_prepareImageInWorker, bytes);
    final temp = await getTemporaryDirectory();
    final preparedFile = File(
      '${temp.path}${Platform.pathSeparator}currencyai_scan_${DateTime.now().microsecondsSinceEpoch}.jpg',
    );
    await preparedFile.writeAsBytes(output['jpeg'] as Uint8List, flush: true);
    final quality = Map<String, dynamic>.from(output['quality'] as Map);
    final reasons = List<String>.from(quality['reasonCodes'] as List<dynamic>);
    return ScanImageAssessment(
      analysisImagePath: preparedFile.path,
      width: output['width'] as int,
      height: output['height'] as int,
      multipleNotesLikely: output['multipleNotesLikely'] as bool,
      acceptable: quality['acceptable'] as bool,
      reasonCodes: reasons,
      quality: quality,
    );
  }

  static img.Image _centerGuideCrop(img.Image image) {
    const targetAspect = 1.82;
    final aspect = image.width / image.height;
    if (aspect > targetAspect) {
      final width = (image.height * targetAspect)
          .round()
          .clamp(1, image.width)
          .toInt();
      return img.copyCrop(
        image,
        x: (image.width - width) ~/ 2,
        y: 0,
        width: width,
        height: image.height,
      );
    }
    final height = (image.width / targetAspect)
        .round()
        .clamp(1, image.height)
        .toInt();
    return img.copyCrop(
      image,
      x: 0,
      y: (image.height - height) ~/ 2,
      width: image.width,
      height: height,
    );
  }

  static Map<String, dynamic> _qualityFor(
    img.Image image, {
    required bool multipleNotes,
  }) {
    double sum = 0;
    double squares = 0;
    var blackPixels = 0;
    var whitePixels = 0;
    final count = image.width * image.height;
    for (final pixel in image) {
      final luma = 0.2126 * pixel.r + 0.7152 * pixel.g + 0.0722 * pixel.b;
      sum += luma;
      squares += luma * luma;
      if (luma < 12) blackPixels++;
      if (luma > 248) whitePixels++;
    }
    final mean = sum / count;
    final deviation = math.sqrt(math.max(0, squares / count - mean * mean));
    final reasons = <String>[];
    if (mean < 18 && blackPixels / count > 0.8)
      reasons.add('MORE_LIGHT_NEEDED');
    if (mean > 245 && whitePixels / count > 0.85) {
      reasons.add('SEVERE_OVEREXPOSURE');
    }
    if (deviation < 2) reasons.add('NO_VISIBLE_DETAIL');
    if (math.min(image.width, image.height) < 224)
      reasons.add('CROP_TOO_SMALL');
    if (multipleNotes) reasons.add('MULTIPLE_NOTES_DETECTED');
    final isDark = mean < 18;
    final isBright = mean > 245;
    final lowContrast = deviation < 2;
    return {
      'acceptable': reasons.isEmpty,
      'blurScore': null,
      'brightness': isDark
          ? 'dark'
          : isBright
          ? 'bright'
          : 'good',
      'contrast': lowContrast ? 'low' : 'good',
      'glareDetected': false,
      'noteCoverage': null,
      'perspectiveAcceptable': null,
      'multipleNotesLikely': multipleNotes,
      'reasonCodes': reasons,
    };
  }

  /// Exposed for deterministic tests using synthetic pixel fixtures.
  static bool hasMultipleNotes(img.Image source) => _hasMultipleNotes(source);

  static bool _hasMultipleNotes(img.Image source) {
    final scale = math.min(1.0, 320 / math.max(source.width, source.height));
    final sample = scale < 1
        ? img.copyResize(
            source,
            width: math.max(1, (source.width * scale).round()).toInt(),
            height: math.max(1, (source.height * scale).round()).toInt(),
          )
        : source;
    final pixels = Uint8List(sample.width * sample.height * 3);
    var index = 0;
    for (final pixel in sample) {
      pixels[index++] = pixel.r.toInt();
      pixels[index++] = pixel.g.toInt();
      pixels[index++] = pixel.b.toInt();
    }
    return _noteRegions(pixels, sample.width, sample.height) > 1 ||
        _hasOverlappingNoteOutline(pixels, sample.width, sample.height);
  }

  static bool _hasOverlappingNoteOutline(
    Uint8List pixels,
    int width,
    int height,
  ) {
    if (width < 32 || height < 32 || pixels.length != width * height * 3) {
      return false;
    }
    final background = _borderMedian(pixels, width, height);
    final left = List<int>.filled(height, width);
    final right = List<int>.filled(height, -1);
    final active = List<int>.filled(height, 0);
    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        final offset = (y * width + x) * 3;
        if (_distance(pixels, offset, background) > 55) {
          left[y] = math.min(left[y], x);
          right[y] = math.max(right[y], x);
          active[y]++;
        }
      }
    }
    final rowThreshold = math.max(12, (width * 0.12).round());
    var start = -1;
    var bestStart = -1;
    var bestEnd = -1;
    for (var y = 0; y <= height; y++) {
      if (y < height && active[y] >= rowThreshold) {
        if (start < 0) start = y;
      } else if (start >= 0) {
        if (bestStart < 0 || y - start > bestEnd - bestStart) {
          bestStart = start;
          bestEnd = y;
        }
        start = -1;
      }
    }
    if (bestStart < 0 || bestEnd - bestStart < height * 0.12) return false;
    var minX = width;
    var maxX = -1;
    for (var y = bestStart; y < bestEnd; y++) {
      minX = math.min(minX, left[y]);
      maxX = math.max(maxX, right[y]);
    }
    final boxWidth = maxX - minX + 1;
    final boxHeight = bestEnd - bestStart;
    final aspect = boxWidth / boxHeight;
    if (boxWidth * boxHeight < width * height * 0.04 ||
        aspect < 1.3 ||
        aspect > 3.4) {
      return false;
    }
    final edgeThreshold = math.max(6, (boxWidth * 0.055).round());
    var steppedEdges = 0;
    for (var y = bestStart + 2; y < bestEnd - 2; y++) {
      final leftJump = (_median3(left, y) - _median3(left, y - 1)).abs();
      final rightJump = (_median3(right, y) - _median3(right, y - 1)).abs();
      if (leftJump >= edgeThreshold) steppedEdges++;
      if (rightJump >= edgeThreshold) steppedEdges++;
    }
    // A single rectangular note has two ordinary horizontal edge transitions.
    // Require additional stepped transitions before treating a merged outline
    // as overlapping notes, avoiding a common false-positive on one note.
    return steppedEdges >= 4;
  }

  static int _noteRegions(Uint8List pixels, int width, int height) {
    if (width < 16 || height < 16 || pixels.length != width * height * 3) {
      return 0;
    }
    final background = _borderMedian(pixels, width, height);
    final borderLength = _borderPixelCount(width, height);
    var disagreement = 0;
    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        if (x > 1 && y > 1 && x < width - 2 && y < height - 2) continue;
        final offset = (y * width + x) * 3;
        var differs = false;
        for (var channel = 0; channel < 3; channel++) {
          if ((pixels[offset + channel] - background[channel]).abs() > 28) {
            differs = true;
            break;
          }
        }
        if (differs) disagreement++;
      }
    }
    if (disagreement / borderLength > 0.15) return 0;
    if (_hasOverlappingNoteOutline(pixels, width, height)) return 0;

    final mask = Uint8List(width * height);
    for (var pixel = 0; pixel < mask.length; pixel++) {
      mask[pixel] = _distance(pixels, pixel * 3, background) > 55 ? 1 : 0;
    }
    var regions = 0;
    for (var pixel = 0; pixel < mask.length; pixel++) {
      if (mask[pixel] == 0) continue;
      final queue = <int>[pixel];
      mask[pixel] = 0;
      var minX = width;
      var minY = height;
      var maxX = 0;
      var maxY = 0;
      for (var q = 0; q < queue.length; q++) {
        final at = queue[q];
        final x = at % width;
        final y = at ~/ width;
        minX = math.min(minX, x);
        maxX = math.max(maxX, x);
        minY = math.min(minY, y);
        maxY = math.max(maxY, y);
        _addNeighbor(queue, mask, width, height, x + 1, y);
        _addNeighbor(queue, mask, width, height, x - 1, y);
        _addNeighbor(queue, mask, width, height, x, y + 1);
        _addNeighbor(queue, mask, width, height, x, y - 1);
      }
      final regionWidth = maxX - minX + 1;
      final regionHeight = maxY - minY + 1;
      final ratio =
          math.max(regionWidth, regionHeight) /
          math.min(regionWidth, regionHeight);
      final area = regionWidth * regionHeight;
      if (ratio >= 1.45 &&
          ratio <= 3.1 &&
          area >= width * height * 0.025 &&
          queue.length / area >= 0.7 &&
          minX > 1 &&
          minY > 1 &&
          maxX < width - 2 &&
          maxY < height - 2) {
        regions++;
      }
    }
    return regions;
  }

  static void _addNeighbor(
    List<int> queue,
    Uint8List mask,
    int width,
    int height,
    int x,
    int y,
  ) {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    final next = y * width + x;
    if (mask[next] == 0) return;
    mask[next] = 0;
    queue.add(next);
  }

  static List<int> _borderMedian(Uint8List pixels, int width, int height) {
    final channels = List.generate(3, (_) => <int>[]);
    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        if (x > 1 && y > 1 && x < width - 2 && y < height - 2) continue;
        final offset = (y * width + x) * 3;
        for (var channel = 0; channel < 3; channel++) {
          channels[channel].add(pixels[offset + channel]);
        }
      }
    }
    return channels.map((values) {
      values.sort();
      return values[values.length ~/ 2];
    }).toList();
  }

  static int _borderPixelCount(int width, int height) {
    var count = 0;
    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        if (!(x > 1 && y > 1 && x < width - 2 && y < height - 2)) count++;
      }
    }
    return count;
  }

  static double _distance(Uint8List pixels, int offset, List<int> background) {
    var sum = 0;
    for (var channel = 0; channel < 3; channel++) {
      final delta = pixels[offset + channel] - background[channel];
      sum += delta * delta;
    }
    return math.sqrt(sum);
  }

  static int _median3(List<int> values, int index) {
    final values3 = [values[index - 1], values[index], values[index + 1]]
      ..sort();
    return values3[1];
  }
}

Map<String, Object> _prepareImageInWorker(Uint8List bytes) {
  final source = img.decodeImage(bytes);
  if (source == null) throw const FormatException('IMAGE_DECODE_FAILED');
  final oriented = img.bakeOrientation(source);
  final multiple = ScanImageAssessment._hasMultipleNotes(oriented);
  final crop = ScanImageAssessment._centerGuideCrop(oriented);
  final quality = ScanImageAssessment._qualityFor(
    crop,
    multipleNotes: multiple,
  );
  return {
    'jpeg': Uint8List.fromList(img.encodeJpg(crop, quality: 90)),
    'width': crop.width,
    'height': crop.height,
    'multipleNotesLikely': multiple,
    'quality': quality,
  };
}
