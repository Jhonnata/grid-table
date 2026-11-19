import {createServer} from 'node:http';
import {spawnSync} from 'node:child_process';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Low} from 'lowdb';
import {JSONFile} from 'lowdb/node';
import {createApp} from 'json-server/lib/app.js';
import {NormalizedAdapter} from 'json-server/lib/adapters/normalized-adapter.js';
import {createPricingHandler} from './pricing-api.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const file = resolve(process.env.GRID_DB_FILE || resolve(root, 'db.json'));
const seed = spawnSync(process.execPath, [resolve(root, 'seed.mjs'), '--if-missing'], {stdio: 'inherit', env: process.env});
if (seed.status !== 0) process.exit(seed.status ?? 1);

// Keep one authoritative in-memory state. The beta CLI's file watcher can read
// an older snapshot during concurrent POST/PATCH writes and replace db.data.
const db = new Low(new NormalizedAdapter(new JSONFile(file)), {});
await db.read();
const app = createApp(db);
const pricing = createPricingHandler(db);
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const localUrl = value => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && localHosts.has(url.hostname);
  } catch { return false; }
};
const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (!localUrl(`http://${request.headers.host || ''}`) || (origin && !localUrl(origin))) {
    response.writeHead(403, {'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff'});
    response.end(JSON.stringify({message: 'A API de demonstração aceita apenas acesso local.'}));
    return;
  }
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (await pricing(request, response)) return;
  app.attach(request, response);
});
const port = Number(process.env.GRID_API_PORT || 3000);
server.listen(port, '127.0.0.1', () => console.log(`Grid demo API: http://localhost:${port} (loopback only)\nDatabase: ${file}`));
