#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packageRoot = path.resolve(__dirname, '..');
const templateRoot = path.join(packageRoot, 'templates', 'tiptap-editor');
const dependencyFile = path.join(templateRoot, 'dependencies.json');
const defaultTargetPath = path.join('src', 'components', 'TiptapEditor');
const templateFileAllowlist = [
  'TiptapEditor.tsx',
  'TiptapEditor.css',
  'types.ts',
  'extensions.ts',
  'index.ts',
];

function printHelp() {
  console.log(`tiptap-editor

Usage:
  tiptap-editor add [--cwd <path>] [--path <path>] [--dry-run] [--overwrite]

Options:
  --cwd <path>       Target project root. Defaults to current working directory.
  --path <path>      Destination folder relative to cwd. Defaults to ${defaultTargetPath}.
  --dry-run          Print files that would be copied without writing them.
  --overwrite        Replace existing files.
  -h, --help         Show this help.

Examples:
  npx --package git+ssh://git@github.com:<owner>/tiptap-editor.git tiptap-editor add
  tiptap-editor add --path src/components/editor/TiptapEditor
  tiptap-editor add --dry-run --overwrite
`);
}

function parseArgs(argv) {
  const args = [...argv];
  const command = args.shift();
  const options = {
    command,
    cwd: process.cwd(),
    targetPath: defaultTargetPath,
    dryRun: false,
    overwrite: false,
  };

  while (args.length > 0) {
    const arg = args.shift();
    switch (arg) {
      case '--cwd': {
        const value = args.shift();
        if (!value) throw new Error('--cwd requires a path.');
        options.cwd = path.resolve(value);
        break;
      }
      case '--path': {
        const value = args.shift();
        if (!value) throw new Error('--path requires a path.');
        options.targetPath = value;
        break;
      }
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--overwrite':
        options.overwrite = true;
        break;
      case '-h':
      case '--help':
        options.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function readDependencyMetadata() {
  const raw = fs.readFileSync(dependencyFile, 'utf8');
  return JSON.parse(raw);
}

function getPackageManagerCommand(cwd, dependencies) {
  const names = Object.entries(dependencies).map(([name, version]) => `${name}@${version}`);
  const command = fs.existsSync(path.join(cwd, 'pnpm-lock.yaml'))
    ? 'pnpm add'
    : fs.existsSync(path.join(cwd, 'yarn.lock'))
      ? 'yarn add'
      : fs.existsSync(path.join(cwd, 'bun.lockb'))
        ? 'bun add'
        : 'npm install';
  return `${command} ${names.join(' ')}`;
}

function isInsidePath(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function ensureInsideCwd(cwd, destination) {
  if (!isInsidePath(cwd, destination)) {
    throw new Error(`Refusing to write outside cwd: ${destination}`);
  }
}

function assertSafeDestination(cwd, destination) {
  const realCwd = fs.realpathSync.native(cwd);
  const relative = path.relative(cwd, destination);
  const parts = relative.split(path.sep).filter(Boolean);
  let current = cwd;

  for (const part of parts) {
    current = path.join(current, part);
    if (!fs.existsSync(current)) break;

    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing to write through symlink path: ${path.relative(cwd, current)}`);
    }

    const realCurrent = fs.realpathSync.native(current);
    if (!isInsidePath(realCwd, realCurrent)) {
      throw new Error(`Refusing to write outside real cwd: ${path.relative(cwd, current)}`);
    }
  }
}

function add(options) {
  if (!fs.existsSync(templateRoot)) throw new Error(`Template is missing: ${templateRoot}`);

  const cwd = path.resolve(options.cwd);
  const targetRoot = path.resolve(cwd, options.targetPath);
  ensureInsideCwd(cwd, targetRoot);

  const plannedFiles = templateFileAllowlist.map((relative) => {
    const source = path.join(templateRoot, relative);
    if (!fs.existsSync(source)) throw new Error(`Template allowlist file is missing: ${relative}`);
    return {source, relative, destination: path.join(targetRoot, relative)};
  });
  for (const {destination} of plannedFiles) assertSafeDestination(cwd, destination);
  const existing = plannedFiles.filter(({destination}) => fs.existsSync(destination));

  if (existing.length > 0 && !options.overwrite) {
    const list = existing.map(({destination}) => `  - ${path.relative(cwd, destination)}`).join('\n');
    throw new Error(`Refusing to overwrite existing files. Re-run with --overwrite.\n${list}`);
  }

  const metadata = readDependencyMetadata();

  console.log(options.dryRun ? 'Dry run: planned file copy' : 'Copying TiptapEditor source files');
  for (const file of plannedFiles) {
    console.log(`  ${file.relative} -> ${path.relative(cwd, file.destination)}`);
    if (options.dryRun) continue;
    fs.mkdirSync(path.dirname(file.destination), {recursive: true});
    assertSafeDestination(cwd, file.destination);
    const realParent = fs.realpathSync.native(path.dirname(file.destination));
    if (!isInsidePath(fs.realpathSync.native(cwd), realParent)) {
      throw new Error(`Refusing to write outside real cwd: ${path.relative(cwd, file.destination)}`);
    }
    fs.copyFileSync(file.source, file.destination);
  }

  console.log('\nInstall required dependencies:');
  console.log(`  ${getPackageManagerCommand(cwd, metadata.dependencies)}`);
  console.log('\nUse it in React:');
  const importPath = options.targetPath.replace(/\\/g, '/');
  console.log(`  import { TiptapEditor } from './${importPath}/TiptapEditor';`);
  console.log(`  import './${importPath}/TiptapEditor.css';`);
  console.log('\nNotes:');
  console.log('  - Generated files are consumer-owned source. Edit them in your project.');
  console.log('  - CSS is scoped under .tiptap-editor to avoid global style leakage.');
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help || !options.command) {
      printHelp();
      process.exit(0);
    }
    if (options.command !== 'add') {
      throw new Error(`Unknown command: ${options.command}`);
    }
    add(options);
  } catch (error) {
    console.error(`[tiptap-editor] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

main();
