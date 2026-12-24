import {execFileSync} from 'node:child_process';

export const labels = {
  'release:major': ['d73a4a', 'Breaking changes to the CLI, editor API or document format'],
  'release:minor': ['a2eeef', 'Backward-compatible functionality'],
  'release:patch': ['0075ca', 'Backward-compatible fixes'],
  'release:none': ['ededed', 'No product release'],
  'ci:skip': ['fbca04', 'Skip editor CI for a checkpoint PR, keep release checks'],
};

export function decision(names) {
  const selected = names.filter(name => /^(release:|(?:major|minor|patch)$)/i.test(name));
  if (selected.length !== 1 || !Object.hasOwn(labels, selected[0])) {
    throw new Error('Choose exactly one release:major, release:minor, release:patch or release:none label');
  }
  return selected[0].slice('release:'.length);
}

export function version(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)
      || !value.split('.').every(part => Number.isSafeInteger(Number(part)))) {
    throw new Error('Expected a stable major.minor.patch version');
  }
  return value;
}

export function nextVersion(current, bump) {
  const parts = version(current).split('.').map(Number);
  const index = ['major', 'minor', 'patch'].indexOf(bump);
  if (index < 0) throw new Error('Invalid version increment');
  parts[index]++;
  return version(parts.fill(0, index + 1).join('.'));
}

export function checkVersion(base, head) {
  if (version(base) !== version(head)) throw new Error('Only release automation may change package.json version');
}

export function run(command, ...args) {
  return execFileSync(command, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']}).trim();
}

export function manifest(ref) {
  return JSON.parse(run('git', 'show', ref + ':package.json'));
}
