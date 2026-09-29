import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import { MODEL_CLASSES, type ModelPrediction } from '@/types/recognition';
import type { CurrencyRecognitionModel, PreprocessedImageTensor } from './CurrencyRecognitionModel';

export class TFLiteCurrencyRecognitionModel implements CurrencyRecognitionModel {
  private model: TensorflowModel | null = null;
  constructor(private readonly modelUrl: string, private readonly version = 'mobilenetv3-v1') {}
  async initialize() {
    if (!this.modelUrl) throw new Error('TFLITE_MODEL_NOT_CONFIGURED');
    this.model = await loadTensorflowModel({ url: this.modelUrl }, []); // CPU first; delegates need device-specific validation.
    if (this.model.inputs[0]?.shape.at(-3) !== 224 || this.model.outputs[0]?.shape.at(-1) !== MODEL_CLASSES.length) throw new Error('TFLITE_MODEL_METADATA_MISMATCH');
  }
  async predict(input: PreprocessedImageTensor): Promise<ModelPrediction> {
    if (!this.model) throw new Error('TFLITE_MODEL_NOT_INITIALIZED');
    const [output] = await this.model.run([input.data]); if (!output) throw new Error('TFLITE_EMPTY_OUTPUT');
    const probabilities = new Float32Array(output); let index = 0;
    for (let i = 1; i < probabilities.length; i += 1) if ((probabilities[i] ?? -1) > (probabilities[index] ?? -1)) index = i;
    const className = MODEL_CLASSES[index]; if (!className) throw new Error('TFLITE_CLASS_INDEX_INVALID');
    return { className, probability: probabilities[index] ?? 0, modelVersion: this.version };
  }
  async dispose() { this.model = null; }
}
