export const DOTS_FREE_MODEL = 'dots-studio/dots-3-note-preview:free';

/** Provider transport settings only; never change CurrencyAI's evidence rules. */
export function buildOpenRouterModelOptions(model: string) {
  return {
    provider: {
      require_parameters: true,
      ...(model.endsWith(':free') ? { max_price: { prompt: 0, completion: 0 } } : {}),
    },
    // OpenRouter documents enabled:false for models with optional reasoning.
    ...(model === DOTS_FREE_MODEL ? { reasoning: { enabled: false } } : {}),
  };
}
