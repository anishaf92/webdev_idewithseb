import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDistDir = path.resolve(__dirname, '../../client/dist');

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

const { app, store } = createApp({ clientDistDir });
store.startCleanupLoop();

const server = app.listen(port, host, 1024, () => {
  console.log(`Web Dev Sandbox Server listening on http://${host}:${port}`);
});

function shutdown(): void {
  store.stopCleanupLoop();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
