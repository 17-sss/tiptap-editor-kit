import {labels, run} from './release-policy.mjs';

const existing = new Set(run('gh', 'api', '--paginate', 'repos/{owner}/{repo}/labels', '--jq', '.[].name')
  .split('\n').map(name => name.toLowerCase()));
for (const [name, [color, description]] of Object.entries(labels)) {
  if (existing.has(name)) continue;
  console.log('Missing label:', name);
  if (process.argv.includes('--apply')) {
    run('gh', 'label', 'create', name, '--color', color, '--description', description);
  }
}
