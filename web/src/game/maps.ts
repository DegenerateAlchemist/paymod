export type MapId = "summer" | "crystal" | "swamp";

export interface MapProp {
  url: string;
  col: number;
  row: number;
  wTiles: number;
  hTiles: number;
  yOffset?: number;
}

export interface ModTemplate {
  id: number;
  name: string;
  xTile: number;
  yTile: number;
  waypoints: [number, number][]; // in tile centers, e.g. [4.5, 1.5]
  speed: number;
  shout: string;
}

export interface CrateTemplate {
  id: number;
  xTile: number;
  yTile: number;
  value: number;
}

export interface MapConfig {
  id: MapId;
  label: string;
  subtitle: string;
  taxCkb: number;
  lootBonus: number;
  roadUrl: string;
  terrainUrl: string;
  curbColor: string;
  safeExitCol: number;
  safeExitRow: number;
  spawnTile: [number, number];
  grid: number[][]; // 10 rows x 16 cols: 0=road, 1=solid, 2=safe exit
  props: MapProp[];
  mods: ModTemplate[];
  crates: CrateTemplate[];
}

export const MAPS: Record<MapId, MapConfig> = {
  summer: {
    id: "summer",
    label: "SUMMER TURF",
    subtitle: "65 CKB TAX · 1x LOOT",
    taxCkb: 65,
    lootBonus: 1,
    roadUrl: "/sprites/ground-road.png",
    terrainUrl: "/sprites/ground-grass.png",
    curbColor: "rgba(38, 56, 22, 0.55)",
    safeExitCol: 13,
    safeExitRow: 1,
    spawnTile: [1.5, 8.5],
    grid: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 2, 2, 1],
      [1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1],
      [1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1],
      [1, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1],
      [1, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1],
      [1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1],
      [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1],
      [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ],
    props: [
      { url: "/sprites/tree-large.png", col: 0, row: 0, wTiles: 1.2, hTiles: 1.3, yOffset: -8 },
      { url: "/sprites/fence-h.png", col: 2, row: 0, wTiles: 1.2, hTiles: 0.7, yOffset: 10 },
      { url: "/sprites/watchtower.png", col: 6, row: 0, wTiles: 1.1, hTiles: 2.1, yOffset: -4 },
      { url: "/sprites/tree-small.png", col: 8, row: 0, wTiles: 1.0, hTiles: 1.1, yOffset: -4 },
      { url: "/sprites/safehouse.png", col: 13, row: 0, wTiles: 2.0, hTiles: 1.5, yOffset: -20 },
      { url: "/sprites/tree-large.png", col: 15, row: 0, wTiles: 1.1, hTiles: 1.2, yOffset: -8 },
      { url: "/sprites/house.png", col: 2, row: 2, wTiles: 2.0, hTiles: 2.1, yOffset: -8 },
      { url: "/sprites/banner-red.png", col: 8, row: 2, wTiles: 0.9, hTiles: 1.0 },
      { url: "/sprites/cart.png", col: 9, row: 2, wTiles: 1.1, hTiles: 1.0, yOffset: 2 },
      { url: "/sprites/bush.png", col: 10, row: 2, wTiles: 1.0, hTiles: 0.9, yOffset: 4 },
      { url: "/sprites/watchtower.png", col: 12, row: 2, wTiles: 2.0, hTiles: 2.1, yOffset: -8 },
      { url: "/sprites/house.png", col: 5, row: 4, wTiles: 2.0, hTiles: 2.1, yOffset: -8 },
      { url: "/sprites/well.png", col: 8, row: 4, wTiles: 1.0, hTiles: 1.1, yOffset: 4 },
      { url: "/sprites/tree-small.png", col: 9, row: 4, wTiles: 1.0, hTiles: 1.2, yOffset: -4 },
      { url: "/sprites/rock.png", col: 8, row: 5, wTiles: 0.9, hTiles: 0.8, yOffset: 6 },
      { url: "/sprites/banner-red.png", col: 9, row: 5, wTiles: 0.9, hTiles: 1.0 },
      { url: "/sprites/house.png", col: 2, row: 6, wTiles: 2.0, hTiles: 2.1, yOffset: -8 },
      { url: "/sprites/tree-small.png", col: 5, row: 7, wTiles: 1.0, hTiles: 1.1, yOffset: -4 },
      { url: "/sprites/bush.png", col: 6, row: 7, wTiles: 1.0, hTiles: 0.9, yOffset: 4 },
      { url: "/sprites/banner-red.png", col: 8, row: 7, wTiles: 0.9, hTiles: 1.0 },
      { url: "/sprites/house.png", col: 11, row: 6, wTiles: 2.0, hTiles: 2.1, yOffset: -8 },
      { url: "/sprites/tree-large.png", col: 0, row: 4, wTiles: 1.1, hTiles: 1.2, yOffset: -4 },
      { url: "/sprites/tree-large.png", col: 15, row: 4, wTiles: 1.1, hTiles: 1.2, yOffset: -4 },
      { url: "/sprites/fence-h.png", col: 2, row: 9, wTiles: 1.4, hTiles: 0.7, yOffset: 8 },
      { url: "/sprites/fence-h.png", col: 11, row: 9, wTiles: 1.4, hTiles: 0.7, yOffset: 8 },
    ],
    mods: [
      {
        id: 1,
        name: "BIG CAESAR",
        xTile: 4.5,
        yTile: 3.5,
        waypoints: [
          [4.5, 1.5],
          [4.5, 6.5],
          [10.5, 6.5],
          [10.5, 3.5],
          [4.5, 3.5],
        ],
        speed: 1.35,
        shout: "PAY THE MOD!",
      },
      {
        id: 2,
        name: "TAXMAN T",
        xTile: 11.5,
        yTile: 1.5,
        waypoints: [
          [7.5, 1.5],
          [14.5, 1.5],
          [14.5, 5.5],
          [10.5, 5.5],
          [10.5, 3.5],
          [7.5, 3.5],
        ],
        speed: 1.45,
        shout: "GIVE UNTO CAESAR!",
      },
      {
        id: 3,
        name: "ALLEY MOD",
        xTile: 7.5,
        yTile: 8.5,
        waypoints: [
          [14.5, 8.5],
          [14.5, 6.5],
          [13.5, 6.5],
          [13.5, 8.5],
          [7.5, 8.5],
          [7.5, 6.5],
          [4.5, 6.5],
          [4.5, 8.5],
        ],
        speed: 1.3,
        shout: "STREET TAX!",
      },
    ],
    crates: [
      { id: 1, xTile: 1.5, yTile: 1.5, value: 50 },
      { id: 2, xTile: 7.5, yTile: 3.5, value: 75 },
      { id: 3, xTile: 14.5, yTile: 4.5, value: 100 },
      { id: 4, xTile: 9.5, yTile: 7.5, value: 75 },
      { id: 5, xTile: 14.5, yTile: 8.5, value: 125 },
    ],
  },

  crystal: {
    id: "crystal",
    label: "CRYSTAL PLAINS",
    subtitle: "85 CKB TAX · 1.5x LOOT",
    taxCkb: 85,
    lootBonus: 1.5,
    roadUrl: "/sprites/crystal/road.png",
    terrainUrl: "/sprites/crystal/terrain.png",
    curbColor: "rgba(62, 22, 54, 0.65)",
    safeExitCol: 13,
    safeExitRow: 1,
    spawnTile: [1.5, 8.5],
    grid: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 2, 1],
      [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
      [1, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1],
      [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1],
      [1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1],
      [1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1],
      [1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1],
      [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ],
    props: [
      { url: "/sprites/crystal/crystal1.png", col: 0, row: 0, wTiles: 1.1, hTiles: 1.1 },
      { url: "/sprites/crystal/pillar.png", col: 8, row: 0, wTiles: 1.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/crystal/safehouse.png", col: 13, row: 0, wTiles: 2.0, hTiles: 1.5, yOffset: -18 },
      { url: "/sprites/crystal/house1.png", col: 2, row: 2, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/crystal/house2.png", col: 5, row: 2, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/crystal/watchtower.png", col: 10, row: 2, wTiles: 2.0, hTiles: 2.1, yOffset: -8 },
      { url: "/sprites/crystal/crystal2.png", col: 13, row: 2, wTiles: 1.0, hTiles: 1.8, yOffset: -4 },
      { url: "/sprites/crystal/boulder.png", col: 1, row: 5, wTiles: 1.8, hTiles: 1.0 },
      { url: "/sprites/crystal/house2.png", col: 4, row: 5, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/crystal/crystal1.png", col: 7, row: 5, wTiles: 1.2, hTiles: 1.0 },
      { url: "/sprites/crystal/torch.png", col: 9, row: 5, wTiles: 0.9, hTiles: 1.0 },
      { url: "/sprites/crystal/house1.png", col: 11, row: 5, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/crystal/cart.png", col: 13, row: 5, wTiles: 1.0, hTiles: 1.0 },
      { url: "/sprites/crystal/crystal2.png", col: 7, row: 7, wTiles: 1.8, hTiles: 1.0 },
      { url: "/sprites/crystal/torch.png", col: 2, row: 7, wTiles: 0.9, hTiles: 1.0 },
      { url: "/sprites/crystal/boulder.png", col: 4, row: 8, wTiles: 1.0, hTiles: 0.9, yOffset: 4 },
      { url: "/sprites/crystal/crystal1.png", col: 10, row: 8, wTiles: 1.0, hTiles: 1.0 },
      { url: "/sprites/crystal/pillar.png", col: 15, row: 6, wTiles: 1.0, hTiles: 1.8, yOffset: -6 },
    ],
    mods: [
      {
        id: 1,
        name: "CRYSTAL CAESAR",
        xTile: 4.5,
        yTile: 1.5,
        waypoints: [
          [7.5, 1.5],
          [7.5, 4.5],
          [1.5, 4.5],
          [1.5, 1.5],
          [4.5, 1.5],
        ],
        speed: 1.55,
        shout: "CRYSTAL TAX!",
      },
      {
        id: 2,
        name: "SHARD COLLECTOR",
        xTile: 9.5,
        yTile: 1.5,
        waypoints: [
          [12.5, 1.5],
          [12.5, 4.5],
          [9.5, 4.5],
          [9.5, 1.5],
        ],
        speed: 1.6,
        shout: "PAY THE MOD!",
      },
      {
        id: 3,
        name: "MINE BOSS",
        xTile: 6.5,
        yTile: 6.5,
        waypoints: [
          [10.5, 6.5],
          [10.5, 7.5],
          [13.5, 7.5],
          [13.5, 6.5],
          [14.5, 6.5],
          [14.5, 4.5],
          [9.5, 4.5],
          [9.5, 3.5],
          [7.5, 3.5],
          [7.5, 4.5],
          [6.5, 4.5],
          [6.5, 6.5],
        ],
        speed: 1.5,
        shout: "GIVE UNTO CAESAR!",
      },
    ],
    crates: [
      { id: 1, xTile: 1.5, yTile: 1.5, value: 75 },
      { id: 2, xTile: 8.5, yTile: 3.5, value: 100 },
      { id: 3, xTile: 14.5, yTile: 4.5, value: 125 },
      { id: 4, xTile: 1.5, yTile: 6.5, value: 90 },
      { id: 5, xTile: 13.5, yTile: 8.5, value: 150 },
    ],
  },

  swamp: {
    id: "swamp",
    label: "POISON SWAMP",
    subtitle: "120 CKB TAX · 2x LOOT",
    taxCkb: 120,
    lootBonus: 2,
    roadUrl: "/sprites/swamp/road.png",
    terrainUrl: "/sprites/swamp/terrain.png",
    curbColor: "rgba(32, 46, 18, 0.72)",
    safeExitCol: 13,
    safeExitRow: 1,
    spawnTile: [1.5, 8.5],
    grid: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 2, 2, 1],
      [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1],
      [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1],
      [1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 1],
      [1, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
      [1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1],
      [1, 0, 0, 0, 1, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1],
      [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ],
    props: [
      { url: "/sprites/swamp/tower.png", col: 4, row: 0, wTiles: 1.1, hTiles: 2.2, yOffset: -6 },
      { url: "/sprites/swamp/tower.png", col: 10, row: 0, wTiles: 1.1, hTiles: 2.2, yOffset: -6 },
      { url: "/sprites/swamp/safehouse.png", col: 13, row: 0, wTiles: 2.0, hTiles: 1.5, yOffset: -18 },
      { url: "/sprites/swamp/bush.png", col: 2, row: 2, wTiles: 1.0, hTiles: 1.2 },
      { url: "/sprites/swamp/boat.png", col: 6, row: 2, wTiles: 2.8, hTiles: 1.1 },
      { url: "/sprites/swamp/house.png", col: 12, row: 2, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/swamp/sign.png", col: 2, row: 4, wTiles: 1.0, hTiles: 1.0 },
      { url: "/sprites/swamp/flower.png", col: 3, row: 4, wTiles: 1.1, hTiles: 1.0 },
      { url: "/sprites/swamp/house.png", col: 6, row: 4, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/swamp/house.png", col: 9, row: 4, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/swamp/house.png", col: 12, row: 5, wTiles: 2.0, hTiles: 2.0, yOffset: -6 },
      { url: "/sprites/swamp/skeleton.png", col: 1, row: 6, wTiles: 1.6, hTiles: 1.0 },
      { url: "/sprites/swamp/boulder.png", col: 4, row: 7, wTiles: 2.4, hTiles: 1.0 },
      { url: "/sprites/swamp/lantern.png", col: 8, row: 7, wTiles: 1.0, hTiles: 1.1 },
      { url: "/sprites/swamp/flower.png", col: 9, row: 7, wTiles: 1.0, hTiles: 1.0 },
      { url: "/sprites/swamp/sign.png", col: 2, row: 8, wTiles: 0.9, hTiles: 1.0 },
      { url: "/sprites/swamp/bush.png", col: 11, row: 8, wTiles: 1.8, hTiles: 1.0 },
    ],
    mods: [
      {
        id: 1,
        name: "BOG CAESAR",
        xTile: 5.5,
        yTile: 3.5,
        waypoints: [
          [5.5, 1.5],
          [9.5, 1.5],
          [9.5, 3.5],
          [5.5, 3.5],
        ],
        speed: 1.65,
        shout: "SWAMP TAX!",
      },
      {
        id: 2,
        name: "TOXIC MOD",
        xTile: 5.5,
        yTile: 6.5,
        waypoints: [
          [11.5, 6.5],
          [11.5, 3.5],
          [5.5, 3.5],
          [5.5, 6.5],
        ],
        speed: 1.7,
        shout: "PAY THE MOD!",
      },
      {
        id: 3,
        name: "RUIN ENFORCER",
        xTile: 10.5,
        yTile: 8.5,
        waypoints: [
          [3.5, 8.5],
          [3.5, 5.5],
          [5.5, 5.5],
          [5.5, 6.5],
          [7.5, 6.5],
          [7.5, 8.5],
          [10.5, 8.5],
        ],
        speed: 1.6,
        shout: "GIVE UNTO CAESAR!",
      },
    ],
    crates: [
      { id: 1, xTile: 1.5, yTile: 1.5, value: 100 },
      { id: 2, xTile: 8.5, yTile: 1.5, value: 120 },
      { id: 3, xTile: 14.5, yTile: 4.5, value: 150 },
      { id: 4, xTile: 1.5, yTile: 7.5, value: 110 },
      { id: 5, xTile: 14.5, yTile: 8.5, value: 180 },
    ],
  },
};

export const MAP_ORDER: MapId[] = ["summer", "crystal", "swamp"];
