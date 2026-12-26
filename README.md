# RevoGrid Pro — Boilerplate Examples

Starter templates for RevoGrid Pro packages across all major frameworks.
Each licensed example is a self-contained project you can clone, install, and run in minutes. You can also generate anonymous Trial starters (including Next.js App Router) from the same examples.

## Examples

| Folder   | Plugin                                      | Package                                      |
| -------- | ------------------------------------------- | -------------------------------------------- |
| `pivot/` | Pivot table with drag-and-drop configurator | `@revolist/pivot`, plus shared APIs from Pro |
| `tree/`  | Hierarchical tree data with expand/collapse | `@revolist/revogrid-pro`                     |

Each example is available for five frameworks:

```
<framework>/
  pivot/   # Pivot table with drag-and-drop configurator
  tree/    # Hierarchical tree data with expand/collapse
```

## Prerequisites

- **Node.js** 22.22.3+, 24.15+, or 26.x, matching the Angular 22 compatibility range. Release verification uses Node.js 24.
- **pnpm** 11.25+ (in the pnpm 11 line)
- The included `.npmrc` points `@revolist` packages to the RevoGrid package registry:

  ```bash
  @revolist:registry=https://npm.rv-grid.com/
  ```

  Use the package access supplied with your RevoGrid Pro licence.

## Quick start

Pick a framework and example:

```bash
cd vanilla-ts/pivot   # or vue/tree, svelte/pivot, etc.
pnpm install
pnpm dev
```

Open the URL printed in the terminal (usually `http://localhost:5173`).

Every starter imports package CSS through its public export, for example
`@revolist/revogrid-pro/styles.css` or `@revolist/pivot/styles.css`. Do not copy
an internal `dist/*.css` filename into an application; those filenames differ
between full and trial packages.

## Try a framework without a licence

With a supported Node.js version, npm, and Git installed, create and install a
new standalone Trial project in **one command**, without cloning the repository or
having pnpm installed globally:

```bash
npx --yes --package=github:revolist/revogrid-pro-boilerplate revogrid-create react/tree my-tree
cd my-tree
npm run dev
```

This runs the existing generator and installs with the exact pnpm version pinned
in the generated manifest. The CLI accepts only a new destination directory with
an existing parent; it stages generation and installation before releasing the
new directory and refuses to overwrite an existing file or directory. It does
not request or create licence credentials. Internet access is needed to retrieve
the CLI and public packages. The command can be pinned to a reviewed Git commit
by adding `#<commit-sha>` to the GitHub package specifier. The CLI is distributed
from this repository, not a separately published npm package.

Append `--skip-install` to generate files without installing dependencies. For
subsequent installs, use the project's pinned pnpm version. Run `npm run build`
to validate a production build; `npm run dev` starts the development server.

From the cloned repository root, the generator-only workflow is still available.
Choose one of `react`, `vue`, `angular`, `nextjs`, `svelte`, or `vanilla-ts`,
followed by `/tree` or `/pivot`:

```bash
node scripts/create-trial-starter.mjs react/tree ../my-tree
cd ../my-tree
pnpm install
pnpm dev
```

For example, use `vue/pivot`, `angular/tree`, or `nextjs/tree` instead. The generator
copies the existing example and writes a public-registry `.npmrc` and exact Trial
package aliases for the Pro and Pivot imports. It does not modify the source
checkout, copy the licensed lockfile, or require a token. The first install creates
an independent lockfile. With the tree starter, try **Collapse All**, then **Expand
All** to check the interaction.

The Next.js variant uses the App Router and a client-only dynamic import
(`ssr: false`) to prevent evaluating grid plugins on the server. It reuses the
React example, including Revo UI controls. Use `pnpm build` to validate production
compilation, then `pnpm preview` to serve the production build. The generated
Next.js starter explicitly uses Webpack: the obfuscated 4.13.4 Trial build
exceeded the available memory during a Turbopack build, while the Webpack
production build and Tree interaction succeeded. This does not imply the same
limitation in licensed packages. The grid runs client-side, not server-rendered.

Trial packages are obfuscated evaluation builds, not licensed production builds.
They may have different build, performance, CSP, or debugging characteristics.
The generated Angular examples retain their bundle-size warnings but use a
separate, bounded Trial build error thresholds (Tree 5 MB, Pivot 9 MB) because
the obfuscated packages are larger. The licensed projects and their budgets are unchanged.
See the [trial package limitations](https://pro.rv-grid.com/legal/trial/). To upgrade,
replace the Pro/Pivot npm aliases in the generated `package.json` with the licensed
package versions and follow the [paid installation guide](https://pro.rv-grid.com/guides/installation/).
The application imports stay unchanged.

Maintainers can regenerate and build a public starter matrix without accessing the
paid registry:

```bash
pnpm test:trial-starter
pnpm test:trial-cli
pnpm verify:trial-starters react/tree vue/tree angular/tree nextjs/tree
```

This matrix creates a temporary standalone project per requested starter; it
installs from the public Trial registry and builds for production. It is not a
replacement for licensed-package verification below.

For a real browser check, install the repository's verification dependencies and
Chromium once, then launch the generated application with `pnpm preview`:

```bash
pnpm install
pnpm exec playwright install chromium
node scripts/smoke-trial-starter.mjs tree http://localhost:4173
```

Use the actual URL printed by the application; substitute `pivot` for a Pivot
starter. The checks exercise Tree expand/collapse or Pivot totals (5350 sales and
84 quantity) and fail on unexpected browser errors or local HTTP errors. For
WebKit, install `playwright install webkit` and set `STARTER_BROWSER=webkit`
when invoking the smoke script.

## Available scripts

| Script         | Description                          |
| -------------- | ------------------------------------ |
| `pnpm dev`     | Start the Vite dev server with HMR   |
| `pnpm build`   | Type-check and build for production  |
| `pnpm preview` | Preview the production build locally |

From the repository root, maintainers can reproduce the clean compatibility
gate for every framework and both examples:

```bash
pnpm verify:starters
```

The command performs a frozen install and production build in each starter. It
is intentionally suitable for the separate release verification flow; it does
not use monorepo workspace packages or an existing root `node_modules` tree.

## Packages used

| Package                                     | Description                                    |
| ------------------------------------------- | ---------------------------------------------- |
| [`@revolist/revogrid`](https://rv-grid.com) | Core grid (Web Component)                      |
| `@revolist/pivot`                           | Direct Pivot API at version 4.13.4             |
| `@revolist/revogrid-pro`                    | Shared Pro APIs and Tree API at version 4.13.4 |

## Project structure

```
revogrid-pro-boilerplate/
├── angular/
│   ├── pivot/
│   └── tree/
├── react/
│   ├── pivot/
│   └── tree/
├── svelte/
│   ├── pivot/
│   └── tree/
├── vanilla-ts/
│   ├── pivot/
│   └── tree/
└── vue/
    ├── pivot/
    └── tree/
```

## Licence

These boilerplate files are MIT-licensed.  
The examples install the commercial RevoGrid Pro packages from `https://npm.rv-grid.com/`.
