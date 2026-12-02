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

## Phase 2 batch 1

2026-12-02T12:47:00.532Z · Added 128, 256 and 512 tile territory stages with stable plot addresses, a compact v3 save, and a 2.0 migration that preserves the original save. Classic engine untouched. Local development only. Next batch adds connected services, trade and transportation.

## Phase 2 batch 2

2026-12-02T12:48:55.123Z · Added school access and skilled jobs, household land value and demand, resource extraction, workshop inputs, retail supply, inventory, export depots, freight congestion, bus stops, bridge connections and fire coverage. Next batch exposes system feedback and adds map and mobile UI polish. Local development only.

## Phase 2 batch 3

2026-12-02T12:52:41.408Z · Added cached region overview and navigable minimap, terrain and building illustrations, eight map layers, touch-friendly build palette, road lines, and city systems panels. The 10-test combined Node and Edge run passed the original model, mobile/offline, Classic, and shared integration regressions. Next batch exercises new interactions and save upgrade in Edge. Local development only.

## Phase 2 batch 4 and release handoff

2026-12-02T12:57:07.612Z

- Combined regression passed all 14 tests on Node and local Edge. This included deterministic school, land value, road capacity, resource, freight, budget and dense 512-map serialization tests, plus shared Game Kit, catalog and Game Hub checks.
- Edge desktop at 1440 x 900 migrated a seeded 2.0 save with its city and ledger preserved, opened 256 and 512 territories, exercised the minimap and road lines, verified a blocked road line left the save untouched, then reopened the expanded city offline. A malformed current record remained intact and the legacy backup was still present.
- Edge mobile emulation at 390 x 844 played through the Village milestone, placed a school, checked the education and traffic layers, panned through actual browser touch events, and reloaded the city and Classic Survival offline. Install and launch routes, including extensionless links, remained available offline. Zero page errors in either browser run.
- Phase 2 stores the city in a separate v3 slot. It retains the 2.0 record and Classic Survival save key. Classic Survival source remains byte-identical to the starting revision.
- Changes are confined to the TLoves game directory. No push or deployment. The parent owns release and public service-worker rollout verification. Physical phone testing remains unperformed.
