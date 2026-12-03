import express from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
const ROOT_DIR = process.cwd();
const BENCH_RESULTS_PATH = path.resolve(ROOT_DIR, 'bench/results.json');
const BOOT_CLASSES_DIR = path.resolve(ROOT_DIR, 'bench/boot-classes');
const APP_CLASSES_DIR = path.resolve(ROOT_DIR, 'bench/app-classes');

let activeRunPromise: Promise<Record<string, unknown>> | null = null;

async function runJvmBenchmark(mode: 'fast' | 'full'): Promise<Record<string, unknown>> {
  const args = [
    '-Xms512m',
    '-Xmx512m',
    '-XX:+AlwaysPreTouch',
    `--patch-module=java.base=${BOOT_CLASSES_DIR}`,
    '--add-exports=java.base/jvmbench.boot=ALL-UNNAMED',
    '-cp',
    APP_CLASSES_DIR,
    'jvmbench.JvmMemoryAccessBench',
    mode,
  ];

  const { stdout } = await execFileAsync('java', args, {
    cwd: ROOT_DIR,
    timeout: 90_000,
    maxBuffer: 8 * 1024 * 1024,
  });

  const parsed = JSON.parse(stdout) as Record<string, unknown>;
  parsed.ranAt = new Date().toISOString();
  fs.writeFileSync(BENCH_RESULTS_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
  return parsed;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  app.get('/api/benchmark/latest', (_req, res) => {
    try {
      if (!fs.existsSync(BENCH_RESULTS_PATH)) {
        res.status(404).json({ error: 'No benchmark results available yet.' });
        return;
      }
      const raw = fs.readFileSync(BENCH_RESULTS_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed.ranAt) {
        const stat = fs.statSync(BENCH_RESULTS_PATH);
        parsed.ranAt = stat.mtime.toISOString();
      }
      res.json(parsed);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load benchmark results.',
      });
    }
  });

  app.post('/api/benchmark/run', async (req, res) => {
    const requestedMode = req.body?.mode === 'full' ? 'full' : 'fast';

    if (activeRunPromise) {
      try {
        const result = await activeRunPromise;
        res.json(result);
        return;
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Active JVM benchmark failed.',
        });
        return;
      }
    }

    activeRunPromise = runJvmBenchmark(requestedMode);
    try {
      const result = await activeRunPromise;
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? `JVM 执行失败: ${err.message}`
            : 'JVM benchmark execution failed.',
      });
    } finally {
      activeRunPromise = null;
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
