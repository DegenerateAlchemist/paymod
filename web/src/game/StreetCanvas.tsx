import React, { useEffect, useRef } from "react";
import { ModEncounter, MOD_QUOTES, ModSpriteKey } from "../game/types";
import { MapConfig } from "../game/maps";
import { sfx } from "../game/audio";

const TILE = 44;
const COLS = 16;
const ROWS = 10;
const W = COLS * TILE; // 704
const H = ROWS * TILE; // 440

const CHEST_URL = "/sprites/chest.png";
const PLAYER_TIERS = ["citizen", "artist", "astrologer"] as const;
type PlayerTier = (typeof PLAYER_TIERS)[number];

function getPlayerTier(gearCkb: number): PlayerTier {
  if (gearCkb >= 650) return "astrologer";
  if (gearCkb >= 400) return "artist";
  return "citizen";
}

const MOD_KEYS: ModSpriteKey[] = [
  "leader",
  "zombie",
  "squid",
  "caveman",
  "goblin",
  "viking",
  "assassin",
  "robber",
  "thug",
];
const MAP_MOD_ROSTER: Record<MapConfig["id"], ModSpriteKey[]> = {
  summer: ["thug", "robber", "assassin"],
  crystal: ["viking", "caveman", "goblin"],
  swamp: ["zombie", "squid", "leader"],
};
const MOD_DIRS = ["front", "back", "left", "right"] as const;
type ModDir = (typeof MOD_DIRS)[number];

const DIR_ANGLES: Record<ModDir, number> = {
  right: 0,
  front: Math.PI / 2,
  left: Math.PI,
  back: -Math.PI / 2,
};

const DASH_DURATION_MS = 380;
const DASH_COOLDOWN_MS = 2800;

interface ModNPC {
  id: number;
  name: string;
  spriteKey: ModSpriteKey;
  dir: ModDir;
  x: number;
  y: number;
  waypoints: [number, number][];
  wpIdx: number;
  speed: number;
  stunUntil: number;
  chasing: boolean;
  shout: string;
}

interface LootCrate {
  id: number;
  x: number;
  y: number;
  value: number;
  collected: boolean;
}

interface FloatingText {
  text: string;
  x: number;
  y: number;
  color: string;
  until: number;
}

export interface RunSummary {
  chestsLooted: number;
  totalChests: number;
  timeSec: number;
}

interface StreetCanvasProps {
  mapConfig: MapConfig;
  running: boolean;
  paused: boolean;
  runKey: number;
  gearCkb: number;
  multiplier: number;
  stunModSignal: { modId: number; ts: number } | null;
  floatSignal: { text: string; color: string; ts: number } | null;
  dashSignal: number;
  dpadDir: { dx: number; dy: number };
  onCollectCrate: (cred: number) => void;
  onCornered: (encounter: ModEncounter) => void;
  onReachSafeHouse: (summary: RunSummary) => void;
}

function buildMods(cfg: MapConfig): ModNPC[] {
  const roster = MAP_MOD_ROSTER[cfg.id];
  return cfg.mods.map((m, idx) => ({
    id: m.id,
    name: m.name,
    spriteKey: roster[idx % roster.length],
    dir: "front",
    x: m.xTile * TILE,
    y: m.yTile * TILE,
    waypoints: m.waypoints.map(([tx, ty]) => [tx * TILE, ty * TILE]),
    wpIdx: 0,
    speed: m.speed,
    stunUntil: 0,
    chasing: false,
    shout: m.shout,
  }));
}

function buildCrates(cfg: MapConfig): LootCrate[] {
  return cfg.crates.map((c) => ({
    id: c.id,
    x: c.xTile * TILE,
    y: c.yTile * TILE,
    value: c.value,
    collected: false,
  }));
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export const StreetCanvas: React.FC<StreetCanvasProps> = ({
  mapConfig,
  running,
  paused,
  runKey,
  gearCkb,
  multiplier,
  stunModSignal,
  floatSignal,
  dashSignal,
  dpadDir,
  onCollectCrate,
  onCornered,
  onReachSafeHouse,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgCacheRef = useRef<Record<string, HTMLImageElement>>({});
  const keysRef = useRef<Record<string, boolean>>({});
  const dpadRef = useRef(dpadDir);
  dpadRef.current = dpadDir;

  // Touch drag steering state on canvas
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const touchDirRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  const stateRef = useRef({
    px: mapConfig.spawnTile[0] * TILE,
    py: mapConfig.spawnTile[1] * TILE,
    pdir: "front" as ModDir,
    pmoving: false,
    mods: buildMods(mapConfig),
    crates: buildCrates(mapConfig),
    tick: 0,
    extracted: false,
    graceUntil: 0,
    dashUntil: 0,
    dashReadyAt: 0,
    elapsedMs: 0,
    lastFrameTime: 0,
    floats: [] as FloatingText[],
  });
  const wasPausedRef = useRef(paused);
  const activeRunRef = useRef(running && !paused);
  activeRunRef.current = running && !paused;

  const triggerDash = () => {
    const s = stateRef.current;
    const now = performance.now();
    if (!activeRunRef.current || s.extracted) return;
    if (now < s.dashReadyAt) return;
    s.dashUntil = now + DASH_DURATION_MS;
    s.dashReadyAt = now + DASH_COOLDOWN_MS;
    sfx.dash();
  };

  useEffect(() => {
    if (dashSignal > 0) triggerDash();
  }, [dashSignal]);

  // Preload all sprites required for the active map + Mods + Player tiers
  useEffect(() => {
    const urls = new Set<string>([
      mapConfig.roadUrl,
      mapConfig.terrainUrl,
      CHEST_URL,
      ...mapConfig.props.map((p) => p.url),
    ]);
    for (const k of MOD_KEYS) {
      for (const d of MOD_DIRS) {
        for (let f = 0; f < 3; f++) {
          urls.add(`/sprites/mods/${k}/${d}-${f}.png`);
        }
      }
    }
    for (const p of PLAYER_TIERS) {
      for (const d of MOD_DIRS) {
        for (let f = 0; f < 3; f++) {
          urls.add(`/sprites/player/${p}/${d}-${f}.png`);
        }
      }
    }
    urls.forEach((url) => {
      if (imgCacheRef.current[url]) return;
      const img = new Image();
      img.src = url;
      img.onload = () => {
        imgCacheRef.current[url] = img;
      };
    });
  }, [mapConfig]);

  // Reset positions whenever map or runKey changes
  useEffect(() => {
    stateRef.current = {
      px: mapConfig.spawnTile[0] * TILE,
      py: mapConfig.spawnTile[1] * TILE,
      pdir: "front",
      pmoving: false,
      mods: buildMods(mapConfig),
      crates: buildCrates(mapConfig),
      tick: 0,
      extracted: false,
      graceUntil: 0,
      dashUntil: 0,
      dashReadyAt: 0,
      elapsedMs: 0,
      lastFrameTime: performance.now(),
      floats: [],
    };
  }, [mapConfig, runKey]);

  useEffect(() => {
    if (!floatSignal) return;
    stateRef.current.floats.push({
      text: floatSignal.text,
      x: stateRef.current.px,
      y: stateRef.current.py - 28,
      color: floatSignal.color,
      until: performance.now() + 1300,
    });
  }, [floatSignal]);

  useEffect(() => {
    if (wasPausedRef.current && !paused && running) {
      stateRef.current.graceUntil = performance.now() + 2500;
      stateRef.current.lastFrameTime = performance.now();
    }
    wasPausedRef.current = paused;
  }, [paused, running]);

  useEffect(() => {
    if (!stunModSignal) return;
    const mod = stateRef.current.mods.find((m) => m.id === stunModSignal.modId);
    if (mod) {
      mod.stunUntil = performance.now() + 4500;
    }
    stateRef.current.graceUntil = performance.now() + 2500;
  }, [stunModSignal]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!activeRunRef.current) return;
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", "W", "A", "S", "D"].includes(
          e.key
        )
      ) {
        e.preventDefault();
        keysRef.current[e.key.toLowerCase()] = true;
      } else if (e.key === " " || e.key === "Shift") {
        e.preventDefault();
        triggerDash();
      }
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    const grid = mapConfig.grid;

    const isWalkable = (x: number, y: number) => {
      const r = 13;
      const pts = [
        [x - r, y - r],
        [x + r, y - r],
        [x - r, y + r],
        [x + r, y + r],
      ];
      return pts.every(([px, py]) => {
        const c = Math.floor(px / TILE);
        const rw = Math.floor(py / TILE);
        if (c < 0 || c >= COLS || rw < 0 || rw >= ROWS) return false;
        return grid[rw][c] !== 1;
      });
    };

    const hasLineOfSight = (x1: number, y1: number, x2: number, y2: number) => {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(dist / 12));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const cx = x1 + (x2 - x1) * t;
        const cy = y1 + (y2 - y1) * t;
        const c = Math.floor(cx / TILE);
        const r = Math.floor(cy / TILE);
        if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
        if (grid[r][c] === 1) return false;
      }
      return true;
    };

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const s = stateRef.current;
      const cache = imgCacheRef.current;
      const now = performance.now();
      const dt = Math.min(50, Math.max(0, now - (s.lastFrameTime || now)));
      s.lastFrameTime = now;
      s.tick++;

      if (running && !paused && !s.extracted) {
        s.elapsedMs += dt;
        const k = keysRef.current;
        let dx = dpadRef.current.dx + touchDirRef.current.dx;
        let dy = dpadRef.current.dy + touchDirRef.current.dy;
        if (k["arrowleft"] || k["a"]) dx -= 1;
        if (k["arrowright"] || k["d"]) dx += 1;
        if (k["arrowup"] || k["w"]) dy -= 1;
        if (k["arrowdown"] || k["s"]) dy += 1;

        s.pmoving = Math.hypot(dx, dy) > 0.1;
        if (s.pmoving) {
          const mag = Math.hypot(dx, dy);
          dx /= mag;
          dy /= mag;
          if (Math.abs(dx) >= Math.abs(dy)) {
            s.pdir = dx > 0 ? "right" : "left";
          } else {
            s.pdir = dy > 0 ? "front" : "back";
          }
        }

        const dtScale = Math.min(3, Math.max(0.25, dt / 16.67));
        const dashing = now < s.dashUntil;
        const speed = (dashing ? 5.3 : 2.9) * dtScale;
        const nx = s.px + dx * speed;
        const ny = s.py + dy * speed;
        if (isWalkable(nx, s.py)) s.px = nx;
        if (isWalkable(s.px, ny)) s.py = ny;

        const col = Math.floor(s.px / TILE);
        const row = Math.floor(s.py / TILE);
        if (grid[row]?.[col] === 2) {
          s.extracted = true;
          sfx.safeHouse();
          const looted = s.crates.filter((c) => c.collected).length;
          onReachSafeHouse({
            chestsLooted: looted,
            totalChests: s.crates.length,
            timeSec: Math.max(1, Math.round(s.elapsedMs / 1000)),
          });
        }

        for (const crate of s.crates) {
          if (crate.collected) continue;
          if (Math.hypot(s.px - crate.x, s.py - crate.y) < 26) {
            crate.collected = true;
            sfx.crate();
            const gained = Math.round(
              crate.value * multiplier * mapConfig.lootBonus
            );
            s.floats.push({
              text: `+${gained} REP`,
              x: crate.x,
              y: crate.y - 14,
              color: "#E5A93C",
              until: now + 1100,
            });
            onCollectCrate(gained);
          }
        }

        for (const mod of s.mods) {
          if (now < mod.stunUntil) {
            mod.chasing = false;
            continue;
          }

          const distToPlayer = Math.hypot(s.px - mod.x, s.py - mod.y);
          const angleToPlayer = Math.atan2(s.py - mod.y, s.px - mod.x);
          const facing = DIR_ANGLES[mod.dir];
          const angleDiff = Math.abs(normalizeAngle(angleToPlayer - facing));
          const inCone = distToPlayer < 190 && angleDiff < 0.72;
          const inProximity = distToPlayer < 52;
          const seesPlayer =
            now >= s.graceUntil &&
            (inCone || inProximity) &&
            hasLineOfSight(mod.x, mod.y, s.px, s.py);

          if (seesPlayer) {
            mod.chasing = true;
            const cdx = s.px - mod.x;
            const cdy = s.py - mod.y;
            if (Math.abs(cdx) > Math.abs(cdy)) {
              mod.dir = cdx >= 0 ? "right" : "left";
            } else {
              mod.dir = cdy >= 0 ? "front" : "back";
            }
            const chaseSpeed = Math.min(2.35, mod.speed * 1.32) * dtScale;
            const stepX = (cdx / Math.max(1, distToPlayer)) * chaseSpeed;
            const stepY = (cdy / Math.max(1, distToPlayer)) * chaseSpeed;
            if (isWalkable(mod.x + stepX, mod.y)) mod.x += stepX;
            if (isWalkable(mod.x, mod.y + stepY)) mod.y += stepY;
          } else {
            mod.chasing = false;
            const [tx, ty] = mod.waypoints[mod.wpIdx];
            const mdx = tx - mod.x;
            const mdy = ty - mod.y;
            const d = Math.hypot(mdx, mdy);
            if (d < 4) {
              mod.x = tx;
              mod.y = ty;
              mod.wpIdx = (mod.wpIdx + 1) % mod.waypoints.length;
            } else {
              if (Math.abs(mdx) > Math.abs(mdy)) {
                mod.dir = mdx >= 0 ? "right" : "left";
              } else {
                mod.dir = mdy >= 0 ? "front" : "back";
              }
              const stepX = (mdx / d) * mod.speed * dtScale;
              const stepY = (mdy / d) * mod.speed * dtScale;
              let moved = false;
              if (Math.abs(stepX) > 0.01 && isWalkable(mod.x + stepX, mod.y)) {
                mod.x += stepX;
                moved = true;
              }
              if (Math.abs(stepY) > 0.01 && isWalkable(mod.x, mod.y + stepY)) {
                mod.y += stepY;
                moved = true;
              }
              if (!moved) {
                mod.wpIdx = (mod.wpIdx + 1) % mod.waypoints.length;
              }
            }
          }

          if (
            now >= s.graceUntil &&
            now >= mod.stunUntil &&
            Math.hypot(s.px - mod.x, s.py - mod.y) < 32
          ) {
            mod.chasing = false;
            sfx.shakedown();
            const quote =
              MOD_QUOTES[Math.floor(Math.random() * MOD_QUOTES.length)];
            onCornered({
              modId: mod.id,
              modName: mod.name,
              spriteKey: mod.spriteKey,
              quote,
              taxCkb: mapConfig.taxCkb,
            });
            break;
          }
        }
      }

      const roadImg = cache[mapConfig.roadUrl];
      const terrainImg = cache[mapConfig.terrainUrl];
      const chestImg = cache[CHEST_URL];

      // 1. RENDER GROUND TILES
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const x = c * TILE;
          const y = r * TILE;
          const cell = grid[r][c];
          if (cell === 1) {
            if (terrainImg) {
              ctx.drawImage(terrainImg, x, y, TILE, TILE);
            } else {
              ctx.fillStyle = "#3E4A36";
              ctx.fillRect(x, y, TILE, TILE);
            }
          } else {
            if (roadImg) {
              ctx.drawImage(roadImg, x, y, TILE, TILE);
            } else {
              ctx.fillStyle = "#C7A678";
              ctx.fillRect(x, y, TILE, TILE);
            }

            ctx.fillStyle = mapConfig.curbColor;
            if (r > 0 && grid[r - 1][c] === 1) ctx.fillRect(x, y, TILE, 3);
            if (r < ROWS - 1 && grid[r + 1][c] === 1)
              ctx.fillRect(x, y + TILE - 3, TILE, 3);
            if (c > 0 && grid[r][c - 1] === 1) ctx.fillRect(x, y, 3, TILE);
            if (c < COLS - 1 && grid[r][c + 1] === 1)
              ctx.fillRect(x + TILE - 3, y, 3, TILE);

            if (cell === 2) {
              const pulse = Math.floor(s.tick / 16) % 2 === 0;
              ctx.fillStyle = pulse
                ? "rgba(229, 169, 60, 0.55)"
                : "rgba(229, 169, 60, 0.25)";
              ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
              ctx.strokeStyle = "#E5A93C";
              ctx.lineWidth = 3;
              ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
            }
          }
        }
      }

      // Safe Exit badge
      ctx.fillStyle = "#121113";
      ctx.font = '8px "Press Start 2P", monospace';
      const exitLabel = "SAFE EXIT";
      const exitLabelW = Math.ceil(ctx.measureText(exitLabel).width) + 10;
      const exitBoxX = Math.min(
        mapConfig.safeExitCol * TILE + 4,
        W - exitLabelW - 4
      );
      ctx.fillStyle = "#121113";
      ctx.fillRect(
        exitBoxX,
        mapConfig.safeExitRow * TILE + 12,
        exitLabelW,
        18
      );
      ctx.fillStyle = "#E5A93C";
      ctx.fillText(
        exitLabel,
        exitBoxX + 5,
        mapConfig.safeExitRow * TILE + 25
      );

      // 2. DIRECTIONAL VISION CONES (matches 190px / ±0.72 rad detection)
      for (const mod of s.mods) {
        if (now < mod.stunUntil) continue;
        const facing = DIR_ANGLES[mod.dir];
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(mod.x, mod.y);
        ctx.arc(mod.x, mod.y, 190, facing - 0.72, facing + 0.72);
        ctx.closePath();
        ctx.fillStyle = mod.chasing
          ? "rgba(200, 62, 55, 0.34)"
          : "rgba(200, 62, 55, 0.16)";
        ctx.fill();
        ctx.restore();
      }

      // 3. LOOT CHESTS
      for (const crate of s.crates) {
        if (crate.collected) continue;
        const bob = Math.sin(s.tick * 0.1 + crate.id) * 2;
        if (chestImg) {
          ctx.drawImage(chestImg, crate.x - 16, crate.y - 14 + bob, 32, 26);
        } else {
          ctx.fillStyle = "#E5A93C";
          ctx.fillRect(crate.x - 10, crate.y - 10 + bob, 20, 20);
        }
      }

      // 4. SOLID HOUSES / TOWERS / PROPS
      for (const prop of mapConfig.props) {
        const img = cache[prop.url];
        if (!img) continue;
        ctx.drawImage(
          img,
          prop.col * TILE,
          prop.row * TILE + (prop.yOffset ?? 0),
          prop.wTiles * TILE,
          prop.hTiles * TILE
        );
      }

      // 5. PATROLLING STREET MODS
      for (const mod of s.mods) {
        const stunned = now < mod.stunUntil;

        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath();
        ctx.ellipse(mod.x, mod.y + 14, 14, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        const frame = Math.floor(s.tick / 10) % 3;
        const modImg =
          cache[`/sprites/mods/${mod.spriteKey}/${mod.dir}-${frame}.png`];
        if (modImg) {
          ctx.save();
          if (stunned) ctx.globalAlpha = 0.45;
          ctx.drawImage(modImg, mod.x - 24, mod.y - 26, 48, 48);
          ctx.restore();
        } else {
          ctx.fillStyle = stunned ? "#6E6862" : "#C83E37";
          ctx.fillRect(mod.x - 11, mod.y - 11, 22, 22);
        }

        const showShout =
          !stunned &&
          (mod.chasing || Math.floor((s.tick + mod.id * 45) / 80) % 2 === 0);
        if (showShout) {
          const text = mod.chasing ? `! ${mod.shout}` : mod.shout;
          ctx.font = '8px "Press Start 2P", monospace';
          const tw = ctx.measureText(text).width + 12;
          const bx = Math.max(4, Math.min(W - tw - 4, mod.x - tw / 2));
          const by = Math.max(4, mod.y - 44);
          ctx.fillStyle = mod.chasing ? "#C83E37" : "#F2E8D5";
          ctx.fillRect(bx, by, tw, 18);
          ctx.strokeStyle = "#121113";
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, by, tw, 18);
          ctx.fillStyle = mod.chasing ? "#F2E8D5" : "#C83E37";
          ctx.fillText(text, bx + 6, by + 13);
        }
      }

      // 6. PLAYER RUNNER
      const tier = getPlayerTier(gearCkb);
      const dashing = now < s.dashUntil;

      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.beginPath();
      ctx.ellipse(s.px, s.py + 14, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = dashing ? "#F2E8D5" : "#E5A93C";
      ctx.lineWidth = dashing ? 3 : 2;
      ctx.beginPath();
      ctx.ellipse(s.px, s.py + 14, dashing ? 18 : 15, 7, 0, 0, Math.PI * 2);
      ctx.stroke();

      const pFrame = s.pmoving ? Math.floor(s.tick / (dashing ? 4 : 7)) % 3 : 0;
      const pImg = cache[`/sprites/player/${tier}/${s.pdir}-${pFrame}.png`];
      if (pImg) {
        ctx.save();
        if (now < s.graceUntil && Math.floor(s.tick / 4) % 2 === 0) {
          ctx.globalAlpha = 0.5;
        }
        ctx.drawImage(pImg, s.px - 22, s.py - 28, 44, 44);
        ctx.restore();
      } else {
        ctx.fillStyle = "#F2E8D5";
        ctx.fillRect(s.px - 10, s.py - 10, 20, 20);
      }

      // Contextual Dash recharge bar (only visible while recharging)
      if (now < s.dashReadyAt) {
        const pct = Math.max(
          0,
          1 - (s.dashReadyAt - now) / DASH_COOLDOWN_MS
        );
        ctx.fillStyle = "#121113";
        ctx.fillRect(s.px - 16, s.py + 20, 32, 5);
        ctx.fillStyle = "#E5A93C";
        ctx.fillRect(s.px - 15, s.py + 21, Math.round(30 * pct), 3);
      }

      const badge = `${gearCkb}`;
      ctx.font = '8px "Press Start 2P", monospace';
      const bw = ctx.measureText(badge).width + 8;
      ctx.fillStyle = "#121113";
      ctx.fillRect(s.px - bw / 2, s.py - 40, bw, 14);
      ctx.fillStyle = "#E5A93C";
      ctx.fillText(badge, s.px - bw / 2 + 4, s.py - 30);

      // 7. DIEGETIC FLOATING POPUPS
      s.floats = s.floats.filter((f) => now < f.until);
      for (const f of s.floats) {
        const age = 1 - (f.until - now) / 1200;
        const fy = f.y - age * 22;
        ctx.font = '9px "Press Start 2P", monospace';
        const fw = ctx.measureText(f.text).width + 10;
        ctx.fillStyle = "#121113";
        ctx.fillRect(f.x - fw / 2, fy - 12, fw, 16);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x - fw / 2 + 5, fy);
      }

      // 8. COMPACT IN-CANVAS HUD PILL (Chests + Timer + Dash hint)
      if (running) {
        const looted = s.crates.filter((c) => c.collected).length;
        const secs = Math.floor(s.elapsedMs / 1000);
        const mm = String(Math.floor(secs / 60)).padStart(2, "0");
        const ss = String(secs % 60).padStart(2, "0");
        const hud = `CHESTS ${looted}/${s.crates.length}  ${mm}:${ss}  ${
          now >= s.dashReadyAt ? "SPACE:DASH" : "DASH..."
        }`;
        ctx.font = '8px "Press Start 2P", monospace';
        const hw = ctx.measureText(hud).width + 16;
        ctx.fillStyle = "rgba(18, 17, 19, 0.86)";
        ctx.fillRect(10, 10, hw, 22);
        ctx.strokeStyle = "#E5A93C";
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, hw, 22);
        ctx.fillStyle = "#F2E8D5";
        ctx.fillText(hud, 18, 25);
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [
    mapConfig,
    running,
    paused,
    gearCkb,
    multiplier,
    onCollectCrate,
    onCornered,
    onReachSafeHouse,
  ]);

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!running || paused) return;
    const t = e.touches[0];
    if (!t) return;
    touchOriginRef.current = { x: t.clientX, y: t.clientY };
    touchDirRef.current = { dx: 0, dy: 0 };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const origin = touchOriginRef.current;
    const t = e.touches[0];
    if (!origin || !t) return;
    const dx = t.clientX - origin.x;
    const dy = t.clientY - origin.y;
    if (Math.hypot(dx, dy) < 10) {
      touchDirRef.current = { dx: 0, dy: 0 };
    } else {
      touchDirRef.current = { dx, dy };
    }
  };

  const handleTouchEnd = () => {
    touchOriginRef.current = null;
    touchDirRef.current = { dx: 0, dy: 0 };
  };

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        width={W}
        height={H}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{
          width: "100%",
          height: "auto",
          display: "block",
          border: "3px solid #F2E8D5",
          boxShadow: "6px 6px 0 #000000",
          touchAction: "none",
        }}
      />
    </div>
  );
};
