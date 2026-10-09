import { describe, it, expect } from 'vitest';
import { resultSchema, resultSpeech, statusLabel } from '../lib/contracts';
import { validateImage, analysisDimensions } from '../lib/image';
import { ScanRequestOwner } from '../lib/scanRequest';
const result = {
  scanId: 'test-1',
  denomination: 500 as const,
  status: 'REAL' as const,
  reasons: ['Visible layout matches.'],
  limitations: [],
  message: 'Visual assessment.',
};
describe('result contracts', () => {
  it.each(['REAL', 'FAKE', 'SPECIMEN', 'UNABLE_TO_VERIFY', 'INVALID'] as const)(
    'preserves %s result and concise voice',
    (status) => {
      const value = resultSchema.parse({ ...result, status });
      expect(value.status).toBe(status);
      if (status === 'REAL' || status === 'FAKE')
        expect(resultSpeech(value)).toContain('Visible layout matches');
      expect(statusLabel(status)).toBe(status.replaceAll('_', ' '));
    },
  );
  it('never accepts ₹2000 as a supported denomination', () =>
    expect(resultSchema.safeParse({ ...result, denomination: 2000 }).success).toBe(false));
  it('unresolved amount cannot become REAL', () =>
    expect(resultSchema.parse({ ...result, denomination: null }).status).toBe('UNABLE_TO_VERIFY'));
  it('preserves full long evidence', () => {
    const reason = 'A complete evidence sentence with visible text. '.repeat(50);
    expect(resultSchema.parse({ ...result, reasons: [reason] }).reasons[0]).toBe(reason);
  });
  it('rejects internal/raw response as a result', () =>
    expect(resultSchema.safeParse({ token: 'private' }).success).toBe(false));
});
describe('image preparation contract', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (type) =>
    expect(() => validateImage({ type, size: 5000 })).not.toThrow(),
  );
  it.each(['image/heic','image/heif','application/pdf'])('accepts supported upload %s', (type) => expect(()=>validateImage({type,size:5000})).not.toThrow());
  it.each(['image/svg+xml', 'application/x-msdownload'])('rejects %s', (type) =>
    expect(() => validateImage({ type, size: 5000 })).toThrow(),
  );
  it('bounds file size', () =>
    expect(() => validateImage({ type: 'image/jpeg', size: 13 * 1024 * 1024 })).toThrow());
  it('does not make notes square or upscale', () => {
    expect(analysisDimensions(2700, 1200)).toEqual({ width: 1280, height: 569 });
    expect(analysisDimensions(600, 300)).toEqual({ width: 600, height: 300 });
  });
  it('rejects unusable dimensions', () => expect(() => analysisDimensions(100, 300)).toThrow());
});
describe('scan ownership', () => {
  it('cancels a stale request before starting the next', () => {
    const owner = new ScanRequestOwner();
    const a = owner.begin('a');
    const b = owner.begin('b');
    expect(a.aborted).toBe(true);
    expect(b.aborted).toBe(false);
    expect(owner.owns('a')).toBe(false);
    expect(owner.owns('b')).toBe(true);
  });
  it('scan another invalidates all late responses', () => {
    const owner = new ScanRequestOwner();
    const signal = owner.begin('old');
    owner.cancel();
    expect(signal.aborted).toBe(true);
    expect(owner.owns('old')).toBe(false);
  });
});
