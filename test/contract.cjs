const assert = require("node:assert/strict");
const { ethers, fhevm } = require("hardhat");
const { FhevmType } = require("@fhevm/hardhat-plugin");
describe("encrypted salvage match", function () {
  this.timeout(120000);
  it("settles three dives, hides reserves, rejects duplicate, forged and oversized orders", async function () {
    const [a, b, visitor] = await ethers.getSigners();
    const game = await (
      await ethers.getContractFactory("SilentSalvage")
    ).deploy();
    const address = await game.getAddress();
    await (await game.create()).wait();
    await assert.rejects(game.join(1));
    await (await game.connect(b).join(1)).wait();
    async function submit(player, dive, crew) {
      const input = fhevm.createEncryptedInput(address, player.address);
      for (const n of crew) input.add8(n);
      const { handles, inputProof } = await input.encrypt();
      const receipt = await (
        await game.connect(player).order(1, dive, handles, inputProof)
      ).wait();
      const { globalHCU, maxHCUDepth } = fhevm.computeTransactionHCU(receipt);
      assert.ok(globalHCU < 20000000 && maxHCUDepth < 5000000);
      if (dive === 1)
        console.log(
          "Order",
          player === a ? 1 : 2,
          "total HCU",
          globalHCU,
          "depth",
          maxHCUDepth,
        );
    }
    const scenarios = [
      [
        [2, 1, 1],
        [0, 1, 2],
        [1, 0, 2],
      ],
      [
        [255, 2, 0],
        [1, 0, 0],
        [2, 0, 0],
      ],
      [
        [0, 0, 5],
        [0, 0, 5],
        [0, 0, 0],
      ],
    ];
    for (const [index, [left, right, expect]] of scenarios.entries()) {
      const dive = index + 1;
      await submit(a, dive, left);
      await assert.rejects(game.outcomeHandles(1));
      await assert.rejects(submit(a, dive, left));
      await submit(b, dive, right);
      const handles = Array.from(await game.outcomeHandles(1));
      const { abiEncodedClearValues, decryptionProof } =
        await fhevm.publicDecrypt(handles);
      const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
        ["uint8[3]"],
        abiEncodedClearValues,
      )[0];
      assert.deepEqual(Array.from(decoded, Number), expect);
      await assert.rejects(game.settle(1, dive, abiEncodedClearValues, "0x01"));
      await (
        await game
          .connect(visitor)
          .settle(1, dive, abiEncodedClearValues, decryptionProof)
      ).wait();
      await assert.rejects(
        game.settle(1, dive, abiEncodedClearValues, decryptionProof),
      );
    }
    const state = await game.board(1);
    assert.equal(Number(state.dive), 4);
    assert.deepEqual(Array.from(state.score, Number), [2, 7]);
    const handle = await game.myReserve(1);
    assert.equal(
      await fhevm.userDecryptEuint(FhevmType.euint8, handle, address, a),
      0n,
    );
    await assert.rejects(
      fhevm.userDecryptEuint(FhevmType.euint8, handle, address, b),
    );
    await assert.rejects(fhevm.publicDecrypt([handle]));
    await assert.rejects(submit(a, 4, [0, 0, 0]));
  });
});
