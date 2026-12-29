import { ccc } from "@ckb-ccc/connector-react";
import { meltSpore, transferSpore } from "@ckb-ccc/spore";
import { GuardedLockInfo, SporeGear } from "./types";

export const STREET_LOCK_DEPLOYMENT = {
  network: "pudge-testnet",
  txHash: "0x340ced3764f394e18657b278ca426a0a4646ecce744ad263ef616870f0c85db5",
  index: 0,
  codeHash: "0xbc1e44831a415d7baced7f25a741ff433f881d6049c1500c131ac54fa00c44d9",
  hashType: "data2" as const,
  modTreasuryAddress:
    "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqf0wt678adudgnmevmj6lactvseffvmjmcma4aw0",
  modTreasuryLockHash:
    "0xfcc568c0d0370112217a8637855d55643d3a8271f364770c46548c298b392200",
};

export const CKB = 100_000_000n;
export const DEFAULT_FLOOR_CKB = 200;
export const DEFAULT_TIMEOUT_BLOCKS = 50n;

export const STREET_LOCK_CODE_DEP = {
  outPoint: {
    txHash: STREET_LOCK_DEPLOYMENT.txHash,
    index: STREET_LOCK_DEPLOYMENT.index,
  },
  depType: "code" as const,
};

function le8(n: bigint): Uint8Array {
  return ccc.numLeToBytes(n, 8);
}

function readLe8(bytes: Uint8Array, offset: number): bigint {
  let out = 0n;
  for (let i = 0; i < 8; i++) {
    out |= BigInt(bytes[offset + i]) << BigInt(8 * i);
  }
  return out;
}

export function buildStreetLockScript(params: {
  ownerLockHash: string;
  taxCkb: number;
  floorCkb: number;
  timeoutSince: bigint;
  modLockHash?: string;
}): ccc.Script {
  const modLockHash =
    params.modLockHash ?? STREET_LOCK_DEPLOYMENT.modTreasuryLockHash;
  const args = ccc.hexFrom(
    ccc.bytesConcat(
      ccc.bytesFrom(params.ownerLockHash),
      ccc.bytesFrom(modLockHash),
      le8(BigInt(params.taxCkb) * CKB),
      le8(BigInt(params.floorCkb) * CKB),
      le8(params.timeoutSince)
    )
  );
  return ccc.Script.from({
    codeHash: STREET_LOCK_DEPLOYMENT.codeHash,
    hashType: STREET_LOCK_DEPLOYMENT.hashType,
    args,
  });
}

export function decodeStreetLockArgs(argsHex: string): {
  ownerLockHash: string;
  modLockHash: string;
  taxCkb: number;
  floorCkb: number;
  timeoutSince: bigint;
} | null {
  try {
    const bytes = ccc.bytesFrom(argsHex);
    if (bytes.length !== 88) return null;
    return {
      ownerLockHash: ccc.hexFrom(bytes.slice(0, 32)),
      modLockHash: ccc.hexFrom(bytes.slice(32, 64)),
      taxCkb: Number(readLe8(bytes, 64) / CKB),
      floorCkb: Number(readLe8(bytes, 72) / CKB),
      timeoutSince: readLe8(bytes, 80),
    };
  } catch {
    return null;
  }
}

export function pudgeExplorerTx(txHash: string): string {
  return `https://pudge.explorer.nervos.org/transaction/${txHash}`;
}

async function findFirstPlainCell(signer: ccc.Signer): Promise<ccc.Cell> {
  for await (const cell of signer.findCells({
    scriptLenRange: [0, 1],
    outputDataLenRange: [0, 1],
  })) {
    return cell;
  }
  throw new Error("No plain CKB cell found in wallet to authorize transaction.");
}

async function ensureOwnerInput(
  tx: ccc.Transaction,
  signer: ccc.Signer,
  ownerLockHash: string
): Promise<void> {
  for (const input of tx.inputs) {
    if (input.cellOutput?.lock.hash() === ownerLockHash) return;
  }
  const plain = await findFirstPlainCell(signer);
  tx.addInput(plain);
}

export function decodeSporeMeta(
  rawData: string,
  sporeId: string,
  capCkb: number
): { name: string; icon: SporeGear["icon"]; multiplier: number } {
  let name = `SPORE #${sporeId.slice(2, 6).toUpperCase()}`;
  let icon: SporeGear["icon"] = "chain";
  let multiplier = capCkb >= 650 ? 3 : capCkb >= 400 ? 2 : 1;

  try {
    // SporeData molecule embeds UTF-8 JSON content directly for PayMOD items
    const text = new TextDecoder("utf-8", { fatal: false }).decode(
      ccc.bytesFrom(rawData)
    );
    const match = text.match(/\{[^}]*"item"\s*:\s*"([^"]+)"[^}]*\}/);
    if (match) {
      const decoded = JSON.parse(match[0]) as {
        item?: string;
        name?: string;
        multiplier?: number;
      };
      name = (decoded.item ?? decoded.name ?? name).toUpperCase();
      if (typeof decoded.multiplier === "number") {
        multiplier = decoded.multiplier;
      }
      if (name.includes("PHONE")) icon = "phone";
      else if (name.includes("CASE")) icon = "briefcase";
      else if (name.includes("VEST")) icon = "vest";
    }
  } catch {
    // Fallback to derived metadata for non-JSON Spores
  }
  return { name, icon, multiplier };
}

export async function findGuardedSporesByOwner(
  client: ccc.Client,
  ownerLockHash: string
): Promise<SporeGear[]> {
  const results: SporeGear[] = [];
  const lockPrefix = ccc.Script.from({
    codeHash: STREET_LOCK_DEPLOYMENT.codeHash,
    hashType: STREET_LOCK_DEPLOYMENT.hashType,
    args: ownerLockHash,
  });

  for await (const cell of client.findCells({
    script: lockPrefix,
    scriptType: "lock",
    scriptSearchMode: "prefix",
    withData: true,
  })) {
    const decoded = decodeStreetLockArgs(cell.cellOutput.lock.args);
    if (!decoded || decoded.ownerLockHash !== ownerLockHash) continue;
    if (!cell.cellOutput.type) continue;

    const sporeId = cell.cellOutput.type.args;
    const capCkb = Math.floor(Number(cell.cellOutput.capacity) / 1e8);
    const meta = decodeSporeMeta(cell.outputData, sporeId, capCkb);
    const guard: GuardedLockInfo = {
      ownerLockHash: decoded.ownerLockHash,
      modLockHash: decoded.modLockHash,
      taxCkb: decoded.taxCkb,
      floorCkb: decoded.floorCkb,
      timeoutSince: decoded.timeoutSince,
      lockTxHash: cell.outPoint.txHash,
      outPoint: {
        txHash: cell.outPoint.txHash,
        index: cell.outPoint.index.toString(),
      },
    };

    results.push({
      id: `guarded-${sporeId}`,
      name: meta.name,
      icon: meta.icon,
      ckbCapacity: capCkb,
      floorCkb: decoded.floorCkb,
      multiplier: meta.multiplier,
      status: "ON_STREET",
      sporeId,
      txHash: cell.outPoint.txHash,
      guard,
    });
  }

  return results;
}

async function getLiveGuardedCell(
  client: ccc.Client,
  gear: SporeGear
): Promise<ccc.Cell> {
  if (!gear.guard) {
    throw new Error("Equipped item is not guarded by paymod-street-lock.");
  }
  const cell = await client.getCell(gear.guard.outPoint);
  if (!cell) {
    throw new Error("Guarded Spore cell was already spent or not yet indexed.");
  }
  return cell;
}

function findSporeOutput(
  tx: { outputs: Array<{ type?: { args?: string } | null; capacity: bigint }> },
  sporeId: string
): { output: { capacity: bigint }; index: number } {
  const normalized = sporeId.toLowerCase();
  const index = tx.outputs.findIndex(
    (o) => o.type?.args?.toLowerCase() === normalized
  );
  if (index < 0) {
    throw new Error(`Spore output ${sporeId} not found in built transaction.`);
  }
  return { output: tx.outputs[index], index };
}

function minSporeWalletCapacity(
  ownerLock: ccc.Script,
  sporeType: ccc.Script,
  outputData: string
): bigint {
  const probe = ccc.CellOutput.from({
    capacity: 0n,
    lock: ownerLock,
    type: sporeType,
  });
  const dataBytes = ccc.bytesFrom(outputData).length;
  return BigInt(Number(probe.occupiedSize) + dataBytes) * CKB;
}

export async function buildRunLockTx(params: {
  signer: ccc.Signer;
  sporeCellOutPoint: ccc.OutPointLike;
  taxCkb: number;
  floorCkb?: number;
  timeoutBlocks?: bigint;
}): Promise<{
  tx: ccc.Transaction;
  guard: GuardedLockInfo;
  sporeOutputIndex: string;
}> {
  const { signer, sporeCellOutPoint, taxCkb } = params;
  const client = signer.client;
  const ownerLock = (await signer.getRecommendedAddressObj()).script;
  const tip = BigInt((await client.getTip()).toString());
  const timeoutSince = tip + (params.timeoutBlocks ?? DEFAULT_TIMEOUT_BLOCKS);

  const sporeCell = await client.getCell(sporeCellOutPoint);
  if (!sporeCell || !sporeCell.cellOutput.type) {
    throw new Error("Spore cell not found on-chain.");
  }
  const sporeId = sporeCell.cellOutput.type.args;
  const minWalletCkb = Number(
    minSporeWalletCapacity(
      ownerLock,
      sporeCell.cellOutput.type,
      sporeCell.outputData
    ) / CKB
  );
  const floorCkb = Math.max(params.floorCkb ?? DEFAULT_FLOOR_CKB, minWalletCkb);

  const guardLock = buildStreetLockScript({
    ownerLockHash: ownerLock.hash(),
    taxCkb,
    floorCkb,
    timeoutSince,
  });

  const { tx } = await transferSpore({
    signer: signer as unknown as Parameters<typeof transferSpore>[0]["signer"],
    id: sporeId,
    to: guardLock,
  });

  const { output: sporeOut, index: sporeIdx } = findSporeOutput(tx, sporeId);
  const desiredCap = sporeCell.cellOutput.capacity;
  if (sporeOut.capacity < desiredCap) {
    sporeOut.capacity = desiredCap;
  }

  await tx.completeInputsByCapacity(
    signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
  );
  await tx.completeFeeBy(
    signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
    1000
  );

  return {
    tx: tx as unknown as ccc.Transaction,
    sporeOutputIndex: String(sporeIdx),
    guard: {
      ownerLockHash: ownerLock.hash(),
      modLockHash: STREET_LOCK_DEPLOYMENT.modTreasuryLockHash,
      taxCkb,
      floorCkb,
      timeoutSince,
      outPoint: { txHash: "", index: String(sporeIdx) },
    },
  };
}

export async function buildPayModGuardedTx(params: {
  signer: ccc.Signer;
  gear: SporeGear;
  taxCkb: number;
}): Promise<{ tx: ccc.Transaction; sporeOutputIndex: string; paidTaxCkb: number }> {
  const { signer, gear, taxCkb } = params;
  const client = signer.client;
  const ownerLock = (await signer.getRecommendedAddressObj()).script;
  const { script: modLock } = await ccc.Address.fromString(
    STREET_LOCK_DEPLOYMENT.modTreasuryAddress,
    client
  );
  const guardedCell = await getLiveGuardedCell(client, gear);
  if (!guardedCell.cellOutput.type) {
    throw new Error("Guarded cell is missing its Spore type script.");
  }
  const sporeId = guardedCell.cellOutput.type.args;
  const paidTaxCkb = Math.max(taxCkb, gear.guard?.taxCkb ?? taxCkb);
  const payShannons = BigInt(paidTaxCkb) * CKB;

  const { tx } = await transferSpore({
    signer: signer as unknown as Parameters<typeof transferSpore>[0]["signer"],
    id: sporeId,
    to: ownerLock,
    tx: {
      cellDeps: [STREET_LOCK_CODE_DEP],
      outputs: [
        {
          lock: modLock,
          capacity: payShannons,
        },
      ],
    },
  });

  const { output: sporeOut, index: sporeIdx } = findSporeOutput(tx, sporeId);
  if (sporeOut.capacity < guardedCell.cellOutput.capacity) {
    sporeOut.capacity = guardedCell.cellOutput.capacity;
  }

  await ensureOwnerInput(tx as unknown as ccc.Transaction, signer, ownerLock.hash());
  await tx.completeInputsByCapacity(
    signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
  );
  await tx.completeFeeBy(
    signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
    1000
  );
  return {
    tx: tx as unknown as ccc.Transaction,
    sporeOutputIndex: String(sporeIdx),
    paidTaxCkb,
  };
}

export async function buildMeltToPayGuardedTx(params: {
  signer: ccc.Signer;
  gear: SporeGear;
  taxCkb: number;
}): Promise<ccc.Transaction> {
  const { signer, gear, taxCkb } = params;
  const client = signer.client;
  const ownerLock = (await signer.getRecommendedAddressObj()).script;
  const { script: modLock } = await ccc.Address.fromString(
    STREET_LOCK_DEPLOYMENT.modTreasuryAddress,
    client
  );
  const guardedCell = await getLiveGuardedCell(client, gear);
  if (!guardedCell.cellOutput.type) {
    throw new Error("Guarded cell is missing its Spore type script.");
  }
  const sporeId = guardedCell.cellOutput.type.args;
  const payShannons = BigInt(Math.max(taxCkb, gear.guard?.taxCkb ?? taxCkb)) * CKB;

  const { tx } = await meltSpore({
    signer: signer as unknown as Parameters<typeof meltSpore>[0]["signer"],
    id: sporeId,
    tx: {
      cellDeps: [STREET_LOCK_CODE_DEP],
      outputs: [
        {
          lock: modLock,
          capacity: payShannons,
        },
      ],
    },
  });

  await ensureOwnerInput(tx as unknown as ccc.Transaction, signer, ownerLock.hash());
  await tx.completeInputsByCapacity(
    signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
  );
  await tx.completeFeeBy(
    signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
    1000
  );
  return tx as unknown as ccc.Transaction;
}

export async function buildPocketShaveTx(params: {
  signer: ccc.Signer;
  gear: SporeGear;
}): Promise<{
  tx: ccc.Transaction;
  surplusCkb: number;
  sporeOutputIndex: string;
}> {
  const { signer, gear } = params;
  const client = signer.client;
  const ownerLock = (await signer.getRecommendedAddressObj()).script;
  const { script: modLock } = await ccc.Address.fromString(
    STREET_LOCK_DEPLOYMENT.modTreasuryAddress,
    client
  );
  const guardedCell = await getLiveGuardedCell(client, gear);
  if (!guardedCell.cellOutput.type) {
    throw new Error("Guarded cell is missing its Spore type script.");
  }
  const sporeId = guardedCell.cellOutput.type.args;

  const floorShannons = BigInt(gear.guard?.floorCkb ?? gear.floorCkb) * CKB;
  const inCap = guardedCell.cellOutput.capacity;
  if (inCap <= floorShannons) {
    throw new Error("Cell is already at its minimum floor; nothing to shave.");
  }
  const surplus = inCap - floorShannons;

  const { tx } = await transferSpore({
    signer: signer as unknown as Parameters<typeof transferSpore>[0]["signer"],
    id: sporeId,
    to: ownerLock,
    tx: {
      cellDeps: [STREET_LOCK_CODE_DEP],
      outputs: [
        {
          lock: modLock,
          capacity: surplus,
        },
      ],
    },
  });

  const { output: sporeOut, index: sporeIdx } = findSporeOutput(tx, sporeId);
  const minWalletCap = minSporeWalletCapacity(
    ownerLock,
    guardedCell.cellOutput.type,
    guardedCell.outputData
  );
  sporeOut.capacity =
    floorShannons >= minWalletCap ? floorShannons : minWalletCap;

  await ensureOwnerInput(tx as unknown as ccc.Transaction, signer, ownerLock.hash());
  await tx.completeInputsByCapacity(
    signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
  );
  await tx.completeFeeBy(
    signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
    1000
  );
  return {
    tx: tx as unknown as ccc.Transaction,
    surplusCkb: Math.floor(Number(surplus) / 1e8),
    sporeOutputIndex: String(sporeIdx),
  };
}

export async function buildTimeoutRescueTx(params: {
  signer: ccc.Signer;
  gear: SporeGear;
}): Promise<{ tx: ccc.Transaction; sporeOutputIndex: string }> {
  const { signer, gear } = params;
  if (!gear.guard) {
    throw new Error("Item has no paymod-street-lock guard metadata.");
  }
  const client = signer.client;
  const tip = BigInt((await client.getTip()).toString());
  if (tip < gear.guard.timeoutSince) {
    const remaining = gear.guard.timeoutSince - tip;
    throw new Error(
      `TIMEOUT_RESCUE not ready yet (${remaining.toString()} blocks remaining).`
    );
  }
  const ownerLock = (await signer.getRecommendedAddressObj()).script;
  const guardedCell = await getLiveGuardedCell(client, gear);
  if (!guardedCell.cellOutput.type) {
    throw new Error("Guarded cell is missing its Spore type script.");
  }
  const sporeId = guardedCell.cellOutput.type.args;

  const { tx } = await transferSpore({
    signer: signer as unknown as Parameters<typeof transferSpore>[0]["signer"],
    id: sporeId,
    to: ownerLock,
    tx: {
      cellDeps: [STREET_LOCK_CODE_DEP],
    },
  });

  const { output: sporeOut, index: sporeIdx } = findSporeOutput(tx, sporeId);
  if (sporeOut.capacity < guardedCell.cellOutput.capacity) {
    sporeOut.capacity = guardedCell.cellOutput.capacity;
  }

  const guardedInput = tx.inputs.find(
    (inp) =>
      inp.previousOutput.txHash.toLowerCase() ===
        gear.guard!.outPoint.txHash.toLowerCase() &&
      inp.previousOutput.index.toString() === gear.guard!.outPoint.index
  );
  if (!guardedInput) {
    throw new Error("Guarded Spore input not found in rescue transaction.");
  }
  guardedInput.since = gear.guard.timeoutSince;

  await ensureOwnerInput(tx as unknown as ccc.Transaction, signer, ownerLock.hash());
  await tx.completeInputsByCapacity(
    signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
  );
  await tx.completeFeeBy(
    signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
    1000
  );
  return {
    tx: tx as unknown as ccc.Transaction,
    sporeOutputIndex: String(sporeIdx),
  };
}

export async function buildCleanEscapeTx(params: {
  signer: ccc.Signer;
  gear: SporeGear;
}): Promise<ccc.Transaction> {
  const { signer, gear } = params;
  const client = signer.client;
  const ownerLock = (await signer.getRecommendedAddressObj()).script;
  const guardedCell = await getLiveGuardedCell(client, gear);
  if (!guardedCell.cellOutput.type) {
    throw new Error("Guarded cell is missing its Spore type script.");
  }
  const sporeId = guardedCell.cellOutput.type.args;

  const { tx } = await transferSpore({
    signer: signer as unknown as Parameters<typeof transferSpore>[0]["signer"],
    id: sporeId,
    to: ownerLock,
    tx: {
      cellDeps: [STREET_LOCK_CODE_DEP],
    },
  });

  const { output: sporeOut } = findSporeOutput(tx, sporeId);
  if (sporeOut.capacity < guardedCell.cellOutput.capacity) {
    sporeOut.capacity = guardedCell.cellOutput.capacity;
  }

  await ensureOwnerInput(tx as unknown as ccc.Transaction, signer, ownerLock.hash());
  await tx.completeFeeBy(
    signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
    1500
  );
  return tx as unknown as ccc.Transaction;
}
