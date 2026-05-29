
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const PORT = 4200;
const MIME = {
  '.html':'text/html','.htm':'text/html','.css':'text/css',
  '.js':'text/javascript','.mjs':'text/javascript','.cjs':'text/javascript',
  '.json':'application/json','.svg':'image/svg+xml','.png':'image/png',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif',
  '.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2',
  '.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm',
};
http.createServer((req, res) => {
  let url = req.url.split('?')[0];
  if (url === '/' || url === '') url = '/index.html';
  // Strip any base-path prefix that may be injected
  const file = path.join(ROOT, url);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }
  const ext = path.extname(file).toLowerCase();
  try {
    const data = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    try {
      const data = fs.readFileSync(path.join(ROOT, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html', 'Access-Control-Allow-Origin': '*' });
      res.end(data);
    } catch { res.writeHead(404); res.end('Not found'); }
  }
}).listen(PORT, '0.0.0.0', () => {
  console.log('  ➜  Local:   http://localhost:' + PORT + '/');
  console.log('✅ Static server ready');
});
