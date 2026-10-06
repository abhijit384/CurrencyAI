import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { Rect, Size } from './GuideGeometry';
import type { ScanTransaction } from '@/scan/ScanLifecycle';

export interface BanknoteLocalizationResult {
  found: boolean;
  confidence: number;
  rect: Rect | null;
  reason: string;
  aspectRatio: number | null;
  coverage: number | null;
  handOcclusionDetected: boolean;
}

const TARGET_ANALYSIS_WIDTH = 320;
const MIN_ASPECT_RATIO = 1.45;
const MAX_ASPECT_RATIO = 2.65;
const IDEAL_ASPECT_RATIO = 2.15;
const MIN_COVERAGE = 0.08;
const MAX_COVERAGE = 0.95;
const SAFETY_MARGIN_PERCENT = 0.04; // 4% safety margin around detected boundaries

export class BanknoteLocalizationService {
  /**
   * Localizes a physical banknote even when held in hand, placed on patterned fabric/bags,
   * or slightly misaligned with the guide.
   */
  async localize(
    imageUri: string,
    rawSize: Size,
    guideRect?: Rect,
    transaction?: ScanTransaction,
  ): Promise<BanknoteLocalizationResult> {
    try {
      if (!imageUri || rawSize.width <= 0 || rawSize.height <= 0) {
        return {
          found: false,
          confidence: 0,
          rect: null,
          reason: 'NOTE_DETECTOR_NO_BOUNDARY',
          aspectRatio: null,
          coverage: null,
          handOcclusionDetected: false,
        };
      }

      // 1. Create a fast, lightweight thumbnail for edge and luminance analysis
      const scale = TARGET_ANALYSIS_WIDTH / rawSize.width;
      const targetHeight = Math.round(rawSize.height * scale);
      if (targetHeight <= 10) {
        return {
          found: false,
          confidence: 0,
          rect: null,
          reason: 'NOTE_DETECTOR_LOW_SCORE',
          aspectRatio: null,
          coverage: null,
          handOcclusionDetected: false,
        };
      }

      const resized = await ImageManipulator.manipulate(imageUri)
        .resize({ width: TARGET_ANALYSIS_WIDTH, height: targetHeight })
        .renderAsync();

      const encoded = await resized.saveAsync({ base64: true, format: SaveFormat.PNG });
      transaction?.own(encoded.uri);

      if (!encoded.base64) {
        return {
          found: false,
          confidence: 0,
          rect: null,
          reason: 'NOTE_DETECTOR_NO_BOUNDARY',
          aspectRatio: null,
          coverage: null,
          handOcclusionDetected: false,
        };
      }

      const data = Skia.Data.fromBase64(encoded.base64);
      const skiaImage = Skia.Image.MakeImageFromEncoded(data);
      if (!skiaImage) {
        return {
          found: false,
          confidence: 0,
          rect: null,
          reason: 'NOTE_DETECTOR_NO_BOUNDARY',
          aspectRatio: null,
          coverage: null,
          handOcclusionDetected: false,
        };
      }

      const w = skiaImage.width();
      const h = skiaImage.height();
      const pixels = skiaImage.readPixels(0, 0, {
        width: w,
        height: h,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Opaque,
      });
      skiaImage.dispose();

      if (!(pixels instanceof Uint8Array)) {
        return {
          found: false,
          confidence: 0,
          rect: null,
          reason: 'NOTE_DETECTOR_NO_BOUNDARY',
          aspectRatio: null,
          coverage: null,
          handOcclusionDetected: false,
        };
      }

      // 2. Compute grayscale luma grid
      const luma = new Float32Array(w * h);
      let totalLuma = 0;
      for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
        const val = 0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!;
        luma[p] = val;
        totalLuma += val;
      }
      const meanLuma = totalLuma / (w * h);

      // 3. Compute directional gradient profiles
      const colGradients = new Float32Array(w);
      const rowGradients = new Float32Array(h);

      for (let y = 2; y < h - 2; y++) {
        const rowOffset = y * w;
        for (let x = 2; x < w - 2; x++) {
          const idx = rowOffset + x;
          const dx = Math.abs(luma[idx + 1]! - luma[idx - 1]!);
          const dy = Math.abs(luma[idx + w]! - luma[idx - w]!);
          colGradients[x] = (colGradients[x] ?? 0) + dx;
          rowGradients[y] = (rowGradients[y] ?? 0) + dy;
        }
      }

      // Guide-anchored prior in downsampled coordinates
      let guideLeft = Math.round((guideRect?.x ?? rawSize.width * 0.1) * scale);
      let guideRight = Math.round(
        ((guideRect?.x ?? 0) + (guideRect?.width ?? rawSize.width * 0.8)) * scale,
      );
      let guideTop = Math.round((guideRect?.y ?? rawSize.height * 0.2) * scale);
      let guideBottom = Math.round(
        ((guideRect?.y ?? 0) + (guideRect?.height ?? rawSize.height * 0.6)) * scale,
      );

      guideLeft = Math.max(2, Math.min(w - 10, guideLeft));
      guideRight = Math.max(guideLeft + 20, Math.min(w - 2, guideRight));
      guideTop = Math.max(2, Math.min(h - 10, guideTop));
      guideBottom = Math.max(guideTop + 10, Math.min(h - 2, guideBottom));

      // 4. Find prominent top and bottom boundaries around the guide
      let topY = guideTop;
      let maxTopGrad = -1;
      const topSearchMin = Math.max(2, guideTop - Math.round(h * 0.15));
      const topSearchMax = Math.min(h - 10, guideTop + Math.round(h * 0.15));
      for (let y = topSearchMin; y <= topSearchMax; y++) {
        if (rowGradients[y]! > maxTopGrad) {
          maxTopGrad = rowGradients[y]!;
          topY = y;
        }
      }

      let bottomY = guideBottom;
      let maxBottomGrad = -1;
      const bottomSearchMin = Math.max(topY + 20, guideBottom - Math.round(h * 0.15));
      const bottomSearchMax = Math.min(h - 3, guideBottom + Math.round(h * 0.15));
      for (let y = bottomSearchMin; y <= bottomSearchMax; y++) {
        if (rowGradients[y]! > maxBottomGrad) {
          maxBottomGrad = rowGradients[y]!;
          bottomY = y;
        }
      }

      const detectedHeight = bottomY - topY;

      // 5. Find left and right boundaries
      let leftX = guideLeft;
      let maxLeftGrad = -1;
      const leftSearchMin = Math.max(2, guideLeft - Math.round(w * 0.15));
      const leftSearchMax = Math.min(w - 20, guideLeft + Math.round(w * 0.15));
      for (let x = leftSearchMin; x <= leftSearchMax; x++) {
        if (colGradients[x]! > maxLeftGrad) {
          maxLeftGrad = colGradients[x]!;
          leftX = x;
        }
      }

      let rightX = guideRight;
      let maxRightGrad = -1;
      const rightSearchMin = Math.max(leftX + 30, guideRight - Math.round(w * 0.15));
      const rightSearchMax = Math.min(w - 3, guideRight + Math.round(w * 0.15));
      for (let x = rightSearchMin; x <= rightSearchMax; x++) {
        if (colGradients[x]! > maxRightGrad) {
          maxRightGrad = colGradients[x]!;
          rightX = x;
        }
      }

      let detectedWidth = rightX - leftX;
      let handOcclusionDetected = false;

      // 6. Hand-held tolerance: If one vertical edge is weak/occluded by fingers,
      // reconstruct using the known aspect ratio (~2.15) of Indian banknotes
      const detectedAspect = detectedWidth / Math.max(1, detectedHeight);
      if (detectedAspect < 1.6 || detectedAspect > 2.6) {
        handOcclusionDetected = true;
        // If right edge is stronger than left edge, assume left is finger-held or cropped
        if (maxRightGrad > maxLeftGrad * 1.4) {
          const expectedW = Math.round(detectedHeight * IDEAL_ASPECT_RATIO);
          leftX = Math.max(0, rightX - expectedW);
          detectedWidth = rightX - leftX;
        } else if (maxLeftGrad > maxRightGrad * 1.4) {
          const expectedW = Math.round(detectedHeight * IDEAL_ASPECT_RATIO);
          rightX = Math.min(w, leftX + expectedW);
          detectedWidth = rightX - leftX;
        }
      }

      // 7. Validate aspect ratio and coverage
      const finalAspect = detectedWidth / Math.max(1, detectedHeight);
      const finalCoverage = (detectedWidth * detectedHeight) / (w * h);

      if (
        finalAspect < MIN_ASPECT_RATIO ||
        finalAspect > MAX_ASPECT_RATIO ||
        finalCoverage < MIN_COVERAGE ||
        finalCoverage > MAX_COVERAGE
      ) {
        return {
          found: false,
          confidence: 0.35,
          rect: null,
          reason: 'NOTE_DETECTOR_LOW_SCORE',
          aspectRatio: finalAspect,
          coverage: finalCoverage,
          handOcclusionDetected,
        };
      }

      // 8. Scale back to raw image coordinates and add safety margin (Section 15)
      const invScale = 1 / scale;
      const rawX = Math.round(leftX * invScale);
      const rawY = Math.round(topY * invScale);
      const rawW = Math.round(detectedWidth * invScale);
      const rawH = Math.round(detectedHeight * invScale);

      const marginX = Math.round(rawW * SAFETY_MARGIN_PERCENT);
      const marginY = Math.round(rawH * SAFETY_MARGIN_PERCENT);

      const safeX = Math.max(0, rawX - marginX);
      const safeY = Math.max(0, rawY - marginY);
      const safeW = Math.min(rawSize.width - safeX, rawW + marginX * 2);
      const safeH = Math.min(rawSize.height - safeY, rawH + marginY * 2);

      const rawCoverage = (safeW * safeH) / (rawSize.width * rawSize.height);

      // Confidence score based on aspect proximity to ideal 2.15 and edge strength
      const aspectScore = Math.max(0, 1 - Math.abs(finalAspect - IDEAL_ASPECT_RATIO) / 0.8);
      const confidence = Math.min(
        0.95,
        Math.max(0.5, aspectScore * 0.8 + (meanLuma > 30 ? 0.15 : 0.05)),
      );

      return {
        found: true,
        confidence,
        rect: { x: safeX, y: safeY, width: safeW, height: safeH },
        reason: handOcclusionDetected
          ? 'HAND_HELD_PARTIAL_EDGE_RECONSTRUCTED'
          : 'NOTE_BOUNDARY_DETECTED',
        aspectRatio: finalAspect,
        coverage: rawCoverage,
        handOcclusionDetected,
      };
    } catch (err) {
      if (__DEV__)
        console.warn(
          '[CurrencyAI] Banknote localization error (safe fallback)',
          { scanId: transaction?.scanId },
          err,
        );
      return {
        found: false,
        confidence: 0,
        rect: null,
        reason: 'NOTE_DETECTOR_NO_BOUNDARY',
        aspectRatio: null,
        coverage: null,
        handOcclusionDetected: false,
      };
    }
  }
}

export const banknoteLocalizationService = new BanknoteLocalizationService();
