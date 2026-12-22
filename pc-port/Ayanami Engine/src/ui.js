/* Ayanami Raising Project (rei02.exe) — Pixel-Exact 800x600 Canvas Compositor & Audio Shell. */
'use strict';

const STORE_PREFIX = 'arik.faithful.v1.';
const STAT_LABEL_IMGS = [
  'stniku1', 'stchino1', 'stseisn1', 'stph1', 'stgoi1', 'stsyak1',
  'stdotok1', 'stkanju1', 'sthiro1', 'stsync1', 'stat1',
];
const ITEM_BOARDS = {
  1: { bg: 'it1sv', gold: true },
  2: { bg: 'it1shida', gold: true },
  3: { bg: 'it1kubo', gold: true },
  4: { bg: 'it1guest', gold: true },
  5: { bg: 'it1matsu', gold: true },
  6: { bg: 'it1gp', gold: true },
  7: { bg: 'it1goods', gold: false, goodsTrim: true },
  8: { bg: 'it1goods', gold: false, goodsTrim: true, dressStamp: true },
  9: { bg: 'it1komi', gold: true },
};

// --- Storage Helpers ---
const memStore = {};
function lsGet(k, def = null) {
  try {
    const raw = localStorage.getItem(STORE_PREFIX + k);
    return raw != null ? JSON.parse(raw) : (memStore[k] ?? def);
  } catch {
    return memStore[k] ?? def;
  }
}
function lsSet(k, v) {
  memStore[k] = v;
  try {
    localStorage.setItem(STORE_PREFIX + k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}

// --- Media / Image Bank with Cached Masks & #00FF00 Colorkey ---
class ImageBank {
  constructor() {
    this.urls = new Map();
    this.raw = new Map();       // id -> { img, ready, w, h }
    this.masked = new Map();    // "id|maskId" -> HTMLCanvasElement
    this.keyed = new Map();     // id -> HTMLCanvasElement (#00FF00 stripped)
    this.keyed0 = new Map();    // id -> HTMLCanvasElement (pixel(0,0) stripped)
    this.capMasked = new Map(); // "barId|maskId|px" -> HTMLCanvasElement
  }

  has(id) {
    return !!(id && document.getElementById('img-' + id));
  }

  getUrl(id, isSound = false) {
    const k = (isSound ? 'snd-' : 'img-') + id;
    if (this.urls.has(k)) return this.urls.get(k);
    const el = document.getElementById(k);
    if (!el) return '';
    const txt = el.textContent;
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(txt)
      : Uint8Array.from(atob(txt), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: isSound ? 'audio/mpeg' : 'image/webp' }));
    this.urls.set(k, url);
    return url;
  }

  get(id) {
    if (!id) return null;
    let rec = this.raw.get(id);
    if (rec) return rec.ready ? rec.img : null;
    const url = this.getUrl(id, false);
    if (!url) return null;
    const img = new Image();
    rec = { img, ready: false, w: 0, h: 0 };
    this.raw.set(id, rec);
    img.onload = () => {
      rec.ready = true;
      rec.w = img.naturalWidth;
      rec.h = img.naturalHeight;
    };
    img.src = url;
    return null;
  }

  dims(id) {
    const rec = this.raw.get(id);
    if (rec && rec.ready) return { w: rec.w, h: rec.h };
    this.get(id);
    return null;
  }

  preload(ids) {
    for (const id of ids) this.get(id);
  }

  getMasked(id, maskId) {
    const k = id + '|' + maskId;
    const cached = this.masked.get(k);
    if (cached) return cached;
    const base = this.get(id);
    const mask = this.get(maskId);
    if (!base || !mask) return null;
    const w = base.naturalWidth;
    const h = base.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(mask, 0, 0, w, h);
    const mData = ctx.getImageData(0, 0, w, h).data;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(base, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    // Exact 0x43b350 inverted grayscale alpha: 0=opaque, 255=transparent
    for (let i = 0; i < d.length; i += 4) {
      d[i + 3] = 255 - mData[i];
    }
    ctx.putImageData(imgData, 0, 0);
    this.masked.set(k, c);
    return c;
  }

  getKeyed(id) {
    const cached = this.keyed.get(id);
    if (cached) return cached;
    const base = this.get(id);
    if (!base) return null;
    const w = base.naturalWidth;
    const h = base.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(base, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    // Exact 0x401df0(0xff00): pure green RGB(0,255,0) -> transparent
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] === 0 && d[i + 1] === 255 && d[i + 2] === 0) d[i + 3] = 0;
    }
    ctx.putImageData(imgData, 0, 0);
    this.keyed.set(id, c);
    return c;
  }

  // Sliding glowing gauge cap (stbar2+stbar2m, btbar2+btbar2m, btbas2+btbas2m)
  drawGaugeCap(ctx, barId, maskId, px, dx, dy) {
    const bar = this.get(barId);
    const mask = this.get(maskId);
    if (!bar || !mask) return;
    const bw = bar.naturalWidth;
    const bh = bar.naturalHeight;
    const mw = mask.naturalWidth;
    const cw = Math.min(mw, bw - px);
    if (cw <= 0 || px < 0) return;
    const k = `${barId}|${maskId}|${px}`;
    let c = this.capMasked.get(k);
    if (!c) {
      c = document.createElement('canvas');
      c.width = cw;
      c.height = bh;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(mask, 0, 0, cw, bh, 0, 0, cw, bh);
      const md = g.getImageData(0, 0, cw, bh).data;
      g.clearRect(0, 0, cw, bh);
      g.drawImage(bar, px, 0, cw, bh, 0, 0, cw, bh);
      const id = g.getImageData(0, 0, cw, bh);
      const dd = id.data;
      for (let i = 0; i < dd.length; i += 4) dd[i + 3] = 255 - md[i];
      g.putImageData(id, 0, 0);
      if (this.capMasked.size > 400) this.capMasked.clear();
      this.capMasked.set(k, c);
    }
    ctx.drawImage(c, dx, dy);
  }
}

// --- 4-Channel DirectSound-Style Audio Manager ---
class AudioRack {
  constructor(bank) {
    this.bank = bank;
    this.channels = {};
    this.muted = lsGet('muted', false);
    this.volumes = { music: 0.45, voice: 0.95, se: 0.65, se2: 0.65 };
    this.unlocked = false;
  }

  unlock() {
    this.unlocked = true;
    for (const a of Object.values(this.channels)) {
      if (a && a.paused && !a.ended && a._wantPlay) {
        a.play().catch(() => {});
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    lsSet('muted', this.muted);
    for (const [ch, a] of Object.entries(this.channels)) {
      if (a) a.volume = this.muted ? 0 : this.volumes[ch];
    }
    return this.muted;
  }

  play(ch, id, loop) {
    this.stop(ch);
    const url = this.bank.getUrl(id, true);
    if (!url) return;
    const a = new Audio(url);
    a.loop = !!loop;
    a.volume = this.muted ? 0 : this.volumes[ch];
    a._wantPlay = true;
    this.channels[ch] = a;
    a.play().catch(() => {});
  }

  stop(ch) {
    const prev = this.channels[ch];
    if (prev) {
      prev._wantPlay = false;
      prev.pause();
      prev.removeAttribute('src');
      delete this.channels[ch];
    }
  }
}

// --- Pixel-Exact 800x600 Renderer matching rei02.exe Z-Order (0x426250) ---
class ReiRenderer {
  constructor(canvas, bank, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this.bank = bank;
    this.e = engine;

    // Reusable offscreen buffers for fades, battle darken-lerp, event masking, and BG overlap
    this.bufMain = this.makeOffscreen(800, 600);
    this.bufAlt = this.makeOffscreen(800, 600);
    this.bufEv = this.makeOffscreen(430, 340);
    this.bufBattleBox = this.makeOffscreen(455, 129);
    this.bufFace = this.makeOffscreen(120, 130);
    this.bufText = this.makeOffscreen(490, 185);
  }

  makeOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    return { c, ctx };
  }

  // Exact 9-slice helper (rei02.exe 0x4244c0 / 0x424ba0)
  draw9Slice(ctx, src, x, y, L, MW, R, T, MH, B, nx, ny, skipCenter = false) {
    if (!src) return;
    const sw = src.width || src.naturalWidth;
    const sh = src.height || src.naturalHeight;
    const rx = L + MW;
    const by = T + MH;
    const totalW = L + nx * MW;
    const totalH = T + ny * MH;

    // Corners: TL, TR, BL, BR
    ctx.drawImage(src, 0, 0, L, T, x, y, L, T);
    ctx.drawImage(src, rx, 0, R, T, x + totalW, y, R, T);
    ctx.drawImage(src, 0, by, L, B, x, y + totalH, L, B);
    ctx.drawImage(src, rx, by, R, B, x + totalW, y + totalH, R, B);

    // Top & Bottom edges
    for (let ix = 0; ix < nx; ix++) {
      const dx = x + L + ix * MW;
      ctx.drawImage(src, L, 0, MW, T, dx, y, MW, T);
      ctx.drawImage(src, L, by, MW, B, dx, y + totalH, MW, B);
    }
    // Left & Right edges
    for (let iy = 0; iy < ny; iy++) {
      const dy = y + T + iy * MH;
      ctx.drawImage(src, 0, T, L, MH, x, dy, L, MH);
      ctx.drawImage(src, rx, T, R, MH, x + totalW, dy, R, MH);
    }
    // Center
    if (!skipCenter) {
      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          ctx.drawImage(src, L, T, MW, MH, x + L + ix * MW, y + T + iy * MH, MW, MH);
        }
      }
    }
  }

  // Draw 14-layer Room exactly matching rei02.exe 0x413990
  drawRoom(ctx, snap) {
    const r = snap || this.e.snapshotRoomVars();
    const bg = this.bank.get('mainbg');
    if (bg) ctx.drawImage(bg, 0, 0);
    else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 800, 600); }

    const lay = (id, x, y) => {
      const m = this.bank.getMasked(id, id + 'm');
      if (m) ctx.drawImage(m, x, y);
    };
    if (r.carpet >= 1 && r.carpet <= 3) lay(`rm1kp${r.carpet}`, 0, 394);
    if (r.curtain >= 1 && r.curtain <= 3) lay(`rm1kt${pad2(r.curtain)}`, 143, 180);
    if (r.kabe >= 1 && r.kabe <= 3) lay(`rm1kb${pad2(r.kabe)}`, 0, 0);
    lay('rm1kg5', 36, 263);
    if (r.hachiue === 1) lay('rm1hna2', 32, 297);
    lay('rm1kg1', 80, 298);
    lay('rm1kg2', 392, 307);
    lay('rm1kg3', 491, 293);
    lay('rm1kg4', 722, 288);
    if (r.bed >= 0 && r.bed <= 3) lay(`rm1bd${pad2(r.bed)}`, 88, 329);
    if (r.kuma === 1) lay('rm1kma1', 499, 293);
    if (r.turushi === 1) lay('rm1hna1', 41, 118);
    if (r.kaiga === 1) lay('rm1e1', 567, 195);
  }

  drawBgDescriptor(ctx, desc) {
    const f = desc.func;
    if (f === 0) {
      this.drawRoom(ctx, desc.roomSnapshot);
    } else if (f === 1 || f === 6) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 800, 600);
    } else if (f === 7) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 800, 600);
    } else {
      const id = f === 2 ? 'bg01' : f === 3 ? 'tit01' : f === 4 ? 'albm01' : desc.image;
      const img = id ? this.bank.get(id) : null;
      if (img) ctx.drawImage(img, 0, 0, 800, 600);
      else { ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 800, 600); }
    }
  }

  drawGirl(ctx) {
    const g = this.e.girl;
    if (g.state === 0) return;
    const m = this.bank.getMasked(g.sprite, g.mask);
    if (!m) return;
    const dx = Math.trunc(400 + g.scrollX - Math.trunc(m.width / 2));
    const dy = Math.trunc(480 + g.scrollY - Math.trunc(m.height / 2));
    ctx.drawImage(m, dx, dy);
  }

  drawBattle(ctx) {
    const bt = this.e.battle;
    if (!bt.active) return;

    // Tactical map (760x424) at (mapX, mapY)
    if (bt.mapState !== 0 && bt.mapState !== 4) {
      const mx = bt.mapX;
      const my = bt.mapY;
      if (bt.anime2Active) {
        const id = (bt.anime2Tick & 1) ? bt.anime2A : bt.anime2B;
        const img = this.bank.get('btmap' + pad2(id));
        if (img) ctx.drawImage(img, mx, my);
      } else if (bt.overlapActive) {
        const imgA = this.bank.get('btmap' + pad2(bt.overlapA));
        const imgB = this.bank.get('btmap' + pad2(bt.overlapB));
        if (imgA) ctx.drawImage(imgA, mx, my);
        if (imgB) {
          ctx.save();
          ctx.globalAlpha = clamp(bt.overlapPct / 100, 0, 1);
          ctx.drawImage(imgB, mx, my);
          ctx.restore();
        }
      } else {
        const img = this.bank.get('btmap' + pad2(bt.mapId));
        if (img) ctx.drawImage(img, mx, my);
      }

      // Map markers (clipped to tactical map)
      ctx.save();
      ctx.beginPath();
      ctx.rect(mx, my, 760, 424);
      ctx.clip();

      const drawAdditive = (img, sx, sy, sw, sh, dx, dy, pctBase, pctRange) => {
        if (!img) return;
        const pct = pctBase - (this.e.rand32() % pctRange);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(pct / 100, 0, 1);
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, sw, sh);
        ctx.restore();
      };

      // Angel Marker(s)
      const am = bt.angelMarker;
      if (am.visible) {
        const copies =
          bt.angelId === 7 && bt.angel7Mode > 0
            ? [
                [am.x + bt.angel7OffA[0], am.y + bt.angel7OffA[1]],
                [am.x + bt.angel7OffB[0], am.y + bt.angel7OffB[1]],
              ]
            : [[am.x, am.y]];
        const introSkip = am.blinkTimer > 0 && am.blinkTimer % 4 === 0;
        const btaglmk = this.bank.get('btaglmk');

        for (const [ax, ay] of copies) {
          if (!introSkip && btaglmk) {
            drawAdditive(btaglmk, am.dirIdx * 35, 0, 35, 34, mx + ax, my + ay, 100, 20);
          }
          if (am.blinkTimer === 0) {
            // Expanding Rings (btring1..3, 150x150 at ax-58, ay-58)
            const rIdx = am.ringTick < 4 ? 1 : am.ringTick < 8 ? 2 : am.ringTick < 12 ? 3 : 0;
            if (rIdx > 0) {
              const rImg = this.bank.get('btring' + rIdx);
              if (rImg) drawAdditive(rImg, 0, 0, 150, 150, mx + ax - 58, my + ay - 58, 80, 20);
            }
            // Directional Radar Cone (btrad01..18)
            if (am.radarVisible && (am.radarBlink === 0 || am.radarBlink % 2 === 0)) {
              const radIdx = (am.dirIdx + 12) % 18;
              const radImg = this.bank.get('btrad' + pad2(radIdx + 1));
              if (radImg) {
                const [ox, oy] = RADAR_OFFSETS[radIdx];
                drawAdditive(
                  radImg, 0, 0, radImg.naturalWidth, radImg.naturalHeight,
                  mx + ax + 17 + ox, my + ay + 17 + oy, 50, 20
                );
              }
            }
            // Angel Tag
            if (am.tagVisible && (am.tagBlink === 0 || am.tagBlink % 2 === 0)) {
              const tx = mx + clamp(ax + 5, 10, 610);
              const ty = my + ay - 24;
              if (bt.angelId === 3) {
                const t3 = this.bank.get('btagl3rd');
                if (t3) drawAdditive(t3, 0, 0, 137, 28, tx, ty, 100, 20);
              } else if (bt.angelId === 13) {
                const t13 = this.bank.get('btagl13');
                if (t13) drawAdditive(t13, 0, 0, 83, 28, tx, ty, 100, 20);
                if (am.tag13Tick >= 10 && am.tag13Tick <= 24) {
                  this.drawNumberedAngelTag(ctx, tx, ty - 30, 13);
                }
              } else {
                this.drawNumberedAngelTag(ctx, tx, ty, bt.angelId);
              }
            }
          }
        }
      }

      // EVA Markers (0..2)
      for (const em of bt.evaMarkers) {
        if (!em.visible) continue;
        const introSkip = em.blinkTimer > 0 && em.blinkTimer % 4 === 0;
        const rImg = this.bank.get(`bteva0${em.unit}r`);
        if (!introSkip && rImg) {
          drawAdditive(rImg, 0, 0, 28, 32, mx + em.x, my + em.y, 100, 30);
        }
        if (em.blinkTimer === 0 && em.tagVisible && (em.tagBlink === 0 || em.tagBlink % 2 === 0)) {
          const tImg = this.bank.get(`bteva0${em.unit}t`);
          if (tImg) {
            const tx = mx + clamp(em.x - 80, 10, 647);
            const ty = my + em.y - 24;
            drawAdditive(tImg, 0, 0, 83, 28, tx, ty, 100, 30);
          }
        }
      }
      ctx.restore();
    }

    // 4 Status Meters (0=EVA-00, 1=EVA-01, 2=EVA-02, 3=Angel)
    const stsuji = this.bank.get('stsuji1');
    for (const m of bt.meters) {
      if (m.state === 0) continue;
      if (m.idx < 3) {
        if (m.dmgBlink === 4) continue; // 3 ON / 1 OFF damage blink
        const card = this.bank.get(`btst0${m.idx}`);
        if (card) ctx.drawImage(card, m.x, m.y);
        const gauge = this.bank.get('btgauge1');
        const bar1 = this.bank.get('btbar1');
        const fillPx = clamp(Math.trunc((m.sonshoDisp * 120) / 100), 0, 124);
        if (gauge) ctx.drawImage(gauge, m.x + 165, m.y + 15);
        if (bar1 && fillPx > 0) ctx.drawImage(bar1, 0, 0, fillPx, 19, m.x + 165, m.y + 15, fillPx, 19);
        if (fillPx < 124) this.bank.drawGaugeCap(ctx, 'btbar2', 'btbar2m', fillPx, m.x + 165 + fillPx, m.y + 15);
        if (stsuji) {
          this.draw3Digits(ctx, stsuji, m.sonshoDisp, m.x + 294, m.y + 16);
          this.draw3Digits(ctx, stsuji, m.kougekiDisp, m.x + 166, m.y + 40);
          this.draw3Digits(ctx, stsuji, m.bougyoDisp, m.x + 288, m.y + 40);
        }
      } else {
        if (m.dmgBlink === 2) continue; // 1 ON / 1 OFF damage blink
        const card = this.bank.get('btstag' + pad2(bt.angelId));
        if (card) ctx.drawImage(card, m.x, m.y);
        ctx.fillStyle = '#000';
        ctx.fillRect(m.x + 30, m.y + 16, 118, 17);
        const bas1 = this.bank.get('btbas1');
        const fillPx = clamp(Math.trunc((m.hpDisp * 118) / 100), 0, 118);
        if (bas1 && fillPx > 0) ctx.drawImage(bas1, 0, 0, fillPx, 17, m.x + 30, m.y + 16, fillPx, 17);
        if (fillPx < 118) this.bank.drawGaugeCap(ctx, 'btbas2', 'btbas2m', fillPx, m.x + 30 + fillPx, m.y + 16);
      }
    }
  }

  drawNumberedAngelTag(ctx, tx, ty, angelId) {
    const t4 = this.bank.get('btagl4th');
    const nm = this.bank.get('btaglnm');
    if (!t4) return;
    const pct = 100 - (this.e.rand32() % 20);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(pct / 100, 0, 1);
    ctx.drawImage(t4, tx, ty);
    if (nm) {
      const tens = Math.floor(angelId / 10);
      const ones = angelId % 10;
      if (tens > 0) ctx.drawImage(nm, tens * 11, 0, 11, 20, tx + 3, ty + 3, 11, 20);
      ctx.drawImage(nm, ones * 11, 0, 11, 20, tx + 14, ty + 3, 11, 20);
    }
    ctx.restore();
  }

  draw3Digits(ctx, stsuji, val, x, y) {
    const n = clamp(val | 0, 0, 999);
    const d0 = Math.floor(n / 100);
    const d1 = Math.floor((n % 100) / 10);
    const d2 = n % 10;
    const digs = [d0, d1, d2];
    for (let i = 0; i < 3; i++) {
      const sx = Math.max(0, digs[i] * 13 - 1);
      ctx.drawImage(stsuji, sx, 0, 13, 18, x + i * 12, y, 13, 18);
    }
  }

  drawSchedule(ctx) {
    const sc = this.e.schedule;
    if (sc.state === 0) return;
    const tray = this.bank.getMasked('scbase01', 'scbasm01');
    if (tray) ctx.drawImage(tray, sc.trayX, sc.trayY);

    const scday01 = this.bank.get('scday01');
    const scday02 = this.bank.get('scday02');
    const scmon01 = this.bank.get('scmon01');
    const scmon02 = this.bank.get('scmon02');
    const scikoy1 = this.bank.get('scikoy1');
    const scicont1 = this.bank.get('scicont1');
    const ico01 = this.bank.getMasked('scicoa01', 'scicoa0m');
    const ico02 = this.bank.getMasked('scicoa02', 'scicoa0m');
    const ico03 = this.bank.getMasked('scicoa03', 'scicoa0m');

    // 6 day slots inside scbase01
    for (let k = 0; k < 6; k++) {
      const sl = sc.slots[k];
      const sx = sc.trayX + 26 + k * 70;
      const sy = sc.trayY + 46;
      const isHol = sl.dayHoliday !== 0;
      const daySheet = isHol ? scday02 : scday01;
      const monSheet = isHol ? scmon02 : scmon01;
      if (daySheet) {
        const f = clamp(sl.day - 1, 0, 30);
        ctx.drawImage(daySheet, (f % 6) * 52, Math.floor(f / 6) * 29, 52, 29, sx, sy, 52, 29);
      }
      if (monSheet) {
        const f = clamp(sl.month - 1, 0, 11);
        ctx.drawImage(monSheet, (f % 6) * 52, Math.floor(f / 6) * 29, 18, 23, sx, sy, 18, 23);
      }
      if (scikoy1) {
        let sf = -1;
        if (sl.dayHoliday === 2) sf = 0;
        else if (sl.dayLoveEvent >= 1 && sl.dayLoveEvent <= 3) sf = 2;
        else if (sl.flagVacation !== 0) sf = 1;
        if (sf >= 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.7;
          ctx.drawImage(scikoy1, 0, sf * 29, 52, 29, sx, sy, 52, 29);
          ctx.restore();
        }
      }
      if (sl.act < 0) {
        if (scicont1 && (sl.flash === 0 || (sl.flash & 1) === 1)) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.85;
          ctx.drawImage(scicont1, sx - 1, sy + 66);
          ctx.restore();
        }
      } else {
        const sheet = sl.flash > 0 && (sl.flash & 1) === 1 ? ico03 : ico01;
        if (sheet) {
          const f = clamp(sl.act, 0, 17);
          ctx.drawImage(sheet, (f % 3) * 47, Math.floor(f / 3) * 47, 47, 47, sx + 1, sy + 69, 47, 47);
        }
      }
    }

    // Activity button grid (hidden during kekka results view)
    if (!sc.kekka) {
      const card = this.bank.getMasked('scbase02', 'scbasm02');
      const lbl01 = this.bank.get('scicob01');
      const lbl02 = this.bank.get('scicob02');
      const lbl03 = this.bank.get('scicob03');
      sc.buttons.forEach((b, i) => {
        let dx = b.x;
        let dy = b.y;
        if (!b.tween && sc.state === 1) {
          const ang = (b.floatPhase / b.floatPer) * Math.PI * 2;
          dx += Math.trunc(Math.sin(ang) * b.floatDx * 0.5);
          dy += Math.trunc(Math.cos(ang) * b.floatDy * 0.5);
        }
        const isBlink = sc.blinkActive && sc.blinkBtnIdx === i && (sc.blinkTimer & 1) === 1;
        const isHover = !sc.blinkActive && sc.selectEnabled && sc.hover === i;
        const icoSheet = isBlink ? ico03 : isHover ? ico02 : ico01;
        const lblSheet = isBlink ? lbl03 : isHover ? lbl02 : lbl01;
        if (card) ctx.drawImage(card, dx, dy);
        const f = clamp(b.actId - 1, 0, 17);
        if (icoSheet) {
          ctx.drawImage(icoSheet, (f % 3) * 47, Math.floor(f / 3) * 47, 47, 47, dx + 11, dy + 9, 47, 47);
        }
        if (lblSheet) {
          ctx.drawImage(lblSheet, (f % 3) * 87, Math.floor(f / 3) * 35, 87, 35, dx + 70, dy + 15, 87, 35);
        }
      });
    }
  }

  drawSaveLoad(ctx) {
    const sl = this.e.saveload;
    if (sl.state === 0) return;
    const bg = this.bank.get(sl.mode === 1 ? 'frmsave1' : 'frmload1');
    if (bg) ctx.drawImage(bg, 0, sl.y);

    const cs1 = this.bank.get('frmldcs1');
    const cs2 = this.bank.get('frmldcs2');
    const cs3 = this.bank.get('frmldcs3');
    const rtIdx = sl.blinkTimer > 0 && sl.blinkReturn ? 1 : sl.hoverReturn ? 3 : 2;
    const rtImg = this.bank.get(`frmldrt${rtIdx}`);
    if (rtImg) ctx.drawImage(rtImg, 27, 502 + sl.y);

    const now = new Date();
    for (let i = 0; i < 18; i++) {
      const col = Math.floor(i / 9);
      const row = i % 9;
      const sx = 152 + col * 314;
      const sy = 41 + row * 60 + sl.y;
      const rec = sl.slots[i];
      const isHover = sl.selectEnabled && sl.hoverSlot === i;
      const isBlink = sl.blinkTimer > 0 && !sl.blinkReturn && sl.selectedSlot === i && (sl.blinkTimer & 1) === 1;
      const frameImg = isHover || isBlink ? cs1 : (!rec && sl.mode === 0 ? cs3 : cs2);
      if (frameImg) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(frameImg, sx - 9, sy - 9);
        ctx.restore();
      }
      // Draw date & timestamp
      let showData = rec;
      let pal = isBlink ? 0 : isHover ? 2 : 1; // 1=normal(sj2/5/8), 2=hover(sj3/6/9), 0=flash(sj1/4/7)
      if (!rec && sl.mode === 1 && isHover && ((this.e.frameCount >> 2) & 1) === 0) {
        showData = {
          month: this.e.v.month | 0,
          day: this.e.v.day | 0,
          realYear: now.getFullYear(),
          realMonth: now.getMonth() + 1,
          realDay: now.getDate(),
        };
        pal = 0;
      }
      if (showData) {
        const big = this.bank.get(`frmldsj${pal === 0 ? 1 : pal === 2 ? 3 : 2}`);
        const sym = this.bank.get(`frmldsj${pal === 0 ? 4 : pal === 2 ? 6 : 5}`);
        const sml = this.bank.get(`frmldsj${pal === 0 ? 7 : pal === 2 ? 9 : 8}`);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (big) {
          const m = clamp(showData.month | 0, 0, 99);
          const d = clamp(showData.day | 0, 0, 99);
          ctx.drawImage(big, Math.floor(m / 10) * 34, 0, 34, 42, sx + 6, sy, 34, 42);
          ctx.drawImage(big, (m % 10) * 34, 0, 34, 42, sx + 28, sy, 34, 42);
          ctx.drawImage(big, Math.floor(d / 10) * 34, 0, 34, 42, sx + 72, sy, 34, 42);
          ctx.drawImage(big, (d % 10) * 34, 0, 34, 42, sx + 94, sy, 34, 42);
        }
        if (sym) {
          ctx.drawImage(sym, 0, 0, 31, 34, sx + 52, sy + 12, 31, 34);
          ctx.drawImage(sym, 31, 0, 31, 34, sx + 118, sy + 12, 31, 34);
          ctx.drawImage(sym, 62, 0, 31, 34, sx + 136, sy + 12, 31, 34);
        }
        if (sml && sym) {
          const ry = String(showData.realYear || 2001).padStart(4, '0');
          const rm = pad2(showData.realMonth || 1);
          const rd = pad2(showData.realDay || 1);
          let cx = sx + 156;
          for (const ch of ry) {
            ctx.drawImage(sml, (ch.charCodeAt(0) - 48) * 26, 0, 26, 28, cx, sy + 12, 26, 28);
            cx += 12;
          }
          ctx.drawImage(sym, 93, 0, 31, 34, cx, sy + 8, 31, 34);
          cx += 10;
          for (const ch of rm) {
            ctx.drawImage(sml, (ch.charCodeAt(0) - 48) * 26, 0, 26, 28, cx, sy + 12, 26, 28);
            cx += 12;
          }
          ctx.drawImage(sym, 93, 0, 31, 34, cx, sy + 8, 31, 34);
          cx += 10;
          for (const ch of rd) {
            ctx.drawImage(sml, (ch.charCodeAt(0) - 48) * 26, 0, 26, 28, cx, sy + 12, 26, 28);
            cx += 12;
          }
        }
        ctx.restore();
      }
    }
  }

  drawAlbum(ctx) {
    const al = this.e.album;
    if (al.state === 0 || al.state === 4) return;
    const bg = this.bank.get('albm01');
    if (bg) ctx.drawImage(bg, 0, al.y);

    // 11 thumbnails for current page
    for (let i = 0; i < 11; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const sx = 108 + col * 153;
      const sy = 155 + row * 129 + al.y;
      const slot1 = (al.page - 1) * 11 + i + 1;
      const thumbId = al.previewFiles[slot1 - 1];
      if (this.e.isAlbumUnlocked(slot1) && thumbId) {
        const t = this.bank.getMasked(thumbId, 'alb1msk');
        if (t) ctx.drawImage(t, sx, sy);
      }
      // Cursor highlight
      const isBlink = al.blinkTimer > 0 && al.blinkTarget?.type === 'slot' && al.blinkTarget.idx === i;
      if ((al.selectEnabled && al.hoverSlot === i) || isBlink) {
        const use2 = isBlink && (al.blinkTimer % 4) >= 2;
        const crs = this.bank.getMasked(use2 ? 'albcrs2' : 'albcrs1', use2 ? 'albcrs2m' : 'albcrs1m');
        if (crs) ctx.drawImage(crs, sx - 8, sy - 8);
      }
    }

    // Nav buttons & page indicator
    const upState = al.page >= 3 ? 1 : al.hoverBtn === 0 ? 2 : 1;
    const dnState = al.page <= 1 ? 1 : al.hoverBtn === 1 ? 2 : 1;
    const rtBlink = al.blinkTimer > 0 && al.blinkTarget?.type === 'return' && (al.blinkTimer % 4) >= 2;
    const rtState = rtBlink ? 3 : al.hoverBtn === 2 ? 2 : 1;
    const bUp = this.bank.get(`alb1up${upState}`);
    const bDn = this.bank.get(`alb1dn${dnState}`);
    const bRt = this.bank.get(`alb1rt${rtState}`);
    const pg = this.bank.get(`alb1pg${al.page}`);
    if (bUp) ctx.drawImage(bUp, 562, 413 + al.y);
    if (bDn) ctx.drawImage(bDn, 562, 460 + al.y);
    if (bRt) ctx.drawImage(bRt, 648, 413 + al.y);
    if (pg) ctx.drawImage(pg, 361, 535 + al.y);
  }

  drawEventChannel(ctx, ev) {
    if (ev.state === 0 || ev.hidden || !ev.img) return;
    const img = this.bank.get(ev.img);
    if (!img) return;

    if (ev.kind === 'event3') {
      // Frameless event3
      const dx = ev.x;
      const dy = ev.y;
      if (ev.specialMode === 4 && ev.overlapActive && ev.overlapPrev) {
        const prev = this.bank.get(ev.overlapPrev);
        if (prev) ctx.drawImage(prev, dx, dy);
        ctx.save();
        ctx.globalAlpha = clamp(ev.overlapProgress / 100, 0, 1);
        ctx.drawImage(img, dx, dy);
        ctx.restore();
      } else if (ev.specialMode === 2 && (ev.altTick & 1) === 1) {
        if (ev.img2) {
          const i2 = this.bank.get(ev.img2);
          ctx.drawImage(i2 || img, dx, dy);
        } else if (ev.atFieldImg) {
          ctx.drawImage(img, dx, dy);
          const at = this.bank.get(ev.atFieldImg);
          if (at) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.8;
            ctx.drawImage(at, dx, dy);
            ctx.restore();
          }
        } else if (ev.tintColor) {
          ctx.drawImage(img, dx, dy);
          ctx.save();
          ctx.fillStyle = ev.tintColor;
          ctx.globalAlpha = clamp((100 - ev.tintPct) / 100, 0, 1);
          ctx.fillRect(dx, dy, img.naturalWidth, img.naturalHeight);
          ctx.restore();
        } else {
          ctx.drawImage(img, dx, dy);
        }
      } else {
        ctx.drawImage(img, dx, dy);
      }
      return;
    }

    // Framed channels: event (309x243), event2 (430x340), event1e (300x210)
    const frame = this.bank.getMasked(ev.frameImg, ev.frameMask);
    const dx = ev.orbit ? Math.trunc(ev.x - ev.frameW / 2) : ev.x;
    const dy = ev.orbit ? Math.trunc(ev.y - ev.frameH / 2) : ev.y;

    if (frame) ctx.drawImage(frame, dx, dy);

    // Draw clipped inner CG at (dx + 7, dy + 10)
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx + 7, dy + 10, ev.innerW, ev.innerH);
    ctx.clip();

    if (ev.overlapActive && ev.overlapPrev) {
      const prev = this.bank.get(ev.overlapPrev);
      if (prev) ctx.drawImage(prev, ev.ox, ev.oy, ev.innerW, ev.innerH, dx + 7, dy + 10, ev.innerW, ev.innerH);
      ctx.globalAlpha = clamp(ev.overlapProgress / 100, 0, 1);
      ctx.drawImage(img, ev.ox, ev.oy, ev.innerW, ev.innerH, dx + 7, dy + 10, ev.innerW, ev.innerH);
    } else if (ev.specialMode === 5 && ev.img2 && (ev.altTick & 1) === 1) {
      const i2 = this.bank.get(ev.img2);
      ctx.drawImage(i2 || img, ev.ox, ev.oy, ev.innerW, ev.innerH, dx + 7, dy + 10, ev.innerW, ev.innerH);
    } else {
      ctx.drawImage(img, ev.ox, ev.oy, ev.innerW, ev.innerH, dx + 7, dy + 10, ev.innerW, ev.innerH);
    }

    if (ev.fadeActive || ev.fadePct < 100) {
      ctx.fillStyle = ev.fadeColor;
      ctx.globalAlpha = clamp((100 - ev.fadePct) / 100, 0, 1);
      ctx.fillRect(dx + 7, dy + 10, ev.innerW, ev.innerH);
    }
    ctx.restore();
  }

  drawTitle(ctx) {
    const ti = this.e.title;
    if (ti.state === 0) return;
    if (ti.state === 3) {
      // Closing glow tit02b with Mode 2 scaled additive
      if (ti.alpha > 0) {
        const glow = this.bank.get('tit02b');
        if (glow) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = clamp(ti.alpha / 100, 0, 1);
          ctx.drawImage(glow, 356, 115);
          ctx.restore();
        }
      }
      return;
    }
    // Logo tit02 at (356, 115)
    const logo = this.bank.get('tit02');
    if (logo) {
      ctx.save();
      ctx.globalAlpha = clamp(ti.alpha / 100, 0, 1);
      ctx.drawImage(logo, 356, 115);
      ctx.restore();
    }
    if (ti.state === 1) {
      TITLE_BUTTONS.forEach((b, i) => {
        let f = 0;
        if (ti.blinkActive && ti.chosenIdx === i) {
          f = (ti.blinkTimer % 8) < 4 ? 0 : 2;
        } else if (ti.selectEnabled && ti.hover === i) {
          f = 1;
        }
        const img = this.bank.get(b.imgs[f]);
        if (img) ctx.drawImage(img, b.x, b.y);
      });
    }
  }

  drawCommand(ctx) {
    const cm = this.e.command;
    if (cm.state === 0) return;
    const panel = this.bank.getMasked('cmd01', 'cmd01m');
    if (panel) ctx.drawImage(panel, 619, cm.slideY);
    COMMAND_BUTTONS.forEach((b, i) => {
      let f = 0;
      if (cm.blinkActive && cm.chosenIdx === i) {
        f = (cm.blinkTimer % 3) === 0 ? 0 : 2;
      } else if (cm.selectEnabled && cm.hover === i) {
        f = 1;
      }
      const img = this.bank.getKeyed(b.imgs[f]);
      if (img) ctx.drawImage(img, b.x, b.y + cm.slideY);
    });
  }

  drawCalendar(ctx) {
    const cal = this.e.calendar;
    if (cal.state === 0) return;
    const frame = this.bank.getMasked('clnd01', 'clnd01m');
    if (frame) ctx.drawImage(frame, 0, cal.y);

    // Month digits (clnd1sj2, 15x23) centered at (24, cal.y + 32)
    const monImg = this.bank.get('clnd1sj2');
    if (monImg) {
      const ms = String(clamp(cal.month | 0, 1, 12));
      const sx = 24 + Math.trunc(((2 - ms.length) * 15) / 2);
      for (let i = 0; i < ms.length; i++) {
        const d = ms.charCodeAt(i) - 48;
        ctx.drawImage(monImg, d * 15, 0, 15, 23, sx + i * 15, cal.y + 32, 15, 23);
      }
    }
    // Day digits (clnd1sj1, 29x44) centered at (71, cal.y + 82)
    const dayImg = this.bank.get('clnd1sj1');
    if (dayImg) {
      const ds = String(clamp(cal.day | 0, 1, 31));
      const sx = 71 + Math.trunc(((2 - ds.length) * 29) / 2);
      for (let i = 0; i < ds.length; i++) {
        const d = ds.charCodeAt(i) - 48;
        ctx.drawImage(dayImg, d * 29, 0, 29, 44, sx + i * 29, cal.y + 82, 29, 44);
      }
    }
    // Weekday (clnd1wek, 31x37) at (26, cal.y + 145)
    const wkImg = this.bank.get('clnd1wek');
    if (wkImg) {
      const w = clamp(cal.week | 0, 0, 6);
      ctx.drawImage(wkImg, w * 31, 0, 31, 37, 26, cal.y + 145, 31, 37);
    }
  }

  drawItemBoard(ctx) {
    const it = this.e.item;
    if (it.state === 0) return;
    const cfg = ITEM_BOARDS[it.board] || ITEM_BOARDS[1];
    const bx = it.x;
    const by = it.y;

    const board = this.bank.getMasked(cfg.bg, 'it1svm');
    if (board) ctx.drawImage(board, bx, by);
    if (cfg.goodsTrim) {
      const g1 = this.bank.getKeyed('it1good1');
      const g2 = this.bank.getKeyed('it1good2');
      const g3 = this.bank.getKeyed('it1good3');
      if (g1) ctx.drawImage(g1, bx - 6, by + 51);
      if (g2) ctx.drawImage(g2, bx - 7, by + 448);
      if (g3) ctx.drawImage(g3, bx + 480, by + 404);
    }
    if (cfg.dressStamp) {
      const dr = this.bank.get('it1dres1');
      if (dr) ctx.drawImage(dr, bx + 209, by + 38);
    }

    // Control buttons: Exit (410,51), Prev (25,459), Next (413,459)
    const exitImg = this.bank.getKeyed(it.hoverBtn === 0 ? 'it1ss1b' : 'it1ss1a');
    const prevImg = this.bank.getKeyed(it.hoverBtn === 1 ? 'it1pg1b' : 'it1pg1a');
    const nextImg = this.bank.getKeyed(it.hoverBtn === 2 ? 'it1pg2b' : 'it1pg2a');
    if (exitImg) ctx.drawImage(exitImg, bx + 410, by + 51);
    if (prevImg) ctx.drawImage(prevImg, bx + 25, by + 459);
    if (nextImg) ctx.drawImage(nextImg, bx + 413, by + 459);

    // 15 Item Slots (3 cols x 5 rows)
    const list = this.e.getActiveItemList();
    const ig001 = this.bank.get('ig001');
    const ig002 = this.bank.get('ig002');
    const svc = this.bank.get('it1svc');
    const it00 = this.bank.get('it00');
    const ig000 = this.bank.get('ig000');

    for (let k = 0; k < 15; k++) {
      const col = k % 3;
      const row = Math.floor(k / 3);
      const sx = bx + 26 + col * 146;
      const sy = by + 189 + row * 53;
      const idx = it.page * 15 + k;
      const rec = list[idx];
      if (rec) {
        if (ig001) ctx.drawImage(ig001, sx, sy);
        if (it.hoverSlot === k && svc) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.65;
          ctx.drawImage(svc, sx, sy);
          ctx.restore();
        }
        const iconF = clamp((rec[1] | 0) - 1, 0, 18);
        if (it00) ctx.drawImage(it00, iconF * 29, 0, 29, 29, sx + 7, sy + 5, 29, 29);
        const itemF = clamp((rec[0] | 0) - 1, 0, 90);
        if (ig000) {
          ctx.drawImage(ig000, (itemF % 6) * 92, Math.floor(itemF / 6) * 18, 92, 18, sx + 40, sy + 12, 92, 18);
        }
      } else if (ig002) {
        ctx.drawImage(ig002, sx, sy);
      }
    }

    // Top Preview Panel
    const pRec = it.previewIdx >= 0 && it.previewIdx < list.length ? list[it.previewIdx] : null;
    ctx.fillStyle = pRec ? '#161616' : '#5555aa';
    ctx.fillRect(bx + 198, by + 85, 83, 83);
    const isl = this.bank.get('isl');
    if (isl) ctx.drawImage(isl, bx + 286, by + 84);

    if (pRec) {
      const id3 = pad3(clamp(pRec[0] | 0, 1, 91));
      const isImg = this.bank.get('is' + id3);
      const icImg = this.bank.get('ic' + id3);
      if (isImg) ctx.drawImage(isImg, bx + 93, by + 77);
      if (icImg) ctx.drawImage(icImg, bx + 198, by + 85);

      // 3 Stat Delta Rows at y = +88, +105, +122
      const mj = this.bank.get('itsmj1');
      const sus = this.bank.get('itsus');
      const ys = [88, 105, 122];
      for (let i = 0; i < 3; i++) {
        const statId = pRec[3 + i * 2] | 0;
        const delta = pRec[4 + i * 2] | 0;
        if (statId >= 1 && statId <= 9 && delta !== 0) {
          const ly = by + ys[i];
          if (mj) ctx.drawImage(mj, 0, (statId - 1) * 13, 61, 13, bx + 287, ly, 61, 13);
          if (sus) {
            let cx = bx + 348;
            ctx.drawImage(sus, delta > 0 ? 0 : 9, 0, 9, 13, cx, ly, 9, 13);
            cx += 8;
            for (const ch of String(Math.abs(delta))) {
              ctx.drawImage(sus, 18 + (ch.charCodeAt(0) - 48) * 8, 0, 8, 13, cx, ly, 8, 13);
              cx += 7;
            }
          }
        }
      }

      // Item Price right-aligned at (+366, +146) using itsum
      const price = pRec[2] | 0;
      const sum = this.bank.get('itsum');
      if (price !== 0 && sum) {
        this.drawPriceRightAligned(ctx, sum, price, bx + 366, by + 146, 15, 4, 11, 10, 18, 15, 19);
      }
    }

    // Player Gold on Shop Boards (1..6, 9)
    if (cfg.gold) {
      const shoji = this.bank.get('itshoji');
      const sul = this.bank.get('itsul');
      if (shoji) ctx.drawImage(shoji, bx + 136, by + 462);
      if (sul) {
        this.drawPriceRightAligned(ctx, sul, this.e.v.gold | 0, bx + 338, by + 460, 20, 7, 15, 14, 22, 20, 26);
      }
    }
  }

  drawPriceRightAligned(ctx, sheet, val, rightX, y, yenW, commaW, digW, digAdv, h, commaSrcX, digBaseX) {
    const str = Math.max(0, val | 0).toLocaleString('en-US');
    let cx = rightX;
    for (let i = str.length - 1; i >= 0; i--) {
      const ch = str[i];
      if (ch === ',') {
        cx -= commaW;
        ctx.drawImage(sheet, commaSrcX, 0, commaW, h, cx, y, commaW, h);
      } else {
        cx -= digAdv;
        ctx.drawImage(sheet, digBaseX + (ch.charCodeAt(0) - 48) * digW, 0, digW, h, cx, y, digW, h);
      }
    }
    cx -= yenW;
    ctx.drawImage(sheet, 0, 0, yenW, h, cx, y, yenW, h);
  }

  drawParticles(ctx) {
    // Snow (star1/2 + masks)
    if (this.e.particles.snow.active) {
      const s1 = this.bank.getMasked('star1', 'star1m');
      const s2 = this.bank.getMasked('star2', 'star2m');
      for (const s of this.e.particles.snow.items) {
        const u = s.t / s.dur;
        const bx = s.sx + (s.ex - s.sx) * u;
        const by = s.sy + (s.ey - s.sy) * u;
        const rad = (s.angle / 10) * ((2 * Math.PI) / 4096);
        const x = Math.trunc(bx - s.amp * Math.sin(rad) - s.amp);
        const y = Math.trunc(by);
        const img = s.frame ? s2 : s1;
        if (img) ctx.drawImage(img, x, y);
      }
    }
    // Fireball (star3 / star3b, Mode 3 random scaled additive 6..50%)
    if (this.e.particles.fireball.active) {
      const f1 = this.bank.get('star3');
      const f2 = this.bank.get('star3b');
      for (const fb of this.e.particles.fireball.items) {
        const rad = (fb.phase / 10) * ((2 * Math.PI) / 4096);
        const x = Math.trunc(fb.cx - fb.rx * Math.sin(rad));
        const y = Math.trunc(fb.cy - fb.ry * Math.cos(rad));
        const img = fb.frame ? f2 : f1;
        if (img) {
          const pct = 50 - (this.e.rand32() % 45);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = clamp(pct / 100, 0, 1);
          ctx.drawImage(img, x, y);
          ctx.restore();
        }
      }
    }
  }

  drawFaces(ctx) {
    for (const f of this.e.faces) {
      if (f.state === 0) continue;
      const isBattle = f.style >= 10;
      if (isBattle) {
        const idx = clamp(f.style - 10, 0, 2);
        const frm = this.bank.get(`frmfcb0${idx}`);
        if (frm) {
          const pct = 100 - (this.e.rand32() % 20);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = clamp(pct / 100, 0, 1);
          ctx.drawImage(frm, f.x, f.y);
          ctx.restore();
        }
        if (f.img) {
          const port = this.bank.getMasked(f.img, 'frmfcbm');
          if (port) ctx.drawImage(port, f.x + 4, f.y + 4);
        }
      } else {
        const idx = clamp(f.style, 0, 2);
        const frm = this.bank.getMasked(`frmface${idx}`, 'frmfacem');
        if (frm) ctx.drawImage(frm, f.x, f.y);
        if (f.img) {
          const port = this.bank.get(f.img);
          if (port) {
            ctx.drawImage(port, f.x + 5, f.y + 10);
            if (f.overlapActive && f.overlapImg) {
              const p2 = this.bank.get(f.overlapImg);
              if (p2) {
                ctx.save();
                ctx.globalAlpha = clamp(f.overlapProgress / 100, 0, 1);
                ctx.drawImage(p2, f.x + 5, f.y + 10);
                ctx.restore();
              }
            } else if (f.tintColor && f.tintPct < 100) {
              ctx.save();
              ctx.fillStyle = f.tintColor;
              ctx.globalAlpha = clamp((100 - f.tintPct) / 100, 0, 1);
              ctx.fillRect(f.x + 5, f.y + 10, 120, 130);
              ctx.restore();
            }
          }
        }
      }
    }
  }

  drawKeyinBox(ctx) {
    if (!this.e.keyin.boxOpen) return;
    const img = this.bank.getKeyed('frmkey1');
    if (img) ctx.drawImage(img, 340, 300);
  }

  drawStatus(ctx) {
    const st = this.e.status;
    if (st.state === 0) return;
    const bx = st.x;
    const by = st.y;
    const N = st.max;

    // 9-slice outer frame frmstats/frmstatm (360x72: L=8, MW=324, R=28, T=10, MH=32, B=30, skip center)
    const frm = this.bank.getMasked('frmstats', 'frmstatm');
    if (frm) this.draw9Slice(ctx, frm, bx - 8, by - 10, 8, 324, 28, 10, 32, 30, 1, N, true);

    // 3-slice right vertical bar frmstabr/frmstabm (12x53: T=8, M=26, B=19) at (bx+327, by-5)
    const rbar = this.bank.getMasked('frmstabr', 'frmstabm');
    if (rbar) {
      const reps = Math.floor((N * 2) / 3);
      const rx = bx + 327;
      const ry = by - 5;
      ctx.drawImage(rbar, 0, 0, 12, 8, rx, ry, 12, 8);
      for (let i = 0; i < reps; i++) ctx.drawImage(rbar, 0, 8, 12, 26, rx, ry + 8 + i * 26, 12, 26);
      ctx.drawImage(rbar, 0, 34, 12, 19, rx, ry + 8 + reps * 26, 12, 19);
    }

    const gauge = this.bank.get('stgauge1');
    const bar1 = this.bank.get('stbar1');
    const stsuji = this.bank.get('stsuji1');

    for (let r = 0; r < N; r++) {
      const rowX = bx;
      const rowY = by + r * 32;
      if (gauge) ctx.drawImage(gauge, rowX, rowY);
      const lblIdx = clamp(st.labels[r] ?? r, 0, 10);
      const lblImg = this.bank.get(STAT_LABEL_IMGS[lblIdx]);
      if (lblImg) ctx.drawImage(lblImg, rowX, rowY + 1);

      const val = clamp(st.vals[r] | 0, 0, 999);
      const maxVal = lblIdx === 9 || lblIdx === 10 ? 100 : 500;
      const px = Math.trunc((val * 180) / maxVal);
      const fillW = Math.min(px, 193);
      if (bar1 && fillW > 0) ctx.drawImage(bar1, 0, 0, fillW, 29, rowX + 83, rowY + 1, fillW, 29);
      if (px < 193) this.bank.drawGaugeCap(ctx, 'stbar2', 'stbar2m', px, rowX + 83 + px, rowY + 1);
      if (stsuji) this.draw3Digits(ctx, stsuji, val, rowX + 278, rowY + 6);
    }
  }

  drawShopButtons(ctx) {
    const sb = this.e.shopButton;
    if (sb.state === 0) return;
    sb.buttons.forEach((b, i) => {
      if (i === 8 && !sb.comicVisible) return;
      let f = 0;
      if (sb.blinkTimer > 0 && sb.chosenIdx === i) f = 2;
      else if (sb.selectEnabled && sb.hover === i) f = 1;
      const img = b.mask ? this.bank.getMasked(b.imgs[f], b.mask) : this.bank.getKeyed(b.imgs[f]);
      if (img) ctx.drawImage(img, b.cx, b.cy);
    });
  }

  drawTextWindow(ctx) {
    const tx = this.e.text;
    if (tx.state === 0 || tx.hidden) return;
    const bx = tx.x;
    const by = tx.y;

    if (tx.mode === 0) {
      const frm = this.bank.getKeyed('frmmes1');
      if (frm) ctx.drawImage(frm, bx, by);
    } else if (tx.mode === 2) {
      // Crystal additive (Mode 7: colorkey #00FF00 + additive factor/100)
      const frm = this.bank.getKeyed('frmmes1');
      if (frm) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(tx.blendFactor / 100, 0, 1);
        ctx.drawImage(frm, bx, by);
        ctx.restore();
      }
    } else if (tx.mode === 1) {
      // Battle box (Mode 6: colorkey #00FF00 + darken-lerp factor/100)
      const frm = this.bank.getKeyed('frmmes2');
      if (frm) {
        // Exact per-channel darken-lerp over current canvas rect (455x129)
        const cw = Math.min(455, 800 - Math.max(0, bx));
        const ch = Math.min(129, 600 - Math.max(0, by));
        if (cw > 0 && ch > 0 && bx < 800 && by < 600) {
          const sx = bx < 0 ? -bx : 0;
          const sy = by < 0 ? -by : 0;
          const dx = Math.max(0, bx);
          const dy = Math.max(0, by);
          const bgData = ctx.getImageData(dx, dy, cw, ch);
          const bc = this.bufBattleBox.ctx;
          bc.clearRect(0, 0, 455, 129);
          bc.drawImage(frm, 0, 0);
          const fgData = bc.getImageData(sx, sy, cw, ch).data;
          const d = bgData.data;
          const fac = clamp(tx.blendFactor, 0, 100);
          const inv = 100 - fac;
          for (let i = 0; i < d.length; i += 4) {
            if (fgData[i + 3] === 0) continue;
            for (let c = 0; c < 3; c++) {
              const s = fgData[i + c];
              const dst = d[i + c];
              d[i + c] = s < dst ? ((inv * dst + fac * s) / 100) | 0 : s;
            }
          }
          ctx.putImageData(bgData, dx, dy);
        }
      }
    }

    // Draw monospaced Russian dialogue text (exact 14px char_adv, 27px line_h)
    const padX = tx.mode === 1 ? 32 : 20;
    const padY = tx.mode === 1 ? 10 : 18;
    const heart = this.bank.getMasked('heart1', 'heart1m');

    ctx.save();
    ctx.font = 'bold 21px "Courier New", Courier, monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (let row = 0; row < tx.lines.length; row++) {
      const line = tx.lines[row];
      const ly = by + padY + row * 27;
      let col = 0;
      for (const ch of line) {
        const lx = bx + padX + col * 14;
        if (ch === '\u2665') {
          if (heart) ctx.drawImage(heart, lx + 2, ly + 2);
          col += 2;
        } else {
          if (tx.mode === 1) {
            ctx.fillStyle = '#ffc800';
            ctx.fillText(ch, lx, ly + 2);
          } else {
            // Exact 1px bottom-right black shadow + #805000 warm brown text
            ctx.fillStyle = '#000000';
            ctx.fillText(ch, lx + 1, ly + 3);
            ctx.fillStyle = '#805000';
            ctx.fillText(ch, lx, ly + 2);
          }
          col += 1;
        }
      }
    }
    ctx.restore();

    // Blinking Wait Cursor (12f *v / 12f *w cycle)
    if (tx.waitCursor) {
      const isV = tx.cursorTick < 12;
      if (tx.mode === 0) {
        const ic = this.bank.get(isV ? 'frmmes1v' : 'frmmes1w');
        if (ic) ctx.drawImage(ic, bx + 232, by + 166);
      } else if (tx.mode === 2) {
        const ic = this.bank.getKeyed(isV ? 'frmmes3v' : 'frmmes3w');
        if (ic) ctx.drawImage(ic, bx + 232, by + 166);
      } else if (tx.mode === 1) {
        const ic = this.bank.get(isV ? 'frmmes2v' : 'frmmes2w');
        if (ic) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighten';
          ctx.drawImage(ic, bx + 5, by + 98);
          ctx.restore();
        }
      }
    }
  }

  drawSelect(ctx) {
    const sel = this.e.select;
    if (sel.state === 0) return;

    // 1. 9-slice panel frmslct (240x41: L=143, MW=16, R=81, T=16, MH=16, B=9, colorkey #00FF00)
    const panel = this.bank.getKeyed('frmslct');
    if (panel) {
      this.draw9Slice(ctx, panel, sel.x, sel.y, 143, 16, 81, 16, 16, 9, sel.nx, sel.ny, false);
    }

    // 2. Highlight bar frmslcc1/frmslcm1 (48x32: L=16, MW=16, R=16, T=8, MH=16, B=8)
    if (sel.selected >= 0 && sel.selected < sel.options.length) {
      const hl = this.bank.getMasked('frmslcc1', 'frmslcm1');
      if (hl) {
        this.draw9Slice(
          ctx, hl, sel.x + 16, sel.y + 19 + sel.selected * 29,
          16, 16, 16, 8, 16, 8, sel.hlNx, 1, false
        );
      }
    }

    // 3. Option labels (15px char_adv, 29px row_h, 2-pass bevel #FFE600 over #A8A800)
    ctx.save();
    ctx.font = 'bold 21px "Courier New", Courier, monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    for (let i = 0; i < sel.options.length; i++) {
      const opt = sel.options[i];
      const ox = sel.x + 16;
      const oy = sel.y + 22 + i * 29;
      let col = 0;
      for (const ch of opt) {
        const cx = ox + col * 15;
        ctx.fillStyle = '#000000';
        ctx.fillText(ch, cx + 2, oy + 3);
        ctx.fillStyle = '#ffe600';
        ctx.fillText(ch, cx, oy + 1);
        ctx.fillStyle = '#a8a800';
        ctx.fillText(ch, cx + 1, oy + 2);
        col++;
      }
    }
    ctx.restore();
  }

  drawStaffroll(ctx) {
    const sr = this.e.staffroll;
    if (!sr.active) return;
    ctx.save();
    const [vx1, vy1, vx2, vy2] = sr.viewport;
    ctx.beginPath();
    ctx.rect(vx1, vy1, vx2 - vx1, vy2 - vy1);
    ctx.clip();
    const u = sr.frame / Math.max(1, sr.totalFrames);
    for (const item of sr.items) {
      const img = this.bank.get(item.img);
      if (!img) continue;
      const y = Math.trunc(item.startY + (item.endY - item.startY) * u);
      if (y + img.naturalHeight >= vy1 && y <= vy2) {
        ctx.drawImage(img, item.x, y);
      }
    }
    ctx.restore();
  }

  drawTopBar(ctx) {
    const tb = this.e.topBar;
    if (tb.y <= -20) return;
    const img = this.bank.get(tb.hovered ? 'frmbar2' : 'frmbar1');
    if (img) ctx.drawImage(img, 0, tb.y);
  }

  // Master 28-layer frame render matching rei02.exe 0x41bc90 + 0x426250 + 0x41c4f0 + 0x41b640
  render() {
    const ctx = this.ctx;
    const bg = this.e.bg;

    // Layer 0: Base BG / Room (with overlap crossfade or hex wipe)
    if (bg.overlapActive && bg.overlapFrom) {
      this.drawBgDescriptor(this.bufAlt.ctx, bg.overlapFrom);
      ctx.drawImage(this.bufAlt.c, 0, 0);
      this.drawBgDescriptor(this.bufMain.ctx, bg);
      ctx.save();
      ctx.globalAlpha = clamp(bg.overlapProgress / 100, 0, 1);
      ctx.drawImage(this.bufMain.c, 0, 0);
      ctx.restore();
    } else {
      this.drawBgDescriptor(ctx, bg);
    }

    // Hexagonal grid wipe stamps (bgfunction 14, Mode 1 Lighten)
    if (bg.hexTiles.length > 0) {
      const hex = this.bank.get('btem01');
      if (hex) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighten';
        for (const [hx, hy] of bg.hexTiles) ctx.drawImage(hex, hx, hy);
        ctx.restore();
      }
    }

    // Layer 0.5: Girl (settled state == 4)
    if (this.e.girl.state === 4 && !(bg.fadeActive && !bg.fadeWithGirl)) {
      this.drawGirl(ctx);
    }

    // If BG fade is active, apply solid fade over BG (+ Girl when fadeWithGirl)
    if (bg.fadeActive) {
      ctx.save();
      ctx.fillStyle = bg.fadeColor;
      ctx.globalAlpha = clamp((100 - bg.fadeAlpha) / 100, 0, 1);
      ctx.fillRect(0, 0, 800, 600);
      ctx.restore();
    }

    // Layer 1: Album
    this.drawAlbum(ctx);
    // Layer 3: Staffroll
    this.drawStaffroll(ctx);
    // Layer 5: Battle
    this.drawBattle(ctx);
    // Layer 6: Girl (active/hold state 1 or 5)
    if (this.e.girl.state === 1 || this.e.girl.state === 5) {
      this.drawGirl(ctx);
    }
    // Layer 7: Schedule
    this.drawSchedule(ctx);
    // Layer 8: SaveLoad
    this.drawSaveLoad(ctx);
    // Layers 9-11: Event3, Event2, Event
    this.drawEventChannel(ctx, this.e.events.event3);
    this.drawEventChannel(ctx, this.e.events.event2);
    this.drawEventChannel(ctx, this.e.events.event);
    // Layer 12: Title
    this.drawTitle(ctx);
    // Layer 13: Command Sidebar
    this.drawCommand(ctx);
    // Layer 14: Calendar
    this.drawCalendar(ctx);
    // Layer 15: Item Board
    this.drawItemBoard(ctx);
    // Layers 16-17: Snow & Fireball
    this.drawParticles(ctx);
    // Layer 19: Face Portraits
    this.drawFaces(ctx);
    // Layer 20: Keyin Box (frmkey1)
    this.drawKeyinBox(ctx);
    // Layer 21: Status Panel
    this.drawStatus(ctx);
    // Layer 22: ShopButton (City)
    this.drawShopButtons(ctx);
    // Layer 23: Dialogue Text Window
    this.drawTextWindow(ctx);
    // Layer 25: Select Box
    this.drawSelect(ctx);
    // Layer 26: Event1e (topmost gameplay layer)
    this.drawEventChannel(ctx, this.e.events.event1e);
    // Layer 28: Top Hover Bar (frmbar1 / frmbar2)
    this.drawTopBar(ctx);
  }
}

// --- Boot & Event Wiring ---
function bootGame() {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('screen');
  const keyinBox = document.getElementById('keyinBox');
  const toastEl = document.getElementById('toast');
  const game = JSON.parse(document.getElementById('scenarios').textContent);

  let toastTimer = null;
  function toast(msg) {
    clearTimeout(toastTimer);
    toastEl.innerHTML = '';
    const sp = document.createElement('span');
    sp.textContent = msg;
    toastEl.appendChild(sp);
    toastTimer = setTimeout(() => { toastEl.innerHTML = ''; }, 2400);
  }

  function fitStage() {
    const s = Math.min(window.innerWidth / 800, window.innerHeight / 600);
    stage.style.transform = `scale(${s})`;
  }
  fitStage();
  window.addEventListener('resize', fitStage);
  document.addEventListener('fullscreenchange', fitStage);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.getElementById('viewport').requestFullscreen?.().catch(() => {});
  }

  const bank = new ImageBank();
  const audio = new AudioRack(bank);

  // Preload core UI graphics so menus appear instantaneously on frame 1
  bank.preload([
    'splash2', 'gainax', 'tit01', 'tit02', 'tit02b',
    'tibt01a', 'tibt01b', 'tibt01c', 'tibt02a', 'tibt02b', 'tibt02c',
    'tibt03a', 'tibt03b', 'tibt03c', 'tibt04a', 'tibt04b', 'tibt04c',
    'mainbg', 'cmd01', 'cmd01m', 'clnd01', 'clnd01m', 'clnd1sj1', 'clnd1sj2', 'clnd1wek',
    'frmmes1', 'frmmes2', 'frmmes1w', 'frmmes1v', 'frmmes2w', 'frmmes2v', 'frmmes3w', 'frmmes3v',
    'frmface0', 'frmface1', 'frmface2', 'frmfacem', 'frmfcb00', 'frmfcb01', 'frmfcb02', 'frmfcbm',
    'frmslct', 'frmslcc1', 'frmslcm1', 'frmeve1', 'frmeve1m', 'frmeve2', 'frmeve2m', 'frmevf1', 'frmevf1m',
    'frmkey1', 'frmbar1', 'frmbar2', 'heart1', 'heart1m',
    'frmstats', 'frmstatm', 'frmstabr', 'frmstabm', 'stgauge1', 'stbar1', 'stbar2', 'stbar2m', 'stsuji1',
    'scbase01', 'scbasm01', 'scbase02', 'scbasm02', 'scicoa01', 'scicoa02', 'scicoa03', 'scicoa0m',
    'scicob01', 'scicob02', 'scicob03', 'scday01', 'scday02', 'scmon01', 'scmon02', 'scikoy1', 'scicont1',
    'frmload1', 'frmsave1', 'frmldcs1', 'frmldcs2', 'frmldcs3', 'frmldrt1', 'frmldrt2', 'frmldrt3',
    'albm01', 'alb1msk', 'albcrs1', 'albcrs1m', 'albcrs2', 'albcrs2m',
    'it1svm', 'it00', 'ig000', 'ig001', 'ig002', 'it1svc', 'isl', 'itsmj1', 'itsus', 'itsum', 'itsul', 'itshoji',
    'btgauge1', 'btbar1', 'btbar2', 'btbar2m', 'btbas1', 'btbas2', 'btbas2m', 'btaglmk', 'btaglnm', 'btem01',
    ...STAT_LABEL_IMGS,
  ]);

  const host = {
    playAudio: (ch, id, loop) => audio.play(ch, id, loop),
    stopAudio: (ch) => audio.stop(ch),
    loadSaves: () => {
      const arr = lsGet('saves', null);
      return Array.isArray(arr) && arr.length === 18 ? arr : new Array(18).fill(null);
    },
    writeSave: (slot, snap) => {
      const arr = host.loadSaves();
      arr[slot] = snap;
      lsSet('saves', arr);
    },
    loadAlbumMask: () => lsGet('album', [0, 0, 0]),
    writeAlbumMask: (mask) => lsSet('album', [...mask]),
    loadDb: () => lsGet('db01', []),
    writeDb: (rows) => lsSet('db01', rows),
    getImageDims: (id) => bank.dims(id),
    onToggleFullscreen: toggleFullscreen,
    onTopBarExit: () => {
      if (confirm('Вернуться на титульный экран?')) {
        audio.stop('voice');
        audio.stop('se');
        audio.stop('se2');
        audio.stop('music');
        engine.boot();
      }
    },
    onQuit: () => {
      audio.stop('voice');
      audio.stop('se');
      audio.stop('se2');
      audio.stop('music');
      // Loop back to title after clean exit
      setTimeout(() => engine.boot(), 400);
    },
    onKeyinOpen: () => {
      keyinBox.value = '';
      keyinBox.hidden = false;
      setTimeout(() => keyinBox.focus(), 10);
    },
    onKeyinClose: () => {
      keyinBox.hidden = true;
      keyinBox.blur();
    },
  };

  const engine = new ReiEngine(game, host);
  const renderer = new ReiRenderer(canvas, bank, engine);

  // Keyin HTML input submission (rejects commas identically to rei02.exe 0x4377c0)
  keyinBox.addEventListener('keydown', (evt) => {
    evt.stopPropagation();
    if (evt.key === 'Enter') {
      evt.preventDefault();
      if (!engine.submitKeyin(keyinBox.value)) {
        toast('Запятые недопустимы');
      }
    } else if (evt.key === 'Escape') {
      evt.preventDefault();
      engine.submitKeyin('');
    }
  });

  // Coordinate mapping from screen pointer to exact 800x600 virtual canvas
  function toStageCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.trunc(((evt.clientX - rect.left) / rect.width) * 800);
    const y = Math.trunc(((evt.clientY - rect.top) / rect.height) * 600);
    return [clamp(x, 0, 799), clamp(y, 0, 599)];
  }

  canvas.addEventListener('mousemove', (evt) => {
    const [x, y] = toStageCoords(evt);
    engine.onPointerMove(x, y);
  });

  canvas.addEventListener('mousedown', (evt) => {
    audio.unlock();
    const [x, y] = toStageCoords(evt);
    if (evt.button === 0) {
      evt.preventDefault();
      engine.onLeftClick(x, y);
    } else if (evt.button === 1) {
      evt.preventDefault();
      engine.onMiddleClick();
    } else if (evt.button === 2) {
      evt.preventDefault();
      engine.onRightClick();
    }
  });

  canvas.addEventListener('contextmenu', (evt) => evt.preventDefault());

  canvas.addEventListener('wheel', (evt) => {
    evt.preventDefault();
    engine.onWheel(evt.deltaY);
  }, { passive: false });

  // Touch support: tap = left click
  canvas.addEventListener('touchstart', (evt) => {
    audio.unlock();
    if (evt.touches.length === 1) {
      const [x, y] = toStageCoords(evt.touches[0]);
      engine.onPointerMove(x, y);
      engine.onLeftClick(x, y);
    }
  }, { passive: true });

  // Export / Import all 18 save slots + album + db01 as JSON backup
  function exportBackup() {
    const data = {
      version: 1,
      saves: host.loadSaves(),
      album: host.loadAlbumMask(),
      db01: host.loadDb(),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arik-saves.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Сохранения экспортированы (arik-saves.json)');
  }

  function importBackup() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (Array.isArray(d.saves) && d.saves.length === 18) lsSet('saves', d.saves);
        if (Array.isArray(d.album) && d.album.length === 3) {
          lsSet('album', d.album);
          engine.albumBits = d.album.map((x) => x & 0x7ff);
        }
        if (Array.isArray(d.db01)) {
          lsSet('db01', d.db01);
          engine.dbRecords = d.db01;
        }
        toast('Сохранения импортированы');
      } catch {
        toast('Неверный формат файла сохранений');
      }
    };
    inp.click();
  }

  document.addEventListener('keydown', (evt) => {
    if (!keyinBox.hidden && document.activeElement === keyinBox) return;
    audio.unlock();
    if ((evt.altKey && evt.key === 'Enter') || evt.key === 'F3') {
      evt.preventDefault();
      toggleFullscreen();
      return;
    }
    if (evt.ctrlKey || evt.metaKey) {
      if (evt.key.toLowerCase() === 's') { evt.preventDefault(); exportBackup(); return; }
      if (evt.key.toLowerCase() === 'o') { evt.preventDefault(); importBackup(); return; }
      return;
    }
    if (evt.key.toLowerCase() === 'm') {
      const m = audio.toggleMute();
      toast(m ? 'Звук выключен (M)' : 'Звук включён (M)');
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'PageUp', 'PageDown'].includes(evt.key)) {
      evt.preventDefault();
    }
    engine.onKeyDown(evt.key);
  });

  // Boot at exact 30 ms/frame (33.333 FPS) fixed timestep matching rei02.exe timeSetEvent(30, ...)
  engine.boot();
  let lastTs = performance.now();
  let acc = 0;

  function loop(ts) {
    const dt = Math.min(150, Math.max(0, ts - lastTs));
    lastTs = ts;
    acc += dt;
    while (acc >= 30) {
      engine.tick();
      acc -= 30;
    }
    renderer.render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
