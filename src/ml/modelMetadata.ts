import metadata from '../../assets/models/currencyai_model_metadata.json';
import { MODEL_CLASSES } from '@/types/recognition';
export const modelMetadata = metadata;
export function assertModelMetadata() {
  if (
    metadata.class_order.join('|') !== MODEL_CLASSES.join('|') ||
    metadata.input_shape.join('|') !== '1|224|224|3' ||
    metadata.input_dtype !== 'float32' ||
    metadata.input_range.join('|') !== '0|255' ||
    metadata.channel_order !== 'RGB' ||
    metadata.provisional_acceptance_threshold !== 0.9
  )
    throw new Error('MODEL_METADATA_CONTRACT_INVALID');
}
