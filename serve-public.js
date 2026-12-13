const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname; // tool root: has app/dist/, public/, and data/
const appDist = path.join(root, 'app', 'dist');
const useV2 = fs.existsSync(path.join(appDist, 'index.html'));

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function safeResolve(baseDir, relPath) {
  const clean = relPath.replace(/^\/+/, '');
  const fp = path.resolve(baseDir, clean);
  if (fp !== baseDir && !fp.startsWith(baseDir + path.sep)) return null;
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) return null;
  return fp;
}

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  let fp = null;
  if (p === '/') {
    fp = useV2 ? safeResolve(appDist, 'index.html') : safeResolve(root, 'public/index.html');
  } else if (p === '/legacy') {
    fp = safeResolve(root, 'public/index.html');
  } else {
    if (useV2 && !p.startsWith('/data/') && !p.startsWith('/public/')) {
      fp = safeResolve(appDist, p);
    }
    if (!fp) {
      fp = safeResolve(root, p);
    }
  }

  if (!fp) {
    res.writeHead(404);
    res.end('not found');
    return;
  }

  const ext = path.extname(fp).toLowerCase();
  res.writeHead(200, {
    'Content-Type': mime[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(fp).pipe(res);
});

module.exports = server;
if (require.main === module) {
  server.listen(9090, '127.0.0.1', () => {
    console.log(`map viewer (${useV2 ? 'v2 app/dist' : 'legacy public'}) at http://127.0.0.1:9090`);
  });
}
