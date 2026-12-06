import assert from 'node:assert/strict';
import { createApp } from '../dist/app.js';
import { WorkspaceStore } from '../dist/workspaceStore.js';

const STUDENT_COUNT = 55;
const CYCLES_PER_STUDENT = 5;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  const store = new WorkspaceStore();
  const { app } = createApp({ store });
  const server = app.listen(0, '127.0.0.1', 1024);
  await new Promise((resolve) => server.once('listening', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  console.log('Load test server bound:', baseUrl);

  const latencies = [];
  let totalRequests = 0;
  let failures = 0;

  async function timedFetch(url, init) {
    const start = performance.now();
    let res;
    try {
      res = await fetch(url, init);
    } catch (err) {
      throw new Error(`Fetch failed at request #${totalRequests + 1} (${url}): ${err?.cause?.code || err?.message}`);
    }
    const elapsed = performance.now() - start;
    latencies.push(elapsed);
    totalRequests++;
    if (!res.ok) {
      failures++;
      throw new Error(`HTTP ${res.status} on ${url}`);
    }
    await res.text();
  }

  async function simulateStudent(studentIndex) {
    // Stagger initial connection by 5ms per student so Windows loopback SYN backlog isn't saturated in 1 tick
    await new Promise((r) => setTimeout(r, studentIndex * 5));
    const id = `student-${String(studentIndex + 1).padStart(2, '0')}`;
    for (let cycle = 1; cycle <= CYCLES_PER_STUDENT; cycle++) {
      const files = {
        'index.html': `<!doctype html><html><head><link rel="stylesheet" href="css/style.css"></head><body><h1>Student ${id} v${cycle}</h1><script type="module" src="js/app.js"></script></body></html>`,
        'css/style.css': `body { font-family: sans-serif; padding: ${cycle * 4}px; }`,
        'js/app.js': `import { greet } from './utils.js'; console.log(greet('${id}', ${cycle}));`,
        'js/utils.js': `export const greet = (s, c) => s + ':' + c;`,
        'data/sample.json': JSON.stringify({ student: id, cycle }),
      };

      await timedFetch(`${baseUrl}/api/workspace/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files }),
      });

      await Promise.all([
        timedFetch(`${baseUrl}/preview/${id}/index.html`),
        timedFetch(`${baseUrl}/preview/${id}/css/style.css`),
        timedFetch(`${baseUrl}/preview/${id}/js/app.js`),
        timedFetch(`${baseUrl}/preview/${id}/js/utils.js`),
        timedFetch(`${baseUrl}/preview/${id}/data/sample.json`),
      ]);
    }
  }

  const wallStart = performance.now();
  await Promise.all(
    Array.from({ length: STUDENT_COUNT }, (_, i) => simulateStudent(i))
  );
  const wallMs = Math.round(performance.now() - wallStart);

  latencies.sort((a, b) => a - b);
  const stats = store.getStats();

  console.log('=== 55-Student Concurrent Load Test ===');
  console.log(`Students simulated : ${STUDENT_COUNT}`);
  console.log(`Total HTTP requests: ${totalRequests}`);
  console.log(`Failed requests    : ${failures}`);
  console.log(`Active workspaces  : ${stats.activeWorkspaces}`);
  console.log(`Total stored bytes : ${(stats.totalBytes / 1024).toFixed(1)} KB`);
  console.log(`Total wall time    : ${wallMs} ms`);
  console.log(`p50 latency        : ${percentile(latencies, 50).toFixed(2)} ms`);
  console.log(`p95 latency        : ${percentile(latencies, 95).toFixed(2)} ms`);
  console.log(`max latency        : ${latencies[latencies.length - 1].toFixed(2)} ms`);

  assert.equal(failures, 0);
  assert.equal(stats.activeWorkspaces, STUDENT_COUNT);

  await new Promise((resolve) => server.close(resolve));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
