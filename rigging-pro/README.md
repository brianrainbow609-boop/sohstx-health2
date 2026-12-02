# NickG’s Rigging Pro

Local development foundation. Keep the production asset exclusion in place until independent validation and explicit release approval. Serve the repository at localhost and open /rigging-pro/. For an isolated server and automated Chromium checks, run the acceptance script below.

## Calculation contract

Version 1.0.0 uses IEEE 754 double precision. Angular inputs are degrees measured above horizontal. Scalar inputs use the units shown for each model. Mass and force are distinct dimensions. No gravitational acceleration is assumed to turn a mass into a force. Density, forces, dimensions and contact area require explicit user input.

| Model | Idealized equation | Units and domain |
| --- | --- | --- |
| Conversion | input × source factor ÷ target factor | kg/lb, N/kN/lbf, m/ft, Pa/kPa/psi. Same dimension only. |
| Shape and density | ρV, with V = abc or π(D/2)²L | m, kg/m³ → m³ and kg. Uniform solid. |
| Two-point CG | (mA xA + mB xB) / (mA + mB) | kg and signed m from a shared datum → kg and m. |
| Two supports | RB = Fx/L, RA = F − RB | kN and m → kN. One static point load. 0 ≤ x ≤ L. |
| Two equal sling legs | T = F / (2 sin θ) | kN and 0.1–90° → kN per leg. Equal static sharing. |
| Boom segment | L cos θ, L sin θ | m and 0–90° → m from pivot. Rigid segment. |
| Average bearing pressure | F/A | kN and m² → kPa. Uniform pressure. |

Finite positive magnitudes are limited to 10⁻⁹–10⁹ in displayed units. Signed quantities are limited to ±10⁹. These numerical domains are not engineering criteria. Results round to ten significant digits in the interactive display. Snapshots retain the original numeric values and model version. The calculations exclude configuration effects, dynamics and site-specific behavior. They yield no capacity, equipment selection, inspection sign-off, compliance determination or lift authorization. Actual use requires verified manufacturer data, site-specific information and independent qualified review.

## Storage and release

The app owns its IndexedDB name, service worker scope and shell cache. Records are local to the browser profile and origin. Records and exports should be handled accordingly. The download is a human-readable report and is not a restorable backup. Clearing site data can remove local records. The current foundation does not provide sync, account access control, encryption at rest, revision history for text edits, document uploads, or reviewed inspection criteria. The equipment entry printed with a job is the copy captured when the plan was saved.

Bump the shell cache version when changing precached assets. An updated worker waits for existing app tabs to close before taking control so open tabs keep a consistent shell. Local records are outside cached assets.

- Unit tests with Node 24 via node --test rigging-pro/math.test.mjs
- Desktop, touch/mobile and offline acceptance via node rigging-pro/acceptance.mjs. Set RIGGING_CHROMIUM to a Chromium executable when needed.
- Before public release, obtain independent review of calculation models and results, reference content, manufacturer/configuration workflows, and applicable operational requirements. Obtain explicit release approval before enabling production assets.
