import { voiceRouter } from './voiceNavigation';
import { dispatchVoiceAction, queueVoiceAction } from './voiceCommandActions';
import { voiceGuidance } from './VoiceAssistantService';
import { parseVoiceIntent } from './voiceCommands';
import type { VoiceAction } from './voiceCommands';

export function executeVoiceCommand(transcript: string, currentRoute: string) {
  const intent = parseVoiceIntent(transcript);
  if (!intent) return { handled: false, message: 'I did not recognize that. Say scan currency, capture, analyze, home, history, profile, settings, or customer care.' };

  if (intent.type === 'navigate') {
    if (currentRoute === intent.route || (intent.route === '/(tabs)/home' && currentRoute === '/'))
      return { handled: true, message: 'You are already on that page.' };
    voiceRouter.push(intent.route as never);
    return { handled: true, message: `Opening ${intent.route === '/scan/camera' ? 'scan currency' : intent.route.replace('/(tabs)/', '').replaceAll('-', ' ')}.` };
  }

  if (intent.action === 'go-back') {
    if (voiceRouter.canGoBack()) {
      voiceRouter.back();
      return { handled: true, message: 'Going back.' };
    }
    voiceRouter.replace('/(tabs)/home' as never);
    return { handled: true, message: 'Opening home.' };
  }
  if (intent.action === 'read-screen') {
    voiceGuidance.repeatCurrent();
    return { handled: true, message: 'Repeating this screen’s guidance.' };
  }

  const actionRoutes: Partial<Record<VoiceAction, string>> = {
    capture: '/scan/camera', 'hands-free-capture': '/scan/camera', 'cancel-countdown': '/scan/camera',
    analyze: '/scan/camera', retake: '/scan/camera', 'toggle-flash': '/scan/camera', 'allow-camera': '/scan/camera',
    'refresh-history': '/(tabs)/history', 'request-delete-history': '/(tabs)/history',
    'confirm-delete-history': '/(tabs)/history', 'cancel-delete-history': '/(tabs)/history',
    'send-question': '/customer-care', 'create-support-ticket': '/customer-care',
  };
  const targetRoute = actionRoutes[intent.action];
  if (targetRoute && currentRoute !== targetRoute) {
    queueVoiceAction(intent.action);
    voiceRouter.push(targetRoute as never);
    return { handled: true, message: `Opening ${targetRoute === '/scan/camera' ? 'the camera' : targetRoute.includes('history') ? 'scan history' : 'customer care'}. I will continue your command when the page is ready.` };
  }

  const message = dispatchVoiceAction(intent.action);
  if (message === null && targetRoute) queueVoiceAction(intent.action);
  return message
    ? { handled: true, message }
    : { handled: false, message: `${intent.action.replaceAll('-', ' ')} is available when its screen is open. Say scan currency first for camera commands.` };
}
