# Silent Salvage

Two captains compete for the cargo of three North Atlantic wrecks. Nine divers must last three dives. Send a larger crew to a wreck to claim its salvage. A tie pays neither captain. Every diver sent stays below. Whoever recovers the most salvage wins.



https://github.com/user-attachments/assets/c1058580-2cd2-4b22-b8ac-44548994d75d



## Play locally

Use Node 22 and npm. From this directory run:

```sh
npm ci
npm test
npm run dev -- --port 5177
```

Open http://127.0.0.1:5177. In **Practice**, use the + and − buttons to set each crew, then **Launch dive**. The opposing captain chooses independently. Compare each wreck in the dive log and adjust your next deployment. A zero-diver order conserves your reserve. Practice progress survives a reload on the same device. Practice uses ordinary local game state.

## Run verification

```sh
npm run compile
npm test
npm run build
```

With Chrome installed and the server running, execute `node scripts/browser-smoke.mjs`. Set `GAME_URL` to test a preview or custom local URL. The script plays a full match, reloads a saved draft, checks the 360px layout, opens the field manual, exercises invite validation and initializes both Zama WebAssembly libraries.

The Solidity suite deploys a fresh contract into Hardhat with Zama's local coprocessor. It exercises both seats, three rounds, allocation proofs, signatures, onchain tallies, ACL isolation, over-budget orders, and stale transactions. It checks transaction compute budgets using Zama's plugin. The second order, which also compares both crews, measured 1,357,576 total HCU and 586,032 sequential HCU against the installed host limits of 20 million and 5 million.

With Chrome installed, run `npm run test:wallet-ui` for a two-browser multiplayer regression test. It opens an in-memory Hardhat room, joins through the invitation, submits two wallet orders each dive, obtains signed mock coprocessor results, and checks both clients against the final contract score. The local test substitutes browser wallets and the relayer transport. A separate Sepolia match supplies public deployment evidence.

On December 4, 2026, `npm audit --omit=dev` reported zero findings. The full development tree reported 14 low, three moderate, and two high advisories. Production and test toolchains have separate exposure. The ethers WebSocket override pins the patched 8.23.1 release while retaining compatibility with the template.

## Sepolia release

Deployment needs an operator-controlled Sepolia wallet funded with test ETH. Set `DEPLOYER_KEY` and `SEPOLIA_RPC_URL` in the deploy shell's environment. Keep private keys out of client variables and Git. Hardhat reads the shell environment.

```sh
npm run deploy:sepolia
```

The command prints a public `VITE_GAME_ADDRESS` setting. Put that setting in `.env.local`, then restart Vite or run `npm run build`. Deploy the contents of `dist/` at the root of an HTTPS origin. Configure both `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Serve WASM with `application/wasm`. Vite dev and preview configure these headers locally. The browser loads the bundled Zama runtime only when used.

1. Open **Sepolia**, connect a wallet, and select **Open room**. Share the resulting URL with another captain.
2. The second captain connects a different Sepolia account and selects **Take second seat**. Wallets need test ETH to send moves. The original captain uses **Refresh room** to see the second seat.
3. Each captain selects **Read private reserve** and signs the typed authorization. Adjust the crew and select **Seal encrypted orders**. The SDK encrypts amounts before the wallet submits them.
4. After the second transaction confirms, either captain refreshes and selects **Reveal dive**. The relayer returns a public proof for three site winners. The contract validates that proof before adding points.
5. Refresh both screens and play the remaining dives. Record the contract URL, room ID, order and settlement transactions, and final board for submission.

An unclaimed second seat is public. Abandoned matches remain open or unfinished; players can create another room. The game holds no assets. Anyone can settle after both orders, and anyone watching a room can read public scores. Players can infer limited information about each other from outcomes. The encrypted reserve handle can only be privately decrypted by its owner. Use independent devices or browser profiles for the two-wallet demo.

This build has no published Sepolia deployment or live two-wallet transaction evidence. It follows the sponsor-linked Hardhat template's compatible dependency set, including its pinned legacy relayer SDK and explicit V2 testnet route. Verify live play before submission.

## Competition delivery

Provide public frontend, contract and source links; document deployment and verification; record a three-minute real-person pitch and publish the required project introduction on X. The implementation plan maps the product to the judging criteria and contains a timed demo outline. [Official Zama Season 5 brief](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)

## Architecture and technology

| Layer | Technology |
| --- | --- |
| UI | HTML, CSS, vanilla JavaScript, Canvas chart artwork |
| Practice engine | Pure JavaScript rules, localStorage |
| Wallet | EIP-1193 injected provider, ethers v6 |
| Encrypted input and decryption | Zama Relayer SDK, WebAssembly |
| Game contract | Solidity 0.8.28, Zama FHEVM |
| Build and tests | Vite, Hardhat, FHEVM plugin, Node test runner, Playwright Core |

```mermaid
flowchart LR
    A[Captain A browser] -->|Encrypted orders and proofs| C[SilentSalvage contract]
    B[Captain B browser] -->|Encrypted orders and proofs| C
    C -->|FHE comparisons and reserve changes| F[Zama coprocessor]
    A -->|Private reserve authorization| R[Zama relayer and KMS]
    B -->|Private reserve authorization| R
    F --> R
    R -->|Signed public winner values| A
    A -->|Settlement transaction and proof| C
    C -->|Public scores and dive log| A
    C -->|Public scores and dive log| B
    P[Practice browser] --> G[Local rules engine]
    G --> L[(Local storage)]
```

The browser has two execution paths. Practice uses the JavaScript scoring engine and a simulated rival. The Sepolia path uses injected wallets, encrypted inputs and the game contract. Both use the same three wreck values and three-dive rule.

### Rules and contract state

Each captain starts with nine divers. The Minnow is worth two salvage, Orchid Bell three and North Star five. A crew can deploy zero divers to any site. All deployed divers are spent. Ties earn neither captain salvage for that wreck.

The contract keeps encrypted reserves and order quantities, with a public bitmask tracking submissions. The client exposes public scores, dive number and winner history. An order must come from a seated captain for the current dive. The encrypted sum is computed as a 16-bit value to avoid overflow when adding three 8-bit inputs.

```solidity
euint16 sum = FHE.asEuint16(0);
for (uint8 i; i < 3; ++i) {
    crew[i] = FHE.fromExternal(inputs[i], proof);
    sum = FHE.add(sum, FHE.asEuint16(crew[i]));
}
ebool valid = FHE.le(sum, FHE.asEuint16(r.reserve[seat]));
```

Invalid allocations silently become zero orders through encrypted selection. They leave the reserve unchanged and avoid publishing a validity bit. Each wreck is compared with encrypted operations, yielding 0 for a tie, 1 for the first captain and 2 for the second.

### Wallet interaction

The chain adapter in `src/chain.mjs` constructs an encrypted three-value input bound to the contract and account. The SDK returns handles and an input proof for the wallet transaction.

```js
const i = await instance();
const input = i.createEncryptedInput(address, signer.address);
for (const n of amounts) input.add8(n);
const { handles, inputProof } = await input.encrypt();
await (await game.order(id, dive, handles.map(h => hexlify(h)),
  hexlify(inputProof))).wait();
```

Only winner handles become publicly decryptable. The contract verifies a signed result before updating scores and advancing the round.

```solidity
FHE.checkSignatures(outcomeHandles(id), encoded, proof);
uint8[3] memory result = abi.decode(encoded, (uint8[3]));
```

```mermaid
sequenceDiagram
    participant A as Captain A
    participant C as Contract
    participant B as Captain B
    participant R as Relayer
    A->>C: Encrypted order + proof
    B->>C: Encrypted order + proof
    C->>C: Compare encrypted quantities
    A->>R: Public decrypt winner handles
    R-->>A: Winner codes and signature proof
    A->>C: Settle current dive
    C->>C: Verify proof and award salvage
    B->>C: Read updated board
```

## Project structure

- `contracts/SilentSalvage.sol` manages rooms, encrypted budgets, outcome handles and settlement.
- `src/game.mjs` implements the practice scoring engine.
- `src/chain.mjs` handles wallet and encryption operations.
- `src/main.mjs` coordinates game state, drafting and refresh.
- `src/chart.mjs` and `src/style.css` render the nautical chart and responsive presentation.
- `scripts/deploy.cjs` deploys to the configured Sepolia network.
- `test/` contains rules, FHEVM contract and two-wallet browser tests.

## Contributing

Fork the repository and clone your fork, then install dependencies and create a feature branch.

```sh
git clone "YOUR_FORK_URL"
cd silent-salvage
git switch -c feature/your-idea
npm ci
npm test
npm run build
npm run test:wallet-ui
```

Commit the relevant files and open a pull request with the proposed behavior and test evidence. Keep local keys, generated builds and recordings out of Git. For contract changes, check input bounds, access controls, settlement proofs, stale rounds and compute cost. For frontend changes, test in practice mode and in the local two-wallet fixture.

### Ideas to contribute

- Invite-only or expiring rooms with abandonment handling.
- More balanced practice opponents and a strategy tutorial.
- Alternative wreck layouts and larger configurable matches with explicit compute-budget checks.
- Accessible high-contrast chart options and reduced-motion feedback.
- Wallet reconnect and automated room refresh improvements.
- A public replay viewer that displays only revealed outcomes.
- Sepolia integration test fixtures with a dedicated funded test wallet.

See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for design decisions and the original testnet release criteria.

## License

MITNC-1.1: MIT-style terms plus a No Capture clause.

Use, copy, modify, merge, publish, distribute and sell this freely, commercial use included.

It is not OSI open source. A lab that trains on public knowledge and then restricts public
research, or VIP-gates frontier models to a hand-picked few, is excluded from the license
until that conduct has been cured publicly for 30 consecutive days.

See [LICENSE](LICENSE) for the full text.
