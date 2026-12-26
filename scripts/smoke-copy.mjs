import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {spawnSync} from 'node:child_process';

const repoRoot = process.cwd();
const tmpRoot = path.join(repoRoot, '.tmp', 'smoke-copy');
const bin = path.join(repoRoot, 'bin', 'tiptap-editor-kit.js');
const templateRoot = path.join(repoRoot, 'templates', 'tiptap-editor');
const targetPath = 'src/components/TiptapEditor';
const requiredDependencies = JSON.parse(
  fs.readFileSync(path.join(templateRoot, 'dependencies.json'), 'utf8'),
).dependencies;
const tiptapVersion = requiredDependencies['@tiptap/core'];
const compatibleRange = `^${tiptapVersion}`;

function run(args, options = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    ...options,
  });
}

function walk(root) {
  return fs.readdirSync(root, {withFileTypes: true}).flatMap((entry) => {
    const current = path.join(root, entry.name);
    if (entry.isDirectory()) return walk(current);
    return entry.isFile() ? [current] : [];
  });
}

function relativeFiles(root) {
  return walk(root).map((file) => path.relative(root, file).split(path.sep).join('/')).sort();
}

function assertOk(result, label) {
  if (result.status !== 0) throw new Error(`${label} failed:\n${result.stderr}\n${result.stdout}`);
}

function assertInstallHint(result, command, directory) {
  if (!result.stdout.includes(`Install dependencies after this command:\n  ${command}\n  Run from: ${directory}`)) {
    throw new Error(`expected ${command} from ${directory}:\n${result.stdout}`);
  }
}

fs.rmSync(tmpRoot, {recursive: true, force: true});
fs.mkdirSync(tmpRoot, {recursive: true});
fs.writeFileSync(path.join(tmpRoot, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
fs.writeFileSync(
  path.join(tmpRoot, 'package.json'),
  JSON.stringify(
    {
      name: 'smoke-copy-target',
      type: 'module',
      dependencies: {
        '@tiptap/react': compatibleRange,
        mermaid: requiredDependencies.mermaid,
      },
    },
    null,
    2,
  ) + '\n',
);

const beforeDryRunPackageJson = fs.readFileSync(path.join(tmpRoot, 'package.json'), 'utf8');
const dryRun = run(['add', '--cwd', tmpRoot, '--path', targetPath, '--dry-run']);
assertOk(dryRun, 'dry-run');
if (fs.existsSync(path.join(tmpRoot, targetPath))) throw new Error('dry-run wrote files unexpectedly.');
if (fs.readFileSync(path.join(tmpRoot, 'package.json'), 'utf8') !== beforeDryRunPackageJson) {
  throw new Error('dry-run mutated package.json unexpectedly.');
}
if (!dryRun.stdout.includes('pnpm install')) throw new Error('dry-run did not print pnpm install follow-up.');

const copy = run(['add', '--cwd', tmpRoot, '--path', targetPath]);
assertOk(copy, 'copy');
const expectedFiles = relativeFiles(templateRoot).filter((file) => file !== 'dependencies.json');
const copiedFiles = relativeFiles(path.join(tmpRoot, targetPath));
if (JSON.stringify(expectedFiles) !== JSON.stringify(copiedFiles)) {
  throw new Error(`copied files differ from template.\nexpected=${expectedFiles.join(',')}\nactual=${copiedFiles.join(',')}`);
}

const packageJson = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'package.json'), 'utf8'));
if (packageJson.dependencies['@tiptap/react'] !== compatibleRange) {
  throw new Error('existing dependency version was overwritten.');
}
if (packageJson.dependencies.mermaid !== requiredDependencies.mermaid) {
  throw new Error('compatible Mermaid version was overwritten.');
}
for (const dependencyName of Object.keys(requiredDependencies)) {
  if (!packageJson.dependencies[dependencyName]) throw new Error(`missing dependency: ${dependencyName}`);
}
if (packageJson.dependencies['react-icons'] || packageJson.dependencies['@radix-ui/react-icons']) {
  throw new Error('forbidden icon runtime dependency was added.');
}

const monorepoRoot = path.join(repoRoot, '.tmp', 'smoke-copy-monorepo');
const monorepoAppRoot = path.join(monorepoRoot, 'apps', 'admin');
fs.rmSync(monorepoRoot, {recursive: true, force: true});
fs.mkdirSync(monorepoAppRoot, {recursive: true});
fs.writeFileSync(path.join(monorepoRoot, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
fs.writeFileSync(
  path.join(monorepoRoot, 'package.json'),
  JSON.stringify({name: 'smoke-copy-monorepo', private: true, workspaces: ['apps/*']}, null, 2) + '\n',
);
fs.writeFileSync(
  path.join(monorepoAppRoot, 'package.json'),
  JSON.stringify(
    {
      name: '@smoke/admin',
      type: 'module',
      dependencies: {
        '@tiptap/react': tiptapVersion,
      },
    },
    null,
    2,
  ) + '\n',
);
const monorepoCopy = run(['add', '--cwd', monorepoRoot, '--path', 'apps/admin/src/components/TiptapEditor']);
assertOk(monorepoCopy, 'monorepo copy');
assertInstallHint(monorepoCopy, 'pnpm install', monorepoRoot);
if (!monorepoCopy.stdout.includes('target: apps/admin/package.json')) {
  throw new Error('monorepo copy did not report the nested package.json target.');
}
const monorepoPackageJson = JSON.parse(fs.readFileSync(path.join(monorepoRoot, 'package.json'), 'utf8'));
const monorepoAppPackageJson = JSON.parse(fs.readFileSync(path.join(monorepoAppRoot, 'package.json'), 'utf8'));
if (monorepoPackageJson.dependencies || monorepoPackageJson.devDependencies) {
  throw new Error('monorepo root package.json was mutated instead of the target app package.json.');
}
if (monorepoAppPackageJson.dependencies['@tiptap/react'] !== tiptapVersion) {
  throw new Error('nested package existing dependency version was overwritten.');
}
for (const dependencyName of Object.keys(requiredDependencies)) {
  if (!monorepoAppPackageJson.dependencies[dependencyName]) {
    throw new Error(`nested package is missing dependency: ${dependencyName}`);
  }
}

const nestedDryRun = run(['add', '--cwd', monorepoAppRoot, '--overwrite', '--dry-run']);
assertOk(nestedDryRun, 'nested pnpm dry-run');
assertInstallHint(nestedDryRun, 'pnpm install', monorepoRoot);

fs.unlinkSync(path.join(monorepoRoot, 'pnpm-lock.yaml'));
fs.writeFileSync(path.join(monorepoRoot, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n');
const locklessWorkspace = run(['add', '--overwrite', '--dry-run'], {cwd: monorepoAppRoot});
assertOk(locklessWorkspace, 'pnpm workspace with no lockfile');
assertInstallHint(locklessWorkspace, 'pnpm install', monorepoRoot);

const standaloneRoot = path.join(monorepoRoot, 'standalone');
fs.mkdirSync(path.join(standaloneRoot, '.git'), {recursive: true});
fs.writeFileSync(path.join(standaloneRoot, 'package.json'), '{"name":"standalone"}\n');
const standaloneDryRun = run(['add', '--cwd', standaloneRoot, '--dry-run']);
assertOk(standaloneDryRun, 'standalone repo');
assertInstallHint(standaloneDryRun, 'npm install', standaloneRoot);

const incompatibleRoot = path.join(tmpRoot, 'incompatible');
const incompatibleManifest = path.join(incompatibleRoot, 'package.json');
const incompatiblePackage = JSON.stringify({
  private: true,
  dependencies: {'@tiptap/core': '3.35.0', mermaid: '^10.9.5 || ' + requiredDependencies.mermaid},
  devDependencies: {lowlight: requiredDependencies.lowlight},
  optionalDependencies: {'@tiptap/react': 'latest'},
  peerDependencies: {'radix-ui': requiredDependencies['radix-ui']},
  peerDependenciesMeta: {'radix-ui': {optional: true}},
});
fs.mkdirSync(incompatibleRoot);
fs.writeFileSync(incompatibleManifest, incompatiblePackage);

for (const flags of [[], ['--dry-run']]) {
  const incompatible = run(['add', '--cwd', incompatibleRoot, ...flags]);
  if (
    incompatible.status !== 1 ||
    !incompatible.stderr.includes('dependencies.@tiptap/core: 3.35.0') ||
    !incompatible.stderr.includes('optionalDependencies.@tiptap/react: latest') ||
    !incompatible.stderr.includes('dependencies.mermaid: ^10.9.5') ||
    !incompatible.stderr.includes(`range within ${requiredDependencies.mermaid}`) ||
    !incompatible.stderr.includes('@tiptap/react: remove the optionalDependencies entry') ||
    !incompatible.stderr.includes('lowlight: declare in dependencies or as a required peerDependency') ||
    !incompatible.stderr.includes('radix-ui: declare in dependencies or as a required peerDependency') ||
    !incompatible.stderr.includes(`includes ${tiptapVersion}`)
  ) {
    throw new Error('CLI did not report the incompatible runtime dependencies: ' + incompatible.stderr);
  }
  if (
    fs.existsSync(path.join(incompatibleRoot, targetPath)) ||
    fs.readFileSync(incompatibleManifest, 'utf8') !== incompatiblePackage
  ) {
    throw new Error('incompatible runtime dependencies caused a partial install.');
  }
}

const libraryRoot = path.join(tmpRoot, 'library');
fs.mkdirSync(libraryRoot);
const libraryManifest = path.join(libraryRoot, 'package.json');
fs.writeFileSync(libraryManifest, JSON.stringify({
  name: 'smoke-copy-library',
  peerDependencies: {'@tiptap/react': compatibleRange},
  devDependencies: {'@tiptap/react': tiptapVersion},
}));
assertOk(run(['add', '--cwd', libraryRoot]), 'library with a required peer');
const libraryPackage = JSON.parse(fs.readFileSync(libraryManifest, 'utf8'));
if (
  libraryPackage.peerDependencies['@tiptap/react'] !== compatibleRange ||
  libraryPackage.devDependencies['@tiptap/react'] !== tiptapVersion ||
  Object.hasOwn(libraryPackage.dependencies, '@tiptap/react')
) {
  throw new Error('required runtime peer or its local dev dependency was changed.');
}

const conflict = run(['add', '--cwd', tmpRoot, '--path', targetPath]);
if (conflict.status === 0) throw new Error('copy without --overwrite should fail when files exist.');

const overwrite = run(['add', '--cwd', tmpRoot, '--path', targetPath, '--overwrite']);
assertOk(overwrite, 'overwrite');

const outsideRoot = path.join(repoRoot, '.tmp', 'smoke-copy-outside');
fs.rmSync(outsideRoot, {recursive: true, force: true});
fs.mkdirSync(outsideRoot, {recursive: true});
const symlinkPath = path.join(tmpRoot, 'linked-outside');
fs.rmSync(symlinkPath, {recursive: true, force: true});
fs.symlinkSync(outsideRoot, symlinkPath, 'dir');
const symlinkEscape = run(['add', '--cwd', tmpRoot, '--path', 'linked-outside/TiptapEditor', '--overwrite']);
if (symlinkEscape.status === 0) throw new Error('copy through symlink should fail.');
if (fs.existsSync(path.join(outsideRoot, 'TiptapEditor'))) throw new Error('symlink escape wrote outside cwd.');

console.log('[smoke-copy] dry-run, recursive copy, package.json mutation, monorepo package selection and install hint, conflict, overwrite, symlink guard validated.');
