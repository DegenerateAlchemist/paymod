import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { ccc } from "@ckb-ccc/core";

dotenv.config({
  path: path.resolve(import.meta.dirname, "../.env"),
});

const privKey = process.env.TESTNET_PRIVATE_KEY;
if (!privKey) {
  console.error("Missing TESTNET_PRIVATE_KEY");
  process.exit(1);
}

const binPath = path.resolve(
  import.meta.dirname,
  "../target/riscv64imac-unknown-none-elf/release/paymod-street-lock"
);
const binary = fs.readFileSync(binPath);

const client = new ccc.ClientPublicTestnet();
const signer = new ccc.SignerCkbPrivateKey(client, privKey);
const address = await signer.getRecommendedAddress();
const lock = (await signer.getRecommendedAddressObj()).script;

console.log("Deployer / Mod Treasury:", address);
console.log("Balance:", Number(await signer.getBalance()) / 1e8, "CKB");
console.log("Binary size:", binary.length, "bytes");

const tx = ccc.Transaction.from({
  outputs: [{ lock }],
  outputsData: [ccc.hexFrom(binary)],
});
await tx.completeInputsByCapacity(signer);
await tx.completeFeeBy(signer, 1000);

const txHash = await signer.sendTransaction(tx);
const codeHash = ccc.hashCkb(binary);

const out = {
  network: "pudge-testnet",
  contract: "paymod-street-lock",
  txHash,
  outPoint: { txHash, index: "0x0" },
  codeHash,
  hashType: "data2",
  binarySizeBytes: binary.length,
  modTreasuryAddress: address,
  modTreasuryLockHash: lock.hash(),
};

fs.writeFileSync(
  path.resolve(import.meta.dirname, "../deployments.testnet.json"),
  JSON.stringify(out, null, 2) + "\n"
);

console.log("Deployed paymod-street-lock!");
console.log(JSON.stringify(out, null, 2));
process.exit(0);
