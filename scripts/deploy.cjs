const { ethers } = require("hardhat");
async function main() {
  const [signer] = await ethers.getSigners();
  if (!signer)
    throw Error("Provide a dedicated funded Sepolia signer in DEPLOYER_KEY.");
  const game = await (
    await ethers.getContractFactory("SilentSalvage", signer)
  ).deploy();
  await game.waitForDeployment();
  console.log("VITE_GAME_ADDRESS=" + (await game.getAddress()));
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
