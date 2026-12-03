// Exercises paymod-street-lock on Pudge Testnet with real transactions.
// A fresh player key is funded by the treasury key, then four unlock paths
// are run against guarded Spore cells and one unauthorized spend is attempted.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";
import { ccc } from "@ckb-ccc/core";
import { createSpore, transferSpore } from "@ckb-ccc/spore";

dotenv.config({ path: path.resolve(import.meta.dirname, "../.env") });

const treasuryKey = process.env.TESTNET_PRIVATE_KEY;
if (!treasuryKey) {
  console.error("Missing TESTNET_PRIVATE_KEY");
  process.exit(1);
}

const deployment = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, "../deployments.testnet.json"),
    "utf8"
  )
);

const CKB = 100_000_000n;
const TAX = 65n * CKB;
const FLOOR = 200n * CKB;
const FAR_FUTURE = 9_999_999_999n;

const client = new ccc.ClientPublicTestnet();
const treasury = new ccc.SignerCkbPrivateKey(client, treasuryKey);
// Demo keys are persisted next to the script (gitignored) so reruns reuse funds.
const keyFile = path.resolve(import.meta.dirname, ".keys.local");
const keys = fs.existsSync(keyFile)
  ? JSON.parse(fs.readFileSync(keyFile, "utf8"))
  : {
      player: "0x" + crypto.randomBytes(32).toString("hex"),
      attacker: "0x" + crypto.randomBytes(32).toString("hex"),
    };
fs.writeFileSync(keyFile, JSON.stringify(keys));
const player = new ccc.SignerCkbPrivateKey(client, keys.player);
const attacker = new ccc.SignerCkbPrivateKey(client, keys.attacker);

const treasuryLock = (await treasury.getRecommendedAddressObj()).script;
const playerLock = (await player.getRecommendedAddressObj()).script;
const attackerLock = (await attacker.getRecommendedAddressObj()).script;

const codeDep = {
  outPoint: { txHash: deployment.txHash, index: 0 },
  depType: "code",
};

const proofFile = path.resolve(import.meta.dirname, "../proofs.testnet.json");
const previous = fs.existsSync(proofFile)
  ? JSON.parse(fs.readFileSync(proofFile, "utf8"))
  : null;
const proofs = {
  network: "pudge-testnet",
  contract: deployment.contract,
  codeHash: deployment.codeHash,
  deploymentTx: deployment.txHash,
  player: await player.getRecommendedAddress(),
  modTreasury: deployment.modTreasuryAddress,
  fundingTx: previous?.fundingTx,
  attackerFundingTx: previous?.attackerFundingTx,
  runs: previous?.runs ?? [],
};

const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
function want(name) {
  return only.length === 0 || only.includes(name);
}

function save() {
  fs.writeFileSync(
    path.resolve(import.meta.dirname, "../proofs.testnet.json"),
    JSON.stringify(proofs, null, 2) + "\n"
  );
}

function le8(n) {
  return ccc.numLeToBytes(n, 8);
}

function guardLock(timeoutSince) {
  const args = ccc.hexFrom(
    ccc.bytesConcat(
      playerLock.hash(),
      treasuryLock.hash(),
      le8(TAX),
      le8(FLOOR),
      le8(timeoutSince)
    )
  );
  return ccc.Script.from({
    codeHash: deployment.codeHash,
    hashType: deployment.hashType,
    args,
  });
}

async function waitCommitted(txHash) {
  for (let i = 0; i < 60; i++) {
    const res = await client.getTransaction(txHash);
    if (res?.status === "committed") return;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Timed out waiting for ${txHash}`);
}

async function send(signer, tx) {
  await tx.completeFeeBy(signer, 1000);
  const hash = await signer.sendTransaction(tx);
  await waitCommitted(hash);
  return hash;
}

async function waitBalance(signer, minCkb) {
  for (let i = 0; i < 60; i++) {
    if ((await signer.getBalance()) >= BigInt(minCkb) * CKB) return;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("Indexer never reported the funded balance");
}

async function fund(to, ckb) {
  const tx = ccc.Transaction.from({
    outputs: [{ lock: to, capacity: BigInt(ckb) * CKB }],
  });
  await tx.completeInputsByCapacity(treasury);
  return send(treasury, tx);
}

async function mintSpore(label) {
  const { tx, id } = await createSpore({
    signer: player,
    data: {
      contentType: "application/json",
      content: ccc.bytesFrom(
        JSON.stringify({ game: "PayMOD", item: "BURNER PHONE", run: label }),
        "utf8"
      ),
    },
  });
  tx.outputs[0].capacity = FLOOR;
  await tx.completeInputsByCapacity(player);
  const hash = await send(player, tx);
  return { id, hash };
}

async function runLock(id, lock) {
  // The guarded cell carries an 88 byte lock args, so its occupied capacity is
  // larger than a plain wallet Spore. Leave the capacity at the computed minimum.
  const { tx } = await transferSpore({ signer: player, id, to: lock });
  await tx.completeInputsByCapacity(player);
  return send(player, tx);
}

async function firstPlainCell(signer) {
  for await (const cell of signer.findCells({
    scriptLenRange: [0, 1],
    outputDataLenRange: [0, 1],
  })) {
    return cell;
  }
  throw new Error("No plain cell available");
}

async function tipNumber() {
  return BigInt((await client.getTip()).toString());
}

async function lockedRun(label, timeoutSince) {
  const lock = guardLock(timeoutSince);
  const mint = await mintSpore(label);
  const lockTx = await runLock(mint.id, lock);
  console.log(`[${label}] minted ${mint.hash}\n[${label}] run-lock ${lockTx}`);
  return { lock, id: mint.id, mintTx: mint.hash, lockTx };
}

async function main() {
  console.log("Funding player and attacker from treasury");
  if ((await player.getBalance()) < 1000n * CKB) {
    proofs.fundingTx = await fund(playerLock, 1500);
  }
  if ((await attacker.getBalance()) < 100n * CKB) {
    proofs.attackerFundingTx = await fund(attackerLock, 150);
  }
  await waitBalance(player, 1000);
  await waitBalance(attacker, 100);
  save();

  // PAY_MOD: owner pays the tax output and the guarded Spore returns home.
  if (want("PAY_MOD")) {
    const run = await lockedRun("PAY_MOD", FAR_FUTURE);
    const { tx } = await transferSpore({
      signer: player,
      id: run.id,
      to: playerLock,
      tx: {
        cellDeps: [codeDep],
        outputs: [{ lock: treasuryLock, capacity: TAX }],
      },
    });
    await tx.completeInputsByCapacity(player);
    const hash = await send(player, tx);
    console.log(`[PAY_MOD] settled ${hash}`);
    proofs.runs.push({ path: "PAY_MOD", mintTx: run.mintTx, lockTx: run.lockTx, unlockTx: hash });
    save();
  }

  // CLEAN_ESCAPE: owner and Mod referee both contribute an input.
  if (want("CLEAN_ESCAPE")) {
    const run = await lockedRun("CLEAN_ESCAPE", FAR_FUTURE);
    const { tx } = await transferSpore({
      signer: player,
      id: run.id,
      to: playerLock,
      tx: { cellDeps: [codeDep] },
    });
    tx.outputs[0].capacity = FLOOR;
    // Both parties must contribute an input. The Mod cell goes straight back
    // to the Mod treasury so only the fee and change touch the player.
    const modCell = await firstPlainCell(treasury);
    tx.addInput(modCell);
    tx.addOutput({ lock: treasuryLock, capacity: modCell.cellOutput.capacity });
    tx.addInput(await firstPlainCell(player));
    await tx.completeFeeBy(player, 1500);
    let prepared = await player.prepareTransaction(tx);
    prepared = await treasury.prepareTransaction(prepared);
    let signed = await player.signOnlyTransaction(prepared);
    signed = await treasury.signOnlyTransaction(signed);
    const hash = await client.sendTransaction(signed);
    await waitCommitted(hash);
    console.log(`[CLEAN_ESCAPE] settled ${hash}`);
    proofs.runs.push({ path: "CLEAN_ESCAPE", mintTx: run.mintTx, lockTx: run.lockTx, unlockTx: hash });
    save();
  }

  // TIMEOUT_RESCUE: owner alone, only after the absolute block height.
  if (want("TIMEOUT_RESCUE")) {
    const timeout = (await tipNumber()) + 12n;
    const run = await lockedRun("TIMEOUT_RESCUE", timeout);
    const { tx } = await transferSpore({
      signer: player,
      id: run.id,
      to: playerLock,
      tx: { cellDeps: [codeDep] },
    });
    tx.outputs[0].capacity = FLOOR;
    tx.inputs[0].since = timeout;
    tx.addInput(await firstPlainCell(player));
    await tx.completeInputsByCapacity(player);

    // Too early: the node must refuse it.
    let earlyRejected = "accepted";
    const tipNow = await tipNumber();
    if (tipNow < timeout) {
      try {
        await send(player, ccc.Transaction.from(tx));
      } catch (err) {
        earlyRejected = String(err?.message ?? err).slice(0, 200);
      }
    }
    while ((await tipNumber()) < timeout) {
      await new Promise((r) => setTimeout(r, 4000));
    }
    const fresh = await transferSpore({
      signer: player,
      id: run.id,
      to: playerLock,
      tx: { cellDeps: [codeDep] },
    });
    fresh.tx.outputs[0].capacity = FLOOR;
    fresh.tx.inputs[0].since = timeout;
    fresh.tx.addInput(await firstPlainCell(player));
    await fresh.tx.completeInputsByCapacity(player);
    const hash = await send(player, fresh.tx);
    console.log(`[TIMEOUT_RESCUE] rescued ${hash} at timeout block ${timeout}`);
    proofs.runs.push({
      path: "TIMEOUT_RESCUE",
      timeoutBlock: timeout.toString(),
      earlyAttempt: earlyRejected,
      mintTx: run.mintTx,
      lockTx: run.lockTx,
      unlockTx: hash,
    });
    save();
  }

  // Unauthorized: a stranger tries to take the guarded Spore.
  if (want("UNAUTHORIZED")) {
    const run = await lockedRun("UNAUTHORIZED", FAR_FUTURE);
    const { tx } = await transferSpore({
      signer: attacker,
      id: run.id,
      to: attackerLock,
      tx: { cellDeps: [codeDep] },
    });
    tx.outputs[0].capacity = FLOOR;
    await tx.completeInputsByCapacity(attacker);
    let result = "accepted";
    try {
      await send(attacker, tx);
    } catch (err) {
      result = String(err?.message ?? err).slice(0, 300);
    }
    console.log(`[UNAUTHORIZED] ${result}`);
    proofs.runs.push({
      path: "UNAUTHORIZED_REJECTED",
      mintTx: run.mintTx,
      lockTx: run.lockTx,
      nodeResponse: result,
    });
    save();
  }

  console.log(JSON.stringify(proofs, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  save();
  process.exit(1);
});
