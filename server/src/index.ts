import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOmniMonyServer } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.OMNIMONY_PORT || process.env.PORT || 8787);
const host = process.env.OMNIMONY_HOST || '0.0.0.0';
const dataDir = process.env.OMNIMONY_DATA_DIR || path.resolve(__dirname, '../../data');
const webDistDir = process.env.OMNIMONY_WEB_DIST || path.resolve(__dirname, '../../web/dist');

const ctx = createOmniMonyServer({ dataDir, webDistDir });

ctx.server.listen(port, host, () => {
  console.log(`[OmniMony] Control plane listening on http://${host}:${port}`);
  console.log(`[OmniMony] Data dir: ${dataDir}`);
  console.log(`[OmniMony] Web UI dir: ${webDistDir}`);
});

const shutdown = async () => {
  console.log('[OmniMony] Shutting down...');
  await ctx.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
