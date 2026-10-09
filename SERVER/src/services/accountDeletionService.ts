import { database } from '../config/database.js';
import { userRepository } from '../repositories/userRepository.js';
import { otpRepository } from '../repositories/otpRepository.js';
import { otpService } from './otpService.js';

const fail = (status: number, code: string, message: string) =>
  Object.assign(new Error(message), { status, code });

export const accountDeletionService = {
  async request(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
    return otpService.create({ purpose: 'account_deletion', email: user.email, userId: user.id });
  },
  async confirm(userId: string, challengeId: string, code: string) {
    const saved = await otpRepository.find(challengeId);
    if (!saved || saved.purpose !== 'account_deletion' || saved.user_id !== userId)
      throw fail(400, 'OTP_INVALID', 'The verification code is invalid or has already been used.');
    await otpService.verify(challengeId, 'account_deletion', code);
    return database.transaction(async () => {
      const user = await userRepository.findById(userId);
      if (!user) throw fail(404, 'USER_NOT_FOUND', 'Account not found.');
      await userRepository.deleteById(userId);
      return { ok: true as const };
    });
  },
};
