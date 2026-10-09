import type { VoiceAction } from './voiceCommands';

type Handler = (action: VoiceAction) => string | null;
let activeHandler: Handler | null = null;
let globalHandler: Handler | null = null;
let pendingAction: VoiceAction | null = null;

/** Only the currently focused screen registers an action handler. */
export function registerVoiceActionHandler(handler: Handler) {
  activeHandler = handler;
  if (pendingAction) {
    const action = pendingAction;
    const result = handler(action);
    if (result !== null) pendingAction = null;
  }
  return () => {
    if (activeHandler === handler) activeHandler = null;
  };
}

/** App-wide preference actions are a fallback for the focused page's actions. */
export function registerGlobalVoiceActionHandler(handler: Handler) {
  globalHandler = handler;
  return () => {
    if (globalHandler === handler) globalHandler = null;
  };
}

export function queueVoiceAction(action: VoiceAction) {
  pendingAction = action;
}

export function dispatchVoiceAction(action: VoiceAction) {
  return activeHandler?.(action) ?? globalHandler?.(action) ?? null;
}
