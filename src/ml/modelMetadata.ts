import metadata from '../../assets/models/model_metadata.json';
import { MODEL_CLASSES } from '@/types/recognition';
export const modelMetadata = metadata;
export function assertModelMetadata() { if (metadata.class_order.join('|') !== MODEL_CLASSES.join('|') || metadata.input_width !== 224 || metadata.input_height !== 224 || metadata.channels !== 3) throw new Error('MODEL_METADATA_CONTRACT_INVALID'); }
