import {checkVersion, decision, manifest, run} from './release-policy.mjs';

const {PR_NUMBER, HEAD_SHA, BASE_SHA} = process.env;
const pr = JSON.parse(run('gh', 'api', 'repos/{owner}/{repo}/pulls/' + PR_NUMBER));
if (pr.head.sha !== HEAD_SHA) {
  console.log('Superseded PR revision');
} else {
  // Compare with the branch point so a release on main does not invalidate older PRs.
  const base = run('git', 'merge-base', BASE_SHA, HEAD_SHA);
  checkVersion(manifest(base).version, manifest(HEAD_SHA).version);
  console.log('Release decision:', decision(pr.labels.map(label => label.name)));
}
