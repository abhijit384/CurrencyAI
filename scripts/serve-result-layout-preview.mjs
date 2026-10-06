import { createServer } from 'node:http';

// Loopback-only preview of the actual result card. Uses the existing Metro process.
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CurrencyAI result layout preview</title><style>html,body,#root{margin:0;width:100%;height:100%;background:#07110D}#root{display:flex;flex:1}</style></head><body><div id="root"></div><script src="http://localhost:8081/scripts/result-layout-preview.bundle?platform=web&dev=true&hot=false&lazy=false"></script></body></html>`;
createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}).listen(8093, '127.0.0.1', () => console.info('Result preview: http://localhost:8093'));
