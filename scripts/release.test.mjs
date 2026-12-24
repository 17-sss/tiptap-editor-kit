import assert from 'node:assert/strict';
import test from 'node:test';
import {checkVersion, decision, nextVersion, version} from './release-policy.mjs';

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
