#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';
import semver from 'semver';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packageRoot = path.resolve(__dirname, '..');
const templateRoot = path.join(packageRoot, 'templates', 'tiptap-editor');
const dependencyFile = path.join(templateRoot, 'dependencies.json');
const defaultTargetPath = path.join('src', 'components', 'TiptapEditor');
const metadataFileNames = new Set(['dependencies.json']);
const packageDependencyFields = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
];

function printHelp() {
  console.log(`tiptap-editor-kit

Usage:
  tiptap-editor-kit add [--cwd <path>] [--path <path>] [--package-json <path>] [--dry-run] [--overwrite]

Options:
  --cwd <path>       Target project root. Defaults to current working directory.
  --path <path>      Destination folder relative to cwd. Defaults to ${defaultTargetPath}.
  --package-json <path>
                     package.json to update, relative to cwd. Defaults to the closest package.json above --path.
  --dry-run          Print files/package.json changes that would be made without writing them.
  --overwrite        Replace existing files.
  -h, --help         Show this help.

Examples:
  npx --package git+https://github.com/17-sss/tiptap-editor-kit.git tiptap-editor-kit add
  tiptap-editor-kit add --path src/components/editor/TiptapEditor
  tiptap-editor-kit add --dry-run --overwrite
`);
}

function parseArgs(argv) {
  const args = [...argv];
  const command = args.shift();
  const options = {
    command,
    cwd: process.cwd(),
    targetPath: defaultTargetPath,
    packageJsonPath: undefined,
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
      case '--package-json': {
        const value = args.shift();
        if (!value) throw new Error('--package-json requires a path.');
        options.packageJsonPath = value;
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
  const metadata = JSON.parse(raw);
  return {
    dependencies: metadata.dependencies ?? {},
    devDependencies: metadata.devDependencies ?? {},
  };
}

function getInstallPlan(packageDir) {
  const markers = [
    ['pnpm install', ['pnpm-workspace.yaml', 'pnpm-lock.yaml']],
    ['yarn install', ['yarn.lock']],
    ['bun install', ['bun.lockb', 'bun.lock']],
    ['npm install', ['package-lock.json', 'npm-shrinkwrap.json']],
  ];

  let directory = packageDir;
  while (true) {
    for (const [command, files] of markers) {
      if (files.some((file) => fs.existsSync(path.join(directory, file)))) {
        return {command, directory};
      }
    }

    const parent = path.dirname(directory);
    if (parent === directory || fs.existsSync(path.join(directory, '.git'))) break;
    directory = parent;
  }
  return {command: 'npm install', directory: packageDir};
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

function walkTemplateFiles(root) {
  return fs
    .readdirSync(root, {withFileTypes: true})
    .flatMap((entry) => {
      const current = path.join(root, entry.name);
      if (entry.isDirectory()) return walkTemplateFiles(current);
      if (!entry.isFile()) return [];
      if (metadataFileNames.has(entry.name)) return [];
      return [current];
    })
    .sort((a, b) => a.localeCompare(b));
}

function createPlannedFiles(targetRoot) {
  return walkTemplateFiles(templateRoot).map((source) => {
    const relative = path.relative(templateRoot, source).split(path.sep).join('/');
    return {source, relative, destination: path.join(targetRoot, relative)};
  });
}

function resolvePackageJsonPath(cwd, targetRoot, packageJsonPath) {
  if (packageJsonPath) {
    const resolved = path.resolve(cwd, packageJsonPath);
    const resolvedPath = fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
      ? path.join(resolved, 'package.json')
      : resolved;

    ensureInsideCwd(cwd, resolvedPath);
    if (path.basename(resolvedPath) !== 'package.json') {
      throw new Error(`--package-json must point to a package.json file or package directory: ${packageJsonPath}`);
    }
    return resolvedPath;
  }

  let current = targetRoot;
  while (isInsidePath(cwd, current)) {
    const candidate = path.join(current, 'package.json');
    if (fs.existsSync(candidate)) return candidate;
    if (current === cwd) break;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return path.join(cwd, 'package.json');
}

function readPackageJson(cwd, packageJsonPath) {
  if (!fs.existsSync(packageJsonPath)) {
    throw new Error(`Target package.json is missing: ${packageJsonPath}`);
  }
  assertSafeDestination(cwd, packageJsonPath);
  const raw = fs.readFileSync(packageJsonPath, 'utf8');
  return {path: packageJsonPath, raw, json: JSON.parse(raw)};
}

function dependencyExists(packageJson, dependencyName) {
  return packageDependencyFields.some((field) => {
    const dependencies = packageJson[field];
    return dependencies && Object.prototype.hasOwnProperty.call(dependencies, dependencyName);
  });
}

function assertCompatibleRuntimeDependencies(packageJson, dependencies) {
  const conflicts = [];

  for (const [name, version] of Object.entries(dependencies)) {
    const fields = packageDependencyFields.filter((field) =>
      Object.hasOwn(packageJson[field] ?? {}, name),
    );
    if (!fields.length) continue;

    const isTiptap = name.startsWith('@tiptap/');
    for (const field of fields) {
      const declared = packageJson[field][name];
      const compatible = typeof declared === 'string' && semver.validRange(declared) &&
        (isTiptap ? semver.satisfies(version, declared) : semver.subset(declared, version));
      if (compatible) continue;
      const requirement = isTiptap ? `a range that includes ${version}` : `a range within ${version}`;
      conflicts.push(`  - ${field}.${name}: ${declared} (requires ${requirement})`);
    }

    const optionalPeer = packageJson.peerDependenciesMeta?.[name]?.optional === true;
    if (fields.includes('optionalDependencies')) {
      conflicts.push(`  - ${name}: remove the optionalDependencies entry; the template requires it at runtime`);
    } else if (!fields.includes('dependencies') && !(fields.includes('peerDependencies') && !optionalPeer)) {
      conflicts.push(`  - ${name}: declare in dependencies or as a required peerDependency`);
    }
  }

  if (conflicts.length) {
    throw new Error(
      `Incompatible editor dependencies in package.json:\n${conflicts.join('\n')}\n` +
        'Adjust the existing declarations and re-run the command. No files were changed.',
    );
  }
}

function sortObjectKeys(value) {
  return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)));
}

function planPackageJsonMutation(packageJson, metadata) {
  const additions = {
    dependencies: {},
    devDependencies: {},
  };

  for (const [name, version] of Object.entries(metadata.dependencies)) {
    if (dependencyExists(packageJson, name)) continue;
    additions.dependencies[name] = version;
  }

  for (const [name, version] of Object.entries(metadata.devDependencies)) {
    if (dependencyExists(packageJson, name)) continue;
    additions.devDependencies[name] = version;
  }

  return additions;
}

function applyPackageJsonMutation(packageJson, additions) {
  const next = {...packageJson};

  for (const field of ['dependencies', 'devDependencies']) {
    const fieldAdditions = additions[field];
    if (Object.keys(fieldAdditions).length === 0) continue;
    next[field] = sortObjectKeys({...(next[field] ?? {}), ...fieldAdditions});
  }

  return next;
}

function formatPackageJson(packageJson) {
  return `${JSON.stringify(packageJson, null, 2)}\n`;
}

function formatDependencyList(additions) {
  const lines = [];
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, version] of Object.entries(additions[field])) {
      lines.push(`  - ${field}.${name}: ${version}`);
    }
  }
  return lines.length > 0 ? lines.join('\n') : '  - none; package.json already satisfies template dependencies';
}

function copyPlannedFiles(cwd, plannedFiles, dryRun) {
  for (const file of plannedFiles) {
    console.log(`  ${file.relative} -> ${path.relative(cwd, file.destination)}`);
    if (dryRun) continue;
    fs.mkdirSync(path.dirname(file.destination), {recursive: true});
    assertSafeDestination(cwd, file.destination);
    const realParent = fs.realpathSync.native(path.dirname(file.destination));
    if (!isInsidePath(fs.realpathSync.native(cwd), realParent)) {
      throw new Error(`Refusing to write outside real cwd: ${path.relative(cwd, file.destination)}`);
    }
    fs.copyFileSync(file.source, file.destination);
  }
}

function add(options) {
  if (!fs.existsSync(templateRoot)) throw new Error(`Template is missing: ${templateRoot}`);

  const cwd = path.resolve(options.cwd);
  const targetRoot = path.resolve(cwd, options.targetPath);
  ensureInsideCwd(cwd, targetRoot);

  const plannedFiles = createPlannedFiles(targetRoot);
  if (plannedFiles.length === 0) throw new Error(`Template has no source files: ${templateRoot}`);

  for (const {destination} of plannedFiles) assertSafeDestination(cwd, destination);
  const existing = plannedFiles.filter(({destination}) => fs.existsSync(destination));

  if (existing.length > 0 && !options.overwrite) {
    const list = existing.map(({destination}) => `  - ${path.relative(cwd, destination)}`).join('\n');
    throw new Error(`Refusing to overwrite existing files. Re-run with --overwrite.\n${list}`);
  }

  const metadata = readDependencyMetadata();
  const packageJsonPath = resolvePackageJsonPath(cwd, targetRoot, options.packageJsonPath);
  const packageJson = readPackageJson(cwd, packageJsonPath);
  assertCompatibleRuntimeDependencies(packageJson.json, metadata.dependencies);
  const additions = planPackageJsonMutation(packageJson.json, metadata);
  const nextPackageJson = applyPackageJsonMutation(packageJson.json, additions);

  console.log(options.dryRun ? 'Dry run: planned TiptapEditor source copy' : 'Copying TiptapEditor source files');
  copyPlannedFiles(cwd, plannedFiles, options.dryRun);

  console.log('\npackage.json dependency changes:');
  console.log(`  target: ${path.relative(cwd, packageJson.path) || 'package.json'}`);
  console.log(formatDependencyList(additions));

  if (!options.dryRun) {
    const formatted = formatPackageJson(nextPackageJson);
    if (formatted !== packageJson.raw) fs.writeFileSync(packageJson.path, formatted);
  }

  const packageDir = path.dirname(packageJson.path);
  const install = getInstallPlan(packageDir);
  console.log('\nInstall dependencies after this command:');
  console.log(`  ${install.command}`);
  console.log(`  Run from: ${install.directory}`);
  console.log('\nUse it in React:');
  const importPath = path.relative(packageDir, targetRoot).replace(/\\/g, '/');
  console.log(`  import { TiptapEditor } from './${importPath}';`);
  console.log(`  import './${importPath}/TiptapEditor.css';`);
  console.log('\nNotes:');
  console.log('  - Generated files are consumer-owned source. Edit them in your project.');
  console.log('  - package.json was updated only; install was not run automatically.');
  console.log('  - CSS is scoped under .tiptap-editor-root to avoid global style leakage.');
}

function main() {
  try {
    const argv = process.argv.slice(2);
    if (argv.length === 1 && (argv[0] === '-h' || argv[0] === '--help')) {
      printHelp();
      process.exit(0);
    }

    const options = parseArgs(argv);
    if (options.help || !options.command) {
      printHelp();
      process.exit(0);
    }
    if (options.command !== 'add') {
      throw new Error(`Unknown command: ${options.command}`);
    }
    add(options);
  } catch (error) {
    console.error(`[tiptap-editor-kit] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

main();
