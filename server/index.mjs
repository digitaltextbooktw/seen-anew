import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { readConfig } from './config.mjs';
import { createApp } from './app.mjs';

let config;
try { config = readConfig(); }
catch (error) { console.error(error.message); process.exit(1); }
mkdirSync(dirname(config.dbPath), { recursive: true, mode: 0o700 });
const { server, ledger } = await createApp(config);
// Bind loopback only. Production must use a TLS reverse proxy on this machine.
server.listen(config.port, '127.0.0.1', () => console.log(`像什麼：${config.origin}；AI ${config.enabled ? '已啟用' : '關閉'}`));
const stop = () => {
  server.close(() => { ledger.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
