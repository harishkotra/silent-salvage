# Silent Salvage implementation plan

## Product and win condition

Two captains have nine divers each for three dives. On each dive they secretly distribute a portion of their remaining crew between three wrecks worth 2, 3, and 5 salvage. Larger crew wins that wreck. Equal deployments recover nothing. Spent crew never returns. Highest cumulative haul wins. Players learn the pattern of wreck outcomes, while the precise deployment and reserves remain confidential. All-zero deployment is a legal bluff.

## Interaction and visual design

Use a working nautical chart as the game surface. Bathymetric contours surround three hand-drawn wreck silhouettes with individual crew steppers. Deep water #123b4b, sounding lines #4e8490, foam #f1f4df, signal orange #ffc280, and night #102b38. A serif logbook title contrasts with humanist sans-serif controls, large touch targets, permanent rules access, visible keyboard focus, and text alongside all outcome colors. On narrow screens stack the wrecks, preserving their order. Show score and crew next to the decision. After each reveal, retain the outcomes in a log.

## Execution sequence

1. Build a pure deterministic scoring model and a single-player training opponent that chooses without reading the player's orders. Persist training progress for reload. Test ties, all-in strategies, and score aggregation.
2. Implement two-seat rooms on Zama's Solidity FHEVM. Bind player input proofs to account and contract. Preserve only encrypted allocations and reserves. Enforce roster and round onchain. Widen inputs before summing to prevent overflow. Invalid orders become a zero commitment without leaking validity. Repeated transactions must fail.
3. Make only the three encrypted winner codes publicly decryptable after both orders. Contract verifies KMS decryption signatures before applying deterministic points. Leave each reserve decryptable only by its owner. No randomness participates in settlement.
4. Connect an injected Sepolia wallet, create or join a room by ID, verify bytecode presence, encrypt and submit three orders, refresh after opponent moves, decrypt reserve privately, and finalize a full match. Reconnect via shareable room URL. Distinguish practice and Sepolia clearly.
5. Compile locally with pinned solc. Exercise clean deployment, real encrypted inputs and mocked coprocessor resolution on Hardhat. Build the production client and play training through completion in a browser. Verify mobile overflow and controls.
6. Release gate: provision a dedicated funded Sepolia signer, deploy the tested bytecode, build with its address, and complete one match with two distinct wallets against the live relayer. Record contract address, game ID, and transaction receipts before describing the release as live.

## Judging and handoff

| Criterion | Evidence |
|---|---|
| Gameplay and UX | Three dives with fixed resources reward saving divers and bluffing. Training requires no wallet. |
| Confidentiality | Spectator receives only wreck winner codes after both moves. Wallets, timing, outcomes and cumulative scores are public. Observers can infer bounds from outcomes. |
| Fairness | Encrypted comparison, input proof binding, immutable rules and signed public decryption. No random settlement or server-selected winner. |
| Functionality | Run mock integration and UI tests, then independently validate the funded two-wallet Sepolia release gate. |
| Code quality | Locked dependencies, explicit build and deploy scripts, source and reproducible tests. |
| Demo | Human presenter spends 30s explaining hidden allocations, 75s showing two signed orders and resolution, 40s inspecting output versus secret inputs, then 35s on strategic implications and replay. |

Organizer requires a Sepolia deployment, frontend, documentation, three-minute human-presented pitch and an X announcement. Close December 14, 2026 at 23:59 AoE. The team controls public publication, signing and human recording. [Official challenge](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)

## Verification record

- Production build and Solidity compilation passed using the locked dependency set.
- Two scoring tests and a full three-dive mock-coprocessor contract integration passed, including proof forgery, duplicates, ACL checks, replay, and overspending.
- Chromium played three dives on the production preview, retained a draft across refresh, opened and closed the manual, and confirmed no horizontal overflow at 360px. The browser initialized the WebAssembly runtime from packaged assets with isolation headers enabled.
- A read-only SDK instance initialized against the public Sepolia RPC and V2 Zama relayer. No signing or public game deployment took place.
- Pending release evidence: live address, two-wallet Sepolia match and receipts, public frontend, real-person pitch, X introduction, and submission form.

## December 4 release recheck

The V2 Sepolia relayer returned public key and CRS metadata. No dedicated deployer signer or configured public contract address was present. A two-browser regression run completed a three-dive match on Hardhat with mock FHE transport, preserving drafted orders when the rival submitted first. Both captains saw the final 6–15 score. Live deployment and human submission evidence remain outstanding.
