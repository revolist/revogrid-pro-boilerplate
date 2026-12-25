import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTrialStarter } from './create-trial-starter.mjs';

const starters = process.argv.slice(2);
if (!starters.length)
  starters.push('react/tree', 'vue/tree', 'angular/tree', 'nextjs/tree');
const base = mkdtempSync(join(tmpdir(), 'revo-trial-matrix-'));
const env = { ...process.env, CI: 'true', NEXT_TELEMETRY_DISABLED: '1' };
// Use a clean user .npmrc to demonstrate credential-free installation even when
// the workstation is also configured for licensed registry access.
const npmrc = join(base, 'user.npmrc');
writeFileSync(npmrc, '');
env.NPM_CONFIG_USERCONFIG = npmrc;
env.npm_config_userconfig = npmrc;
env.NPM_CONFIG_GLOBALCONFIG = npmrc;
env.npm_config_globalconfig = npmrc;
env.NPM_CONFIG_REGISTRY = 'https://registry.npmjs.org/';
env.npm_config_registry = env.NPM_CONFIG_REGISTRY;
delete env.NODE_AUTH_TOKEN;
delete env.NPM_TOKEN;
function run(cwd, args) {
  const result = spawnSync(
    process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
    args,
    {
      cwd,
      env,
      stdio: 'inherit',
      shell: false,
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(
      `pnpm ${args.join(' ')} failed in ${cwd} (${result.status ?? result.signal})`,
    );
}
try {
  for (const [index, starter] of starters.entries()) {
    const target = join(base, `starter-${index}`);
    console.log(`\nVerifying ${starter}`);
    createTrialStarter(starter, target);
    try {
      run(target, ['install', '--no-frozen-lockfile']);
      run(target, ['build']);
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  }
} finally {
  rmSync(base, { recursive: true, force: true });
}
