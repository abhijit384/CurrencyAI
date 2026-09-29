export interface VoiceCommandService { readonly available: boolean; start(): Promise<void>; stop(): Promise<void>; }
export class UnavailableVoiceCommandService implements VoiceCommandService { readonly available = false; async start() { throw new Error('VOICE_RECOGNITION_UNAVAILABLE'); } async stop() {} }
