import 'package:currencyai_flutter/services/image/scan_image_assessment.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;

img.Image _scene({required bool twoNotes}) {
  final image = img.Image(width: 320, height: 200);
  img.fill(image, color: img.ColorRgb8(220, 220, 220));
  img.fillRect(
    image,
    x1: 36,
    y1: 58,
    x2: 150,
    y2: 122,
    color: img.ColorRgb8(70, 100, 130),
  );
  if (twoNotes) {
    img.fillRect(
      image,
      x1: 174,
      y1: 58,
      x2: 288,
      y2: 122,
      color: img.ColorRgb8(80, 110, 140),
    );
  }
  return image;
}

void main() {
  test('does not flag one isolated banknote region as multiple notes', () {
    expect(
      ScanImageAssessment.hasMultipleNotes(_scene(twoNotes: false)),
      isFalse,
    );
  });

  test('flags two isolated banknote regions on a plain background', () {
    expect(
      ScanImageAssessment.hasMultipleNotes(_scene(twoNotes: true)),
      isTrue,
    );
  });
}
