import {
  BrowserProvider,
  Contract,
  isAddress,
  ZeroAddress,
  hexlify,
} from "ethers";
const abi = [
  "event Opened(uint256 indexed id,address indexed captain)",
  "function create() returns(uint256)",
  "function join(uint256)",
  "function board(uint256) view returns(address[2],uint8,uint8,uint8[2],uint8[3][3])",
  "function myReserve(uint256) view returns(bytes32)",
  "function order(uint256,uint8,bytes32[3],bytes)",
  "function outcomeHandles(uint256) view returns(bytes32[])",
  "function settle(uint256,uint8,bytes,bytes)",
];
export function configured() {
  return isAddress(import.meta.env.VITE_GAME_ADDRESS || "");
}
export async function connect() {
  const address = import.meta.env.VITE_GAME_ADDRESS;
  if (!configured())
    throw Error(
      "Sepolia contract pending deployment. Practice is ready to play.",
    );
  if (!window.ethereum)
    throw Error("Open this page in a browser with an Ethereum wallet.");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  await window.ethereum.request({
    method: "wallet_switchEthereumChain",
    params: [{ chainId: "0xaa36a7" }],
  });
  const provider = new BrowserProvider(window.ethereum),
    signer = await provider.getSigner();
  if ((await provider.getCode(address)) === "0x")
    throw Error("No contract found at the configured Sepolia address.");
  const game = new Contract(address, abi, signer);
  let sdk;
  async function instance() {
    if (sdk) return sdk;
    const url = new URL("/zama/relayer-sdk-js.js", location.origin).href;
    const { initSDK, createInstance, SepoliaConfigV2 } = await import(
      /* @vite-ignore */ url
    );
    await initSDK({ thread: 2 });
    sdk = await createInstance({
      ...SepoliaConfigV2,
      network: window.ethereum,
    });
    return sdk;
  }
  return {
    account: signer.address,
    async create() {
      const receipt = await (await game.create()).wait();
      for (const log of receipt.logs) {
        const e = game.interface.parseLog(log);
        if (e?.name === "Opened") return e.args.id.toString();
      }
      throw Error("Room creation receipt missing.");
    },
    async join(id) {
      await (await game.join(id)).wait();
    },
    async board(id) {
      const [players, dive, mask, score, log] = await game.board(id);
      if (!Number(dive)) throw Error("Room does not exist. Check its number.");
      const seat = players.findIndex(
        (p) => p.toLowerCase() === signer.address.toLowerCase(),
      );
      return {
        seat,
        open: players[1] === ZeroAddress,
        dive: Number(dive),
        mask: Number(mask),
        score: Array.from(score, Number),
        log: Array.from(log.slice(0, Number(dive) - 1), (r) =>
          Array.from(r, Number),
        ),
      };
    },
    async reserve(id) {
      const i = await instance(),
        handle = await game.myReserve(id);
      const { publicKey, privateKey } = i.generateKeypair(),
        start = Math.floor(Date.now() / 1000);
      const typed = i.createEIP712(publicKey, [address], start, 1);
      const signature = await signer.signTypedData(
        typed.domain,
        {
          UserDecryptRequestVerification:
            typed.types.UserDecryptRequestVerification,
        },
        typed.message,
      );
      const values = await i.userDecrypt(
        [{ handle, contractAddress: address }],
        privateKey,
        publicKey,
        signature,
        [address],
        signer.address,
        start,
        1,
      );
      return Number(values[handle]);
    },
    async order(id, dive, amounts) {
      const i = await instance(),
        input = i.createEncryptedInput(address, signer.address);
      for (const n of amounts) input.add8(n);
      const { handles, inputProof } = await input.encrypt();
      await (
        await game.order(
          id,
          dive,
          handles.map((h) => hexlify(h)),
          hexlify(inputProof),
        )
      ).wait();
    },
    async settle(id, dive) {
      const i = await instance(),
        handles = Array.from(await game.outcomeHandles(id));
      const { abiEncodedClearValues, decryptionProof } =
        await i.publicDecrypt(handles);
      await (
        await game.settle(id, dive, abiEncodedClearValues, decryptionProof)
      ).wait();
    },
  };
}
