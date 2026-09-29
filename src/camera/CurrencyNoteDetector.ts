export interface DetectionResult { noteCount: number; coverage: number; stable: boolean; boundingBoxes: { x: number; y: number; width: number; height: number }[]; }
export interface CurrencyNoteDetector { detect(imageUri: string): Promise<DetectionResult>; }
