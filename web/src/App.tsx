import React, { useCallback, useEffect, useRef, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { createSpore, findSporesBySigner, meltSpore } from "@ckb-ccc/spore";
import { RunSummary, StreetCanvas } from "./game/StreetCanvas";
import {
  buildCleanEscapeTx,
  buildMeltToPayGuardedTx,
  buildPayModGuardedTx,
  buildPocketShaveTx,
  buildRunLockTx,
  buildTimeoutRescueTx,
  findGuardedSporesByOwner,
  pudgeExplorerTx,
  STREET_LOCK_DEPLOYMENT,
} from "./game/streetLock";

const MOD_TREASURY_ADDRESS = STREET_LOCK_DEPLOYMENT.modTreasuryAddress;

async function waitCommitted(
  client: ccc.Client,
  txHash: string
): Promise<boolean> {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await client.getTransaction(txHash);
      if (res?.status === "committed") return true;
    } catch {
      // Transient RPC error; keep polling
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  return false;
}
import { ModEncounter, SporeGear } from "./game/types";
import { MAP_ORDER, MapId, MAPS } from "./game/maps";
import { isMuted, setMuted, sfx } from "./game/audio";
import { ShakedownModal, REP_PENALTY } from "./components/ShakedownModal";
import { GearDrawer } from "./components/GearDrawer";
import { GearSprite, PayModLogo } from "./components/PixelIcons";
import { MobileControls } from "./components/MobileControls";

const SAVE_KEY = "paymod_save_v1";
const TX_LOG_KEY = "paymod_tx_log_v1";

interface TxRecord {
  label: string;
  hash: string;
  ts: number;
}

function loadTxLog(): TxRecord[] {
  try {
    const raw = localStorage.getItem(TX_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is TxRecord =>
        typeof x?.label === "string" &&
        typeof x?.hash === "string" &&
        typeof x?.ts === "number"
    );
  } catch {
    return [];
  }
}

interface SavedProgress {
  rep: number;
  bestStreak: number;
  demoCkb: number;
  taxPool: number;
  gearList: SporeGear[];
}

function loadSave(): SavedProgress | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    if (typeof parsed.rep !== "number" || !Array.isArray(parsed.gearList)) {
      return null;
    }
    return {
      rep: parsed.rep,
      bestStreak: parsed.bestStreak ?? 0,
      demoCkb: parsed.demoCkb ?? 0,
      taxPool: parsed.taxPool ?? 1450,
      gearList: parsed.gearList,
    };
  } catch {
    return null;
  }
}

export default function App() {
  const { open, wallet } = ccc.useCcc();
  const signer = ccc.useSigner();
  const saved = loadSave();

  const [address, setAddress] = useState<string>("");
  const [chainBalance, setChainBalance] = useState<number | null>(null);
  const [demoCkb, setDemoCkb] = useState<number>(0);
  const [taxPool, setTaxPool] = useState<number>(saved?.taxPool ?? 1450);
  const [rep, setRep] = useState<number>(saved?.rep ?? 0);
  const [streak, setStreak] = useState<number>(0);
  const [bestStreak, setBestStreak] = useState<number>(saved?.bestStreak ?? 0);

  const [gearList, setGearList] = useState<SporeGear[]>([]);
  const [equippedId, setEquippedId] = useState<string>("");
  const [selectedMap, setSelectedMap] = useState<MapId>("summer");

  const activeMap = MAPS[selectedMap];

  const [running, setRunning] = useState<boolean>(false);
  const [runKey, setRunKey] = useState<number>(1);
  const [caughtThisRun, setCaughtThisRun] = useState<boolean>(false);
  const [runRep, setRunRep] = useState<number>(0);
  const [lastSummary, setLastSummary] = useState<
    (RunSummary & { ghostBonus: number; totalRep: number }) | null
  >(null);

  const [encounter, setEncounter] = useState<ModEncounter | null>(null);
  const [stunModSignal, setStunModSignal] = useState<{
    modId: number;
    ts: number;
  } | null>(null);
  const [floatSignal, setFloatSignal] = useState<{
    text: string;
    color: string;
    ts: number;
  } | null>(null);
  const [dashSignal, setDashSignal] = useState<number>(0);

  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [minting, setMinting] = useState<boolean>(false);
  const [sellingId, setSellingId] = useState<string | null>(null);
  const [rescuingId, setRescuingId] = useState<string | null>(null);
  const [lockingRun, setLockingRun] = useState<boolean>(false);
  const [tipBlock, setTipBlock] = useState<bigint | null>(null);
  const [txLog, setTxLog] = useState<TxRecord[]>(() => loadTxLog());
  const [lastError, setLastError] = useState<string | null>(null);
  const [txBusy, setTxBusy] = useState<boolean>(false);

  const recordTx = useCallback((label: string, hash: string) => {
    setTxLog((prev) => {
      const next = [{ label, hash, ts: Date.now() }, ...prev.filter((t) => t.hash !== hash)].slice(0, 6);
      try {
        localStorage.setItem(TX_LOG_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);
  const [muted, setMutedState] = useState<boolean>(isMuted());
  const [dpadDir, setDpadDir] = useState<{ dx: number; dy: number }>({
    dx: 0,
    dy: 0,
  });
  const [stampText, setStampText] = useState<string | null>(null);

  // Persist progress to localStorage
  useEffect(() => {
    try {
      const payload: SavedProgress = {
        rep,
        bestStreak,
        demoCkb,
        taxPool,
        gearList,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [rep, bestStreak, demoCkb, taxPool, gearList]);

  const syncWallet = useCallback(async () => {
    if (!signer) {
      setAddress("");
      setChainBalance(null);
      setGearList([]);
      return;
    }
    try {
      const addr = await signer.getRecommendedAddress();
      const bal = await signer.getBalance();
      const ownerLock = (await signer.getRecommendedAddressObj()).script;
      const tip = BigInt((await signer.client.getTip()).toString());
      setAddress(addr);
      setChainBalance(Math.floor(Number(bal) / 1e8));
      setTipBlock(tip);

      const onChainSpores: SporeGear[] = [];
      for await (const item of findSporesBySigner({
        signer: signer as unknown as Parameters<typeof findSporesBySigner>[0]["signer"],
        limit: 20,
      })) {
        const capCkb = Math.floor(Number(item.cell.cellOutput.capacity) / 1e8);
        const sporeId = item.spore.cellOutput.type?.args ?? "";
        let name = `SPORE #${sporeId.slice(2, 6).toUpperCase()}`;
        let icon: SporeGear["icon"] = "chain";
        let multiplier = capCkb >= 650 ? 3 : capCkb >= 400 ? 2 : 1;

        try {
          if (item.sporeData.contentType.includes("json")) {
            const decoded = JSON.parse(
              new TextDecoder().decode(ccc.bytesFrom(item.sporeData.content))
            ) as { item?: string; name?: string; multiplier?: number };
            name = (decoded.item ?? decoded.name ?? name).toUpperCase();
            if (typeof decoded.multiplier === "number") {
              multiplier = decoded.multiplier;
            }
            if (name.includes("PHONE")) icon = "phone";
            else if (name.includes("CASE")) icon = "briefcase";
            else if (name.includes("VEST")) icon = "vest";
          }
        } catch {
          // Non-JSON Spore content; keep fallback label
        }

        onChainSpores.push({
          id: `onchain-${sporeId}`,
          name,
          icon,
          ckbCapacity: capCkb,
          floorCkb: 200,
          multiplier,
          status: "WALLET",
          sporeId,
          txHash: item.cell.outPoint.txHash,
          outPoint: {
            txHash: item.cell.outPoint.txHash,
            index: item.cell.outPoint.index.toString(),
          },
        });
      }

      let guardedSpores: SporeGear[] = [];
      try {
        guardedSpores = await findGuardedSporesByOwner(
          signer.client,
          ownerLock.hash()
        );
      } catch (err) {
        console.warn("Guarded spore scan failed:", err);
      }

      const merged = [...guardedSpores, ...onChainSpores];
      setGearList(merged);
      setEquippedId((prev) =>
        merged.some((g) => g.id === prev) ? prev : merged[0]?.id ?? ""
      );
    } catch {
      // Ignore transient RPC errors
    }
  }, [signer]);

  useEffect(() => {
    void syncWallet();
  }, [syncWallet]);

  const activeGear = gearList.filter((g) => g.status !== "MELTED");
  const equippedGear: SporeGear =
    activeGear.find((g) => g.id === equippedId) ??
    activeGear[0] ?? {
      id: "empty-hands",
      name: "EMPTY HANDS",
      icon: "phone",
      ckbCapacity: 0,
      floorCkb: 0,
      multiplier: 1,
      status: "WALLET",
    };
  const meltableGear =
    equippedGear.status === "ON_STREET" && equippedGear.guard
      ? activeGear
      : activeGear.filter((g) => g.id !== equippedGear.id);
  const liquidCkb = chainBalance !== null ? chainBalance : demoCkb;
  const needsFaucet = Boolean(signer) && liquidCkb < 200 && activeGear.length === 0;
  const needsMint = Boolean(signer) && liquidCkb >= 200 && activeGear.length === 0;

  const stampTimerRef = useRef<number | null>(null);
  const flashStamp = (text: string) => {
    if (stampTimerRef.current !== null) {
      window.clearTimeout(stampTimerRef.current);
    }
    setStampText(text);
    stampTimerRef.current = window.setTimeout(() => {
      setStampText(null);
      stampTimerRef.current = null;
    }, 1300);
  };

  const startRunOnMap = (mapId?: MapId) => {
    if (mapId) setSelectedMap(mapId);
    setEncounter(null);
    setCaughtThisRun(false);
    setRunRep(0);
    setLastSummary(null);
    setRunKey((k) => k + 1);
    setRunning(true);
  };

  const handleLockAndStart = async () => {
    if (lockingRun || !signer) {
      startRunOnMap();
      return;
    }
    if (equippedGear.status === "ON_STREET" && equippedGear.guard) {
      startRunOnMap();
      return;
    }
    if (!equippedGear.outPoint) {
      startRunOnMap();
      return;
    }
    setLockingRun(true);
    setLastError(null);
    try {
      const { tx, guard, sporeOutputIndex } = await buildRunLockTx({
        signer,
        sporeCellOutPoint: equippedGear.outPoint,
        taxCkb: activeMap.taxCkb,
        floorCkb: equippedGear.floorCkb,
      });
      const txHash = await signer.sendTransaction(tx);
      const updatedGuard = {
        ...guard,
        lockTxHash: txHash,
        outPoint: { txHash, index: sporeOutputIndex },
      };
      setGearList((list) =>
        list.map((g) =>
          g.id === equippedGear.id
            ? {
                ...g,
                status: "ON_STREET",
                txHash,
                outPoint: { txHash, index: sporeOutputIndex },
                guard: updatedGuard,
              }
            : g
        )
      );
      recordTx("RUN_LOCK", txHash);
      flashStamp("LOCKED ON-CHAIN!");
      void waitCommitted(signer.client, txHash).then((ok) => {
        if (ok) void syncWallet();
      });
      startRunOnMap();
    } catch (err) {
      setLastError(String((err as Error)?.message ?? err).slice(0, 140));
      flashStamp("LOCK CANCELLED");
      console.warn("Run lock tx failed:", err);
    } finally {
      setLockingRun(false);
    }
  };

  const handleNextTurf = () => {
    const idx = MAP_ORDER.indexOf(selectedMap);
    const nextMap = MAP_ORDER[(idx + 1) % MAP_ORDER.length];
    startRunOnMap(nextMap);
  };

  const handleCollectCrate = useCallback((gained: number) => {
    setRep((r) => r + gained);
    setRunRep((r) => r + gained);
  }, []);

  const handleCornered = useCallback((enc: ModEncounter) => {
    setCaughtThisRun(true);
    setEncounter(enc);
  }, []);

  const handleReachSafeHouse = useCallback(
    (summary: RunSummary) => {
      setRunning(false);
      const ghostBonus = caughtThisRun ? 0 : 150;
      const extractBonus = 200;
      const added = extractBonus + ghostBonus;
      setRep((r) => r + added);
      setStreak((s) => {
        const next = s + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
      setLastSummary({
        ...summary,
        ghostBonus,
        totalRep: runRep + added,
      });
      flashStamp(
        ghostBonus > 0 ? "GHOST RUN! +350 REP" : "SAFE EXIT! +200 REP"
      );
    },
    [caughtThisRun, runRep]
  );

  const handlePayMod = async () => {
    if (!encounter || txBusy) return;
    let paidTaxCkb = Math.max(
      encounter.taxCkb,
      equippedGear.guard?.taxCkb ?? encounter.taxCkb
    );
    if (signer) {
      setTxBusy(true);
      setLastError(null);
      try {
        const isGuarded =
          equippedGear.status === "ON_STREET" && Boolean(equippedGear.guard);
        let tx: ccc.Transaction;
        let sporeOutputIndex = "0";
        if (isGuarded) {
          const built = await buildPayModGuardedTx({
            signer,
            gear: equippedGear,
            taxCkb: encounter.taxCkb,
          });
          tx = built.tx;
          sporeOutputIndex = built.sporeOutputIndex;
          paidTaxCkb = built.paidTaxCkb;
        } else {
          paidTaxCkb = encounter.taxCkb;
          const { script: modLock } = await ccc.Address.fromString(
            MOD_TREASURY_ADDRESS,
            signer.client
          );
          tx = ccc.Transaction.from({
            outputs: [
              {
                lock: modLock,
                capacity: BigInt(paidTaxCkb) * 100_000_000n,
              },
            ],
          });
          await tx.completeInputsByCapacity(signer);
          await tx.completeFeeBy(signer, 1000);
        }
        const txHash = await signer.sendTransaction(tx);
        recordTx(isGuarded ? "PAY_MOD" : "TAX_PAY", txHash);
        setChainBalance((b) =>
          b !== null ? Math.max(0, b - paidTaxCkb) : null
        );
        if (isGuarded) {
          setGearList((list) =>
            list.map((g) =>
              g.id === equippedGear.id
                ? {
                    ...g,
                    status: "WALLET",
                    txHash,
                    outPoint: { txHash, index: sporeOutputIndex },
                    guard: undefined,
                  }
                : g
            )
          );
        }
        void waitCommitted(signer.client, txHash).then((ok) => {
          if (ok) void syncWallet();
        });
      } catch (err) {
        setLastError(String((err as Error)?.message ?? err).slice(0, 140));
        flashStamp("TX CANCELLED");
        setTxBusy(false);
        console.warn("Pay Mod tx failed:", err);
        return;
      } finally {
        setTxBusy(false);
      }
    } else {
      paidTaxCkb = encounter.taxCkb;
      setDemoCkb((c) => Math.max(0, c - paidTaxCkb));
    }
    sfx.payStamp();
    setTaxPool((p) => p + paidTaxCkb);
    setStunModSignal({ modId: encounter.modId, ts: Date.now() });
    setFloatSignal({
      text: `-${paidTaxCkb} CKB`,
      color: "#E5A93C",
      ts: Date.now(),
    });
    setEncounter(null);
    flashStamp("PAID THE MOD!");
  };

  const handleMeltToPay = async (gearId: string) => {
    if (!encounter || txBusy) return;
    const target = gearList.find((g) => g.id === gearId);
    if (!target) return;

    const isGuarded = target.status === "ON_STREET" && Boolean(target.guard);
    const effectiveTaxCkb = isGuarded
      ? Math.max(encounter.taxCkb, target.guard?.taxCkb ?? encounter.taxCkb)
      : encounter.taxCkb;

    if (signer && target.sporeId) {
      setTxBusy(true);
      setLastError(null);
      try {
        let txHash: string;
        if (isGuarded) {
          const tx = await buildMeltToPayGuardedTx({
            signer,
            gear: target,
            taxCkb: encounter.taxCkb,
          });
          txHash = await signer.sendTransaction(tx);
        } else {
          const { script: modLock } = await ccc.Address.fromString(
            MOD_TREASURY_ADDRESS,
            signer.client
          );
          const { tx } = await meltSpore({
            signer: signer as unknown as Parameters<typeof meltSpore>[0]["signer"],
            id: target.sporeId,
            tx: {
              outputs: [
                {
                  lock: modLock,
                  capacity: BigInt(effectiveTaxCkb) * 100_000_000n,
                },
              ],
            },
          });
          await tx.completeInputsByCapacity(
            signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
          );
          await tx.completeFeeBy(
            signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
            1000
          );
          txHash = await signer.sendTransaction(tx);
        }
        recordTx(isGuarded ? "MELT_TO_PAY" : "MELT_PAY", txHash);
        const netReclaimed = target.ckbCapacity - effectiveTaxCkb;
        setChainBalance((b) => (b !== null ? b + netReclaimed : null));
        void waitCommitted(signer.client, txHash).then((ok) => {
          if (ok) void syncWallet();
        });
      } catch (err) {
        setLastError(String((err as Error)?.message ?? err).slice(0, 140));
        flashStamp("TX CANCELLED");
        setTxBusy(false);
        console.warn("Sell Spore tx failed:", err);
        return;
      } finally {
        setTxBusy(false);
      }
    } else if (chainBalance === null) {
      const netReclaimed = target.ckbCapacity - effectiveTaxCkb;
      setDemoCkb((c) => c + netReclaimed);
    }

    sfx.meltBurst();
    const netReclaimed = target.ckbCapacity - effectiveTaxCkb;
    setGearList((list) =>
      list.map((g) => (g.id === gearId ? { ...g, status: "MELTED" } : g))
    );
    setTaxPool((p) => p + effectiveTaxCkb);
    setStunModSignal({ modId: encounter.modId, ts: Date.now() });
    setFloatSignal({
      text: `+${netReclaimed} CKB`,
      color: "#E5A93C",
      ts: Date.now(),
    });
    setEncounter(null);
    flashStamp(`SOLD! +${netReclaimed} CKB`);
  };

  const handleBoltResult = async (escaped: boolean) => {
    if (!encounter) return;
    if (escaped) {
      sfx.safeHouse();
      setRep((r) => r + 150);
      setRunRep((r) => r + 150);
      setStunModSignal({ modId: encounter.modId, ts: Date.now() });
      setFloatSignal({ text: "+150 REP", color: "#E5A93C", ts: Date.now() });
      setEncounter(null);
      flashStamp("ESCAPED! +150 REP");
    } else {
      const surplus = Math.max(
        0,
        equippedGear.ckbCapacity - equippedGear.floorCkb
      );
      if (
        signer &&
        equippedGear.status === "ON_STREET" &&
        equippedGear.guard &&
        surplus > 0
      ) {
        setTxBusy(true);
        setLastError(null);
        try {
          const { tx, surplusCkb, sporeOutputIndex } = await buildPocketShaveTx({
            signer,
            gear: equippedGear,
          });
          const txHash = await signer.sendTransaction(tx);
          recordTx("POCKET_SHAVE", txHash);
          setGearList((list) =>
            list.map((g) =>
              g.id === equippedGear.id
                ? {
                    ...g,
                    ckbCapacity: g.floorCkb,
                    status: "WALLET",
                    txHash,
                    outPoint: { txHash, index: sporeOutputIndex },
                    guard: undefined,
                  }
                : g
            )
          );
          setTaxPool((p) => p + surplusCkb);
          setFloatSignal({
            text: `-${surplusCkb} CKB`,
            color: "#C83E37",
            ts: Date.now(),
          });
          flashStamp(`POCKET_SHAVE -${surplusCkb} CKB`);
          void waitCommitted(signer.client, txHash).then((ok) => {
            if (ok) void syncWallet();
          });
        } catch (err) {
          setLastError(String((err as Error)?.message ?? err).slice(0, 140));
          flashStamp("SHAVE TX CANCELLED");
          console.warn("Pocket shave tx failed:", err);
          setTxBusy(false);
          return;
        } finally {
          setTxBusy(false);
        }
        sfx.robbed();
        setStunModSignal({ modId: encounter.modId, ts: Date.now() });
        setEncounter(null);
        return;
      }

      sfx.robbed();
      setStunModSignal({ modId: encounter.modId, ts: Date.now() });
      if (surplus > 0) {
        setGearList((list) =>
          list.map((g) =>
            g.id === equippedGear.id ? { ...g, ckbCapacity: g.floorCkb } : g
          )
        );
        setTaxPool((p) => p + surplus);
        setFloatSignal({
          text: `-${surplus} CKB`,
          color: "#C83E37",
          ts: Date.now(),
        });
        flashStamp(`LOST ${surplus} CKB!`);
      } else {
        setRep((r) => Math.max(0, r - REP_PENALTY));
        setFloatSignal({
          text: `-${REP_PENALTY} REP`,
          color: "#C83E37",
          ts: Date.now(),
        });
        flashStamp(`LOST ${REP_PENALTY} REP!`);
      }
      setEncounter(null);
    }
  };

  const handleTimeoutRescue = async (gearId: string) => {
    if (!signer || rescuingId || minting) return;
    const target = gearList.find((g) => g.id === gearId);
    if (!target || !target.guard) return;
    setRescuingId(gearId);
    setLastError(null);
    try {
      const { tx, sporeOutputIndex } = await buildTimeoutRescueTx({
        signer,
        gear: target,
      });
      const txHash = await signer.sendTransaction(tx);
      recordTx("TIMEOUT_RESCUE", txHash);
      setGearList((list) =>
        list.map((g) =>
          g.id === gearId
            ? {
                ...g,
                status: "WALLET",
                txHash,
                outPoint: { txHash, index: sporeOutputIndex },
                guard: undefined,
              }
            : g
        )
      );
      flashStamp("RESCUED ON-CHAIN!");
      void waitCommitted(signer.client, txHash).then((ok) => {
        if (ok) void syncWallet();
      });
    } catch (err) {
      setLastError(String((err as Error)?.message ?? err).slice(0, 140));
      flashStamp("RESCUE NOT READY");
      console.warn("Timeout rescue failed:", err);
    } finally {
      setRescuingId(null);
    }
  };

  const handleCopyCleanEscape = async () => {
    if (!signer || !equippedGear.guard || txBusy) return;
    setTxBusy(true);
    setLastError(null);
    try {
      // Export unsigned skeleton so Mod referee can append its auth input before dual signing
      const tx = await buildCleanEscapeTx({ signer, gear: equippedGear });
      const json = JSON.stringify(tx, (_, v) =>
        typeof v === "bigint" ? v.toString() : v
      );
      await navigator.clipboard.writeText(json);
      flashStamp("CLEAN_ESCAPE TX COPIED!");
    } catch (err) {
      setLastError(String((err as Error)?.message ?? err).slice(0, 140));
      flashStamp("ESCAPE TX CANCELLED");
      console.warn("Clean escape tx build failed:", err);
    } finally {
      setTxBusy(false);
    }
  };

  const handleSellFromStash = async (gearId: string) => {
    if (sellingId || minting) return;
    const target = gearList.find((g) => g.id === gearId);
    if (!target) return;

    if (signer && target.sporeId) {
      setSellingId(gearId);
      try {
        const { tx } = await meltSpore({
          signer: signer as unknown as Parameters<typeof meltSpore>[0]["signer"],
          id: target.sporeId,
        });
        await tx.completeInputsByCapacity(
          signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
        );
        await tx.completeFeeBy(
          signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
          1000
        );
        const txHash = await signer.sendTransaction(tx);
        recordTx("SELL_SPORE", txHash);
        setChainBalance((b) => (b !== null ? b + target.ckbCapacity : null));
        void waitCommitted(signer.client, txHash).then((ok) => {
          if (ok) void syncWallet();
        });
      } catch (err) {
        flashStamp("SELL CANCELLED");
        console.warn("Sell from stash failed:", err);
        setSellingId(null);
        return;
      } finally {
        setSellingId(null);
      }
    } else if (chainBalance === null) {
      setDemoCkb((c) => c + target.ckbCapacity);
    }

    sfx.meltBurst();
    setGearList((list) =>
      list.map((g) => (g.id === gearId ? { ...g, status: "MELTED" } : g))
    );
    flashStamp(`SOLD! +${target.ckbCapacity} CKB`);
  };

  const handleMintSpore = async (template: {
    name: string;
    icon: SporeGear["icon"];
    ckbCapacity: number;
    multiplier: number;
  }) => {
    setMinting(true);
    try {
      if (signer) {
        const payload = JSON.stringify({
          game: "PayMod",
          item: template.name,
          multiplier: template.multiplier,
        });
        const { tx, id } = await createSpore({
          signer: signer as unknown as Parameters<typeof createSpore>[0]["signer"],
          data: {
            contentType: "application/json",
            content: ccc.bytesFrom(payload, "utf8"),
          },
        });
        const desiredCap = BigInt(template.ckbCapacity) * 100_000_000n;
        if (tx.outputs[0] && tx.outputs[0].capacity < desiredCap) {
          tx.outputs[0].capacity = desiredCap;
        }
        await tx.completeInputsByCapacity(
          signer as unknown as Parameters<typeof tx.completeInputsByCapacity>[0]
        );
        await tx.completeFeeBy(
          signer as unknown as Parameters<typeof tx.completeFeeBy>[0],
          1000
        );
        const txHash = await signer.sendTransaction(tx);
        recordTx("MINT_SPORE", txHash);
        const sporeOutIdx = Math.max(
          0,
          tx.outputs.findIndex(
            (o) => o.type?.args?.toLowerCase() === id.toLowerCase()
          )
        );
        const actualCap = tx.outputs[sporeOutIdx]
          ? Math.floor(Number(tx.outputs[sporeOutIdx].capacity) / 1e8)
          : template.ckbCapacity;
        const newItem: SporeGear = {
          id: `onchain-${id}`,
          name: template.name,
          icon: template.icon,
          ckbCapacity: actualCap,
          floorCkb: 200,
          multiplier: template.multiplier,
          status: "WALLET",
          sporeId: id,
          txHash,
          outPoint: { txHash, index: String(sporeOutIdx) },
        };
        setGearList((l) => [newItem, ...l]);
        setEquippedId(newItem.id);
        setChainBalance((b) => (b !== null ? Math.max(0, b - actualCap) : null));
        flashStamp(`MINTED! -${actualCap} CKB`);
        void waitCommitted(signer.client, txHash).then((ok) => {
          if (ok) void syncWallet();
        });
      } else {
        if (demoCkb < template.ckbCapacity) return;
        setDemoCkb((c) => c - template.ckbCapacity);
        const newItem: SporeGear = {
          id: `demo-${Date.now()}`,
          name: template.name,
          icon: template.icon,
          ckbCapacity: template.ckbCapacity,
          floorCkb: 200,
          multiplier: template.multiplier,
          status: "WALLET",
        };
        setGearList((l) => [newItem, ...l]);
        setEquippedId(newItem.id);
      }
      sfx.crate();
      setDrawerOpen(false);
    } catch (err) {
      flashStamp("MINT CANCELLED");
      console.warn("Mint Spore failed:", err);
    } finally {
      setMinting(false);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  const shortAddr = address
    ? `${address.slice(0, 6)}..${address.slice(-4)}`
    : "";

  const nextMapLabel =
    MAPS[MAP_ORDER[(MAP_ORDER.indexOf(selectedMap) + 1) % MAP_ORDER.length]]
      .label;

  return (
    <div className="paymod-stage">
      {/* CLEAN BRANDED HEADER */}
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          paddingBottom: 6,
          borderBottom: "2px solid #2A2730",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <PayModLogo size={32} />
          <span className="font-pixel" style={{ fontSize: 16, color: "#E5A93C" }}>
            PAYMOD
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div
            style={{
              padding: "5px 10px",
              background: "#1B191D",
              border: "2px solid #2A2730",
              fontSize: 19,
              color: "#F2E8D5",
            }}
          >
            <strong style={{ color: "#E5A93C" }}>{rep}</strong> REP ·{" "}
            <strong style={{ color: "#E5A93C" }}>{liquidCkb}</strong> CKB
          </div>
          <button
            className="btn btn-paper"
            style={{ padding: "7px 10px" }}
            onClick={() => setDrawerOpen(true)}
          >
            STASH ({activeGear.length})
          </button>
          <button
            className="btn btn-gold"
            style={{ padding: "7px 10px" }}
            onClick={() => open()}
          >
            {wallet ? shortAddr || "WALLET" : "WALLET"}
          </button>
          <button
            className="btn"
            style={{ padding: "7px 9px" }}
            onClick={toggleMute}
            title="Toggle Sound"
          >
            {muted ? "MUTE" : "SFX"}
          </button>
        </div>
      </header>

      {/* HERO GAMEPLAY STAGE */}
      <div style={{ position: "relative" }}>
        <StreetCanvas
          mapConfig={activeMap}
          running={running}
          paused={Boolean(encounter) || drawerOpen}
          runKey={runKey}
          gearCkb={equippedGear.ckbCapacity}
          multiplier={equippedGear.multiplier}
          stunModSignal={stunModSignal}
          floatSignal={floatSignal}
          dashSignal={dashSignal}
          dpadDir={dpadDir}
          onCollectCrate={handleCollectCrate}
          onCornered={handleCornered}
          onReachSafeHouse={handleReachSafeHouse}
        />

        {/* START OR RUN-SUMMARY OVERLAY */}
        {!running && !encounter && (
          <div
            style={{
              position: "absolute",
              inset: 3,
              background: "rgba(18, 17, 19, 0.78)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
            }}
          >
            {lastSummary ? (
              <div className="retro-paper start-card">
                <div
                  className="font-pixel start-card-title"
                  style={{ fontSize: 13, color: "#C83E37", marginBottom: 10 }}
                >
                  MADE IT OUT ALIVE! (STREAK x{streak})
                </div>
                <div
                  className="start-card-body"
                  style={{
                    fontSize: 21,
                    lineHeight: 1.35,
                    marginBottom: 14,
                    textAlign: "left",
                    background: "#121113",
                    color: "#F2E8D5",
                    padding: "10px 12px",
                  }}
                >
                  <div>
                    CHESTS: <strong style={{ color: "#E5A93C" }}>{lastSummary.chestsLooted}/{lastSummary.totalChests}</strong> · TIME: <strong>{lastSummary.timeSec}s</strong>
                  </div>
                  <div>
                    GHOST BONUS: <strong style={{ color: "#E5A93C" }}>+{lastSummary.ghostBonus} REP</strong>
                  </div>
                  <div>
                    TOTAL EARNED: <strong style={{ color: "#E5A93C" }}>+{lastSummary.totalRep} REP</strong>
                  </div>
                </div>
                {equippedGear.status === "ON_STREET" && equippedGear.guard && (
                  <div
                    style={{
                      background: "#1B191D",
                      color: "#F2E8D5",
                      border: "2px solid #E5A93C",
                      padding: "8px 10px",
                      marginBottom: 10,
                      fontSize: 16,
                      textAlign: "left",
                    }}
                  >
                    <div
                      className="font-pixel"
                      style={{ fontSize: 7, color: "#E5A93C", marginBottom: 4 }}
                    >
                      GUARDED ON-CHAIN (paymod-street-lock)
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                      <button
                        className="btn btn-gold"
                        disabled={txBusy}
                        style={{ padding: "6px 8px", fontSize: 8 }}
                        onClick={() => void handleCopyCleanEscape()}
                      >
                        COPY CLEAN_ESCAPE TX
                      </button>
                      <button
                        className="btn btn-paper"
                        disabled={
                          Boolean(rescuingId) ||
                          tipBlock === null ||
                          tipBlock < equippedGear.guard.timeoutSince
                        }
                        style={{ padding: "6px 8px", fontSize: 8 }}
                        onClick={() => void handleTimeoutRescue(equippedGear.id)}
                      >
                        {tipBlock !== null &&
                        tipBlock >= equippedGear.guard.timeoutSince
                          ? "TIMEOUT_RESCUE"
                          : `RESCUE @ ${equippedGear.guard.timeoutSince.toString()}`}
                      </button>
                    </div>
                  </div>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="btn btn-gold start-card-btn"
                    style={{ flex: 1, padding: "12px" }}
                    onClick={handleNextTurf}
                  >
                    NEXT: {nextMapLabel} -&gt;
                  </button>
                  <button
                    className="btn btn-paper start-card-btn"
                    style={{ padding: "12px" }}
                    onClick={() => startRunOnMap()}
                  >
                    REPLAY
                  </button>
                </div>
              </div>
            ) : (
              <div className="retro-paper start-card">
                <div
                  className="font-pixel start-card-title"
                  style={{ fontSize: 12, color: "#C83E37", marginBottom: 8 }}
                >
                  BE SMART OR PAY THE MEN OF DARKNESS
                </div>
                <div
                  className="font-pixel"
                  style={{ fontSize: 8, color: "#5A534A", marginBottom: 6, textAlign: "left" }}
                >
                  CHOOSE TURF (MAP):
                </div>
                <div className="map-tabs" style={{ marginBottom: 10 }}>
                  {MAP_ORDER.map((id) => {
                    const cfg = MAPS[id];
                    const isSelected = id === selectedMap;
                    const thumb =
                      id === "summer"
                        ? "/sprites/house.png"
                        : id === "crystal"
                        ? "/sprites/crystal/crystal1.png"
                        : "/sprites/swamp/tower.png";
                    return (
                      <button
                        key={id}
                        className={`btn map-tab-btn ${isSelected ? "btn-gold" : "btn-paper"}`}
                        style={{
                          padding: "6px 5px",
                          fontSize: 8,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 3,
                          backgroundImage: `url(${cfg.terrainUrl})`,
                          backgroundSize: "cover",
                        }}
                        onClick={() => {
                          setSelectedMap(id);
                          setRunKey((k) => k + 1);
                        }}
                      >
                        <div
                          style={{
                            width: "100%",
                            background: isSelected
                              ? "rgba(229, 169, 60, 0.92)"
                              : "rgba(242, 232, 213, 0.9)",
                            padding: "4px 2px",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 2,
                          }}
                        >
                          <img
                            src={thumb}
                            alt={cfg.label}
                            style={{ width: 24, height: 24, objectFit: "contain" }}
                          />
                          <span>{cfg.label.split(" ")[0]}</span>
                          <span style={{ fontFamily: "VT323, monospace", fontSize: 14 }}>
                            {cfg.taxCkb} TAX · {cfg.lootBonus}x
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div
                  className="start-card-body"
                  style={{ fontSize: 21, lineHeight: 1.3, marginBottom: 12 }}
                >
                  <strong>WASD / Arrows</strong> to move · <strong>SPACE</strong> to
                  dash. Stay behind Mod sight cones, grab gold chests &amp; hit{" "}
                  <strong>SAFE EXIT</strong>.
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    background: "#121113",
                    color: "#F2E8D5",
                    padding: "8px 10px",
                    marginBottom: 14,
                    textAlign: "left",
                  }}
                >
                  {!signer ? (
                    <div style={{ flex: 1, fontSize: 18, lineHeight: 1.25 }}>
                      <div className="font-pixel" style={{ fontSize: 8, color: "#E5A93C", marginBottom: 4 }}>
                        NO WALLET CONNECTED
                      </div>
                      Connect a wallet to see your CKB and Spore gear, or jump in
                      as a guest.
                      <div style={{ marginTop: 8 }}>
                        <button
                          className="btn btn-gold"
                          style={{ padding: "7px 10px", fontSize: 8 }}
                          onClick={() => open()}
                        >
                          CONNECT WALLET
                        </button>
                      </div>
                    </div>
                  ) : needsFaucet ? (
                    <div style={{ flex: 1, fontSize: 18, lineHeight: 1.25 }}>
                      <div className="font-pixel" style={{ fontSize: 8, color: "#C83E37", marginBottom: 4 }}>
                        EMPTY WALLET (0 SPORES)
                      </div>
                      Claim free Pudge Testnet CKB first to mint your starter{" "}
                      <strong>BURNER PHONE (200 CKB)</strong>.
                      <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                        <a
                          href="https://faucet.nervos.org/"
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-gold"
                          style={{ padding: "6px 8px", fontSize: 8, textDecoration: "none" }}
                        >
                          GET FAUCET CKB -&gt;
                        </a>
                        <button
                          className="btn btn-paper"
                          style={{ padding: "6px 8px", fontSize: 8 }}
                          onClick={() => {
                            if (address) {
                              void navigator.clipboard.writeText(address);
                              flashStamp("ADDRESS COPIED!");
                            }
                          }}
                        >
                          COPY ADDRESS
                        </button>
                        <button
                          className="btn"
                          style={{ padding: "6px 8px", fontSize: 8 }}
                          onClick={() => void syncWallet()}
                        >
                          REFRESH
                        </button>
                      </div>
                    </div>
                  ) : needsMint ? (
                    <div style={{ flex: 1, fontSize: 18, lineHeight: 1.25 }}>
                      <div className="font-pixel" style={{ fontSize: 8, color: "#E5A93C", marginBottom: 4 }}>
                        NO SPORE GEAR YET
                      </div>
                      Mint your starter <strong>BURNER PHONE (200 CKB)</strong>{" "}
                      before hitting the streets!
                      <div style={{ marginTop: 8 }}>
                        <button
                          className="btn btn-gold"
                          style={{ padding: "7px 10px", fontSize: 8 }}
                          onClick={() => setDrawerOpen(true)}
                        >
                          OPEN STASH &amp; MINT
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <GearSprite icon={equippedGear.icon} size={30} />
                      <div style={{ flex: 1, fontSize: 18, lineHeight: 1.15 }}>
                        <div className="font-pixel" style={{ fontSize: 8, color: "#E5A93C" }}>
                          YOU ARE CARRYING
                        </div>
                        {equippedGear.name} worth{" "}
                        <strong style={{ color: "#E5A93C" }}>{equippedGear.ckbCapacity} CKB</strong>
                        <div style={{ fontSize: 16, opacity: 0.75 }}>
                          {equippedGear.ckbCapacity > equippedGear.floorCkb
                            ? `If the Mods catch you, they can take the part above ${equippedGear.floorCkb} CKB.`
                            : "At base floor. Mods cannot shave extra CKB from it."}
                        </div>
                      </div>
                      <button
                        className="btn btn-paper"
                        style={{ padding: "6px 8px", fontSize: 8 }}
                        onClick={() => setDrawerOpen(true)}
                      >
                        CHANGE
                      </button>
                    </>
                  )}
                </div>
                {signer && equippedGear.outPoint && equippedGear.status === "WALLET" ? (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      className="btn btn-gold start-card-btn"
                      disabled={lockingRun}
                      style={{ flex: 1, padding: "14px" }}
                      onClick={() => void handleLockAndStart()}
                    >
                      {lockingRun
                        ? "[ LOCKING SPORE... ]"
                        : "[ LOCK & HIT THE STREETS ]"}
                    </button>
                    <button
                      className="btn btn-paper start-card-btn"
                      disabled={lockingRun}
                      style={{ padding: "14px 12px" }}
                      onClick={() => startRunOnMap()}
                    >
                      FREE RUN
                    </button>
                  </div>
                ) : (
                  <button
                    className="btn btn-gold start-card-btn"
                    style={{ width: "100%", padding: "14px" }}
                    onClick={() => startRunOnMap()}
                  >
                    {equippedGear.status === "ON_STREET"
                      ? "[ CONTINUE GUARDED RUN ]"
                      : "[ HIT THE STREETS ]"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ACTION STAMP */}
        {stampText && (
          <div
            className="stamp-pop font-pixel"
            style={{
              position: "absolute",
              top: "42%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              background: "#F2E8D5",
              color: "#C83E37",
              border: "4px solid #C83E37",
              padding: "12px 18px",
              fontSize: 14,
              boxShadow: "5px 5px 0 #000",
              pointerEvents: "none",
              whiteSpace: "nowrap",
            }}
          >
            {stampText}
          </div>
        )}
      </div>

      {/* MOBILE-ONLY HANDHELD CONTROLS: ICON D-PAD / JOYSTICK + DASH */}
      <MobileControls
        onMove={setDpadDir}
        onDash={() => setDashSignal((n) => n + 1)}
      />

      {/* SHAKEDOWN MODAL */}
      {encounter && (
        <ShakedownModal
          encounter={encounter}
          liquidCkb={liquidCkb}
          equippedGear={equippedGear}
          meltableGear={meltableGear}
          busy={txBusy}
          onPayMod={handlePayMod}
          onMeltToPay={handleMeltToPay}
          onBoltResult={handleBoltResult}
        />
      )}

      {/* TX ERROR NOTICE */}
      {lastError && (
        <div
          style={{
            marginTop: 6,
            padding: "5px 10px",
            background: "#2A1517",
            border: "2px solid #C83E37",
            fontSize: 15,
            color: "#F2E8D5",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span>TX ERROR: {lastError}</span>
          <button
            className="btn btn-crimson"
            style={{ padding: "2px 6px", fontSize: 8 }}
            onClick={() => setLastError(null)}
          >
            X
          </button>
        </div>
      )}

      {/* ON-CHAIN PUDGE EXPLORER TX HISTORY */}
      <div
        style={{
          marginTop: 6,
          padding: "6px 10px",
          background: "#1B191D",
          border: "2px solid #2A2730",
          fontSize: 15,
          color: "#F2E8D5",
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span className="font-pixel" style={{ fontSize: 8, color: "#E5A93C" }}>
            PUDGE EXPLORER LOG ({txLog.length})
          </span>
          <a
            href={pudgeExplorerTx(STREET_LOCK_DEPLOYMENT.txHash)}
            target="_blank"
            rel="noreferrer"
            className="font-pixel"
            style={{ fontSize: 7, color: "#B8AEA0", textDecoration: "none" }}
          >
            CONTRACT TX -&gt;
          </a>
        </div>
        {txLog.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {txLog.map((item) => (
              <a
                key={item.hash}
                href={pudgeExplorerTx(item.hash)}
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: "3px 7px",
                  background: "#121113",
                  border: "1px solid #3A3542",
                  color: "#F2E8D5",
                  textDecoration: "none",
                  fontSize: 14,
                }}
              >
                <strong style={{ color: "#E5A93C" }}>{item.label}</strong>{" "}
                {item.hash.slice(0, 8)}..{item.hash.slice(-4)} -&gt;
              </a>
            ))}
          </div>
        )}
      </div>

      {/* STASH / SPORE LOCKER */}
      {drawerOpen && (
        <GearDrawer
          gearList={gearList}
          equippedId={equippedGear.id}
          rep={rep}
          liquidCkb={liquidCkb}
          walletConnected={Boolean(signer)}
          tipBlock={tipBlock}
          minting={minting}
          sellingId={sellingId}
          rescuingId={rescuingId}
          onEquip={(id) => {
            setEquippedId(id);
            setDrawerOpen(false);
          }}
          onSellItem={handleSellFromStash}
          onRescueItem={(id) => void handleTimeoutRescue(id)}
          onRefresh={() => void syncWallet()}
          onMintSpore={handleMintSpore}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </div>
  );
}
