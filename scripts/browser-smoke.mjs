import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1100, height: 850 },
  });
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  const base = process.env.GAME_URL || "http://127.0.0.1:5177";
  await page.goto(base);
  await page.getByRole("button", { name: "Field manual" }).click();
  assert.ok(await page.locator("dialog").isVisible());
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add diver to North Star" }).click();
  await page.reload();
  assert.equal(await page.locator(".site output").last().textContent(), "1");
  await page.screenshot({
    path: "/tmp/silent-salvage-desktop.png",
    fullPage: true,
  });
  for (let i = 0; i < 3; i++)
    await page.getByRole("button", { name: "Launch dive" }).click();
  assert.equal(await page.locator(".logRow").count(), 3);
  await page.getByRole("button", { name: "Play again" }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({
    path: "/tmp/silent-salvage-mobile.png",
    fullPage: true,
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByRole("button", { name: "Sepolia", exact: true }).click();
  assert.ok(
    await page.getByRole("heading", { name: "Sepolia bridge" }).isVisible(),
  );
  await page.goto(base + "/?room=bad");
  assert.match(await page.locator("#status").textContent(), /Invalid room/);
  const sdkReady = await page.evaluate(async () => {
    const { initSDK } = await import("/zama/relayer-sdk-js.js");
    return Boolean(await initSDK({ thread: 2 }));
  });
  assert.ok(sdkReady);
  assert.deepEqual(issues, []);
  console.log(
    "Desktop and mobile practice, local persistence, three dives, manual, invite validation, and Zama WebAssembly startup passed.",
  );
} finally {
  await browser.close();
}
