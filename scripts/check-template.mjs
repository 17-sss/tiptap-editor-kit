import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const repoRoot = process.cwd();
const templateRoot = path.join(repoRoot, 'templates', 'tiptap-editor');
const metadataFile = 'dependencies.json';
const requiredFiles = [
  'TiptapEditor.tsx',
  'TiptapEditor.css',
  'index.ts',
  'index.hooks.ts',
  'json.d.ts',
  'types.ts',
  'constants.ts',
  'functions.ts',
  'palette.ts',
  'styles.ts',
  'utils.ts',
  'icons/index.ts',
  'icons/IconBase.tsx',
  'icons/BoldIcon.tsx',
  'labels.ts',
  'labels.json',
  'lowlight.ts',
  'documentConversion.ts',
  'components/ToolbarButton.tsx',
  'components/ToolbarDropdown.tsx',
  'components/CodeBlockNodeView.tsx',
  'extensions/AlignableImage.ts',
  'extensions/AlignableTableView.ts',
  'extensions/Callout.tsx',
  'extensions/Details.ts',
  'LICENSE',
  metadataFile,
];
const forbiddenPatterns = [
  'react-icons',
  '@radix-ui/react-icons',
];
const importPattern = /import(?:\s+type)?(?:[\s\S]*?)from\s+['"]([^'"]+)['"]|import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx', '.css', '.json'];

function getPackageName(specifier) {
  if (specifier.startsWith('@')) {
    const [scope, name] = specifier.split('/');
    return scope && name ? `${scope}/${name}` : specifier;
  }
  return specifier.split('/')[0];
}

function walk(root) {
  return fs.readdirSync(root, {withFileTypes: true}).flatMap((entry) => {
    const current = path.join(root, entry.name);
    if (entry.isDirectory()) return walk(current);
    return entry.isFile() ? [current] : [];
  });
}

function toRelative(file) {
  return path.relative(templateRoot, file).split(path.sep).join('/');
}

function resolveLocalImport(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [
    base,
    ...sourceExtensions.map((extension) => `${base}${extension}`),
    ...sourceExtensions.map((extension) => path.join(base, `index${extension}`)),
  ];
  return candidates.some((candidate) => {
    if (!isInsidePath(templateRoot, candidate)) return false;
    return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
  });
}

function isInsidePath(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

for (const file of requiredFiles) {
  const fullPath = path.join(templateRoot, file);
  if (!fs.existsSync(fullPath)) throw new Error(`Missing template file: ${file}`);
}

const allFiles = walk(templateRoot);
const copiedFiles = allFiles.filter((file) => path.basename(file) !== metadataFile);
const relativeCopiedFiles = copiedFiles.map(toRelative).sort();
const metadata = JSON.parse(fs.readFileSync(path.join(templateRoot, metadataFile), 'utf8'));
const dependencyNames = new Set(Object.keys(metadata.dependencies ?? {}));
const devDependencyNames = new Set(Object.keys(metadata.devDependencies ?? {}));
const declaredExternalNames = new Set([...dependencyNames, ...devDependencyNames, 'react']);
const importedExternalSpecifiers = new Set();

for (const file of copiedFiles) {
  const relative = toRelative(file);
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of forbiddenPatterns) {
    if (content.includes(pattern)) {
      throw new Error(`Forbidden pattern "${pattern}" found in ${path.relative(repoRoot, file)}`);
    }
  }

  if (!/\.(ts|tsx|js|jsx)$/.test(file)) continue;
  for (const match of content.matchAll(importPattern)) {
    const specifier = match[1] ?? match[2] ?? match[3];
    if (!specifier) continue;
    if (specifier.startsWith('.')) {
      if (!resolveLocalImport(file, specifier)) {
        throw new Error(`Unresolved local import "${specifier}" in ${relative}`);
      }
      continue;
    }

    const packageName = getPackageName(specifier);
    if (!declaredExternalNames.has(packageName)) {
      throw new Error(`External import "${specifier}" in ${relative} is not declared in dependencies.json`);
    }
    importedExternalSpecifiers.add(packageName);
  }
}

for (const importName of importedExternalSpecifiers) {
  if (importName === 'react') continue;
  if (!dependencyNames.has(importName) && !devDependencyNames.has(importName)) {
    throw new Error(`Template imports "${importName}" but dependencies.json does not declare it.`);
  }
}

if (dependencyNames.size === 0) throw new Error('dependencies.json must contain dependencies.');
if (dependencyNames.has('react-icons') || dependencyNames.has('@radix-ui/react-icons')) {
  throw new Error('Icon runtime dependencies are forbidden.');
}

console.log(
  `[check-template] ${relativeCopiedFiles.length} copied source files, ${importedExternalSpecifiers.size} external imports, and ${dependencyNames.size} dependencies validated.`,
);
