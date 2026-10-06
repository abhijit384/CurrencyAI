import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import type { PreprocessedImageTensor } from './CurrencyRecognitionModel';
import { MODEL_IMAGE_HEIGHT, MODEL_IMAGE_WIDTH, rgbaToRgbFloat32 } from './ImageTensor';
import { inputStats, type InputStats, type TFLiteTrace } from './TFLiteDiagnostics';
import {
  mapGuideToImage,
  mapExpandedGuideToImage,
  type CaptureGeometry,
  type Rect,
  type Size,
} from '@/camera/GuideGeometry';
import { analyzeCropQuality } from '@/camera/CropQuality';
import type { ImageQualityResult } from '@/types/recognition';
import { banknoteLocalizationService } from '@/camera/BanknoteLocalizationService';
import type { ScanTransaction } from '@/scan/ScanLifecycle';

export type CandidateSource =
  'AUTO_RECTIFIED_NOTE' | 'EXPANDED_GUIDE_ROI' | 'GUIDE_ROI' | 'DETECTED_BOUNDING_REGION';

/** Durable image metadata crossing asynchronous pipeline boundaries (no native handles). */
export type DurableImage = {
  uri: string;
  width: number;
  height: number;
};

export interface ROICandidate {
  source: CandidateSource;
  tensor: PreprocessedImageTensor;
  previewUri: string;
  stats: InputStats;
  highResolution: DurableImage;
  quality: ImageQualityResult;
  rect: Rect;
  localizationConfidence: number;
}

export interface PreprocessedCurrencyImage {
  tensor: PreprocessedImageTensor;
  previewUri: string;
  stats: InputStats;
  highResolution: DurableImage;
  quality: ImageQualityResult;
  mapping: ReturnType<typeof mapGuideToImage>;
  candidates: ROICandidate[];
  primaryCandidate: ROICandidate;
}

/** Saves a local debug crop in development mode and logs its URI. */
export async function saveDebugCrop(
  source: string,
  uri: string,
  transaction?: ScanTransaction,
): Promise<string | null> {
  if (!__DEV__) return null;
  try {
    const dir = `${FileSystem.cacheDirectory ?? ''}debug_crops/`;
    const dirInfo = await FileSystem.getInfoAsync(dir);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
    const cleanSource = source.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const dest = `${dir}${transaction?.scanId ?? 'debug'}_${cleanSource}.jpg`;
    transaction?.own(dest);
    await FileSystem.copyAsync({ from: uri, to: dest });
    console.info('[CurrencyAI DebugCrop]', {
      scanId: transaction?.scanId,
      source,
      uri: dest,
    });
    return dest;
  } catch (err) {
    if (__DEV__)
      console.warn(
        '[CurrencyAI DebugCrop] Failed to save debug crop',
        { scanId: transaction?.scanId },
        err,
      );
    return null;
  }
}

/**
 * Prepares a single ROI candidate through the canonical tensor pipeline (RGB float32 0..255).
 * Each candidate owns a completely independent ImageManipulator context created from durable file URIs.
 * No ImageRef shared objects cross candidate or asynchronous boundaries.
 */
async function extractCandidate(
  originalCaptureUri: string,
  rawSize: Size,
  rect: Rect,
  source: CandidateSource,
  localizationConfidence: number,
  clipped: boolean,
  trace?: TFLiteTrace,
  transaction?: ScanTransaction,
): Promise<ROICandidate> {
  if (__DEV__) {
    console.info('[CurrencyAI ImageLifecycle]', {
      scanId: transaction?.scanId,
      candidate: source,
      stage: 'context-created',
    });
  }

  // 1. Fresh manipulation context from the durable original file URI
  const cropContext = ImageManipulator.manipulate(originalCaptureUri);
  const cropOriginX = Math.max(0, rect.x);
  const cropOriginY = Math.max(0, rect.y);
  const cropW = Math.max(1, Math.min(rawSize.width - cropOriginX, rect.width));
  const cropH = Math.max(1, Math.min(rawSize.height - cropOriginY, rect.height));

  cropContext.crop({
    originX: cropOriginX,
    originY: cropOriginY,
    width: cropW,
    height: cropH,
  });

  const renderedCrop = await cropContext.renderAsync();
  // Immediately copy primitive dimensions while renderedCrop is valid
  const cropWidth = renderedCrop.width;
  const cropHeight = renderedCrop.height;

  if (__DEV__) {
    console.info('[CurrencyAI ImageLifecycle]', {
      scanId: transaction?.scanId,
      candidate: source,
      stage: 'rendered',
      width: cropWidth,
      height: cropHeight,
    });
  }

  const savedCrop = await renderedCrop.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
  const highResolutionUri = savedCrop.uri;
  transaction?.own(highResolutionUri);
  const highResolution: DurableImage = {
    uri: highResolutionUri,
    width: cropWidth,
    height: cropHeight,
  };

  if (__DEV__) {
    console.info('[CurrencyAI ImageLifecycle]', {
      scanId: transaction?.scanId,
      candidate: source,
      stage: 'saved',
      uriScheme: highResolutionUri.split(':', 1)[0] || 'file',
      width: cropWidth,
      height: cropHeight,
    });
    // Await the copy so cleanup cannot race a detached diagnostic file operation.
    await saveDebugCrop(source, highResolutionUri, transaction);
  }

  // 2. Fresh resize context from the durable highResolutionUri
  if (__DEV__) {
    console.info('[CurrencyAI ImageLifecycle]', {
      scanId: transaction?.scanId,
      candidate: source,
      stage: 'resize-context-created',
    });
  }

  const resizeContext = ImageManipulator.manipulate(highResolutionUri);
  resizeContext.resize({ width: MODEL_IMAGE_WIDTH, height: MODEL_IMAGE_HEIGHT });
  const renderedResize = await resizeContext.renderAsync();
  const savedPreview = await renderedResize.saveAsync({ base64: true, format: SaveFormat.PNG });
  transaction?.own(savedPreview.uri);

  if (!savedPreview.base64) {
    throw new Error('PREPROCESSING_RESIZE_FAILED');
  }

  if (__DEV__) {
    console.info('[CurrencyAI ImageLifecycle]', {
      scanId: transaction?.scanId,
      candidate: source,
      stage: 'preview-saved',
      width: MODEL_IMAGE_WIDTH,
      height: MODEL_IMAGE_HEIGHT,
    });
  }

  // 3. Skia decodes preview base64 to RGBA_8888 pixels
  const data = Skia.Data.fromBase64(savedPreview.base64);
  const skiaImg = Skia.Image.MakeImageFromEncoded(data);
  if (
    !skiaImg ||
    skiaImg.width() !== MODEL_IMAGE_WIDTH ||
    skiaImg.height() !== MODEL_IMAGE_HEIGHT
  ) {
    throw new Error('PREPROCESSING_DECODE_FAILED');
  }

  const pixels = skiaImg.readPixels(0, 0, {
    width: MODEL_IMAGE_WIDTH,
    height: MODEL_IMAGE_HEIGHT,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Opaque,
  });
  skiaImg.dispose();

  if (!(pixels instanceof Uint8Array)) {
    throw new Error('PREPROCESSING_PIXEL_READ_FAILED');
  }

  // 4. Exact canonical float32 0..255 tensor packing
  const tensor = rgbaToRgbFloat32(pixels);
  const stats = inputStats(tensor.data);
  const quality = analyzeCropQuality(new Float32Array(tensor.data), cropWidth, cropHeight, clipped);

  if (trace) {
    trace.step(`candidate-extracted-${source}`, {
      source,
      rect,
      stats,
      quality,
      highResolutionUri,
    });
  }

  return {
    source,
    tensor,
    previewUri: savedPreview.uri,
    stats,
    highResolution,
    quality,
    rect,
    localizationConfidence,
  };
}

/**
 * Preprocesses a captured currency image into bounded multi-ROI candidates:
 * 1. AUTO_RECTIFIED_NOTE (if localized by BanknoteLocalizationService)
 * 2. EXPANDED_GUIDE_ROI (proportional expansion around the scan guide)
 * 3. GUIDE_ROI (original mapped guide box)
 *
 * Each candidate is extracted independently from the durable imageUri.
 * One candidate's failure never aborts other candidates.
 */
export async function preprocessCurrencyImage(
  imageUri: string,
  trace: TFLiteTrace,
  geometry: CaptureGeometry,
  transaction?: ScanTransaction,
): Promise<PreprocessedCurrencyImage> {
  try {
    if (!imageUri) throw new Error('PREPROCESSING_IMAGE_URI_MISSING');

    if (__DEV__) {
      await saveDebugCrop('ORIGINAL_CAPTURE', imageUri, transaction);
    }

    // Determine raw image dimensions for guide mapping from the durable URI
    const sizeContext = ImageManipulator.manipulate(imageUri);
    const renderedSize = await sizeContext.renderAsync();
    const rawSize: Size = { width: renderedSize.width, height: renderedSize.height };

    const guideMapping = mapGuideToImage(geometry, rawSize);
    const expandedMapping = mapExpandedGuideToImage(geometry, rawSize);

    // 1. Attempt automatic note localization
    const localization = await banknoteLocalizationService.localize(
      imageUri,
      rawSize,
      guideMapping.rect,
      transaction,
    );

    const candidates: ROICandidate[] = [];

    // 2. Candidate A: AUTO_RECTIFIED_NOTE (if localized with acceptable geometry)
    if (localization.found && localization.rect) {
      try {
        const autoCandidate = await extractCandidate(
          imageUri,
          rawSize,
          localization.rect,
          'AUTO_RECTIFIED_NOTE',
          localization.confidence,
          false,
          trace,
          transaction,
        );
        candidates.push(autoCandidate);
      } catch (err) {
        if (__DEV__) {
          console.warn(
            '[CurrencyAI] candidate-extraction-failed source=AUTO_RECTIFIED_NOTE',
            { scanId: transaction?.scanId },
            err,
          );
        }
      }
    }

    // 3. Candidate B: EXPANDED_GUIDE_ROI (recovers notes held slightly outside the guide)
    try {
      const expandedCandidate = await extractCandidate(
        imageUri,
        rawSize,
        expandedMapping.rect,
        'EXPANDED_GUIDE_ROI',
        0.75,
        expandedMapping.clipped,
        trace,
        transaction,
      );
      candidates.push(expandedCandidate);
    } catch (err) {
      if (__DEV__) {
        console.warn(
          '[CurrencyAI] candidate-extraction-failed source=EXPANDED_GUIDE_ROI',
          { scanId: transaction?.scanId },
          err,
        );
      }
    }

    // 4. Candidate C: GUIDE_ROI (exact guide crop)
    try {
      const guideCandidate = await extractCandidate(
        imageUri,
        rawSize,
        guideMapping.rect,
        'GUIDE_ROI',
        0.7,
        guideMapping.clipped,
        trace,
        transaction,
      );
      candidates.push(guideCandidate);
    } catch (err) {
      if (__DEV__) {
        console.warn(
          '[CurrencyAI] candidate-extraction-failed source=GUIDE_ROI',
          { scanId: transaction?.scanId },
          err,
        );
      }
    }

    if (candidates.length === 0) {
      throw new Error('NO_VALID_ROI_CANDIDATE_EXTRACTED');
    }

    // Select default primary candidate:
    // Prefer AUTO_RECTIFIED_NOTE if found and quality is acceptable; otherwise EXPANDED_GUIDE_ROI
    const autoCandidate = candidates.find((c) => c.source === 'AUTO_RECTIFIED_NOTE');
    const expandedCandidate = candidates.find((c) => c.source === 'EXPANDED_GUIDE_ROI');
    const guideCandidate = candidates.find((c) => c.source === 'GUIDE_ROI');
    const primaryCandidate =
      autoCandidate && autoCandidate.quality.acceptable
        ? autoCandidate
        : expandedCandidate && expandedCandidate.quality.acceptable
          ? expandedCandidate
          : (candidates[0] ?? guideCandidate!);

    return {
      tensor: primaryCandidate.tensor,
      previewUri: primaryCandidate.previewUri,
      stats: primaryCandidate.stats,
      highResolution: primaryCandidate.highResolution,
      quality: primaryCandidate.quality,
      mapping: guideMapping,
      candidates,
      primaryCandidate,
    };
  } catch (error) {
    trace.error('preprocessing-failed', error);
    throw error;
  }
}
