import console from 'node:console';
import process from 'node:process';
import { execFileSync } from 'node:child_process';

const repo = process.argv[2] || 'Aashu1303/design-to-code';
const dryRun = process.argv.includes('--dry-run');

// Repository owner / admin role ID in GitHub Rulesets is 5 (Repository admin).
const adminBypass = [
  {
    actor_id: 5,
    actor_type: 'RepositoryRole',
    bypass_mode: 'always',
  },
];

export const rulesets = [
  {
    name: 'main-branch-protection',
    target: 'branch',
    enforcement: 'active',
    bypass_actors: adminBypass,
    conditions: {
      ref_name: {
        include: ['~DEFAULT_BRANCH'],
        exclude: [],
      },
    },
    rules: [
      { type: 'deletion' },
      { type: 'non_fast_forward' },
      { type: 'required_linear_history' },
      {
        type: 'pull_request',
        parameters: {
          required_approving_review_count: 1,
          dismiss_stale_reviews_on_push: true,
          require_code_owner_review: true,
          require_last_push_approval: false,
          required_review_thread_resolution: true,
        },
      },
      {
        type: 'required_status_checks',
        parameters: {
          strict_required_status_checks_policy: true,
          do_not_enforce_on_create: false,
          required_status_checks: [{ context: 'static' }, { context: 'test' }],
        },
      },
    ],
  },
  {
    name: 'release-tag-protection',
    target: 'tag',
    enforcement: 'active',
    bypass_actors: adminBypass,
    conditions: {
      ref_name: {
        include: [
          'refs/tags/vscode-v*',
          'refs/tags/figma-plugin-v*',
          'refs/tags/zed-v*',
          'refs/tags/cli-v*',
          'refs/tags/spec-v*',
        ],
        exclude: [],
      },
    },
    rules: [{ type: 'creation' }, { type: 'update' }, { type: 'deletion' }],
  },
];

if (dryRun) {
  console.log(JSON.stringify(rulesets, null, 2));
  process.exit(0);
}

const existing = JSON.parse(
  execFileSync('gh', ['api', `repos/${repo}/rulesets`], { encoding: 'utf8' }),
);

for (const spec of rulesets) {
  const match = existing.find((r) => r.name === spec.name);
  const endpoint = match
    ? `repos/${repo}/rulesets/${match.id}`
    : `repos/${repo}/rulesets`;
  const method = match ? 'PUT' : 'POST';
  execFileSync('gh', ['api', '--method', method, endpoint, '--input', '-'], {
    input: JSON.stringify(spec),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log(`${match ? 'Updated' : 'Created'} ruleset: ${spec.name}`);
}
