const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname; // tool root: has app/dist/, public/, and data/
const appDist = path.join(root, 'app', 'dist');
const publicDir = path.join(root, 'public');
const stateJsonPath = path.join(root, 'data', 'mysekai-state.json');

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
  const resolvedBase = path.resolve(baseDir);
  const fp = path.resolve(resolvedBase, clean);
  if (fp !== resolvedBase && !fp.startsWith(resolvedBase + path.sep)) return null;
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) return null;
  const realBase = fs.realpathSync(resolvedBase);
  const realFp = fs.realpathSync(fp);
  if (realFp !== realBase && !realFp.startsWith(realBase + path.sep)) return null;
  return realFp;
}

const server = http.createServer((req, res) => {
  let p;
  try {
    p = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    res.writeHead(400);
    res.end('bad request');
    return;
  }
  if (p === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  let fp = null;
  if (p === '/') {
    fp = safeResolve(appDist, 'index.html');
  } else if (p === '/data/mysekai-state.json') {
    if (fs.existsSync(stateJsonPath) && fs.statSync(stateJsonPath).isFile()) {
      fp = stateJsonPath;
    }
  } else if (p.startsWith('/public/')) {
    fp = safeResolve(publicDir, p.slice('/public/'.length));
  } else if (!p.startsWith('/data/')) {
    fp = safeResolve(appDist, p);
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
    console.log('map viewer (v2 app/dist) at http://127.0.0.1:9090');
  });
}
