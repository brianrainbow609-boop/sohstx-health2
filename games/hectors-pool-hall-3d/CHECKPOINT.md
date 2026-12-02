# Hector's Pool Hall 3D checkpoint

December 2, 2026. Base commit `6d65693`.

The new Game Hub card opens `/games/hectors-pool-hall-3d/`. The game imports the original physics, opponent AI, and rule modules. The original game directory is byte-for-byte unchanged. The 3D game has its own PWA scope, cache namespace, and rack save key.

## Verification

- Five deterministic model tests cover all six modes, mid-shot save replay, scratches, ball in hand, seeded AI, called pockets, camera mapping, and malformed saves.
- Four Chromium acceptance tests cover the Game Hub, desktop keyboard shots, 390px Android touch emulation, offline relaunch and install instructions, saved racks, storage isolation, and fallback for lost or unavailable WebGL.
- Repository game, Hub, catalog, and server regression checks passed except four baseline analytics event tests. Their DOM mock lacks `document.querySelector`. Both analytics files match the base commit.
- `node games/shared/game-qa.mjs` verifies catalog entry points and local asset references.

Run the new suites from the repository root with Playwright and Chromium installed.

```sh
node --test games/hectors-pool-hall-3d/model.test.mjs games/hectors-pool-hall-3d/acceptance.test.mjs
```

For a separate Playwright Core installation, set `POOL_PLAYWRIGHT` to its package path. Use `POOL_CHROMIUM` for an explicit Chromium executable.

## Local commit

The linked worktree could not create its Git index lock because its metadata is read-only. The verified commit is packaged in `checkpoint.bundle` with `6d65693` as its prerequisite. From a writable checkout containing that base, fetch the bundle's `refs/heads/hectors-pool-hall-3d` ref to import the commit.
