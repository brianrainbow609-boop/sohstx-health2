# SX TLoves City Builder 2.0 checkpoint

December 2, 2026, 06:30 Central. Local candidate based on detached HEAD `054bdb0`.

- The game launch opens City Builder 2.0. Classic Survival is available at `?mode=survival` on the original game directory. Its inline engine and sprite payload match the base revision after line-ending normalization. SHA-256 `b97ddef978b180090e6fc184eee1ecfe3e204a41594f1e4e2401595d02429db7`. The original save key is `sohstx.tloves.city.v1`. The city simulation uses the shared game kit with a separate versioned save.
- Implemented seeded 128 × 128 terrain, residential/commercial/industrial zoning, roads, tax and upkeep, power and water, parks/clinics, traffic and congestion, milestone grants and unlocks, advisor, touch and keyboard map controls, and offline play in both modes.
- The combined Node and Edge Playwright run passed 9 tests, including four city model regressions, the touch/browser flow, shared catalog and storage checks, and Game Hub tests. City model coverage includes profitable growth to the City milestone, avenue congestion relief, utility outages, road access, service coverage and save round trips.
- The browser used a 390 × 844 touch viewport. It placed zones and utilities, reached 24 residents, confirmed clinic unlock, exercised the map controls, reloaded offline, resumed Classic Survival into a raid, and opened the install and city launch routes offline, including extensionless URLs. Zero page errors. Physical Android and iOS testing were outside this run.
- The shared catalog test initially flagged the lost classic sprite index contract. Keeping the Classic Survival engine in its original document and routing the default launch to the new city document restored the contract. The progression test also exposed a tight jobs-to-residents growth threshold, which was adjusted and verified at 128 residents.
- No push or deployment. Parent owns release and production verification. On release, verify the public launch, Classic Survival link, and service-worker upgrade after prior game tabs close.

Run from the repository root with Playwright available. For the existing developer-console Playwright Core installation, set `TLOVES_PLAYWRIGHT` to its absolute `index.mjs` path and `TLOVES_BROWSER` to the local Chromium or Edge executable.

```powershell
node --test games/tloves-city-builder/city*.test.mjs games/shared/game-kit.test.mjs games/shared/catalog.test.mjs games/hub.test.mjs
git diff --check
```
