import * as THREE from 'three';

export interface LabMaterialLibrary {
  glass: THREE.MeshPhysicalMaterial;
  tintedGlass: THREE.MeshPhysicalMaterial;
  brushedSteel: THREE.MeshPhysicalMaterial;
  castIron: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  porcelain: THREE.MeshPhysicalMaterial;
  wood: THREE.MeshStandardMaterial;
  matchboxSleeve: THREE.MeshStandardMaterial;
  matchboxStriker: THREE.MeshStandardMaterial;
  magnetRed: THREE.MeshStandardMaterial;
  magnetBlue: THREE.MeshStandardMaterial;
}

function createMatchboxTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d97724';
  ctx.fillRect(0, 0, 256, 160);

  ctx.fillStyle = '#0f1e2d';
  ctx.fillRect(14, 14, 228, 132);

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, 212, 116);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SAFETY', 128, 68);
  ctx.fillStyle = '#4ee0b5';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('MATCHES', 128, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStrikerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4c1d1d';
  ctx.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,200,160,0.18)' : 'rgba(20,5,5,0.35)';
    ctx.fillRect(Math.random() * 128, Math.random() * 64, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLabMaterials(_isSoftwareGl: boolean, maxAnisotropy: number): LabMaterialLibrary {
  const matchTex = createMatchboxTexture();
  matchTex.anisotropy = maxAnisotropy;
  const strikerTex = createStrikerTexture();
  strikerTex.anisotropy = maxAnisotropy;

  // Use physical clearcoat Fresnel reflections without a secondary transmission FBO pass:
  // keeps 60fps on mobile GPUs and ensures glass stays transparent over live AR camera feeds.
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xe6f6ff,
    metalness: 0.02,
    roughness: 0.05,
    transparent: true,
    opacity: 0.34,
    ior: 1.48,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const tintedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xc2e9ff,
    metalness: 0.02,
    roughness: 0.06,
    transparent: true,
    opacity: 0.4,
    ior: 1.5,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.45,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const brushedSteel = new THREE.MeshPhysicalMaterial({
    color: 0xcfd8e3,
    metalness: 0.92,
    roughness: 0.24,
    anisotropy: 0.75,
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 1.2,
  });

  const castIron = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.45,
    roughness: 0.68,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.9,
    roughness: 0.24,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x262930,
    metalness: 0.04,
    roughness: 0.86,
  });

  const porcelain = new THREE.MeshPhysicalMaterial({
    color: 0xf4f6f8,
    metalness: 0.02,
    roughness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
  });

  const wood = new THREE.MeshStandardMaterial({
    color: 0xb07c4f,
    metalness: 0.02,
    roughness: 0.78,
  });

  const matchboxSleeve = new THREE.MeshStandardMaterial({
    map: matchTex,
    roughness: 0.65,
    metalness: 0.05,
  });

  const matchboxStriker = new THREE.MeshStandardMaterial({
    map: strikerTex,
    roughness: 0.92,
    metalness: 0.05,
  });

  const magnetRed = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.35,
    roughness: 0.36,
  });

  const magnetBlue = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.35,
    roughness: 0.36,
  });

  return {
    glass,
    tintedGlass,
    brushedSteel,
    castIron,
    brass,
    rubber,
    porcelain,
    wood,
    matchboxSleeve,
    matchboxStriker,
    magnetRed,
    magnetBlue,
  };
}
