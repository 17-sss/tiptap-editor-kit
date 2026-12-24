import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {identify, publish} from './release-publish.mjs';
import {checkVersion, decision, manifest, nextVersion, run, version} from './release-policy.mjs';

test('exactly one known release label is required even for checkpoints', () => {
  for (const names of [[], ['ci:skip'], ['release:typo'], ['major'], ['release:none', 'release:minor'],
    ['release:patch', 'minor'], ['release:none', 'release:unknown']]) {
    assert.throws(() => decision(names));
  }
  assert.equal(decision(['bug', 'ci:skip', 'release:none']), 'none');
});

test('stable SemVer and reset of subordinate fields', () => {
  for (const [bump, expected] of Object.entries({major: '1.0.0', minor: '0.2.0', patch: '0.1.4'})) {
    assert.equal(nextVersion('0.1.3', decision(['release:' + bump])), expected);
  }
  for (const value of [null, '1.2', '01.2.3', '1.0.0-alpha', 'v1.2.3', '1.0.9007199254740992']) {
    assert.throws(() => version(value));
  }
  assert.throws(() => nextVersion('1.0.9007199254740991', 'patch'));
  assert.throws(() => nextVersion('1.0.0', 'none'));
});

test('manual version edits and missing versions are rejected', () => {
  checkVersion('0.1.0', '0.1.0');
  assert.throws(() => checkVersion('0.1.0', '0.1.1'));
  assert.throws(() => checkVersion(undefined, undefined));
});

test('only a unique merged PR matching the pushed main commit is accepted', () => {
  const pr = {merged_at: 'today', base: {ref: 'main'}, merge_commit_sha: 'abc'};
  assert.equal(identify([pr], 'abc'), pr);
  assert.equal(identify([pr], 'def'), undefined);
  assert.equal(identify([{...pr, merged_at: null}], 'abc'), undefined);
  assert.equal(identify([{...pr, base: {ref: 'other'}}], 'abc'), undefined);
  assert.throws(() => identify([pr, pr], 'abc'));
});

function fixture(t, label) {
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY']) {
    delete process.env[key];
  }
  const cwd = process.cwd();
  const root = mkdtempSync(join(tmpdir(), 'editor-release-'));
  t.after(() => {
    process.chdir(cwd);
    rmSync(root, {recursive: true, force: true});
  });
  process.chdir(root);
  const git = (...args) => run('git', ...args);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Release Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('init', '-q', '--bare', '-b', 'main', 'remote.git');
  git('remote', 'add', 'origin', join(root, 'remote.git'));
  writeFileSync('package.json', JSON.stringify({name: 'editor', version: '0.1.0', private: true}));
  git('add', 'package.json');
  git('commit', '-qm', 'merge');
  git('push', '-q', 'origin', 'main');
  const pr = {number: 7, labels: [{name: label}], merge_commit_sha: git('rev-parse', 'HEAD')};
  return {pr, git};
}

test('no release leaves main and tags untouched', t => {
  const {pr, git} = fixture(t, 'release:none');
  publish(pr, assert.fail);
  assert.equal(git('rev-parse', 'origin/main'), pr.merge_commit_sha);
  assert.equal(git('ls-remote', '--tags', 'origin'), '');
});

test('a failed GitHub Release can be retried after another merge without a second bump', t => {
  const {pr, git} = fixture(t, 'release:minor');
  assert.throws(() => publish(pr, () => { throw new Error('API unavailable'); }), /API unavailable/);
  const commit = git('rev-parse', 'origin/main');
  assert.deepEqual(manifest(commit), {name: 'editor', version: '0.2.0', private: true});
  assert.equal(git('ls-remote', '--tags', 'origin'), commit + '\trefs/tags/0.2.0');
  git('commit', '--allow-empty', '-qm', 'next merge');
  git('push', '-q', 'origin', 'HEAD:main');
  const next = {...pr, number: 8, merge_commit_sha: git('rev-parse', 'HEAD'), labels: [{name: 'release:patch'}]};
  publish(next, tag => assert.equal(tag, '0.2.1'));
  const head = git('rev-parse', 'origin/main');
  publish(pr, tag => assert.equal(tag, '0.2.0'));
  assert.equal(git('rev-parse', 'origin/main'), head);
  assert.throws(() => publish({...pr, labels: next.labels}, assert.fail), /selected increment/);
});

test('a conflicting remote tag prevents the version commit from landing', t => {
  const {pr, git} = fixture(t, 'release:patch');
  git('push', '-q', 'origin', 'HEAD:refs/tags/0.1.1');
  assert.throws(() => publish(pr, assert.fail), /Tag conflict/);
  assert.equal(git('rev-parse', 'origin/main'), pr.merge_commit_sha);
});
