import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  existsSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createTrialStarter } from './create-trial-starter.mjs';

for (const framework of [
  'react',
  'vue',
  'angular',
  'nextjs',
  'svelte',
  'vanilla-ts',
]) {
  for (const example of ['tree', 'pivot']) {
    test(`generate ${framework}/${example} without private registry or paid lock`, () => {
      const directory = mkdtempSync(join(tmpdir(), 'revo-starter-'));
      try {
        const target = join(directory, 'app');
        createTrialStarter(`${framework}/${example}`, target);
        const manifest = JSON.parse(
          readFileSync(join(target, 'package.json'), 'utf8'),
        );
        assert.match(
          manifest.dependencies['@revolist/revogrid-pro'],
          /^npm:@revolist\/rv-pro-trial@\d+\.\d+\.\d+$/,
        );
        if (example === 'pivot')
          assert.match(
            manifest.dependencies['@revolist/pivot'],
            /^npm:@revolist\/pivot-trial@\d+\.\d+\.\d+$/,
          );
        const core = manifest.dependencies['@revolist/revogrid'];
        for (const [name, version] of Object.entries(manifest.dependencies)) {
          if (/^@revolist\/(angular|react|vue3|svelte)-datagrid$/.test(name))
            assert.equal(version, core);
        }
        assert.equal(
          readFileSync(join(target, '.npmrc'), 'utf8'),
          '@revolist:registry=https://trial.rv-grid.com/\n',
        );
        assert.equal(existsSync(join(target, 'pnpm-lock.yaml')), false);
        assert.equal(existsSync(join(target, 'node_modules')), false);
        assert.ok(existsSync(join(target, 'README.md')));
        assert.ok(existsSync(join(target, '.gitignore')));
        const workspace = readFileSync(
          join(target, 'pnpm-workspace.yaml'),
          'utf8',
        );
        assert.ok(workspace.includes(`'@revolist/revogrid': '${core}'`));
        if (framework === 'nextjs') {
          assert.match(
            readFileSync(join(target, 'app', 'page.tsx'), 'utf8'),
            /ssr: false/,
          );
          assert.ok(existsSync(join(target, 'app', 'grid-example.tsx')));
          assert.equal(manifest.scripts.build, 'next build --webpack');
        } else {
          assert.ok(existsSync(join(target, 'src')));
          assert.ok(manifest.scripts.build);
        }
        if (framework === 'angular') {
          const angular = JSON.parse(
            readFileSync(join(target, 'angular.json'), 'utf8'),
          );
          const initial =
            angular.projects.app.architect.build.configurations.production.budgets.find(
              (budget) => budget.type === 'initial',
            );
          assert.equal(
            initial.maximumWarning,
            example === 'tree' ? '2MB' : '4MB',
          );
          assert.equal(
            initial.maximumError,
            example === 'tree' ? '5MB' : '9MB',
          );
        }
        assert.throws(
          () => createTrialStarter(`${framework}/${example}`, target),
          /already exists/,
        );
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }
}

test('reject unknown or traversal starter names before writing', () => {
  for (const invalid of [
    '../tree',
    'react/../tree',
    'react/tree/other',
    'missing/tree',
    'vue/missing',
  ]) {
    assert.throws(
      () => createTrialStarter(invalid, './should-not-exist'),
      /Choose/,
    );
  }
  assert.equal(existsSync('./should-not-exist'), false);
});

test('reject destinations within the checkout without writing', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  for (const relativeTarget of [
    'react/tree/..trial-safety-test',
    'vue/tree/trial-safety-test',
    'scripts/nextjs-starter/trial-safety-test',
  ]) {
    const target = join(root, relativeTarget);
    assert.equal(existsSync(target), false);
    assert.throws(
      () => createTrialStarter('react/tree', target),
      /outside the starter checkout/,
    );
    assert.equal(existsSync(target), false);
  }
});

test('reject a checkout destination through a symlink but allow an outside sibling', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const directory = mkdtempSync(join(tmpdir(), 'revo-starter-'));
  try {
    const alias = join(directory, 'checkout');
    symlinkSync(
      root,
      alias,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    const target = join(alias, 'react', 'tree', 'trial-safety-test');
    assert.throws(
      () => createTrialStarter('react/tree', target),
      /outside the starter checkout/,
    );
    assert.equal(existsSync(target), false);
    const outside = join(directory, '..trial-sibling');
    createTrialStarter('react/tree', outside);
    assert.ok(existsSync(join(outside, 'package.json')));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
