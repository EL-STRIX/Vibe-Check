// server.js - Zero-dependency Local Dev Server
// Runs both the static frontend and the /api/vibe serverless function locally.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import handler from './api/vibe.js';

const PORT = process.env.PORT || 3000;
const ROOT_DIR = path.resolve(process.cwd());

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

export function resolveSafeStaticPath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname || '/');
  } catch (_) {
    return null;
  }

  const reqPath = (decoded === '/' || decoded === '') ? '/index.html' : decoded;
  if (reqPath.includes('\\')) {
    return null;
  }
  const segments = reqPath.split('/').filter(Boolean);
  if (segments.some(seg => seg.startsWith('.'))) {
    return null;
  }

  const resolved = path.resolve(ROOT_DIR, '.' + (reqPath.startsWith('/') ? reqPath : '/' + reqPath));
  const rel = path.relative(ROOT_DIR, resolved);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return resolved;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);

  // Route serverless API requests
  if (urlObj.pathname === '/api/vibe') {
    return handler(req, res);
  }

  // Block traversal and dotfiles (.env, .env.local, .git, etc.)
  const filePath = resolveSafeStaticPath(urlObj.pathname);
  if (!filePath) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not Found');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });
    res.end(data);
  });
});

const isMain = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  server.listen(PORT, () => {
    console.log(`\n==============================================`);
    console.log(` GitHub Vibe Check is running locally!`);
    console.log(` Open in browser: http://localhost:${PORT}`);
    console.log(`==============================================\n`);
  });
}

export default server;
