import { readFile, writeFile } from 'node:fs/promises';
import { scanWebImage } from '../src/services/webScanService.js';
import { runGeminiUsageScope, completeGeminiUsage } from '../src/services/geminiUsage.js';
const [path, width, height, report] = process.argv.slice(2);
if (!path || !width || !height)
  throw new Error(
    'Usage: tsx scripts/smokeWebScan.ts prepared.jpg width height [report.json]. This calls the real configured provider.',
  );
const bytes = await readFile(path);
const scanId = 'web-smoke-' + Date.now();
const start = performance.now();
const controller = new AbortController();
const result = await runGeminiUsageScope('web-service-smoke', scanId, () =>
  scanWebImage(
    {
      imageBase64: bytes.toString('base64'),
      width: Number(width),
      height: Number(height),
      mimeType: 'image/jpeg',
    },
    scanId,
    controller.signal,
  ),
);
const usage = completeGeminiUsage('web-service-smoke', scanId);
const value = {
  result,
  usage,
  elapsedMs: Math.round(performance.now() - start),
  image: { width: Number(width), height: Number(height), bytes: bytes.length },
  scope: 'One genuine dataset image; not a physical-device or authenticity-accuracy benchmark.',
};
console.info('[CurrencyAI Web Smoke]', {scanId,denomination:result.denomination,status:result.status,reasonCount:result.reasons.length,elapsedMs:value.elapsedMs,usage});
if (report) await writeFile(report, JSON.stringify(value, null, 2) + '\n');
