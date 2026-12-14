# Pyram3D Engineering Handbook
Version 1.6 • 14 December 2026 • Development team • Status: draft for review

How Pyram3D is developed, tested and released. The stack is TypeScript, Vite, three.js, Vitest and Playwright, the same as the sister project CoD3s (D-07, document 08). Where a practice is planned but not yet in place, this handbook says so.

## Working practices

**Repository.** One repository for the application, its tests and these documents.

| Path | Contents |
|---|---|
| `src/core/` | Deterministic processing: colour, geometry, grid, sampling, mesh, STL and ZIP. No DOM or three.js, so it runs under Node and, later, in a Web Worker |
| `src/app/` | `settings.ts`: the settings panel as pure logic (field limits, checks, output size, derived values), tested without a browser |
| `src/ui/` | three.js preview (`viewer.ts`), 2D views (`draw.ts`) and export (`exporter.ts`) |
| `src/main.ts` | Wiring between the page and the modules above; it reads and writes the page and holds no geometry or settings rules |
| `tests/unit/` | Vitest, including the fixture and golden checks |
| `tests/e2e/` | Playwright browser tests |
| `tests/fixtures/` | Images used by the tests; grows into the asset set of document 06 |
| `scripts/` | `build-site.mjs`, which renders the documents into the site |
| `docs/` | Documents, schemas, generate_reference.py and its fixtures, kept together so `--check` runs in place |

Planned: `src/persistence/` (project files, recovery storage) with save and open, and `tools/` (benchmarks, fuzzing harnesses) with the nightly tests.

**Setup.** A new developer builds, tests and runs the application with three commands (`npm install`, `npm run dev`, `npm test`) on Windows, macOS or Linux with Node 22 or later; the README lists them. Dependency versions are pinned by package-lock.json. Python 3 is needed only for `generate_reference.py`.

**Branching and review.** Short-lived branches from main; changes reach main through pull requests with passing CI and, once there is more than one contributor, at least one approving review. Main is always releasable. Commit messages state what changed and why.

**Continuous integration.** On every pull request and push to main, on Linux (`.github/workflows/ci.yml`): type check, the Vitest suites, `generate_reference.py --check`, and the Playwright suite in Chromium against a fresh build. Each push to main that passes deploys the built site to GitHub Pages. Planned additions, per document 06: lint and format check, schema validation of the example files, the cross-browser parts of T-05 and T-09 in Firefox and WebKit, axe-core, the error-catalogue coverage check (T-29) and a dependency licence scan; nightly on the reference machine, T-19 performance with stored results for trend comparison, and T-25 fuzzing.

**Coding standards.** TypeScript in strict mode. Core geometry uses double precision and no global state; the GE-04 decode tables are constants in the source (TA-02, GE-22). Rules about settings live in `src/app/`, not in the page wiring, so they can be tested without a browser. Limits are defined once and shared by fields, checks and tests (T-28). Public functions in the core have tests. Reference requirement and test IDs in test names where practical. Planned: ESLint and Prettier with zero warnings, and an injectable layer for save, export, download and recovery storage so T-13 can inject failures.

**Documentation.** A change that alters behaviour updates the affected document in the same pull request, increases its version and adds a line to the change log in README.md. Document 03 changes need engineering lead approval and a new mapping ID if output geometry changes. The status lines in document 05 and the overview in README.md are kept in step with what the application actually does.

## Release

**Versioning.** Semantic versioning (major.minor.patch); the current application version is 0.1.0. The version appears in the STL header and sidecar.

**Deployment.** `npm run build` type-checks, builds the application with relative paths, so the site works at any path, and renders the documents next to it. CI deploys main to GitHub Pages; there is no installer, signing or update check (D-10). Planned: a Content-Security-Policy that allows scripts, styles, fonts and connections only from the site's own origin (NF-05); until then, T-23 checks in CI that no other host is contacted.

**Licensing.** The application and documents are licensed under PolyForm Noncommercial 1.0.0 (D-14, LICENSE). Every third-party dependency and its licence is recorded; today the only bundled dependency is three.js (MIT), named in README.md. A generated notices file published with the site is planned. Copyleft dependencies require product owner approval before use.

**Release checklist.** All tests green; manual tests T-11, T-18 (manual part) and T-20 to T-23 recorded; document 06 release evidence complete and its exit criteria met; known limitations listed; user guide matches the build.

## Support

**Diagnostics.** Once Copy diagnostics exists (TA-11), bug reports include its text and, if the user agrees, the project file. Until then, a report should name the browser and its version, the settings used and, if possible, the exported settings file, which records every setting of the export.
