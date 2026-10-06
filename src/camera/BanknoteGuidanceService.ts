import { voiceGuidance } from '@/accessibility/VoiceAssistantService';
import type { VoiceOwner } from '@/accessibility/VoiceGuidanceManager';
import { haptics } from '@/accessibility/haptics';
import { SCAN_GUIDANCE } from './GuideGeometry';
/** Ready for a measured boundary detector. Directional events require real measurements;
 * no timers or fabricated "entire note detected" events are emitted by the current camera.
 */
export class BanknoteGuidanceService {
  private lastAt = 0;
  private last: keyof typeof SCAN_GUIDANCE | null = null;
  announce(
    owner: VoiceOwner,
    event: keyof typeof SCAN_GUIDANCE,
    preferences: { voiceGuidance: boolean; haptics: boolean },
    measured: boolean,
  ) {
    if (!voiceGuidance.isCurrent(owner)) return;
    if (!measured && event !== 'frame' && event !== 'steady') return;
    const now = Date.now();
    if (event === this.last && now - this.lastAt < 3000) return;
    this.last = event;
    this.lastAt = now;
    if (preferences.voiceGuidance)
      voiceGuidance.speak(owner, {
        key: event,
        text: SCAN_GUIDANCE[event],
        category: 'CAMERA_GUIDANCE',
        priority: 'GUIDANCE',
      });
    if (event === 'complete' || event === 'detected') void haptics.confirm(preferences.haptics);
  }
}
export const banknoteGuidance = new BanknoteGuidanceService();
