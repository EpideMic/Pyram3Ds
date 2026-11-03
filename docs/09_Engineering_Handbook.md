# Pyram3D Engineering Handbook
Version 1.4 • 2 November 2026 • Development team • Status: draft for review

Language-specific details are filled in once D-07 is decided (document 08).

## Working practices

**Repository.** One repository for the application, its tests and these documents. Proposed layout: `core/` (deterministic processing, no UI dependencies), `app/` (UI), `persistence/`, `tests/` (unit, fixture, integration; `tests/assets` for images), `tools/` (benchmarks, fuzzing harnesses), `docs/` (documents, schemas, generate_reference.py and its fixtures, kept together so `--check` runs in place).

**Setup.** The root README must let a new developer build, test and run the application with at most three documented commands on each supported platform. Pin toolchain and dependency versions.

**Branching and review.** Short-lived branches from main; changes reach main through pull requests with at least one approving review and passing CI. Main is always releasable. Commit messages state what changed and why.

**Continuous integration.** On every pull request, on Windows and macOS: build, lint and format check, `generate_reference.py --check`, schema validation of example files, every test marked Auto in document 06, the cross-platform golden comparison (T-09), the error-catalogue coverage check (T-29) and a dependency licence scan. Nightly on the reference machines: T-19 performance with stored results for trend comparison, and T-25 fuzzing.

**Coding standards.** Use the formatter and linter standard for the chosen language with zero warnings. Core geometry uses double precision and no global state, and is compiled without floating-point contraction (GE-22). File operations go through an injectable file-system layer so T-13 can inject failures. Public functions in the core have tests. Reference requirement and test IDs in test names where practical.

**Documentation.** A change that alters behaviour updates the affected document in the same pull request, increases its version and adds a line to the change log in README.md. Document 03 changes need engineering lead approval and a new mapping ID if output geometry changes.

## Release

**Versioning.** Semantic versioning (major.minor.patch). The application version appears in the STL header and sidecar.

**Packaging.** Signed installers: MSIX or signed MSI on Windows, notarised DMG on macOS. Update mechanism per D-10.

**Licensing.** Record every third-party dependency and its licence in a generated notices file shipped with the application. Copyleft dependencies require product owner approval before use. Application licence per D-14.

**Release checklist.** All tests green; manual tests T-11, T-18 (manual part) and T-20 to T-23 recorded; document 06 release evidence complete and its exit criteria met; known limitations listed; user guide matches the build.

## Support

**Diagnostics.** Users can open the log folder from the Help menu (TA-11). Bug reports include application version, platform, log files and, if the user agrees, the project file.
