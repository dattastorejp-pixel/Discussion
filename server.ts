import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = __dirname;
const DIST_DIR = path.join(WORKSPACE_ROOT, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
  '.cache',
]);

const PREFERRED_ROOT_ORDER = [
  'README.md',
  'PROJECT_BRIEF.md',
  'TECHNICAL_RESEARCH.md',
  'EXPERIMENT_PLAN.md',
  'AI_STUDIO_HANDOFF.md',
  'DECISIONS.md',
  'Problem.md',
];

interface DocSummary {
  path: string;
  title: string;
  folder: string;
  excerpt: string;
  updatedAt: string;
  sizeBytes: number;
}

function extractTitle(content: string, relativePath: string): string {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^#\s+(.+?)\s*$/);
    if (match) {
      return match[1].trim();
    }
  }
  const base = path.posix.basename(relativePath, '.md');
  return base.replace(/[_-]+/g, ' ');
}

function extractExcerpt(content: string): string {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('|') && !line.startsWith('---'));
  const first = lines[0] ?? '';
  const cleaned = first.replace(/[*_`]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  return cleaned.length > 140 ? `${cleaned.slice(0, 137)}...` : cleaned;
}

async function discoverMarkdownPaths(dir: string, relativeDir = ''): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.md') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    const relPath = relativeDir ? path.posix.join(relativeDir, entry.name) : entry.name;

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }
      const nested = await discoverMarkdownPaths(fullPath, relPath);
      results.push(...nested);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      results.push(relPath);
    }
  }

  return results;
}

function sortDocPaths(paths: string[]): string[] {
  return [...paths].sort((a, b) => {
    const aDir = path.posix.dirname(a);
    const bDir = path.posix.dirname(b);
    const aIsRoot = aDir === '.';
    const bIsRoot = bDir === '.';

    if (aIsRoot && !bIsRoot) return -1;
    if (!aIsRoot && bIsRoot) return 1;

    if (aIsRoot && bIsRoot) {
      const aIndex = PREFERRED_ROOT_ORDER.indexOf(a);
      const bIndex = PREFERRED_ROOT_ORDER.indexOf(b);
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
    }

    return a.localeCompare(b, 'en', { sensitivity: 'base' });
  });
}

async function loadDocList(): Promise<DocSummary[]> {
  const paths = sortDocPaths(await discoverMarkdownPaths(WORKSPACE_ROOT));
  const docs: DocSummary[] = [];

  for (const relPath of paths) {
    const absPath = path.join(WORKSPACE_ROOT, ...relPath.split('/'));
    const [stat, content] = await Promise.all([
      fs.stat(absPath),
      fs.readFile(absPath, 'utf-8'),
    ]);
    const dir = path.posix.dirname(relPath);
    docs.push({
      path: relPath,
      title: extractTitle(content, relPath),
      folder: dir === '.' ? 'Overview' : dir,
      excerpt: extractExcerpt(content),
      updatedAt: stat.mtime.toISOString(),
      sizeBytes: stat.size,
    });
  }

  return docs;
}

function normalizeRequestedPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!trimmed || trimmed.includes('\0')) return null;
  const normalized = path.posix.normalize(trimmed);
  if (normalized.startsWith('..') || path.posix.isAbsolute(normalized)) return null;
  if (!normalized.toLowerCase().endsWith('.md')) return null;
  return normalized;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/docs', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const docs = await loadDocList();
      res.json({ docs });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/doc', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requested = normalizeRequestedPath(req.query.path);
      if (!requested) {
        res.status(400).json({ error: 'Invalid document path' });
        return;
      }

      const allowedPaths = new Set(await discoverMarkdownPaths(WORKSPACE_ROOT));
      if (!allowedPaths.has(requested)) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const absPath = path.join(WORKSPACE_ROOT, ...requested.split('/'));
      const [stat, content] = await Promise.all([
        fs.stat(absPath),
        fs.readFile(absPath, 'utf-8'),
      ]);
      const dir = path.posix.dirname(requested);

      res.json({
        path: requested,
        title: extractTitle(content, requested),
        folder: dir === '.' ? 'Overview' : dir,
        content,
        updatedAt: stat.mtime.toISOString(),
        sizeBytes: stat.size,
      });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server error]', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Research workspace listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
