#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTrialStarter } from './create-trial-starter.mjs';

const usage = `Usage: revogrid-create <framework>/<tree|pivot> <new-directory> [--skip-install]\n\nFrameworks: react, vue, angular, nextjs, svelte, vanilla-ts\nCreates a standalone public Trial starter; no licence credentials are required.\nThe destination's parent must already exist. Existing files are never overwritten.\nUse --skip-install to generate without installing dependencies.\n`;

function assertNewDestination(target) {
  try {
    lstatSync(target);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  throw new Error(`Destination already exists: ${target}`);
}

function sameDirectory(path, identity) {
  try {
    const current = lstatSync(path);
    return (
      current.isDirectory() &&
      current.dev === identity.dev &&
      current.ino === identity.ino
    );
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

// Always select the package manager version from the generated project. npm
// exec also works on systems where Corepack is unavailable, without enabling
// a global shim or downloading the latest unpinned pnpm.
function installDependencies(project, packageManager) {
  const match = /^pnpm@(\d+\.\d+\.\d+)$/.exec(packageManager ?? '');
  if (!match)
    throw new Error('Expected an exact pnpm version in package.json.');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(
    npm,
    [
      'exec',
      '--yes',
      `--package=pnpm@${match[1]}`,
      '--',
      'pnpm',
      'install',
      '--no-frozen-lockfile',
    ],
    {
      cwd: project,
      stdio: 'inherit',
      // cmd.exe is needed for .cmd on Windows; every argument is fixed or
      // validated above, and the user path is passed as cwd, never shell text.
      shell: process.platform === 'win32',
      env: { ...process.env, CI: 'true', NEXT_TELEMETRY_DISABLED: '1' },
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `Dependency installation failed (${result.status ?? result.signal}).`,
    );
  }
}

export function createProject(
  starter,
  destination,
  { skipInstall = false, install = installDependencies } = {},
) {
  if (!starter || !destination) throw new Error(usage);
  const requested = resolve(destination);
  // Resolve the existing parent once: never follow a retargeted parent alias
  // during publication or recursive staging cleanup.
  const parent = realpathSync(dirname(requested));
  const parentIdentity = lstatSync(parent);
  const target = join(parent, basename(requested));
  assertNewDestination(target);
  // Generate and install in a sibling temporary directory. If anything fails,
  // only our own stage is deleted; an existing destination is never touched.
  const stage = mkdtempSync(join(parent, '.revogrid-create-'));
  const stageIdentity = lstatSync(stage);
  const project = join(stage, 'project');
  try {
    createTrialStarter(starter, project);
    if (!skipInstall) {
      const manifest = JSON.parse(
        readFileSync(join(project, 'package.json'), 'utf8'),
      );
      install(project, manifest.packageManager);
    }
    // Reserve the destination with mkdir (fails atomically if it appeared
    // during install). Move entries within the same filesystem; preserve
    // relative pnpm links and don't replace an existing destination directory.
    const unchangedParent = () =>
      realpathSync(dirname(requested)) === parent &&
      sameDirectory(parent, parentIdentity) &&
      sameDirectory(stage, stageIdentity);
    if (!unchangedParent()) {
      throw new Error(
        'Destination parent or staging directory changed during creation.',
      );
    }
    const names = readdirSync(project);
    // Keep the reservation private until publication is complete. A competing
    // creator cannot claim it, and other OS users cannot add colliding files.
    mkdirSync(target, { mode: 0o700 });
    const targetIdentity = lstatSync(target);
    const moved = [];
    try {
      for (const name of names) {
        if (!unchangedParent() || !sameDirectory(target, targetIdentity)) {
          throw new Error('Destination changed during creation.');
        }
        assertNewDestination(join(target, name));
        const identity = lstatSync(join(project, name));
        renameSync(join(project, name), join(target, name));
        moved.push({ name, identity });
      }
      if (!unchangedParent() || !sameDirectory(target, targetIdentity)) {
        throw new Error('Destination changed during creation.');
      }
      chmodSync(target, 0o777 & ~process.umask());
    } catch (error) {
      if (
        sameDirectory(target, targetIdentity) &&
        sameDirectory(stage, stageIdentity)
      ) {
        for (const { name, identity } of moved.reverse()) {
          const entry = join(target, name);
          const current = lstatSync(entry, { throwIfNoEntry: false });
          if (current?.dev === identity.dev && current.ino === identity.ino) {
            renameSync(entry, join(project, name));
          }
        }
        // Never remove a nonempty directory that now contains unrelated files.
        if (readdirSync(target).length === 0) rmdirSync(target);
      }
      throw error;
    }
    return requested;
  } finally {
    if (sameDirectory(stage, stageIdentity)) {
      rmSync(stage, { recursive: true, force: true });
    }
  }
}

export function parseArgs(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0]))
    return { help: true };
  const [starter, destination, ...options] = args;
  if (
    !starter ||
    starter.startsWith('-') ||
    !destination ||
    destination.startsWith('-') ||
    options.length > 1 ||
    (options.length === 1 && options[0] !== '--skip-install')
  ) {
    throw new Error(usage);
  }
  return {
    starter,
    destination,
    skipInstall: options.includes('--skip-install'),
  };
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) console.log(usage);
    else {
      const target = createProject(args.starter, args.destination, args);
      console.log(`Created ${target} with anonymous Trial packages.`);
      console.log(
        args.skipInstall
          ? 'Open the new directory, run the pinned pnpm install, then pnpm dev.'
          : 'Dependencies installed. Open the new directory and run pnpm dev (or npm run dev).',
      );
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
