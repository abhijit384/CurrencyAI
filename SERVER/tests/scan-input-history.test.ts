import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import {
  hasOverlappingNoteOutline,
  noteRegions,
  MULTIPLE_NOTE_MESSAGE,
} from '../src/services/noteRegions.js';
import { scanWebImage } from '../src/services/webScanService.js';
import * as denomination from '../src/services/denominationEvidenceService.js';
import { rememberWebResult, saveWebResult } from '../src/services/webResultStore.js';
import { historyRepository } from '../src/repositories/historyRepository.js';
import { createApp } from '../src/app/createApp.js';
import { accessToken } from './fixtures/accessToken.js';
function pixels(count = 2) {
  const image = new Uint8Array(160 * 160 * 3).fill(250);
  for (let n = 0; n < count; n++)
    for (let y = 15 + n * 65; y < 55 + n * 65; y++)
      for (let x = 20; x < 140; x++) for (let c = 0; c < 3; c++) image[(y * 160 + x) * 3 + c] = 100;
  return image;
}
function overlappingNotePixels() {
  const image = new Uint8Array(160 * 160 * 3).fill(250);
  for (const [left, top] of [
    [20, 50] as const,
    [30, 30] as const,
  ])
    for (let y = top; y < top + 40; y++)
      for (let x = left; x < left + 120; x++)
        for (let c = 0; c < 3; c++) image[(y * 160 + x) * 3 + c] = 100;
  return image;
}
afterEach(() => vi.restoreAllMocks());
describe('local one-note input safeguards', () => {
  it('detects separated plausible note rectangles and leaves single/no regions alone', () => {
    expect(noteRegions(pixels(), 160, 160, 3)).toHaveLength(2);
    expect(noteRegions(pixels(1), 160, 160, 3)).toHaveLength(1);
    expect(noteRegions(pixels(0), 160, 160, 3)).toHaveLength(0);
    expect(noteRegions(new Uint8Array(2), 160, 160, 3)).toEqual([]);
  });
  it('detects an overlapping pair from the stepped outer edges without flagging one note', () => {
    const single = pixels(1);
    expect(hasOverlappingNoteOutline(single, 160, 160, 3)).toBe(false);
    expect(noteRegions(overlappingNotePixels(), 160, 160, 3)).toHaveLength(0);
    expect(hasOverlappingNoteOutline(overlappingNotePixels(), 160, 160, 3)).toBe(true);
  });
  it('returns MULTIPLE_NOTES before a cloud request', async () => {
    const provider = vi.spyOn(denomination, 'analyzeDenominationEvidence');
    const encoded = await sharp(pixels(), { raw: { width: 160, height: 160, channels: 3 } })
      .jpeg()
      .toBuffer();
    const result = await scanWebImage(
      { imageBase64: encoded.toString('base64'), width: 160, height: 160 },
      'multiple-fixture',
      new AbortController().signal,
    );
    expect(result).toMatchObject({
      status: 'MULTIPLE_NOTES',
      denomination: null,
      message: MULTIPLE_NOTE_MESSAGE,
    });
    expect(provider).not.toHaveBeenCalled();
  });
});
describe('explicit history persistence', () => {
  it.each(['UNABLE_TO_VERIFY', 'MULTIPLE_NOTES', 'INVALID'] as const)(
    'never saves %s even on manual request',
    async (status) => {
      const create = vi.spyOn(historyRepository, 'create');
      rememberWebResult('reference-user', {
        scanId: 'reference-' + status,
        status,
        denomination: status === 'UNABLE_TO_VERIFY' ? 500 : null,
        reasons: [],
        limitations: [],
        message: 'Not verified',
      });
      await expect(saveWebResult('reference-user', 'reference-' + status)).rejects.toThrow(
        'RESULT_NOT_ELIGIBLE',
      );
      expect(create).not.toHaveBeenCalled();
    },
  );
  it('keeps concurrent saves idempotent and retryable after a database failure', async () => {
    const create = vi
      .spyOn(historyRepository, 'create')
      .mockRejectedValueOnce(new Error('database down'))
      .mockResolvedValue('00000000-0000-0000-0000-000000000001');
    rememberWebResult('save-user', {
      scanId: 'save-lock',
      status: 'REAL',
      denomination: 100,
      reasons: ['Visible text matches.'],
      limitations: [],
      message: 'Visual assessment',
    });
    await expect(saveWebResult('save-user', 'save-lock')).rejects.toThrow('database down');
    expect(
      await Promise.all([
        saveWebResult('save-user', 'save-lock'),
        saveWebResult('save-user', 'save-lock'),
      ]),
    ).toEqual(['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001']);
    expect(create).toHaveBeenCalledTimes(2);
  });
  it('cannot save another user result or client-supplied assessment', async () => {
    const res = await request(createApp())
      .post('/web/history')
      .set('Authorization', 'Bearer ' + accessToken('private-user'))
      .send({ scanId: 'not-owned' });
    expect(res.status).toBe(409);
    const forged = await request(createApp())
      .post('/web/history')
      .set('Authorization', 'Bearer ' + accessToken('private-user'))
      .send({ scanId: 'forged', status: 'REAL', denomination: 500 });
    expect(forged.status).toBe(400);
  });
});
