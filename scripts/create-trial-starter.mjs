import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import { fileURLToPath } from 'node:url';

const frameworks = [
  'angular',
  'react',
  'nextjs',
  'svelte',
  'vanilla-ts',
  'vue',
];
const examples = ['pivot', 'tree'];
const root = fileURLToPath(new URL('../', import.meta.url));
const aliases = {
  '@revolist/revogrid-pro': '@revolist/rv-pro-trial',
  '@revolist/pivot': '@revolist/pivot-trial',
  '@revolist/charts': '@revolist/charts-trial',
};
const corePackages = [
  '@revolist/revogrid',
  '@revolist/angular-datagrid',
  '@revolist/react-datagrid',
  '@revolist/svelte-datagrid',
  '@revolist/vue3-datagrid',
];
// Public trial 4.13.4 depends on Core ^4.34.0. Do not copy the older
// 4.32.x override from the licensed starters into a fresh Trial install.
const verifiedCore = '4.35.0';
function compatibleCore(pinned) {
  const [major, minor] = pinned.split('.').map(Number);
  return major > 4 || (major === 4 && minor >= 35) ? pinned : verifiedCore;
}

function isWithin(parent, child) {
  const path = relative(parent, child);
  return path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

export function createTrialStarter(starter, destination) {
  const [framework, example, ...rest] = (starter || '').split('/');
  if (
    !frameworks.includes(framework) ||
    !examples.includes(example) ||
    rest.length
  ) {
    throw new Error(
      `Choose ${frameworks.join(', ')} and ${examples.join(' or ')} (e.g. react/tree).`,
    );
  }
  if (!destination) throw new Error('Specify a new destination directory.');

  const next = framework === 'nextjs';
  // Adapt the existing React example rather than maintaining a second grid.
  const source = join(root, next ? 'react' : framework, example);
  const target = resolve(destination);
  if (isWithin(root, target)) {
    throw new Error('Destination must be outside the starter checkout.');
  }
  if (existsSync(target))
    throw new Error(`Destination already exists: ${target}`);
  // The destination is new and mkdirSync requires an existing parent. Resolve
  // that parent to prevent a symlink/junction from writing into the checkout.
  const canonicalTarget = join(
    realpathSync(dirname(target)),
    basename(target),
  );
  if (isWithin(realpathSync(root), canonicalTarget)) {
    throw new Error('Destination must be outside the starter checkout.');
  }

  const manifest = JSON.parse(
    readFileSync(join(source, 'package.json'), 'utf8'),
  );
  for (const [paid, trial] of Object.entries(aliases)) {
    if (manifest.dependencies[paid]) {
      manifest.dependencies[paid] =
        `npm:${trial}@${manifest.dependencies[paid]}`;
    }
  }
  const core = compatibleCore(manifest.dependencies['@revolist/revogrid']);
  for (const name of corePackages) {
    if (manifest.dependencies[name]) manifest.dependencies[name] = core;
  }
  // pnpm 11 reads overrides from pnpm-workspace.yaml, not package.json.
  delete manifest.pnpm;
  if (next) {
    manifest.name = `revogrid-${example}-nextjs`;
    manifest.scripts = {
      dev: 'next dev --webpack',
      build: 'next build --webpack',
      preview: 'next start',
    };
    manifest.dependencies.next = '16.5.3';
    manifest.dependencies.react = '19.3.1';
    manifest.dependencies['react-dom'] = '19.3.1';
    delete manifest.devDependencies['@vitejs/plugin-react'];
    delete manifest.devDependencies.vite;
    manifest.devDependencies['@types/react'] = '^19.3.0';
    manifest.devDependencies['@types/react-dom'] = '^19.3.0';
    manifest.devDependencies['@types/node'] = '^24.0.0';
  }

  mkdirSync(target);
  if (next) {
    cpSync(join(root, 'scripts', 'nextjs-starter'), target, {
      recursive: true,
    });
    cpSync(
      join(source, 'src', 'App.tsx'),
      join(target, 'app', 'grid-example.tsx'),
    );
  } else {
    for (const name of [
      'src',
      'index.html',
      'tsconfig.json',
      'vite.config.ts',
      'svelte.config.js',
      'angular.json',
    ]) {
      const file = join(source, name);
      if (existsSync(file))
        cpSync(file, join(target, name), {
          recursive: true,
          filter: (file) => basename(file) !== 'node_modules',
        });
    }
  }
  if (framework === 'angular') {
    // Trial 4.13.4 Tree has a 4.48 MB initial bundle versus the licensed
    // starter's 3 MB ceiling; Pivot has 8.39 MB versus 5 MB. Keep
    // the existing warning and component-style
    // budgets; allow a separate, bounded evaluation build ceiling.
    const angularPath = join(target, 'angular.json');
    const angular = JSON.parse(readFileSync(angularPath, 'utf8'));
    const initial =
      angular.projects.app.architect.build.configurations.production.budgets.find(
        (budget) => budget.type === 'initial',
      );
    initial.maximumError = example === 'tree' ? '5MB' : '9MB';
    writeFileSync(angularPath, `${JSON.stringify(angular, null, 2)}\n`);
  }
  let workspace = readFileSync(join(source, 'pnpm-workspace.yaml'), 'utf8');
  for (const [paid, trial] of Object.entries(aliases)) {
    workspace = workspace.replaceAll(`${paid}@`, `${trial}@`);
  }
  // Replace only the top-level overrides block so other pnpm settings
  // remain intact even if a future template changes their order.
  workspace = workspace.replace(
    /(?:^|\n)overrides:\n(?:[ \t].*(?:\n|$))*/m,
    '\n',
  );
  workspace += `\n\noverrides:\n${corePackages.map((name) => `  '${name}': '${core}'`).join('\n')}\n`;
  writeFileSync(join(target, 'pnpm-workspace.yaml'), workspace);
  writeFileSync(
    join(target, 'package.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  writeFileSync(
    join(target, '.npmrc'),
    '@revolist:registry=https://trial.rv-grid.com/\n',
  );
  writeFileSync(
    join(target, '.gitignore'),
    'node_modules/\ndist/\n.next/\n.angular/\n*.tsbuildinfo\nnext-env.d.ts\n.env*\n',
  );
  writeFileSync(
    join(target, 'README.md'),
    `# ${framework} ${example} Trial starter\n\nRun \`pnpm install\`, then \`pnpm dev\`. Node and pnpm versions are declared in package.json.\nRun \`pnpm build\` to check production compilation.\n\nThis example uses Core ${core} and public Trial aliases in package.json. Trial builds are\nevaluation-only. No registry login is required. See https://pro.rv-grid.com/legal/trial/.\n\nTo upgrade, replace the Trial npm aliases with licensed versions and configure the\npaid registry using https://pro.rv-grid.com/guides/installation/.\n`,
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [, , starter, destination] = process.argv;
  try {
    createTrialStarter(starter, destination);
    console.log(
      `Created ${resolve(destination)} with anonymous trial packages.`,
    );
    console.log('Open the destination and run pnpm install, then pnpm dev.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
