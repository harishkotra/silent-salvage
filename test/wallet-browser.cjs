// Two browser contexts share an in-process, unfunded Hardhat chain. Only the
// injected wallets and external Zama transport are substituted in this test.
const { ethers, fhevm, network } = require("hardhat");
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
async function attach(page, signer, contract) {
  const address = signer.address;
  await page.exposeFunction(
    "walletRequest",
    async ({ method, params = [] }) => {
      if (["eth_requestAccounts", "eth_accounts"].includes(method))
        return [address];
      if (method === "wallet_switchEthereumChain") return null;
      return network.provider.send(method, params);
    },
  );
  await page.addInitScript(() => {
    window.ethereum = { request: window.walletRequest };
  });
  const keypair = fhevm.generateKeypair();
  const example = fhevm.createEIP712(keypair.publicKey, [contract], 1, 1);
  await page.exposeFunction("mockEncrypt", async (values) => {
    const input = fhevm.createEncryptedInput(contract, address);
    for (const n of values) input.add8(n);
    const { handles, inputProof } = await input.encrypt();
    return {
      handles: handles.map((h) => ethers.hexlify(h)),
      inputProof: ethers.hexlify(inputProof),
    };
  });
  await page.exposeFunction("mockUserDecrypt", async (...args) => {
    const result = await fhevm.userDecrypt(...args);
    return Object.fromEntries(
      Object.entries(result).map(([k, v]) => [k, Number(v)]),
    );
  });
  await page.exposeFunction("mockPublicDecrypt", async (handles) => {
    const { abiEncodedClearValues, decryptionProof } =
      await fhevm.publicDecrypt(handles);
    return { abiEncodedClearValues, decryptionProof };
  });
  const typedTemplate = JSON.parse(
    JSON.stringify(example, (_, value) =>
      typeof value === "bigint" ? String(value) : value,
    ),
  );
  await page.addInitScript(
    ({ keypair, template }) => {
      window.salvageTestTransport = {
        generateKeypair: () => keypair,
        createEIP712(_key, _addresses, start, days) {
          const typed = structuredClone(template);
          typed.message.startTimestamp = String(start);
          typed.message.durationDays = String(days);
          return typed;
        },
        createEncryptedInput() {
          const crew = [];
          return {
            add8: (n) => crew.push(n),
            encrypt: () => window.mockEncrypt(crew),
          };
        },
        userDecrypt: (...args) => window.mockUserDecrypt(...args),
        publicDecrypt: (handles) => window.mockPublicDecrypt(handles),
      };
    },
    { keypair, template: typedTemplate },
  );
  await page.route("**/zama/relayer-sdk-js.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `export const SepoliaConfigV2 = {};
           export async function initSDK() { return true; }
           export async function createInstance() { return window.salvageTestTransport; }`,
    }),
  );
}
describe("two-wallet browser match", function () {
  this.timeout(180000);
  it("opens, joins, seals, reveals and plays all three dives using production UI", async () => {
    const [alice, bob] = await ethers.getSigners();
    const game = await (
      await ethers.getContractFactory("SilentSalvage")
    ).deploy();
    const contract = await game.getAddress();
    const { createServer } = await import("vite");
    const server = await createServer({
      server: { host: "127.0.0.1", port: 0 },
      define: { "import.meta.env.VITE_GAME_ADDRESS": JSON.stringify(contract) },
    });
    await server.listen();
    let browser;
    try {
      browser = await chromium.launch({ channel: "chrome" });
      const base = server.resolvedUrls.local[0];
      const a = await browser.newPage(),
        b = await browser.newPage();
      for (const [page, signer] of [
        [a, alice],
        [b, bob],
      ]) {
        await attach(page, signer, contract);
        page.setDefaultTimeout(10000);
      }
      const click = (p, name) =>
        p.getByRole("button", { name, exact: true }).click();
      const ready = async (p) => {
        await p.waitForFunction(
          () => !document.getElementById("create").disabled,
        );
        const text = await p.locator("#status").textContent();
        if (
          text &&
          /(error|reject|failed|invalid|missing|unsupported|could not|cannot)/i.test(
            text,
          )
        )
          throw Error(text);
      };
      await a.goto(base);
      await click(a, "Sepolia");
      await click(a, "Connect wallet");
      await click(a, "Open room");
      await ready(a);
      const url = a.url();
      assert.match(url, /room=1/);
      await b.goto(url);
      await click(b, "Connect wallet");
      await click(b, "Take second seat");
      await ready(b);
      await click(a, "Refresh room");
      await ready(a);
      for (let round = 1; round <= 3; round++) {
        for (const page of [a, b]) {
          await click(page, "Read private reserve");
          await ready(page);
        }
        await click(a, "Add diver to The Minnow");
        await click(b, "Add diver to North Star");
        await click(b, "Seal encrypted orders");
        await ready(b);
        await click(a, "Refresh room");
        await ready(a);
        assert.equal(
          await a.locator(".site output").first().textContent(),
          "1",
          "Other captain’s order must preserve my draft",
        );
        await click(a, "Seal encrypted orders");
        await ready(a);
        await click(a, "Reveal dive");
        await ready(a);
        await click(b, "Refresh room");
        await ready(b);
        assert.equal(await b.locator(".logRow").count(), round);
      }
      assert.deepEqual(
        Array.from((await game.board(1)).score, Number),
        [6, 15],
      );
      for (const p of [a, b])
        assert.match(
          await p.locator("#orderTitle").textContent(),
          /Starboard captain wins/,
        );
    } finally {
      await browser?.close();
      await server.close();
    }
  });
});
