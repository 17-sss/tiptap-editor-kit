import {writeFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {decision, manifest, nextVersion, run} from './release-policy.mjs';

const git = (...args) => run('git', ...args);

export function identify(pulls, sha) {
  const matches = pulls.filter(pr => pr.merged_at && pr.base.ref === 'main' && pr.merge_commit_sha === sha);
  if (matches.length > 1) throw new Error('Ambiguous merge');
  return matches[0];
}

function verifyCommit(commit, bump) {
  const parent = git('rev-list', '--parents', '-n1', commit).split(' ');
  if (parent.length !== 2 || git('diff', '--name-only', parent[1], commit) !== 'package.json') {
    throw new Error('Unexpected release commit');
  }
  const before = manifest(parent[1]);
  const expected = nextVersion(before.version, bump);
  if (!isDeepStrictEqual(manifest(commit), {...before, version: expected})) {
    throw new Error('Release commit does not match the selected increment');
  }
  return expected;
}

export function publish(pr, createRelease) {
  const bump = decision(pr.labels.map(label => label.name));
  if (bump === 'none') return console.log('No product release');
  const subject = 'chore(release): PR #' + pr.number + ' 버전 갱신';
  const merge = pr.merge_commit_sha;

  for (let attempt = 1; attempt <= 3; attempt++) {
    git('fetch', '--no-tags', 'origin', 'refs/heads/main:refs/remotes/origin/main');
    git('merge-base', '--is-ancestor', merge, 'origin/main');
    const range = merge + '..origin/main';
    const found = git('log', '--first-parent', '--format=%H', '--grep=^' + subject + '$', range);
    if (found.includes('\n')) throw new Error('Duplicate version commits');

    let commit = found;
    if (!found) {
      git('switch', '--detach', 'origin/main');
      const pkg = manifest('HEAD');
      pkg.version = nextVersion(pkg.version, bump);
      writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
      git('commit', '-m', subject, '--', 'package.json');
      commit = git('rev-parse', 'HEAD');
    }

    const tag = verifyCommit(commit, bump);
    const ref = 'refs/tags/' + tag;
    const remote = git('ls-remote', '--refs', 'origin', ref).split(/\s/)[0];
    if (remote && remote !== commit) throw new Error('Tag conflict: ' + tag);
    if (!remote) {
      // Never let a concurrent merge or tag collision leave a half-published bump.
      const refs = found ? [] : [commit + ':refs/heads/main'];
      try {
        git('push', '--atomic', 'origin', ...refs, commit + ':' + ref);
      } catch (error) {
        if (attempt === 3) throw error;
        continue;
      }
    }
    return createRelease(tag);
  }
}

function createRelease(tag) {
  const tags = run('gh', 'api', '--paginate', 'repos/{owner}/{repo}/releases', '--jq', '.[].tag_name');
  if (!tags.split('\n').includes(tag)) {
    console.log(run('gh', 'release', 'create', tag, '--verify-tag', '--title', tag, '--generate-notes'));
  }
}

function main({GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_SHA, RETRY_PR}) {
  if (GITHUB_REF !== 'refs/heads/main') throw new Error('Run on main only');
  const api = path => JSON.parse(run('gh', 'api', 'repos/{owner}/{repo}/' + path));
  let pr;
  if (GITHUB_EVENT_NAME === 'workflow_dispatch') {
    if (!/^[1-9]\d*$/.test(RETRY_PR)) throw new Error('Expected a PR number');
    const candidate = api('pulls/' + RETRY_PR);
    pr = identify([candidate], candidate.merge_commit_sha);
    if (!pr) throw new Error('Expected a merged main PR');
  } else if (GITHUB_EVENT_NAME === 'push') {
    pr = identify(api('commits/' + GITHUB_SHA + '/pulls'), GITHUB_SHA);
    if (!pr) return console.log('No matching merged main PR for', GITHUB_SHA);
  } else {
    throw new Error('Unexpected release event');
  }
  publish(pr, createRelease);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main(process.env);
