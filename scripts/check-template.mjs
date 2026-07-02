import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const repoRoot = process.cwd();
const templateRoot = path.join(repoRoot, 'templates', 'tiptap-editor');
const metadataFile = 'dependencies.json';
const copiedFileAllowlist = new Set([
  'TiptapEditor.tsx',
  'TiptapEditor.css',
  'types.ts',
  'extensions.ts',
  'index.ts',
]);
const requiredFiles = [...copiedFileAllowlist, metadataFile];
const allowedExternalImports = new Set([
  'react',
  '@tiptap/core',
  '@tiptap/extension-highlight',
  '@tiptap/extension-horizontal-rule',
  '@tiptap/extension-image',
  '@tiptap/extension-link',
  '@tiptap/extension-list',
  '@tiptap/extension-subscript',
  '@tiptap/extension-superscript',
  '@tiptap/extension-table',
  '@tiptap/extension-text-align',
  '@tiptap/extension-text-style',
  '@tiptap/extension-typography',
  '@tiptap/react',
  '@tiptap/starter-kit',
]);
const allowedDependencies = new Set([
  ...[...allowedExternalImports].filter((name) => name !== 'react'),
  '@tiptap/pm',
]);
const allowedLocalImports = new Set(['./extensions', './types', './TiptapEditor']);
const forbiddenPatterns = [
  'mergeStyles',
  'radix-ui',
  'react-icons',
];

function walk(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const current = path.join(root, entry.name);
    if (entry.isDirectory()) return walk(current);
    return entry.isFile() ? [current] : [];
  });
}

for (const file of requiredFiles) {
  const fullPath = path.join(templateRoot, file);
  if (!fs.existsSync(fullPath)) throw new Error(`Missing template file: ${file}`);
}

const files = walk(templateRoot).filter((file) => !file.endsWith(metadataFile));
const relativeFiles = files.map((file) => path.relative(templateRoot, file).split(path.sep).join('/'));
for (const file of relativeFiles) {
  if (!copiedFileAllowlist.has(file)) throw new Error(`Unexpected template file not in copy allowlist: ${file}`);
}
for (const file of copiedFileAllowlist) {
  if (!relativeFiles.includes(file)) throw new Error(`Template copy allowlist file missing: ${file}`);
}

const importedExternalSpecifiers = new Set();
const importPattern = /import(?:\s+type)?(?:[\s\S]*?)from\s+['"]([^'"]+)['"]/g;
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of forbiddenPatterns) {
    if (content.includes(pattern)) {
      throw new Error(`Forbidden pattern "${pattern}" found in ${path.relative(repoRoot, file)}`);
    }
  }

  for (const match of content.matchAll(importPattern)) {
    const specifier = match[1];
    if (specifier.startsWith('.')) {
      if (!allowedLocalImports.has(specifier)) {
        throw new Error(`Unexpected local import "${specifier}" in ${path.relative(repoRoot, file)}`);
      }
      continue;
    }

    if (!allowedExternalImports.has(specifier)) {
      throw new Error(`Unexpected external import "${specifier}" in ${path.relative(repoRoot, file)}`);
    }
    importedExternalSpecifiers.add(specifier);
  }
}

const dependencies = JSON.parse(fs.readFileSync(path.join(templateRoot, metadataFile), 'utf8'));
const dependencyNames = Object.keys(dependencies.dependencies ?? {});
if (dependencyNames.length === 0) throw new Error('dependencies.json must contain a non-empty dependencies object.');
for (const dependencyName of dependencyNames) {
  if (!allowedDependencies.has(dependencyName)) {
    throw new Error(`Unexpected dependency "${dependencyName}" in dependencies.json`);
  }
}
for (const importName of importedExternalSpecifiers) {
  if (importName === 'react') continue;
  if (!dependencyNames.includes(importName)) {
    throw new Error(`Template imports "${importName}" but dependencies.json does not declare it.`);
  }
}

console.log(
  `[check-template] ${files.length} copied source files, ${importedExternalSpecifiers.size} external imports, and ${dependencyNames.length} dependencies validated.`,
);
