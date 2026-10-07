import { getActiveSecurityProvider, orderedProvidersEnabled } from '../../config/env.js';
import { AIProviderManager } from './aiProviderManager.js';
import { GeminiSecurityProvider } from './geminiProvider.js';
import { OpenRouterSecurityProvider } from './openrouterProvider.js';
import type { SecurityVisionProvider, VisionProviderRequest } from './types.js';

const geminiProvider = new GeminiSecurityProvider();
const openrouterProvider = new OpenRouterSecurityProvider();
const manager = new AIProviderManager();

export class CompositeSecurityVisionProvider implements SecurityVisionProvider {
  get name(): 'openrouter' | 'gemini' {
    return getActiveSecurityProvider();
  }

  get configured(): boolean {
    if (orderedProvidersEnabled()) return manager.configured;
    return this.name === 'openrouter' ? openrouterProvider.configured : geminiProvider.configured;
  }

  async requestStructuredEvidence(req: VisionProviderRequest): Promise<unknown | null> {
    if (orderedProvidersEnabled()) return manager.requestStructuredEvidence(req);
    const primaryName = this.name;
    const primary = primaryName === 'openrouter' ? openrouterProvider : geminiProvider;
    return primary.requestStructuredEvidence(req);
  }
}

export const securityVisionProvider = new CompositeSecurityVisionProvider();

export function getSecurityVisionProvider(): SecurityVisionProvider {
  return securityVisionProvider;
}
