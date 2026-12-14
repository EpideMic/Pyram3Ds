# Pyram3D Engineering Handbook
Version 1.5 • 8 December 2026 • Development team • Status: draft for review

The stack is TypeScript, Vite, three.js, Vitest and Playwright, the same as the sister project CoD3s (D-07, document 08).

## Working practices

**Repository.** One repository for the application, its tests and these documents. Layout: `src/core/` (deterministic processing; no DOM or three.js, so it runs under Node and in a Web Worker), `src/persistence/` (project files, export ZIP, recovery storage), `src/ui/` (panels and three.js preview), `src/main.ts` (wiring), `tests/unit/` (Vitest, including the fixture and golden checks), `tests/e2e/` (Playwright), `tests/assets/` (images and projects), `tools/` (benchmarks, fuzzing harnesses), `docs/` (documents, schemas, generate_reference.py and its fixtures, kept together so `--check` runs in place).

**Setup.** The root README must let a new developer build, test and run the application with at most three documented commands (`npm install`, `npm run dev`, `npm test`) on Windows, macOS or Linux with Node 22 or later. Dependency versions are pinned by package-lock.json.

**Branching and review.** Short-lived branches from main; changes reach main through pull requests with at least one approving review and passing CI. Main is always releasable. Commit messages state what changed and why.

**Continuous integration.** On every pull request, on Linux: type check, lint and format check, build, `generate_reference.py --check`, schema validation of example files, every test marked Auto in document 06 (Vitest; Playwright in Chromium; the cross-browser parts of T-05 and T-09 in Chromium, Firefox and WebKit), the error-catalogue coverage check (T-29) and a dependency licence scan. Each push to main deploys the built site to GitHub Pages. Nightly on the reference machine: T-19 performance with stored results for trend comparison, and T-25 fuzzing.

**Coding standards.** TypeScript in strict mode; ESLint and Prettier with zero warnings. Core geometry uses double precision and no global state; the GE-04 decode tables are constants in the source (TA-02, GE-22). Save, export, download and recovery storage go through an injectable layer so T-13 can inject failures. Public functions in the core have tests. Reference requirement and test IDs in test names where practical.

**Documentation.** A change that alters behaviour updates the affected document in the same pull request, increases its version and adds a line to the change log in README.md. Document 03 changes need engineering lead approval and a new mapping ID if output geometry changes.

## Release

**Versioning.** Semantic versioning (major.minor.patch). The application version appears in the STL header and sidecar.

**Deployment.** `npm run build` produces static files with relative paths, so the site works at any path. CI deploys main to GitHub Pages; no installer, signing or update check (D-10). The page carries a Content-Security-Policy that allows scripts, styles, fonts and connections only from its own origin (NF-05).

**Licensing.** Record every third-party dependency and its licence in a generated notices file published with the site. Copyleft dependencies require product owner approval before use. Application licence per D-14.

**Release checklist.** All tests green; manual tests T-11, T-18 (manual part) and T-20 to T-23 recorded; document 06 release evidence complete and its exit criteria met; known limitations listed; user guide matches the build.

## Support

**Diagnostics.** Users copy diagnostics with the Copy diagnostics button (TA-11). Bug reports include that text and, if the user agrees, the project file.
