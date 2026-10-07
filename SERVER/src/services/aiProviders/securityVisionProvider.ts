import { getActiveSecurityProvider } from '../../config/env.js';
import { GeminiSecurityProvider } from './geminiProvider.js';
import { OpenRouterSecurityProvider } from './openrouterProvider.js';
import type { SecurityVisionProvider, VisionProviderRequest } from './types.js';

const geminiProvider = new GeminiSecurityProvider();
const openrouterProvider = new OpenRouterSecurityProvider();

export class CompositeSecurityVisionProvider implements SecurityVisionProvider {
  get name(): 'openrouter' | 'gemini' {
    return getActiveSecurityProvider();
  }

  get configured(): boolean {
    return this.name === 'openrouter' ? openrouterProvider.configured : geminiProvider.configured;
  }

  async requestStructuredEvidence(req: VisionProviderRequest): Promise<unknown | null> {
    const primaryName = this.name;
    const primary = primaryName === 'openrouter' ? openrouterProvider : geminiProvider;
    return primary.requestStructuredEvidence(req);
  }
}

export const securityVisionProvider = new CompositeSecurityVisionProvider();

export function getSecurityVisionProvider(): SecurityVisionProvider {
  return securityVisionProvider;
}
