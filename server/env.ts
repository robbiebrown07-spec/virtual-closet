import fs from 'node:fs';
import path from 'node:path';

let loaded = false;
let runtimeGeminiKey: string | null = null;

export function loadServerEnv(): void {
  if (loaded) return;
  loaded = true;

  for (const filename of ['.env.local', '.env']) {
    const fullPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

export function getGeminiApiKey(): string {
  loadServerEnv();
  return (runtimeGeminiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
}

export function setRuntimeGeminiApiKey(key: string): void {
  loadServerEnv();
  runtimeGeminiKey = key.trim();
  // Persist to .env.local safely without touching git-tracked files
  const envLocalPath = path.resolve(process.cwd(), '.env.local');
  let lines: string[] = [];
  if (fs.existsSync(envLocalPath)) {
    lines = fs
      .readFileSync(envLocalPath, 'utf8')
      .split(/\r?\n/)
      .filter((l) => !l.trim().startsWith('GEMINI_API_KEY='));
  }
  lines.unshift(`GEMINI_API_KEY=${runtimeGeminiKey}`);
  fs.writeFileSync(envLocalPath, lines.filter(Boolean).join('\n') + '\n', 'utf8');
}

export function getStudioPythonBin(): string {
  loadServerEnv();
  const configured = process.env.STUDIO_PYTHON_BIN ?? '/home/antigravity/.venv-studio/bin/python';
  if (fs.existsSync(configured)) return configured;
  return 'python3';
}
