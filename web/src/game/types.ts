export interface GuardedLockInfo {
  ownerLockHash: string;
  modLockHash: string;
  taxCkb: number;
  floorCkb: number;
  timeoutSince: bigint;
  lockTxHash?: string;
  outPoint: {
    txHash: string;
    index: string;
  };
}

export interface SporeGear {
  id: string;
  name: string;
  icon: "chain" | "phone" | "vest" | "briefcase";
  ckbCapacity: number;
  floorCkb: number;
  multiplier: number;
  status: "WALLET" | "ON_STREET" | "MELTED";
  sporeId?: string;
  txHash?: string;
  outPoint?: {
    txHash: string;
    index: string;
  };
  guard?: GuardedLockInfo;
}

export type ModSpriteKey =
  | "leader"
  | "zombie"
  | "squid"
  | "caveman"
  | "goblin"
  | "viking"
  | "assassin"
  | "robber"
  | "thug";

export interface ModEncounter {
  modId: number;
  modName: string;
  spriteKey: ModSpriteKey;
  quote: string;
  taxCkb: number;
}

export const INITIAL_GEAR: SporeGear[] = [
  {
    id: "gear-chain",
    name: "GOLD CHAIN",
    icon: "chain",
    ckbCapacity: 400,
    floorCkb: 200,
    multiplier: 2,
    status: "WALLET",
    sporeId: "0x8e390ba0fee0cc8b242fc3c3df70ff153872f0dab4d2bc8f43b9bfcba4cc19eb",
  },
  {
    id: "gear-phone",
    name: "BURNER PHONE",
    icon: "phone",
    ckbCapacity: 200,
    floorCkb: 200,
    multiplier: 1,
    status: "WALLET",
  },
  {
    id: "gear-briefcase",
    name: "LOADED CASE",
    icon: "briefcase",
    ckbCapacity: 650,
    floorCkb: 200,
    multiplier: 3,
    status: "WALLET",
  },
];

export const MOD_QUOTES = [
  "PAY THE MOD! MEN OF DARKNESS COLLECT WHAT'S OWED!",
  "HOLD IT! NOBODY CROSSES THIS BLOCK FREE. PAY THE MOD!",
  "NICE SPORE STASH. DROP CKB FOR THE MEN OF DARKNESS OR GET SHAVED!",
  "STREET TAX IS DUE! PAY THE MOD OR SELL YOUR GEAR!",
];
