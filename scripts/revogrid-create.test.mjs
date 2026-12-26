import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createProject, parseArgs } from './revogrid-create.mjs';

function fixture(fn) {
  const base = mkdtempSync(join(tmpdir(), 'revo-create-test-'));
  try {
    fn(base);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

test('parse only the documented noninteractive command', () => {
  assert.deepEqual(parseArgs(['react/tree', 'my app']), {
    starter: 'react/tree',
    destination: 'my app',
    skipInstall: false,
  });
  assert.deepEqual(parseArgs(['nextjs/pivot', 'my app', '--skip-install']), {
    starter: 'nextjs/pivot',
    destination: 'my app',
    skipInstall: true,
  });
  assert.deepEqual(parseArgs(['--help']), { help: true });
  for (const args of [
    [],
    ['react/tree'],
    ['--force', 'app'],
    ['react/tree', '--force'],
    ['react/tree', 'app', '--force'],
    ['react/tree', 'app', '--skip-install', 'extra'],
  ])
    assert.throws(() => parseArgs(args), /Usage/);
});

test('reuse generator and install exact pnpm version before releasing destination', () =>
  fixture((base) => {
    const target = join(base, 'my app');
    let calls = 0;
    assert.equal(
      createProject('react/tree', target, {
        install(project, version) {
          ++calls;
          assert.equal(version, 'pnpm@11.25.0');
          assert.equal(
            readFileSync(join(project, '.npmrc'), 'utf8'),
            '@revolist:registry=https://trial.rv-grid.com/\n',
          );
          assert.equal(
            readdirSync(base).filter((name) => name === 'my app').length,
            0,
          );
          writeFileSync(join(project, 'pnpm-lock.yaml'), 'test-lock');
        },
      }),
      target,
    );
    assert.equal(calls, 1);
    assert.deepEqual(readdirSync(base), ['my app']);
    assert.equal(
      readFileSync(join(target, 'pnpm-lock.yaml'), 'utf8'),
      'test-lock',
    );
    const manifest = JSON.parse(
      readFileSync(join(target, 'package.json'), 'utf8'),
    );
    assert.equal(
      manifest.dependencies['@revolist/revogrid-pro'],
      'npm:@revolist/rv-pro-trial@4.13.4',
    );
    assert.equal(manifest.dependencies['@revolist/revogrid'], '4.35.0');
  }));

test('skip-install uses the same Next Webpack starter and does not invoke installer', () =>
  fixture((base) => {
    const target = join(base, 'new');
    createProject('nextjs/pivot', target, {
      skipInstall: true,
      install() {
        assert.fail('Unexpected install');
      },
    });
    const manifest = JSON.parse(
      readFileSync(join(target, 'package.json'), 'utf8'),
    );
    assert.equal(manifest.scripts.build, 'next build --webpack');
    assert.match(
      readFileSync(join(target, 'app/page.tsx'), 'utf8'),
      /ssr: false/,
    );
    assert.ok(!readdirSync(target).includes('node_modules'));
  }));

test('reject existing file, directory and dangling symlink before installing', () =>
  fixture((base) => {
    const existing = join(base, 'existing');
    const file = join(base, 'file');
    const link = join(base, 'link');
    mkdirSync(existing);
    writeFileSync(join(existing, 'sentinel'), 'keep');
    writeFileSync(file, 'keep');
    const targets = [existing, file];
    if (process.platform !== 'win32') {
      symlinkSync(join(base, 'missing'), link);
      targets.push(link);
    }
    for (const target of targets) {
      assert.throws(
        () =>
          createProject('react/tree', target, {
            install() {
              assert.fail('Unexpected install');
            },
          }),
        /already exists/,
      );
    }
    assert.equal(readFileSync(file, 'utf8'), 'keep');
    assert.equal(readFileSync(join(existing, 'sentinel'), 'utf8'), 'keep');
    assert.deepEqual(
      readdirSync(base).sort(),
      process.platform === 'win32'
        ? ['existing', 'file']
        : ['existing', 'file', 'link'],
    );
  }));

test('failed generation or install rolls back only staging', () =>
  fixture((base) => {
    const target = join(base, 'new');
    assert.throws(() => createProject('../tree', target), /Choose/);
    assert.throws(
      () =>
        createProject('react/tree', target, {
          install(project) {
            writeFileSync(join(project, 'partial'), 'x');
            throw new Error('network failed');
          },
        }),
      /network failed/,
    );
    assert.deepEqual(readdirSync(base), []);
  }));

test('destination created while installing is never overwritten', () =>
  fixture((base) => {
    const target = join(base, 'new');
    assert.throws(
      () =>
        createProject('react/tree', target, {
          install() {
            mkdirSync(target);
            writeFileSync(join(target, 'sentinel'), 'keep');
          },
        }),
      { code: 'EEXIST' },
    );
    assert.equal(readFileSync(join(target, 'sentinel'), 'utf8'), 'keep');
    assert.deepEqual(readdirSync(base), ['new']);
  }));

test('a symlink parent retargeted during installation is rejected and the original stage is removed', () =>
  fixture((base) => {
    const original = join(base, 'original');
    const replacement = join(base, 'replacement');
    const alias = join(base, 'alias');
    mkdirSync(original);
    mkdirSync(replacement);
    writeFileSync(join(replacement, 'sentinel'), 'keep');
    const type = process.platform === 'win32' ? 'junction' : 'dir';
    symlinkSync(original, alias, type);
    assert.throws(
      () =>
        createProject('react/tree', join(alias, 'new'), {
          install() {
            unlinkSync(alias);
            symlinkSync(replacement, alias, type);
          },
        }),
      /changed during creation/,
    );
    assert.deepEqual(readdirSync(original), []);
    assert.deepEqual(readdirSync(replacement), ['sentinel']);
    assert.equal(readFileSync(join(replacement, 'sentinel'), 'utf8'), 'keep');
  }));

test('an unchanged symlink parent creates the requested project without leaving staging', () =>
  fixture((base) => {
    const original = join(base, 'original');
    const alias = join(base, 'alias');
    mkdirSync(original);
    symlinkSync(
      original,
      alias,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    const destination = join(alias, 'new');
    assert.equal(
      createProject('react/tree', destination, { skipInstall: true }),
      destination,
    );
    assert.deepEqual(readdirSync(original), ['new']);
  }));

test('a replaced real parent cannot cause cleanup of an unrelated stage', () =>
  fixture((base) => {
    const parent = join(base, 'parent');
    const movedParent = join(base, 'moved');
    mkdirSync(parent);
    let stageName;
    assert.throws(
      () =>
        createProject('react/tree', join(parent, 'new'), {
          install(project) {
            stageName = readdirSync(parent)[0];
            renameSync(parent, movedParent);
            mkdirSync(parent);
            mkdirSync(join(parent, stageName));
            writeFileSync(join(parent, stageName, 'sentinel'), 'keep');
          },
        }),
      /changed during creation/,
    );
    assert.deepEqual(readdirSync(parent), [stageName]);
    assert.equal(
      readFileSync(join(parent, stageName, 'sentinel'), 'utf8'),
      'keep',
    );
    assert.ok(readdirSync(movedParent).includes(stageName));
  }));

test('npm pack includes every generator input but excludes private registry config and locks', () => {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(
    npm,
    ['pack', '--dry-run', '--json', '--ignore-scripts'],
    {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      encoding: 'utf8',
      shell: process.platform === 'win32',
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const files = new Set(
    JSON.parse(result.stdout)[0].files.map((file) => file.path),
  );
  for (const framework of ['angular', 'react', 'svelte', 'vanilla-ts', 'vue']) {
    for (const example of ['tree', 'pivot']) {
      const prefix = `${framework}/${example}/`;
      for (const required of [
        'package.json',
        'pnpm-workspace.yaml',
        'tsconfig.json',
      ])
        assert.ok(files.has(prefix + required));
      assert.ok([...files].some((file) => file.startsWith(prefix + 'src/')));
    }
  }
  for (const file of [
    'scripts/revogrid-create.mjs',
    'scripts/create-trial-starter.mjs',
    'scripts/nextjs-starter/app/page.tsx',
  ])
    assert.ok(files.has(file));
  assert.ok(
    [...files].every(
      (file) =>
        !/(?:^|\/)(?:\.npmrc|pnpm-lock\.yaml|node_modules)(?:$|\/)/.test(file),
    ),
  );
});

test(
  'bin entry works when npm invokes it through a symlink',
  { skip: process.platform === 'win32' },
  () =>
    fixture((base) => {
      const bin = join(base, 'revogrid-create');
      const target = join(base, 'new project');
      symlinkSync(
        fileURLToPath(new URL('revogrid-create.mjs', import.meta.url)),
        bin,
      );
      const result = spawnSync(
        process.execPath,
        [bin, 'vue/tree', target, '--skip-install'],
        { encoding: 'utf8' },
      );
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /Created/);
      assert.equal(
        readFileSync(join(target, '.npmrc'), 'utf8'),
        '@revolist:registry=https://trial.rv-grid.com/\n',
      );
    }),
);
