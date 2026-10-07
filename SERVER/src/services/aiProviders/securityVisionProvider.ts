import { getActiveSecurityProvider } from '../../config/env.js';
import type { GeminiFailureCategory as EvidenceFailure } from '../geminiFailure.js';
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
    return openrouterProvider.configured || geminiProvider.configured;
  }

  async requestStructuredEvidence(req: VisionProviderRequest): Promise<unknown | null> {
    const primaryName = this.name;
    const primary = primaryName === 'openrouter' ? openrouterProvider : geminiProvider;
    const fallback = primaryName === 'openrouter' ? geminiProvider : openrouterProvider;

    let primaryFailure: EvidenceFailure | undefined;
    const interceptedOnFailure = (cat: EvidenceFailure) => {
      primaryFailure = cat;
      req.onFailure?.(cat);
    };

    const result = await primary.requestStructuredEvidence({
      ...req,
      onFailure: interceptedOnFailure,
    });

    if (result !== null) return result;

    // Check if fallback is viable for transient failures
    const isTransient =
      primaryFailure &&
      ['GEMINI_RATE_LIMITED', 'GEMINI_TEMPORARILY_UNAVAILABLE', 'GEMINI_TIMEOUT', 'GEMINI_NETWORK_ERROR'].includes(
        primaryFailure,
      );

    if (isTransient && fallback.configured && !req.signal?.aborted) {
      console.info('[CurrencyAI Provider Fallback]', {
        primary: primaryName,
        fallback: fallback.name,
        primaryFailure,
        scanId: req.trace?.scanId,
      });

      return await fallback.requestStructuredEvidence({
        ...req,
        options: {
          ...req.options,
          verifyCapability: false,
        },
      });
    }

    return null;
  }
}

export const securityVisionProvider = new CompositeSecurityVisionProvider();

export function getSecurityVisionProvider(): SecurityVisionProvider {
  return securityVisionProvider;
}
