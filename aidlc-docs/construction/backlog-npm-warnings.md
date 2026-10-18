# Backlog: `npm ci` deprecation warnings

**Status:** proposed, not started. Added 2026-10-18 while watching the first staging deploy (run 39068432762, `release/v0.5.0`).
**Why:** every CI run and every Docker build prints the same `npm warn deprecated` lines, which hides new warnings that matter. None of them fails a build.

## Baseline (rc.1 log, Docker build `npm ci`)

| Package | Pulled in by | Fix |
|---|---|---|
| `request@2.88.2`, `har-validator@5.1.5`, `uuid@3.4.0` (the last is from `request`; confirm with `npm ls uuid`) | `passport-patreon@1.0.1` (server) | Replace `passport-patreon` with a small OAuth2 strategy (`passport-oauth2` is probably already present for the other providers), or vendor the strategy. Touches Patreon login, so it needs a login test on staging. |
| `stable@0.1.8` | `svgo@2.8.0`, via `cssnano` (Angular build) and `parcel` | Goes away with the Angular/Nx upgrade, or with an `overrides` entry for `svgo`. |
| `sourcemap-codec@1.4.8` | `magic-string@0.26.7`, via `@nx/angular@16.3.2` | Nx upgrade. |
| `source-map-resolve@0.6.0` | `css@3.0.0` → `stylus@0.55.0`, via `@nx/webpack@16.3.2` | Nx upgrade. |

Only the **build-time** packages (the last three rows) are in the dev toolchain. `request` is a **runtime** dependency of the server image.

## Not yet captured

The warnings seen in the CI job's own `npm ci` step (as opposed to the Docker build) were not read; the list above comes from the Docker build of rc.1. Compare the two when picking this up, and include peer-dependency and `EBADENGINE` warnings if the CI step prints any.

## Suggested approach

1. Replace `passport-patreon` (removes three warnings and a runtime dependency on an unmaintained library).
2. Leave the other three to the Angular/Nx upgrade rather than adding `overrides`; check the log again after that.
3. Keep the check by suite/package name, not by count, since the Docker and CI installs print different prefixes.
