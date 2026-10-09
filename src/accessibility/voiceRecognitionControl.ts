type Controller = { setPaused: (reason: string, paused: boolean) => void };
let controller: Controller | null = null;

export function registerVoiceRecognitionController(value: Controller) {
  controller = value;
  return () => {
    if (controller === value) controller = null;
  };
}

export function pauseVoiceRecognition(reason: string) {
  controller?.setPaused(reason, true);
}

export function resumeVoiceRecognition(reason: string) {
  controller?.setPaused(reason, false);
}
