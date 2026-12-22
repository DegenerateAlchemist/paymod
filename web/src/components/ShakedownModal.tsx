import React, { useEffect, useRef, useState } from "react";
import { ModEncounter, SporeGear } from "../game/types";
import { GearSprite } from "./PixelIcons";

export const REP_PENALTY = 100;

interface ShakedownModalProps {
  encounter: ModEncounter;
  liquidCkb: number;
  equippedGear: SporeGear;
  meltableGear: SporeGear[];
  busy: boolean;
  onPayMod: () => void;
  onMeltToPay: (gearId: string) => void;
  onBoltResult: (escaped: boolean) => void;
}

const TAG_COLORS: Record<string, { bg: string; fg: string }> = {
  SAFE: { bg: "#3E7B4F", fg: "#F2E8D5" },
  TRADE: { bg: "#E5A93C", fg: "#121113" },
  RISK: { bg: "#C83E37", fg: "#F2E8D5" },
};

const Tag: React.FC<{ kind: keyof typeof TAG_COLORS }> = ({ kind }) => (
  <span
    className="font-pixel"
    style={{
      fontSize: 8,
      padding: "3px 6px",
      background: TAG_COLORS[kind].bg,
      color: TAG_COLORS[kind].fg,
      alignSelf: "flex-start",
    }}
  >
    {kind}
  </span>
);

export const ShakedownModal: React.FC<ShakedownModalProps> = ({
  encounter,
  liquidCkb,
  equippedGear,
  meltableGear,
  busy,
  onPayMod,
  onMeltToPay,
  onBoltResult,
}) => {
  const [meltProgress, setMeltProgress] = useState(0);
  const [selectedMeltId, setSelectedMeltId] = useState<string>(
    meltableGear[0]?.id ?? ""
  );
  const meltTimerRef = useRef<number | null>(null);

  // Reflex timing bar state for BOLT
  const [bolting, setBolting] = useState(false);
  const [cursor, setCursor] = useState(0);
  const dirRef = useRef(1);

  useEffect(() => {
    if (!bolting) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dtScale = Math.min(3, (now - last) / 16.67);
      last = now;
      setCursor((prev) => {
        let next = prev + dirRef.current * 3.4 * dtScale;
        if (next >= 100) {
          next = 100;
          dirRef.current = -1;
        } else if (next <= 0) {
          next = 0;
          dirRef.current = 1;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [bolting]);

  const startHoldMelt = () => {
    if (!selectedMeltId || busy) return;
    const start = performance.now();
    const tick = () => {
      const pct = Math.min(100, ((performance.now() - start) / 1100) * 100);
      setMeltProgress(pct);
      if (pct >= 100) {
        stopHoldMelt();
        onMeltToPay(selectedMeltId);
      } else {
        meltTimerRef.current = requestAnimationFrame(tick);
      }
    };
    meltTimerRef.current = requestAnimationFrame(tick);
  };

  const stopHoldMelt = () => {
    if (meltTimerRef.current) {
      cancelAnimationFrame(meltTimerRef.current);
      meltTimerRef.current = null;
    }
    setMeltProgress(0);
  };

  const handleStopBolt = () => {
    setBolting(false);
    // Gold escape zone is 38..62
    const escaped = cursor >= 38 && cursor <= 62;
    onBoltResult(escaped);
  };

  const surplus = Math.max(0, equippedGear.ckbCapacity - equippedGear.floorCkb);
  const missPenalty =
    surplus > 0
      ? `${surplus} CKB of the ${equippedGear.name} you are carrying`
      : equippedGear.ckbCapacity === 0
      ? `${REP_PENALTY} REP (you are running empty-handed)`
      : `${REP_PENALTY} REP (your ${equippedGear.name} is at its ${equippedGear.ckbCapacity} CKB base floor)`;
  const canPayCash = liquidCkb >= encounter.taxCkb;
  const missingCash = Math.max(0, encounter.taxCkb - liquidCkb);
  const selectedItem = meltableGear.find((g) => g.id === selectedMeltId);
  const isGuarded = equippedGear.status === "ON_STREET" && Boolean(equippedGear.guard);
  const sellNet = selectedItem ? selectedItem.ckbCapacity - encounter.taxCkb : 0;

  const cardStyle: React.CSSProperties = {
    border: "3px solid #121113",
    background: "#E6DAC2",
    padding: 12,
    display: "flex",
    flexDirection: "column",
    gap: 8,
    minWidth: 0,
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(18, 17, 19, 0.9)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        zIndex: 50,
        overflowY: "auto",
      }}
    >
      <div
        className={`retro-paper ${meltProgress > 0 ? "shaking" : ""}`}
        style={{
          width: "100%",
          maxWidth: 760,
          maxHeight: "94dvh",
          overflowY: "auto",
          padding: 16,
        }}
      >
        {/* Header: portrait + speech bubble */}
        <div
          style={{
            display: "flex",
            gap: 14,
            alignItems: "stretch",
            marginBottom: 12,
          }}
        >
          <div
            style={{
              border: "3px solid #C83E37",
              background: "#121113",
              flexShrink: 0,
              width: 84,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: 4,
              gap: 4,
            }}
          >
            <img
              src={`/sprites/mods/${encounter.spriteKey}/portrait.png`}
              alt={encounter.modName}
              style={{ width: 68, height: 68, objectFit: "contain" }}
            />
            <span
              className="font-pixel"
              style={{ fontSize: 7, color: "#E5A93C", textAlign: "center" }}
            >
              {encounter.modName}
            </span>
          </div>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            <div
              className="font-pixel"
              style={{ fontSize: 11, color: "#C83E37" }}
            >
              YOU GOT CAUGHT!
            </div>
            <div
              style={{
                background: "#121113",
                color: "#F2E8D5",
                padding: "8px 12px",
                fontSize: 22,
                lineHeight: 1.15,
                borderLeft: "5px solid #C83E37",
                flex: 1,
                display: "flex",
                alignItems: "center",
              }}
            >
              "{encounter.quote}"
            </div>
          </div>
        </div>

        {/* Wallet vs tax strip */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 20,
            marginBottom: 8,
            padding: "6px 12px",
            border: "2px dashed #121113",
          }}
        >
          <span>
            THEY WANT: <strong style={{ color: "#C83E37" }}>{encounter.taxCkb} CKB</strong>
          </span>
          <span>
            YOU HAVE: <strong style={{ color: canPayCash ? "#3E7B4F" : "#C83E37" }}>{liquidCkb} CKB</strong>
          </span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 19,
            marginBottom: 12,
            padding: "4px 12px",
          }}
        >
          <GearSprite icon={equippedGear.icon} size={24} />
          <span>
            YOU ARE CARRYING: <strong>{equippedGear.name}</strong> worth{" "}
            <strong>{equippedGear.ckbCapacity} CKB</strong>
            {isGuarded && (
              <span
                className="font-pixel"
                style={{
                  fontSize: 7,
                  marginLeft: 8,
                  padding: "2px 5px",
                  background: "#121113",
                  color: "#E5A93C",
                }}
              >
                LOCKED: paymod-street-lock
              </span>
            )}
          </span>
        </div>

        {bolting ? (
          <div style={{ textAlign: "center", padding: "10px 0" }}>
            <div
              className="font-pixel"
              style={{ fontSize: 10, marginBottom: 6, color: "#C83E37" }}
            >
              HIT THE GOLD ZONE TO ESCAPE!
            </div>
            <div style={{ fontSize: 19, marginBottom: 10 }}>
              Miss and you lose <strong>{missPenalty}</strong>.
            </div>
            <div
              style={{
                position: "relative",
                height: 30,
                background: "#121113",
                border: "3px solid #121113",
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: "38%",
                  width: "24%",
                  top: 0,
                  bottom: 0,
                  background: "#E5A93C",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: `calc(${cursor}% - 4px)`,
                  width: 8,
                  top: -3,
                  bottom: -3,
                  background: "#F2E8D5",
                  border: "2px solid #121113",
                }}
              />
            </div>
            <button
              className="btn btn-crimson"
              style={{ width: "100%", padding: "14px" }}
              onClick={handleStopBolt}
            >
              [ STOP AND RUN! ]
            </button>
          </div>
        ) : (
          <div className="shake-options">
            {/* 1. PAY (safe) */}
            <div style={cardStyle}>
              <Tag kind="SAFE" />
              <div className="font-pixel" style={{ fontSize: 10 }}>
                PAY UP
              </div>
              <div style={{ fontSize: 19, lineHeight: 1.2, flex: 1 }}>
                Hand over <strong>{encounter.taxCkb} CKB</strong>. You walk
                free and keep every item.
              </div>
              <button
                className="btn btn-gold"
                disabled={!canPayCash || busy}
                onClick={onPayMod}
                style={{ width: "100%" }}
              >
                {canPayCash
                  ? isGuarded
                    ? `PAY_MOD (${encounter.taxCkb} CKB)`
                    : `PAY ${encounter.taxCkb} CKB`
                  : `NEED ${missingCash} MORE`}
              </button>
            </div>

            {/* 2. SELL (trade) */}
            <div
              style={{
                ...cardStyle,
                background: meltProgress > 0 ? "#E5A93C" : "#E6DAC2",
              }}
            >
              <Tag kind="TRADE" />
              <div className="font-pixel" style={{ fontSize: 10 }}>
                SELL AN ITEM
              </div>
              {meltableGear.length > 0 ? (
                <>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {meltableGear.map((g) => {
                      const active = g.id === selectedMeltId;
                      return (
                        <button
                          key={g.id}
                          onClick={() => setSelectedMeltId(g.id)}
                          title={`${g.name} (${g.ckbCapacity} CKB)`}
                          style={{
                            border: `3px solid ${active ? "#C83E37" : "#121113"}`,
                            background: active ? "#F2E8D5" : "#D4C7AB",
                            padding: 3,
                            cursor: "pointer",
                          }}
                        >
                          <GearSprite icon={g.icon} size={28} />
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: 19, lineHeight: 1.2, flex: 1 }}>
                    Sell <strong>{selectedItem?.name}</strong> for{" "}
                    <strong>{selectedItem?.ckbCapacity} CKB</strong>, pay{" "}
                    {encounter.taxCkb}, keep{" "}
                    <strong style={{ color: "#3E7B4F" }}>+{sellNet} CKB</strong>.
                  </div>
                  <button
                    className="btn btn-crimson"
                    disabled={busy}
                    onMouseDown={startHoldMelt}
                    onMouseUp={stopHoldMelt}
                    onMouseLeave={stopHoldMelt}
                    onTouchStart={startHoldMelt}
                    onTouchEnd={stopHoldMelt}
                    style={{ width: "100%", position: "relative", overflow: "hidden" }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: `${meltProgress}%`,
                        background: "#E5A93C",
                        opacity: 0.55,
                      }}
                    />
                    <span style={{ position: "relative" }}>
                      {isGuarded ? "HOLD: MELT-TO-PAY" : "HOLD TO SELL"}
                    </span>
                  </button>
                </>
              ) : (
                <div style={{ fontSize: 19, lineHeight: 1.2, flex: 1, opacity: 0.75 }}>
                  No spare item in your stash to sell right now.
                </div>
              )}
            </div>

            {/* 3. BOLT (risk) */}
            <div style={cardStyle}>
              <Tag kind="RISK" />
              <div className="font-pixel" style={{ fontSize: 10 }}>
                RUN FOR IT
              </div>
              <div style={{ fontSize: 19, lineHeight: 1.2, flex: 1 }}>
                Hit the gold zone: escape free and earn{" "}
                <strong style={{ color: "#3E7B4F" }}>+150 REP</strong>. Miss:
                lose <strong style={{ color: "#C83E37" }}>{missPenalty}</strong>.
              </div>
              <button
                className="btn btn-paper"
                disabled={busy}
                onClick={() => setBolting(true)}
                style={{ width: "100%" }}
              >
                {isGuarded && surplus > 0 ? "RUN! (POCKET_SHAVE RISK)" : "RUN!"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
