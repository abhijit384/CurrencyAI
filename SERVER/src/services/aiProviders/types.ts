import type {
  EvidenceFailure,
  EvidenceTrace,
  GeminiRequestOptions,
} from '../geminiStructuredEvidence.js';

export interface VisionProviderRequest {
  prompt: string;
  context: unknown;
  images: string[];
  responseJsonSchema: unknown;
  onFailure?: (category: EvidenceFailure) => void;
  trace?: EvidenceTrace;
  generationTimeoutMs?: number;
  signal?: AbortSignal;
  options?: GeminiRequestOptions;
}

export interface SecurityVisionProvider {
  readonly name: 'openrouter' | 'gemini' | 'groq';
  readonly configured: boolean;
  requestStructuredEvidence(req: VisionProviderRequest): Promise<unknown | null>;
}
