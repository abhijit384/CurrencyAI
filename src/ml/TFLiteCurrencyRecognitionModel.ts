import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import type { CurrencyRecognitionModel, PreprocessedImageTensor } from './CurrencyRecognitionModel';
import { assertModelMetadata, modelMetadata } from './modelMetadata';
import {
  assertInputTensor,
  MODEL_INPUT_SHAPE,
  MODEL_OUTPUT_SHAPE,
  predictionFromOutput,
} from './TFLiteModelContract';

// Metro requires a static require so the model is copied into the native application bundle.
export const bundledModel: number = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('../../assets/models/currencyai_mobilenetv3_float16.tflite') as number;
  } catch {
    return 9;
  }
})();

function shapesMatch(actual: number[], expected: readonly number[]) {
  return (
    actual.length === expected.length && actual.every((value, index) => value === expected[index])
  );
}

export class TFLiteCurrencyRecognitionModel implements CurrencyRecognitionModel {
  private model: TensorflowModel | null = null;
  private loadPromise: Promise<TensorflowModel> | null = null;
  private loadError: Error | null = null;

  constructor(private readonly version = modelMetadata.model_name) {}

  get isLoaded() {
    return this.model !== null;
  }

  get lastError() {
    return this.loadError;
  }

  get rawModel() {
    return this.model;
  }

  async initialize(): Promise<void> {
    await this.ensureLoaded();
  }

  async ensureLoaded(): Promise<TensorflowModel> {
    if (this.model) {
      return this.model;
    }

    if (this.loadPromise) {
      return await this.loadPromise;
    }

    this.loadPromise = this.actuallyLoadModel();
    try {
      this.model = await this.loadPromise;
      this.loadError = null;
      return this.model;
    } catch (error) {
      this.loadError = error instanceof Error ? error : new Error(String(error));
      this.model = null;
      throw error;
    } finally {
      this.loadPromise = null;
    }
  }

  private async actuallyLoadModel(): Promise<TensorflowModel> {
    console.info('[CurrencyAI TFLite]', { phase: 'LOAD_START' });
    try {
      assertModelMetadata();
      const model = await loadTensorflowModel(bundledModel, []);
      const input = model.inputs[0];
      const output = model.outputs[0];
      if (
        model.inputs.length !== 1 ||
        model.outputs.length !== 1 ||
        input?.dataType !== 'float32' ||
        output?.dataType !== 'float32' ||
        !shapesMatch(input.shape, MODEL_INPUT_SHAPE) ||
        !shapesMatch(output.shape, MODEL_OUTPUT_SHAPE)
      ) {
        throw new Error('TFLITE_MODEL_METADATA_MISMATCH');
      }

      console.info('[CurrencyAI TFLite]', {
        phase: 'LOAD_SUCCESS',
        inputShape: input.shape,
        outputShape: output.shape,
        inputType: input.dataType,
        outputType: output.dataType,
      });

      return model;
    } catch (error) {
      console.error('[CurrencyAI TFLite]', {
        phase: 'LOAD_FAILED',
        errorName: error instanceof Error ? error.name : 'Error',
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async predict(input: PreprocessedImageTensor) {
    assertInputTensor(input);
    if (!this.model) throw new Error('TFLITE_MODEL_NOT_INITIALIZED');

    const outputs = await this.model.run([input.data]);
    const output = outputs[0];
    if (outputs.length !== 1 || !output) throw new Error('TFLITE_OUTPUT_TENSOR_INVALID');
    return predictionFromOutput(output, this.version);
  }

  async dispose() {
    this.model = null;
    this.loadPromise = null;
    this.loadError = null;
  }
}

export const currencyRecognitionModel = new TFLiteCurrencyRecognitionModel();

export async function ensureCurrencyModelLoaded(): Promise<TensorflowModel> {
  return currencyRecognitionModel.ensureLoaded();
}

export function preloadCurrencyModel(): void {
  void ensureCurrencyModelLoaded().catch(() => {
    // Background preload: non-fatal, logs are emitted inside actuallyLoadModel
  });
}
