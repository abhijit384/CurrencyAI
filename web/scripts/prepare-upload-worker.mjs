import { copyFile } from 'node:fs/promises';
// Always ship the worker from exactly the installed PDF.js version.
await copyFile(new URL('../node_modules/pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), new URL('../public/pdf.worker.min.mjs',import.meta.url));
