import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';

const repoRoot = process.cwd();
const tmpRoot = path.join(repoRoot, '.tmp', 'smoke-copy');
const bin = path.join(repoRoot, 'bin', 'tiptap-editor.js');
const targetPath = 'src/components/TiptapEditor';

function run(args, options = {}) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    ...options,
  });
  return result;
}

fs.rmSync(tmpRoot, { recursive: true, force: true });
fs.mkdirSync(tmpRoot, { recursive: true });
fs.writeFileSync(path.join(tmpRoot, 'package.json'), JSON.stringify({ type: 'module' }, null, 2));

const dryRun = run(['add', '--cwd', tmpRoot, '--path', targetPath, '--dry-run']);
if (dryRun.status !== 0) throw new Error(`dry-run failed:\n${dryRun.stderr}\n${dryRun.stdout}`);
if (fs.existsSync(path.join(tmpRoot, targetPath))) throw new Error('dry-run wrote files unexpectedly.');

const copy = run(['add', '--cwd', tmpRoot, '--path', targetPath]);
if (copy.status !== 0) throw new Error(`copy failed:\n${copy.stderr}\n${copy.stdout}`);
for (const file of ['TiptapEditor.tsx', 'TiptapEditor.css', 'types.ts', 'extensions.ts', 'index.ts']) {
  const fullPath = path.join(tmpRoot, targetPath, file);
  if (!fs.existsSync(fullPath)) throw new Error(`copied file missing: ${file}`);
}

const conflict = run(['add', '--cwd', tmpRoot, '--path', targetPath]);
if (conflict.status === 0) throw new Error('copy without --overwrite should fail when files exist.');

const overwrite = run(['add', '--cwd', tmpRoot, '--path', targetPath, '--overwrite']);
if (overwrite.status !== 0) throw new Error(`overwrite failed:\n${overwrite.stderr}\n${overwrite.stdout}`);

const outsideRoot = path.join(repoRoot, '.tmp', 'smoke-copy-outside');
fs.rmSync(outsideRoot, { recursive: true, force: true });
fs.mkdirSync(outsideRoot, { recursive: true });
const symlinkPath = path.join(tmpRoot, 'linked-outside');
fs.rmSync(symlinkPath, { recursive: true, force: true });
fs.symlinkSync(outsideRoot, symlinkPath, 'dir');
const symlinkEscape = run(['add', '--cwd', tmpRoot, '--path', 'linked-outside/TiptapEditor', '--overwrite']);
if (symlinkEscape.status === 0) throw new Error('copy through symlink should fail.');
if (fs.existsSync(path.join(outsideRoot, 'TiptapEditor'))) throw new Error('symlink escape wrote outside cwd.');

console.log('[smoke-copy] dry-run, copy, conflict, overwrite, symlink guard validated.');
