import * as THREE from 'three';
import type { LabMaterialLibrary } from '../apparatus/materials.ts';

function createTerrazzoFloorTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = '#8b939c';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#686868';
  rctx.fillRect(0, 0, size, size);

  const tiles = 2;
  const step = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      ctx.fillStyle = (tx + ty) % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
      ctx.fillRect(tx * step + 2, ty * step + 2, step - 4, step - 4);
    }
  }

  // Terrazzo mineral aggregate chips
  const chipPalette = ['#cfd6de', '#646e78', '#a89f91', '#4b5563', '#e2e8f0'];
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.8 + Math.random() * 2.4;
    ctx.fillStyle = chipPalette[i % chipPalette.length];
    ctx.globalAlpha = 0.45 + Math.random() * 0.35;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Tile expansion seams
  ctx.strokeStyle = 'rgba(55, 65, 81, 0.45)';
  ctx.lineWidth = 3;
  rctx.strokeStyle = '#d4d4d4';
  rctx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    rctx.beginPath();
    rctx.moveTo(p, 0);
    rctx.lineTo(p, size);
    rctx.moveTo(0, p);
    rctx.lineTo(size, p);
    rctx.stroke();
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(5, 5);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

function createCeramicTileTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  // Grout base
  ctx.fillStyle = '#adb7c2';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#dedede';
  rctx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 2;
  const cellW = size / cols;
  const cellH = size / rows;
  const grout = 3;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offset + grout;
      const y = r * cellH + grout;
      const w = cellW - grout * 2;
      const h = cellH - grout * 2;

      const shade = 224 + Math.round((Math.sin(r * 3.1 + c * 5.7) * 0.5 + 0.5) * 14);
      ctx.fillStyle = `rgb(${shade - 4}, ${shade}, ${shade + 4})`;
      ctx.fillRect(x, y, w, h);

      // Raised glossy ceramic face
      bctx.fillStyle = '#e5e5e5';
      bctx.fillRect(x, y, w, h);

      rctx.fillStyle = '#383838';
      rctx.fillRect(x, y, w, h);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 2);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 2);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

function createPlasterWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfd7df';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,72,88,0.045)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPhenolicBenchTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  // Authentic charcoal-slate laboratory epoxy phenolic resin top
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 40, size * 0.5, size * 0.5, size * 0.65);
  grad.addColorStop(0, '#232b34');
  grad.addColorStop(1, '#181f26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#747474';
  rctx.fillRect(0, 0, size, size);

  // Subtle mineral speckles & laboratory wear variation
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = i % 3 === 0;
    ctx.fillStyle = bright ? 'rgba(205, 215, 226, 0.065)' : 'rgba(10, 14, 18, 0.14)';
    ctx.fillRect(x, y, 1.5, 1.5);

    const rv = bright ? 95 : 138;
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

function createCeilingGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dde3e9';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = 'rgba(100,116,139,0.16)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 1.5, 1.5);
  }

  ctx.strokeStyle = '#9aa5b1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createChalkboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte forest-slate chalkboard
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#1e3830');
  bg.addColorStop(0.5, '#19312a');
  bg.addColorStop(1, '#152a24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Realistic dusty chalk eraser streaks
  for (let i = 0; i < 36; i++) {
    ctx.fillStyle = `rgba(240, 248, 244, ${0.012 + Math.random() * 0.022})`;
    ctx.beginPath();
    ctx.ellipse(
      120 + Math.random() * 780,
      90 + Math.random() * 340,
      60 + Math.random() * 140,
      16 + Math.random() * 40,
      (Math.random() - 0.5) * 0.4,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Chalk header
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('INORGANIC PRACTICAL NOTES', 44, 66);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(44, 84);
  ctx.lineTo(660, 84);
  ctx.stroke();

  // Chalk equations
  ctx.fillStyle = 'rgba(253, 224, 71, 0.88)';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('CuCO3(s)  --->  CuO(s) + CO2(g)', 44, 150);

  ctx.fillStyle = 'rgba(241, 245, 249, 0.84)';
  ctx.font = '26px monospace';
  ctx.fillText('Ca(OH)2(aq) + CO2(g) -> CaCO3(s) + H2O(l)', 44, 212);
  ctx.fillText('NH4Cl(s)  <===>  NH3(g) + HCl(g)', 44, 266);
  ctx.fillText('CuSO4·5H2O(s) -> CuSO4(s) + 5H2O(g)', 44, 320);

  // Chalk apparatus diagram on right
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.lineWidth = 3;
  // Benzene hexagon
  const cx = 860;
  const cy = 195;
  const r = 64;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(167, 243, 208, 0.82)';
  ctx.font = '20px sans-serif';
  ctx.fillText('C6H6  Aromatic', cx - 68, cy + 95);

  // pH Reference bar
  const phColors = ['#dc2626', '#ea580c', '#eab308', '#16a34a', '#0d9488', '#2563eb', '#7c3aed'];
  phColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.86;
    ctx.fillRect(44 + i * 68, 396, 60, 22);
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
  ctx.font = '20px sans-serif';
  ctx.fillText('pH 1   Strong Acid        7 Neutral        Strong Base   14', 44, 454);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPeriodicTableTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Realistic printed white laminated classroom chart
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PERIODIC TABLE OF THE ELEMENTS', 24, 34);

  const symbols: Record<string, string> = {
    '0,0': 'H',
    '0,17': 'He',
    '1,0': 'Li',
    '1,1': 'Be',
    '1,12': 'B',
    '1,13': 'C',
    '1,14': 'N',
    '1,15': 'O',
    '1,16': 'F',
    '1,17': 'Ne',
    '2,0': 'Na',
    '2,1': 'Mg',
    '2,12': 'Al',
    '2,13': 'Si',
    '2,14': 'P',
    '2,15': 'S',
    '2,16': 'Cl',
    '2,17': 'Ar',
    '3,0': 'K',
    '3,1': 'Ca',
    '3,7': 'Fe',
    '3,10': 'Cu',
    '3,11': 'Zn',
  };

  const cols = 18;
  const rows = 7;
  const cellW = 25;
  const cellH = 26;
  const startX = 31;
  const startY = 50;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (row === 0 && col > 0 && col < 17) continue;
      if ((row === 1 || row === 2) && col > 1 && col < 12) continue;

      let fill = '#bfdbfe';
      if (col === 0) fill = '#fed7aa';
      else if (col === 1) fill = '#fef08a';
      else if (col >= 12 && col <= 16) fill = '#bbf7d0';
      else if (col === 17) fill = '#e9d5ff';

      const x = startX + col * cellW;
      const y = startY + row * cellH;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, cellW - 2, cellH - 2);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, cellW - 2, cellH - 2);

      const sym = symbols[`${row},${col}`];
      if (sym) {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(sym, x + 4, y + 16);
      }
    }
  }

  // Lanthanides & Actinides
  for (let row = 0; row < 2; row++) {
    for (let col = 2; col < 16; col++) {
      const x = startX + col * cellW;
      const y = 246 + row * cellH;
      ctx.fillStyle = row === 0 ? '#bae6fd' : '#fbcfe8';
      ctx.fillRect(x, y, cellW - 2, cellH - 2);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, cellW - 2, cellH - 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSafetyPlacardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, size - 12, size - 12);

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(10, 10, size - 20, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LAB HAZARD NFPA 704', size / 2, 33);

  const cx = size / 2;
  const cy = size / 2 + 6;
  const d = 42;

  const drawDiamond = (dx: number, dy: number, color: string, txt: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + dy - d);
    ctx.lineTo(cx + dx + d, cy + dy);
    ctx.lineTo(cx + dx, cy + dy + d);
    ctx.lineTo(cx + dx - d, cy + dy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(txt, cx + dx, cy + dy + 10);
  };

  drawDiamond(0, -d, '#ef4444', '2');
  drawDiamond(-d, 0, '#3b82f6', '2');
  drawDiamond(d, 0, '#eab308', '1');
  drawDiamond(0, d, '#ffffff', 'W');

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('GOGGLES & LAB COAT REQUIRED', cx, size - 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWindowBackdropTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#bae6fd');
  sky.addColorStop(0.55, '#e0f2fe');
  sky.addColorStop(0.76, '#cbd5e1');
  sky.addColorStop(1, '#94a3b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft distant tree/campus silhouette at bottom third
  ctx.fillStyle = 'rgba(71, 85, 105, 0.25)';
  ctx.fillRect(0, 185, w, 71);
  ctx.fillStyle = 'rgba(100, 116, 139, 0.28)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(25 + i * 44, 182, 24 + (i % 2) * 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle horizontal blind lines across upper glass
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 3;
  for (let y = 14; y < 120; y += 14) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBottleLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 60);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('REAGENT', 64, 28);
  ctx.fillStyle = '#0284c7';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('AR GRADE', 64, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class ChemistryLabEnvironment {
  public readonly group = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(mats: LabMaterialLibrary, maxAnisotropy: number) {
    this.buildRoomShell(maxAnisotropy);
    this.buildMainWorkbench(mats, maxAnisotropy);
    this.buildBackWallFeatures(mats, maxAnisotropy);
    this.buildFumeHoodAndWindow(mats, maxAnisotropy);
    this.buildRightSideBench(mats, maxAnisotropy);
    this.buildPeripheralBenchProps(mats, maxAnisotropy);
    this.buildLabStools(mats);
    this.buildCeilingLights(maxAnisotropy);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposables.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.disposables.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.disposables.push(tex);
    return tex;
  }

  private buildRoomShell(maxAnisotropy: number): void {
    const floorTextures = createTerrazzoFloorTextures(maxAnisotropy);
    this.trackTex(floorTextures.map);
    this.trackTex(floorTextures.roughnessMap);

    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTextures.map,
        roughnessMap: floorTextures.roughnessMap,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    const floor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(5.6, 5.4)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.85, 0.15);
    this.group.add(floor);

    const plasterTex = this.trackTex(createPlasterWallTexture(maxAnisotropy));
    const upperWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: plasterTex,
        color: 0xdbe2e9,
        roughness: 0.9,
        metalness: 0.02,
      })
    );

    const tileTex = createCeramicTileTextures(maxAnisotropy);
    this.trackTex(tileTex.map);
    this.trackTex(tileTex.bumpMap);
    this.trackTex(tileTex.roughnessMap);
    const tiledDadoMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: tileTex.map,
        bumpMap: tileTex.bumpMap,
        bumpScale: 0.008,
        roughnessMap: tileTex.roughnessMap,
        roughness: 0.42,
        metalness: 0.05,
      })
    );

    const baseboardMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.65,
        metalness: 0.1,
      })
    );
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.42,
        metalness: 0.35,
      })
    );

    const wallDefs: Array<{ x: number; z: number; ry: number; w: number }> = [
      { x: 0, z: -2.06, ry: 0, w: 5.4 },
      { x: 0, z: 2.38, ry: Math.PI, w: 5.4 },
      { x: -2.46, z: 0.16, ry: Math.PI / 2, w: 4.6 },
      { x: 2.46, z: 0.16, ry: -Math.PI / 2, w: 4.6 },
    ];

    const upperWallGeo = this.trackGeo(new THREE.PlaneGeometry(1, 2.02));
    const dadoGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1.08));
    const railGeo = this.trackGeo(new THREE.BoxGeometry(1, 0.032, 0.035));
    const skirtGeo = this.trackGeo(new THREE.BoxGeometry(1, 0.1, 0.028));

    for (const wd of wallDefs) {
      const upper = new THREE.Mesh(upperWallGeo, upperWallMat);
      upper.scale.x = wd.w;
      upper.position.set(wd.x, 1.18, wd.z);
      upper.rotation.y = wd.ry;
      this.group.add(upper);

      const dado = new THREE.Mesh(dadoGeo, tiledDadoMat);
      dado.scale.x = wd.w;
      dado.position.set(wd.x, -0.31, wd.z);
      dado.rotation.y = wd.ry;
      this.group.add(dado);

      const rail = new THREE.Mesh(railGeo, trimMat);
      rail.scale.x = wd.w;
      rail.position.set(wd.x, 0.23, wd.z);
      rail.rotation.y = wd.ry;
      this.group.add(rail);

      const skirt = new THREE.Mesh(skirtGeo, baseboardMat);
      skirt.scale.x = wd.w;
      skirt.position.set(wd.x, -0.8, wd.z);
      skirt.rotation.y = wd.ry;
      this.group.add(skirt);
    }

    // Suspended acoustic ceiling
    const ceilingTex = this.trackTex(createCeilingGridTexture(maxAnisotropy));
    const ceilingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: ceilingTex,
        roughness: 0.88,
        metalness: 0.05,
      })
    );
    const ceiling = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(5.6, 5.4)), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 2.15, 0.15);
    this.group.add(ceiling);
  }

  private buildMainWorkbench(mats: LabMaterialLibrary, maxAnisotropy: number): void {
    const phenolicTex = createPhenolicBenchTextures(maxAnisotropy);
    this.trackTex(phenolicTex.map);
    this.trackTex(phenolicTex.roughnessMap);

    const benchTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: phenolicTex.map,
        roughnessMap: phenolicTex.roughnessMap,
        roughness: 0.52,
        metalness: 0.08,
      })
    );
    const edgeBandMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x111820,
        roughness: 0.45,
        metalness: 0.22,
      })
    );
    const cabinetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.62,
        metalness: 0.18,
      })
    );

    // Real Phenolic Resin Lab Island Benchtop: top surface sits flush at y = -0.001 under apparatus
    const benchTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.34, 0.044, 1.14)), benchTopMat);
    benchTop.position.set(0, -0.023, 0.02);
    benchTop.receiveShadow = true;
    this.group.add(benchTop);

    // Front & rear beveled edge banding
    const frontEdge = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.36, 0.046, 0.018)), edgeBandMat);
    frontEdge.position.set(0, -0.023, 0.59);
    this.group.add(frontEdge);

    // Under-bench laboratory cabinetry bays (left & right oak/steel cabinets with open center knee-space)
    const cabGeo = this.trackGeo(new THREE.BoxGeometry(0.68, 0.78, 0.92));
    const leftCab = new THREE.Mesh(cabGeo, cabinetMat);
    leftCab.position.set(-0.74, -0.455, 0.02);
    this.group.add(leftCab);

    const rightCab = new THREE.Mesh(cabGeo, cabinetMat);
    rightCab.position.set(0.74, -0.455, 0.02);
    this.group.add(rightCab);

    // Recessed plinth toe-kick under cabinets
    const kickGeo = this.trackGeo(new THREE.BoxGeometry(0.64, 0.08, 0.84));
    const kickL = new THREE.Mesh(kickGeo, edgeBandMat);
    kickL.position.set(-0.74, -0.81, -0.01);
    const kickR = new THREE.Mesh(kickGeo, edgeBandMat);
    kickR.position.set(0.74, -0.81, -0.01);
    this.group.add(kickL, kickR);

    // Steel structural apron under center knee-space
    const apron = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.82, 0.1, 0.84)), mats.castIron);
    apron.position.set(0, -0.1, 0.02);
    this.group.add(apron);

    // Oak drawer fronts & brushed steel pulls (instanced)
    const drawerFrontGeo = this.trackGeo(new THREE.BoxGeometry(0.62, 0.18, 0.018));
    const pullGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 0.014, 0.024));
    const drawerPositions: Array<[number, number, number]> = [
      [-0.74, -0.18, 0.485],
      [-0.74, -0.4, 0.485],
      [-0.74, -0.62, 0.485],
      [0.74, -0.18, 0.485],
      [0.74, -0.4, 0.485],
      [0.74, -0.62, 0.485],
    ];
    const drawerInst = new THREE.InstancedMesh(drawerFrontGeo, mats.wood, drawerPositions.length);
    const pullInst = new THREE.InstancedMesh(pullGeo, mats.brushedSteel, drawerPositions.length);

    const dummy = new THREE.Object3D();
    drawerPositions.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      drawerInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 0.02, z + 0.016);
      dummy.updateMatrix();
      pullInst.setMatrixAt(i, dummy.matrix);
    });
    drawerInst.instanceMatrix.needsUpdate = true;
    pullInst.instanceMatrix.needsUpdate = true;
    drawerInst.computeBoundingSphere();
    pullInst.computeBoundingSphere();
    this.group.add(drawerInst, pullInst);

    // Brushed steel center legs
    const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.81, 10));
    const legCoords: Array<[number, number]> = [
      [-1.09, -0.46],
      [1.09, -0.46],
      [-1.09, 0.5],
      [1.09, 0.5],
    ];
    const legInst = new THREE.InstancedMesh(legGeo, mats.brushedSteel, legCoords.length);
    legCoords.forEach(([lx, lz], i) => {
      dummy.position.set(lx, -0.445, lz);
      dummy.updateMatrix();
      legInst.setMatrixAt(i, dummy.matrix);
    });
    legInst.instanceMatrix.needsUpdate = true;
    legInst.computeBoundingSphere();
    this.group.add(legInst);

    // Rear power/service trunking bar on bench back edge
    const trunking = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.1, 0.048, 0.045)), mats.brushedSteel);
    trunking.position.set(0, 0.022, -0.52);
    this.group.add(trunking);

    // Ceramic lab sink & chrome gooseneck faucet with cross-handles on far-left bench edge
    const sinkRim = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.28, 0.018, 0.25)), mats.porcelain);
    sinkRim.position.set(-0.94, 0.004, -0.22);
    this.group.add(sinkRim);

    const sinkBasin = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.22, 0.01, 0.19)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.2 }))
    );
    sinkBasin.position.set(-0.94, 0.01, -0.22);
    this.group.add(sinkBasin);

    const faucetBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.016, 0.02, 0.022, 12)),
      mats.brushedSteel
    );
    faucetBase.position.set(-0.94, 0.016, -0.35);
    this.group.add(faucetBase);

    const faucetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.94, 0.015, -0.35),
      new THREE.Vector3(-0.94, 0.17, -0.35),
      new THREE.Vector3(-0.94, 0.21, -0.29),
      new THREE.Vector3(-0.94, 0.15, -0.23),
    ]);
    const faucet = new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(faucetCurve, 16, 0.0075, 10, false)),
      mats.brushedSteel
    );
    this.group.add(faucet);

    // Twin yellow/brass Bunsen gas tap turret on far-right rear edge
    const gasBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.015, 0.019, 0.09, 12)), mats.brass);
    gasBase.position.set(0.95, 0.044, -0.36);
    this.group.add(gasBase);

    const gasValve = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.025, 10)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35 }))
    );
    gasValve.position.set(0.95, 0.095, -0.36);
    this.group.add(gasValve);

    const gasNozzle = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.0045, 0.007, 0.048, 8)), mats.brass);
    gasNozzle.rotation.z = Math.PI / 2.3;
    gasNozzle.position.set(0.925, 0.072, -0.36);
    this.group.add(gasNozzle);
  }

  private buildBackWallFeatures(mats: LabMaterialLibrary, maxAnisotropy: number): void {
    // 1. Central Slate Chalkboard with oak frame & chalk ledge
    const boardTex = this.trackTex(createChalkboardTexture(maxAnisotropy));
    const boardMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: boardTex,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    const board = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1.76, 0.88)), boardMat);
    board.position.set(0, 0.82, -2.01);
    this.group.add(board);

    const frame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.84, 0.96, 0.036)), mats.wood);
    frame.position.set(0, 0.82, -2.03);
    this.group.add(frame);

    // Chalk tray ledge + chalk sticks + felt eraser
    const chalkTray = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.82, 0.022, 0.07)), mats.wood);
    chalkTray.position.set(0, 0.34, -1.99);
    this.group.add(chalkTray);

    const eraser = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.11, 0.028, 0.04)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 }))
    );
    eraser.position.set(-0.42, 0.365, -1.98);
    this.group.add(eraser);

    const chalkWhite = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.055, 8)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.95 }))
    );
    chalkWhite.rotation.z = Math.PI / 2;
    chalkWhite.position.set(-0.22, 0.356, -1.98);
    this.group.add(chalkWhite);

    // 2. Back Countertop & Base Cabinets along back wall
    const backCabMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.14 })
    );
    const backTopMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e252d, roughness: 0.48, metalness: 0.12 })
    );
    const backCounter = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.8, 0.86, 0.5)), backCabMat);
    backCounter.position.set(0, -0.42, -1.78);
    this.group.add(backCounter);

    const backTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.84, 0.036, 0.54)), backTopMat);
    backTop.position.set(0, 0.025, -1.77);
    this.group.add(backTop);

    // 3. Glass-Door Chemical Storage Cabinet on Back-Left
    const cabGroup = new THREE.Group();
    cabGroup.position.set(-1.46, 0.68, -1.86);
    const cabBack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.86, 1.15, 0.03)), mats.wood);
    cabBack.position.z = -0.15;
    cabGroup.add(cabBack);

    const cabTopBottomGeo = this.trackGeo(new THREE.BoxGeometry(0.88, 0.03, 0.34));
    const cabTop = new THREE.Mesh(cabTopBottomGeo, mats.wood);
    cabTop.position.y = 0.57;
    const cabBot = new THREE.Mesh(cabTopBottomGeo, mats.wood);
    cabBot.position.y = -0.57;
    cabGroup.add(cabTop, cabBot);

    const cabSideGeo = this.trackGeo(new THREE.BoxGeometry(0.03, 1.16, 0.34));
    const cabSideL = new THREE.Mesh(cabSideGeo, mats.wood);
    cabSideL.position.x = -0.425;
    const cabSideR = new THREE.Mesh(cabSideGeo, mats.wood);
    cabSideR.position.x = 0.425;
    cabGroup.add(cabSideL, cabSideR);

    const cabShelfGeo = this.trackGeo(new THREE.BoxGeometry(0.82, 0.02, 0.28));
    const sh1 = new THREE.Mesh(cabShelfGeo, mats.wood);
    sh1.position.y = -0.18;
    const sh2 = new THREE.Mesh(cabShelfGeo, mats.wood);
    sh2.position.y = 0.18;
    cabGroup.add(sh1, sh2);

    const cabGlass = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(0.82, 1.1)), mats.glass);
    cabGlass.position.z = 0.165;
    cabGlass.renderOrder = 4;
    cabGroup.add(cabGlass);
    this.group.add(cabGroup);

    // 4. Open Reagent Shelves on Back-Right
    const shelfGeo = this.trackGeo(new THREE.BoxGeometry(0.95, 0.026, 0.24));
    for (const sy of [0.54, 0.9]) {
      const shelf = new THREE.Mesh(shelfGeo, mats.wood);
      shelf.position.set(1.44, sy, -1.91);
      this.group.add(shelf);
    }

    // 5. Instanced Amber & Glass Reagent Bottles with paper labels
    const bottlePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.034, 0),
      new THREE.Vector2(0.034, 0.115),
      new THREE.Vector2(0.015, 0.145),
      new THREE.Vector2(0.015, 0.18),
      new THREE.Vector2(0.019, 0.184),
      new THREE.Vector2(0.013, 0.184),
    ];
    const bottleGeo = this.trackGeo(new THREE.LatheGeometry(bottlePts, 14));
    const bottleMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.1,
        metalness: 0.02,
        clearcoat: 0.95,
        transparent: true,
        opacity: 0.85,
      })
    );

    const labelGeo = this.trackGeo(
      new THREE.CylinderGeometry(0.0352, 0.0352, 0.055, 14, 1, true, -0.7, 1.4)
    );
    const labelTex = this.trackTex(createBottleLabelTexture(maxAnisotropy));
    const labelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: labelTex,
        roughness: 0.72,
      })
    );

    const bottleSpecs: Array<{ x: number; y: number; z: number; s: number; color: number }> = [
      // Inside glass cabinet left
      { x: -1.72, y: 0.125, z: -1.86, s: 1.0, color: 0x78350f },
      { x: -1.55, y: 0.125, z: -1.86, s: 0.9, color: 0x0284c7 },
      { x: -1.36, y: 0.125, z: -1.86, s: 1.05, color: 0x78350f },
      { x: -1.2, y: 0.125, z: -1.86, s: 0.92, color: 0x15803d },
      { x: -1.68, y: 0.51, z: -1.86, s: 0.94, color: 0x78350f },
      { x: -1.48, y: 0.51, z: -1.86, s: 1.02, color: 0x9333ea },
      { x: -1.26, y: 0.51, z: -1.86, s: 0.88, color: 0xd97706 },
      { x: -1.62, y: 0.87, z: -1.86, s: 0.95, color: 0x0284c7 },
      { x: -1.36, y: 0.87, z: -1.86, s: 1.0, color: 0x78350f },
      // Right shelves
      { x: 1.15, y: 0.555, z: -1.9, s: 1.0, color: 0x0284c7 },
      { x: 1.33, y: 0.555, z: -1.89, s: 0.92, color: 0x78350f },
      { x: 1.51, y: 0.555, z: -1.91, s: 1.05, color: 0x78350f },
      { x: 1.7, y: 0.555, z: -1.89, s: 0.9, color: 0x15803d },
      { x: 1.24, y: 0.915, z: -1.9, s: 0.95, color: 0x78350f },
      { x: 1.44, y: 0.915, z: -1.89, s: 1.0, color: 0x38bdf8 },
      { x: 1.64, y: 0.915, z: -1.9, s: 0.9, color: 0xf97316 },
      // Back counter
      { x: -0.58, y: 0.043, z: -1.78, s: 1.15, color: 0x0284c7 },
      { x: -0.4, y: 0.043, z: -1.74, s: 1.0, color: 0x78350f },
      { x: 0.5, y: 0.043, z: -1.76, s: 1.1, color: 0x15803d },
      { x: 0.68, y: 0.043, z: -1.79, s: 0.95, color: 0x78350f },
    ];

    const bottlesInst = new THREE.InstancedMesh(bottleGeo, bottleMat, bottleSpecs.length);
    const capGeo = this.trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.022, 10));
    const capsInst = new THREE.InstancedMesh(capGeo, mats.rubber, bottleSpecs.length);
    const labelsInst = new THREE.InstancedMesh(labelGeo, labelMat, bottleSpecs.length);

    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    bottleSpecs.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.setScalar(b.s);
      dummy.updateMatrix();
      bottlesInst.setMatrixAt(i, dummy.matrix);
      bottlesInst.setColorAt(i, c.setHex(b.color));

      dummy.position.set(b.x, b.y + 0.068 * b.s, b.z);
      dummy.updateMatrix();
      labelsInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.y + 0.185 * b.s, b.z);
      dummy.updateMatrix();
      capsInst.setMatrixAt(i, dummy.matrix);
    });
    bottlesInst.instanceMatrix.needsUpdate = true;
    if (bottlesInst.instanceColor) bottlesInst.instanceColor.needsUpdate = true;
    labelsInst.instanceMatrix.needsUpdate = true;
    capsInst.instanceMatrix.needsUpdate = true;
    bottlesInst.computeBoundingSphere();
    labelsInst.computeBoundingSphere();
    capsInst.computeBoundingSphere();
    this.group.add(bottlesInst, labelsInst, capsInst);
  }

  private buildFumeHoodAndWindow(mats: LabMaterialLibrary, maxAnisotropy: number): void {
    // 1. Daylight Lab Window on Left Wall (foreground/mid-left, brings realistic natural daylight)
    const winGroup = new THREE.Group();
    winGroup.position.set(-2.43, 0.96, 0.65);
    winGroup.rotation.y = Math.PI / 2;

    const skyTex = this.trackTex(createWindowBackdropTexture(maxAnisotropy));
    const glassPane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.5, 1.05)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          map: skyTex,
        })
      )
    );
    glassPane.position.z = 0.01;
    winGroup.add(glassPane);

    // Aluminum window frame & mullions
    const mullionMat = mats.brushedSteel;
    const hFrameGeo = this.trackGeo(new THREE.BoxGeometry(1.58, 0.045, 0.06));
    const vFrameGeo = this.trackGeo(new THREE.BoxGeometry(0.045, 1.12, 0.06));
    const topF = new THREE.Mesh(hFrameGeo, mullionMat);
    topF.position.y = 0.54;
    const botF = new THREE.Mesh(hFrameGeo, mullionMat);
    botF.position.y = -0.54;
    const leftF = new THREE.Mesh(vFrameGeo, mullionMat);
    leftF.position.x = -0.765;
    const rightF = new THREE.Mesh(vFrameGeo, mullionMat);
    rightF.position.x = 0.765;
    const midV = new THREE.Mesh(vFrameGeo, mullionMat);
    midV.position.x = 0;
    winGroup.add(topF, botF, leftF, rightF, midV);

    const sill = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.66, 0.035, 0.16)), mats.porcelain);
    sill.position.set(0, -0.56, 0.05);
    winGroup.add(sill);
    this.group.add(winGroup);

    // 2. Ducted Laboratory Fume Hood on Left-Back Wall
    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(-2.06, 0, -0.96);
    hoodGroup.rotation.y = Math.PI / 2;

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.18 })
    );
    const accentPanelMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 })
    );
    const interiorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65, metalness: 0.08 })
    );

    // Lower cabinet base
    const base = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.16, 0.86, 0.68)), accentPanelMat);
    base.position.y = -0.42;
    hoodGroup.add(base);

    // Phenolic interior work deck
    const deck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.06, 0.03, 0.62)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e252d, roughness: 0.45 }))
    );
    deck.position.set(0, 0.02, 0.02);
    hoodGroup.add(deck);

    // Side & back walls of chamber
    const sideGeo = this.trackGeo(new THREE.BoxGeometry(0.075, 1.14, 0.64));
    const leftSide = new THREE.Mesh(sideGeo, bodyMat);
    leftSide.position.set(-0.54, 0.58, 0);
    const rightSide = new THREE.Mesh(sideGeo, bodyMat);
    rightSide.position.set(0.54, 0.58, 0);
    const backPanel = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.02, 1.14, 0.08)), interiorMat);
    backPanel.position.set(0, 0.58, -0.28);
    hoodGroup.add(leftSide, rightSide, backPanel);

    // Top hood canopy + exhaust duct + airflow gauge
    const canopy = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.18, 0.28, 0.68)), bodyMat);
    canopy.position.set(0, 1.26, 0);
    hoodGroup.add(canopy);

    const duct = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.8, 16)), mats.brushedSteel);
    duct.position.set(0, 1.76, -0.05);
    hoodGroup.add(duct);

    // Utility valve dials on front fascia (gas/water/air)
    const dialColors = [0xeab308, 0x0284c7, 0xdc2626];
    dialColors.forEach((col, i) => {
      const knob = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.025, 10)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 }))
      );
      knob.rotation.x = Math.PI / 2;
      knob.position.set(-0.54, 0.35 + i * 0.14, 0.33);
      hoodGroup.add(knob);
    });

    // Interior glowing white light tube
    const stripMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe0f2fe,
        emissiveIntensity: 0.95,
      })
    );
    const strip = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.88, 0.025, 0.06)), stripMat);
    strip.position.set(0, 1.09, -0.06);
    hoodGroup.add(strip);

    // Tempered glass sliding sash + stainless handle rail
    const sash = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(0.98, 0.68)), mats.glass);
    sash.position.set(0, 0.74, 0.31);
    sash.renderOrder = 4;
    hoodGroup.add(sash);

    const sashHandle = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.98, 0.028, 0.03)), mats.brushedSteel);
    sashHandle.position.set(0, 0.4, 0.32);
    hoodGroup.add(sashHandle);

    // NFPA safety diamond placard on cabinet door
    const safetyTex = this.trackTex(createSafetyPlacardTexture(maxAnisotropy));
    const placard = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.26, 0.26)),
      this.trackMat(new THREE.MeshStandardMaterial({ map: safetyTex, roughness: 0.5 }))
    );
    placard.position.set(0.3, -0.26, 0.345);
    hoodGroup.add(placard);

    this.group.add(hoodGroup);

    // 3. Wall-mounted Red Fire Extinguisher between fume hood & window
    const extGroup = new THREE.Group();
    extGroup.position.set(-2.36, 0.42, -0.18);
    const extBody = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 16)),
      mats.magnetRed
    );
    extGroup.add(extBody);
    const extTop = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.055, 14, 10)), mats.magnetRed);
    extTop.position.y = 0.17;
    extGroup.add(extTop);
    const extValve = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.05, 10)), mats.brass);
    extValve.position.y = 0.24;
    extGroup.add(extValve);
    this.group.add(extGroup);
  }

  private buildRightSideBench(mats: LabMaterialLibrary, maxAnisotropy: number): void {
    const sideGroup = new THREE.Group();
    sideGroup.position.set(2.1, 0, -0.48);
    sideGroup.rotation.y = -Math.PI / 2;

    const cabMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.18 })
    );
    const topMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e252d, roughness: 0.48, metalness: 0.12 })
    );

    const counter = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.85, 0.86, 0.58)), cabMat);
    counter.position.y = -0.42;
    sideGroup.add(counter);

    const top = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.89, 0.036, 0.62)), topMat);
    top.position.y = 0.022;
    sideGroup.add(top);

    // Framed Periodic Table wall poster above right bench
    const ptTex = this.trackTex(createPeriodicTableTexture(maxAnisotropy));
    const ptMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(1.32, 0.82)),
      this.trackMat(new THREE.MeshStandardMaterial({ map: ptTex, roughness: 0.55 }))
    );
    ptMesh.position.set(0, 0.78, -0.33);
    sideGroup.add(ptMesh);

    const ptFrame = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.38, 0.88, 0.025)), mats.brushedSteel);
    ptFrame.position.set(0, 0.78, -0.345);
    sideGroup.add(ptFrame);

    // Detailed Compound Optical Microscope
    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(-0.42, 0.04, 0.04);
    const scopeBase = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.15, 0.026, 0.2)), mats.castIron);
    scopeBase.position.y = 0.013;
    scopeGroup.add(scopeBase);

    const arm = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.032, 0.2, 0.044)), mats.porcelain);
    arm.position.set(0, 0.12, -0.055);
    arm.rotation.x = 0.16;
    scopeGroup.add(arm);

    const stage = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.1, 0.01, 0.1)), mats.castIron);
    stage.position.set(0, 0.1, 0.012);
    scopeGroup.add(stage);

    const turret = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.016, 12)), mats.castIron);
    turret.position.set(0, 0.16, 0.01);
    scopeGroup.add(turret);

    const objLens = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.006, 0.004, 0.03, 10)), mats.brass);
    objLens.position.set(0, 0.14, 0.012);
    scopeGroup.add(objLens);

    const tube = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.014, 0.017, 0.12, 12)), mats.brushedSteel);
    tube.position.set(0, 0.21, -0.01);
    tube.rotation.x = -0.38;
    scopeGroup.add(tube);
    sideGroup.add(scopeGroup);

    // Digital analytical balance with glass draft shield
    const balBase = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.2, 0.046, 0.22)), mats.porcelain);
    balBase.position.set(0.32, 0.063, 0.04);
    sideGroup.add(balBase);

    const pan = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.008, 16)), mats.brushedSteel);
    pan.position.set(0.32, 0.09, 0.02);
    sideGroup.add(pan);

    const shield = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 0.15, 0.15)), mats.glass);
    shield.position.set(0.32, 0.16, 0.02);
    shield.renderOrder = 4;
    sideGroup.add(shield);

    const lcd = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.08, 0.024)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
        })
      )
    );
    lcd.position.set(0.32, 0.072, 0.151);
    lcd.rotation.x = -0.45;
    sideGroup.add(lcd);

    this.group.add(sideGroup);
  }

  private buildPeripheralBenchProps(mats: LabMaterialLibrary, maxAnisotropy: number): void {
    // Far-left edge of main island bench (safely outside drag area): wooden test-tube rack with 4 sample tubes
    const rack = new THREE.Group();
    rack.position.set(-0.74, -0.001, 0.16);
    rack.rotation.y = 0.26;

    const rBase = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.17, 0.012, 0.06)), mats.wood);
    rBase.position.y = 0.006;
    rack.add(rBase);

    const rTop = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.17, 0.008, 0.05)), mats.wood);
    rTop.position.y = 0.088;
    rack.add(rTop);

    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.085, 8));
    const p1 = new THREE.Mesh(postGeo, mats.wood);
    p1.position.set(-0.072, 0.048, 0);
    const p2 = new THREE.Mesh(postGeo, mats.wood);
    p2.position.set(0.072, 0.048, 0);
    rack.add(p1, p2);

    const tubeGeo = this.trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.125, 12));
    const liqGeo = this.trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.065, 10));
    const sampleColors = [0x0284c7, 0x059669, 0x7c3aed, 0xd97706];

    sampleColors.forEach((col, idx) => {
      const tx = -0.045 + idx * 0.03;
      const liqMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.2, transparent: true, opacity: 0.82 })
      );
      const liq = new THREE.Mesh(liqGeo, liqMat);
      liq.position.set(tx, 0.046, 0);
      rack.add(liq);

      const tube = new THREE.Mesh(tubeGeo, mats.glass);
      tube.position.set(tx, 0.074, 0);
      tube.renderOrder = 4;
      rack.add(tube);
    });
    this.group.add(rack);

    // Far-right edge of main island bench: Erlenmeyer flask, graduated cylinder & labeled bottle
    const flaskPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.042, 0),
      new THREE.Vector2(0.044, 0.008),
      new THREE.Vector2(0.015, 0.095),
      new THREE.Vector2(0.015, 0.132),
      new THREE.Vector2(0.019, 0.136),
    ];
    const flask = new THREE.Mesh(this.trackGeo(new THREE.LatheGeometry(flaskPts, 18)), mats.glass);
    flask.position.set(0.76, -0.001, 0.08);
    flask.renderOrder = 4;
    this.group.add(flask);

    const flaskLiq = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.025, 0.039, 0.044, 16)),
      this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.18, transparent: true, opacity: 0.72 })
      )
    );
    flaskLiq.position.set(0.76, 0.022, 0.08);
    this.group.add(flaskLiq);

    // Graduated cylinder beside conical flask
    const gradBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.025, 0.027, 0.008, 6)), mats.rubber);
    gradBase.position.set(0.88, 0.003, -0.06);
    this.group.add(gradBase);

    const gradCol = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.17, 14)), mats.glass);
    gradCol.position.set(0.88, 0.09, -0.06);
    gradCol.renderOrder = 4;
    this.group.add(gradCol);

    const gradLiq = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.095, 12)),
      this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.2, transparent: true, opacity: 0.65 })
      )
    );
    gradLiq.position.set(0.88, 0.056, -0.06);
    this.group.add(gradLiq);

    // Amber stock bottle on back-right of bench
    const stockBottle = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 14)),
      this.trackMat(
        new THREE.MeshPhysicalMaterial({ color: 0x78350f, roughness: 0.15, clearcoat: 0.85, transparent: true, opacity: 0.88 })
      )
    );
    stockBottle.position.set(0.72, 0.054, -0.32);
    this.group.add(stockBottle);

    const stockLabel = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.029, 0.029, 0.048, 14, 1, true, -0.8, 1.6)),
      this.trackMat(new THREE.MeshStandardMaterial({ map: this.trackTex(createBottleLabelTexture(maxAnisotropy)), roughness: 0.72 }))
    );
    stockLabel.position.set(0.72, 0.056, -0.32);
    this.group.add(stockLabel);

    const stockCap = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 12)), mats.rubber);
    stockCap.position.set(0.72, 0.118, -0.32);
    this.group.add(stockCap);
  }

  private buildLabStools(mats: LabMaterialLibrary): void {
    const stoolCoords: Array<[number, number]> = [
      [-1.18, 0.68],
      [1.18, 0.68],
    ];
    const seatGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.15, 0.036, 18));
    const stemGeo = this.trackGeo(new THREE.CylinderGeometry(0.018, 0.02, 0.56, 12));
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.14, 0.008, 8, 22));
    const footRingGeo = this.trackGeo(new THREE.TorusGeometry(0.19, 0.01, 8, 24));

    const seatMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 }));

    for (const [sx, sz] of stoolCoords) {
      const sGroup = new THREE.Group();
      sGroup.position.set(sx, -0.85, sz);

      const seat = new THREE.Mesh(seatGeo, seatMat);
      seat.position.y = 0.58;
      sGroup.add(seat);

      const stem = new THREE.Mesh(stemGeo, mats.brushedSteel);
      stem.position.y = 0.29;
      sGroup.add(stem);

      const footrest = new THREE.Mesh(ringGeo, mats.brushedSteel);
      footrest.rotation.x = Math.PI / 2;
      footrest.position.y = 0.22;
      sGroup.add(footrest);

      const baseRing = new THREE.Mesh(footRingGeo, mats.brushedSteel);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.015;
      sGroup.add(baseRing);

      this.group.add(sGroup);
    }
  }

  private buildCeilingLights(_maxAnisotropy: number): void {
    const housingMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.55 })
    );
    const diffuserMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xf8fafc,
        emissiveIntensity: 1.05,
      })
    );

    const positions: Array<[number, number]> = [
      [0, -0.25],
      [-1.18, -1.15],
      [1.18, -1.15],
    ];

    const housingGeo = this.trackGeo(new THREE.BoxGeometry(1.18, 0.036, 0.34));
    const diffGeo = this.trackGeo(new THREE.BoxGeometry(1.12, 0.012, 0.28));

    for (const [lx, lz] of positions) {
      const housing = new THREE.Mesh(housingGeo, housingMat);
      housing.position.set(lx, 2.13, lz);
      this.group.add(housing);

      const diff = new THREE.Mesh(diffGeo, diffuserMat);
      diff.position.set(lx, 2.11, lz);
      this.group.add(diff);
    }
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
