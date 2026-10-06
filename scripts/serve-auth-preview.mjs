import { createServer } from 'node:http';
// Loopback only; this HTML mounts the actual RN auth components through Metro.
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CurrencyAI auth preview</title><style>html,body,#root{margin:0;width:100%;height:100%;background:#0B1110}#root{display:flex;flex:1}</style></head><body><div id="root"></div><script src="http://localhost:8081/scripts/auth-preview.bundle?platform=web&dev=true&hot=false&lazy=false"></script></body></html>`;
createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}).listen(8082, '127.0.0.1', () =>
  console.info('Auth preview: http://localhost:8082/auth/welcome'),
);
