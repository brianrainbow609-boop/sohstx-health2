# SuperETX Tempest Delver 3D phases 1 and 2

December 2, 2026, 07:35 Central. Local candidate based on detached HEAD `2ee4070` in `SX-delver-3d-20261202`.

- Phase 1 adds a local, first-person WebGL renderer with depth testing, seeded connected chambers, collision, keyboard navigation, and a touch joystick with turn and interaction buttons. The View selector offers Classic. 3D startup checks the context, shaders, buffers, and first draw. Context loss activates Classic, with a manual 3D retry available after restoration.
- Phase 2 adds zone lighting and fog, procedural materials and geometry, animated enemy silhouettes, attack feedback, and the existing turn-based progression through all three zones. The original save key serves both views. New runs carry a floor seed. The 3D pose is optional and Classic retains its saved tile. The PWA cache includes the entire local renderer.
- The 3D view draws static terrain and dynamic objects in at most two draws per rendered frame. It caps resolution at 1.5 device pixels per CSS pixel and a 960-pixel framebuffer width, with drawing scheduled at up to 32 frames per second.
- Node model tests passed 3/3 and checked 180 seeded route chambers, reachability, collision boundaries, and old pose compatibility. The games-only non-browser suite passed 66/66. The repository-wide non-browser run hit four existing failures in the unchanged analytics event suite. That suite reproduced all four in isolation because its mock document lacks `querySelector`.
- Chromium browser tests passed 4/4 on the final run. Coverage includes a nonblank WebGL framebuffer, desktop movement and reload, three-zone progression, Android emulation at 390 by 844 CSS pixels, simultaneous touch controls and cancellation, combat taps, standalone manifest, service-worker offline play, saved preference, unsupported WebGL fallback, and live context loss and restoration. All scenarios asserted zero browser console errors and uncaught page errors. Desktop and mobile screenshots were inspected. The optional screenshots and tests use local synthetic seeds and saves.
- The workspace changes are confined to Delver and its three asset-publish exclusions. No push or deployment.

Run from the repository root with Playwright installed. The suite starts its own loopback HTTP server. For an existing Playwright Core installation, set `DELVER_PLAYWRIGHT` to the absolute package path and `DELVER_CHROMIUM` to the local executable. Set `DELVER_SCREENSHOTS` to an absolute output directory to capture the desktop and mobile views.

```powershell
node --test games/tempest-delver/delver-model.test.mjs games/tempest-delver/delver.browser.test.mjs
git diff --check
```

## Follow-up backlog

1. Profile a physical Android handset and iOS Safari, including orientation, touch cancellation, battery load, and actual home-screen launch.
2. Verify a live upgrade from a previously installed v5 worker when a release is separately authorized.
3. Consider larger optional room layouts, environmental detail, and a route map after measuring frame time on low-end phones.

## Local commit status

Git staging was blocked by the workspace permissions. Git could not create the linked worktree's `index.lock` under `source-checkout/.git/worktrees/SX-delver-3d-20261202`. The verified files remain in the development worktree. The next executable action is a local commit from a session with write access to that Git metadata.
