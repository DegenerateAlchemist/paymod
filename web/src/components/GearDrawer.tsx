import React, { useState } from "react";
import { SporeGear } from "../game/types";
import { GearSprite } from "./PixelIcons";

interface GearDrawerProps {
  gearList: SporeGear[];
  equippedId: string;
  rep: number;
  liquidCkb: number;
  walletConnected: boolean;
  tipBlock: bigint | null;
  minting: boolean;
  sellingId: string | null;
  rescuingId: string | null;
  onEquip: (id: string) => void;
  onSellItem: (id: string) => void;
  onRescueItem: (id: string) => void;
  onRefresh: () => void;
  onMintSpore: (template: {
    name: string;
    icon: SporeGear["icon"];
    ckbCapacity: number;
    multiplier: number;
  }) => void;
  onClose: () => void;
}

const SHOP_TEMPLATES = [
  {
    name: "BURNER PHONE",
    icon: "phone" as const,
    ckbCapacity: 200,
    multiplier: 1,
    minRep: 0,
  },
  {
    name: "GOLD CHAIN",
    icon: "chain" as const,
    ckbCapacity: 400,
    multiplier: 2,
    minRep: 300,
  },
  {
    name: "LOADED CASE",
    icon: "briefcase" as const,
    ckbCapacity: 650,
    multiplier: 3,
    minRep: 800,
  },
];

export const GearDrawer: React.FC<GearDrawerProps> = ({
  gearList,
  equippedId,
  rep,
  liquidCkb,
  walletConnected,
  tipBlock,
  minting,
  sellingId,
  rescuingId,
  onEquip,
  onSellItem,
  onRescueItem,
  onRefresh,
  onMintSpore,
  onClose,
}) => {
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const [confirmSellId, setConfirmSellId] = useState<string | null>(null);
  const activeGear = gearList.filter((g) => g.status !== "MELTED");

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(18, 17, 19, 0.88)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 45,
      }}
    >
      <div
        className="retro-box"
        style={{
          width: "100%",
          maxWidth: 620,
          maxHeight: "88vh",
          overflowY: "auto",
          padding: 18,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "3px solid #F2E8D5",
            paddingBottom: 10,
            marginBottom: 14,
          }}
        >
          <span className="font-pixel" style={{ fontSize: 12, color: "#E5A93C" }}>
            YOUR STASH ({activeGear.length})
          </span>
          <button className="btn btn-crimson" onClick={onClose}>
            X
          </button>
        </div>

        {/* WALLET BALANCE BAR */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            padding: "10px 12px",
            border: "2px solid #E5A93C",
            marginBottom: 14,
            background: "#121113",
          }}
        >
          <div style={{ fontSize: 19 }}>
            BALANCE: <strong style={{ color: "#E5A93C" }}>{liquidCkb} CKB</strong>{" "}
            · REP: <strong style={{ color: "#E5A93C" }}>{rep}</strong>
          </div>
          {walletConnected && (
            <button
              className="btn btn-paper"
              onClick={onRefresh}
              style={{ padding: "7px 10px" }}
            >
              REFRESH
            </button>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
            gap: 12,
            marginBottom: 18,
          }}
        >
          {activeGear.length === 0 && (
            <div
              style={{
                gridColumn: "1 / -1",
                padding: "16px 12px",
                border: "2px dashed #8E867E",
                fontSize: 19,
                textAlign: "center",
                color: "#B8AEA0",
              }}
            >
              {walletConnected
                ? "No Spore items in this wallet yet. Mint a starter BURNER PHONE (200 CKB) below."
                : "Connect a wallet to mint and view your on-chain Spore items."}
            </div>
          )}
          {activeGear.map((g) => {
            const isEquipped = g.id === equippedId;
            const isFlipped = flippedId === g.id;
            const isGuarded = g.status === "ON_STREET" && Boolean(g.guard);
            const blocksLeft =
              isGuarded && g.guard && tipBlock !== null
                ? g.guard.timeoutSince > tipBlock
                  ? Number(g.guard.timeoutSince - tipBlock)
                  : 0
                : null;
            const canRescue = isGuarded && blocksLeft === 0;
            return (
              <div
                key={g.id}
                className="retro-paper"
                style={{
                  padding: 10,
                  borderColor: isEquipped ? "#E5A93C" : "#121113",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minHeight: 156,
                }}
                onClick={() => setFlippedId(isFlipped ? null : g.id)}
              >
                {isFlipped ? (
                  <div style={{ fontSize: 16, lineHeight: 1.25 }}>
                    <div
                      className="font-pixel"
                      style={{ fontSize: 8, color: "#C83E37", marginBottom: 6 }}
                    >
                      ON-CHAIN SPORE DOB
                    </div>
                    <div>VALUE: {g.ckbCapacity} CKB</div>
                    <div>SAFE FLOOR: {g.floorCkb} CKB</div>
                    <div>AT RISK: {Math.max(0, g.ckbCapacity - g.floorCkb)} CKB</div>
                    {g.txHash ? (
                      <a
                        href={`https://pudge.explorer.nervos.org/transaction/${g.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        style={{ color: "#C83E37", fontWeight: 700 }}
                      >
                        EXPLORER -&gt;
                      </a>
                    ) : (
                      <div style={{ opacity: 0.7 }}>READY TO SELL</div>
                    )}
                  </div>
                ) : (
                  <>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                      }}
                    >
                      <GearSprite icon={g.icon} size={34} />
                      <span
                        className="font-pixel"
                        style={{
                          fontSize: 8,
                          padding: "3px 5px",
                          background: "#121113",
                          color: "#E5A93C",
                        }}
                      >
                        {g.multiplier}x REP
                      </span>
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <div className="font-pixel" style={{ fontSize: 9 }}>
                        {g.name}
                      </div>
                      <div style={{ fontSize: 20, fontWeight: 700, color: "#C83E37" }}>
                        {g.ckbCapacity} CKB
                      </div>
                      {isGuarded && (
                        <div
                          className="font-pixel"
                          style={{
                            fontSize: 7,
                            marginTop: 4,
                            color: canRescue ? "#3E7B4F" : "#C83E37",
                          }}
                        >
                          {canRescue
                            ? "GUARDED: RESCUE READY"
                            : blocksLeft !== null
                            ? `GUARDED: ${blocksLeft} BLKS`
                            : "GUARDED: ON-STREET"}
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                    marginTop: 8,
                  }}
                >
                  <button
                    className={`btn ${isEquipped ? "btn-gold" : "btn-paper"}`}
                    style={{ flex: "1 1 72px", padding: "6px 5px", fontSize: 8 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEquip(g.id);
                    }}
                  >
                    {isEquipped ? "EQUIPPED" : "EQUIP"}
                  </button>
                  {isGuarded ? (
                    <button
                      className={`btn ${canRescue ? "btn-gold" : "btn-paper"}`}
                      disabled={!canRescue || Boolean(rescuingId) || minting}
                      style={{ flex: "1 1 64px", padding: "6px 5px", fontSize: 8 }}
                      title={
                        canRescue
                          ? "Trigger permissionless TIMEOUT_RESCUE"
                          : `Wait until block ${g.guard?.timeoutSince.toString()}`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        onRescueItem(g.id);
                      }}
                    >
                      {rescuingId === g.id ? "..." : "RESCUE"}
                    </button>
                  ) : (
                    <button
                      className="btn btn-crimson"
                      disabled={Boolean(sellingId) || minting}
                      style={{ flex: "1 1 64px", padding: "6px 5px", fontSize: 8 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirmSellId !== g.id) {
                          setConfirmSellId(g.id);
                          return;
                        }
                        setConfirmSellId(null);
                        onSellItem(g.id);
                      }}
                    >
                      {sellingId === g.id
                        ? "..."
                        : confirmSellId === g.id
                        ? "CONFIRM?"
                        : "SELL"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Craft / Unlock new Relics with REP */}
        <div style={{ borderTop: "3px solid #F2E8D5", paddingTop: 12 }}>
          <div
            className="font-pixel"
            style={{ fontSize: 9, color: "#E5A93C", marginBottom: 10 }}
          >
            {walletConnected
              ? "MINT NEW SPORE ITEM (CKB)"
              : "CONNECT WALLET TO MINT SPORE ITEMS"}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {SHOP_TEMPLATES.map((t) => {
              const lockedByRep = rep < t.minRep;
              const notEnoughCkb = !walletConnected || liquidCkb < t.ckbCapacity;
              return (
                <button
                  key={t.name}
                  className="btn"
                  disabled={minting || lockedByRep || notEnoughCkb}
                  onClick={() => onMintSpore(t)}
                >
                  {lockedByRep
                    ? `${t.name} (${t.minRep} REP)`
                    : `+ ${t.name} (${t.ckbCapacity} CKB)`}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
