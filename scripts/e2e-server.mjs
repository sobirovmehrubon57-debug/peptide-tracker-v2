import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 4173;
const API_ORIGIN = 'https://api.e2e.invalid';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || '/', 'http://127.0.0.1:' + PORT);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/js/runtime-config.js') {
      response.writeHead(200, {
        'content-type': MIME['.js'],
        'cache-control': 'no-store'
      });
      response.end('window.PT_RUNTIME_CONFIG = Object.freeze({ environment: "e2e", apiOrigin: ' + JSON.stringify(API_ORIGIN) + ' });');
      return;
    }
    if (pathname === '/') pathname = '/index.html';
    const file = resolve(ROOT, '.' + pathname);
    if (file !== ROOT && !file.startsWith(ROOT + sep)) {
      response.writeHead(403);
      response.end('forbidden');
      return;
    }
    const body = await readFile(file);
    response.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  process.stdout.write('E2E static server listening on http://127.0.0.1:' + PORT + '; API mock origin ' + API_ORIGIN + '\n');
});
