import * as THREE from 'three';
import type { ApparatusInstance, ApparatusSpec } from '../types.ts';
import type { LabMaterialLibrary } from './materials.ts';

const UNIT_PROXY_GEO = new THREE.BoxGeometry(1, 1, 1);
UNIT_PROXY_GEO.userData.sharedGeo = true;
const HIT_PROXY_MAT = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
});
const GLASS_TUBE_CACHE = new Map<string, THREE.LatheGeometry>();

function addHitProxy(group: THREE.Group, width: number, height: number, depth: number, offsetY: number): THREE.Mesh {
  const proxy = new THREE.Mesh(UNIT_PROXY_GEO, HIT_PROXY_MAT);
  proxy.scale.set(width, height, depth);
  proxy.position.y = offsetY;
  // Isolate raycast hit proxies on Layer 1 so the main camera (Layer 0) skips drawing them
  proxy.layers.set(1);
  proxy.userData.isHitProxy = true;
  proxy.userData.sharedGeo = true;
  group.add(proxy);
  return proxy;
}

function buildGlassTubeGeometry(radius: number, length: number): THREE.LatheGeometry {
  const key = `${radius}-${length}`;
  const cached = GLASS_TUBE_CACHE.get(key);
  if (cached) return cached;

  const pts: THREE.Vector2[] = [];
  const steps = 6;
  // Rounded hemispherical bottom
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(a) * radius, radius - Math.cos(a) * radius));
  }
  // Straight body
  pts.push(new THREE.Vector2(radius, length - 0.006));
  // Flared rim
  pts.push(new THREE.Vector2(radius * 1.18, length));
  pts.push(new THREE.Vector2(radius * 1.14, length + 0.002));
  pts.push(new THREE.Vector2(radius * 0.92, length - 0.002));

  const geo = new THREE.LatheGeometry(pts, 22);
  geo.userData.sharedGeo = true;
  GLASS_TUBE_CACHE.set(key, geo);
  return geo;
}

function buildRetortStand(mats: LabMaterialLibrary): THREE.Group {
  const g = new THREE.Group();

  // 1. Cast iron base (chamfered block)
  const baseGeo = new THREE.BoxGeometry(0.15, 0.014, 0.11);
  const base = new THREE.Mesh(baseGeo, mats.castIron);
  base.position.set(0, 0.007, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // 2. Rubber corner feet (4x)
  const footGeo = new THREE.CylinderGeometry(0.007, 0.008, 0.004, 12);
  const footOffsets = [
    [-0.062, -0.042],
    [0.062, -0.042],
    [-0.062, 0.042],
    [0.062, 0.042],
  ];
  for (const [fx, fz] of footOffsets) {
    const foot = new THREE.Mesh(footGeo, mats.rubber);
    foot.position.set(fx, 0.002, fz);
    g.add(foot);
  }

  // 3. Threaded socket collar
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.02, 16), mats.brass);
  socket.position.set(-0.052, 0.02, 0);
  socket.castShadow = true;
  g.add(socket);

  // 4. Vertical steel rod
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.34, 16), mats.brushedSteel);
  rod.position.set(-0.052, 0.19, 0);
  rod.castShadow = true;
  g.add(rod);

  // 5. Bosshead block
  const boss = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.024), mats.castIron);
  boss.position.set(-0.052, 0.21, 0);
  boss.castShadow = true;
  g.add(boss);

  // 6. Thumbscrew on bosshead
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 12), mats.brass);
  screw.rotation.z = Math.PI / 2;
  screw.position.set(-0.07, 0.21, 0);
  g.add(screw);

  // 7. Horizontal clamp arm
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.105, 12), mats.brushedSteel);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.003, 0.21, 0);
  arm.castShadow = true;
  g.add(arm);

  // 8. Dual-prong rubber-sleeved clamp jaws at (+0.055, 0.20, 0)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0.055, 0.20, 0);
  jawGroup.rotation.z = -0.42;

  const jawRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.017, 0.0032, 10, 22, Math.PI * 1.55),
    mats.rubber
  );
  jawRing.rotation.x = Math.PI / 2;
  jawRing.rotation.z = -0.4;
  jawGroup.add(jawRing);

  const jawCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.016, 12), mats.brushedSteel);
  jawCollar.rotation.z = Math.PI / 2;
  jawCollar.position.set(-0.019, 0, 0);
  jawGroup.add(jawCollar);

  g.add(jawGroup);
  return g;
}

function buildBoilingTube(
  spec: ApparatusSpec,
  mats: LabMaterialLibrary
): { group: THREE.Group; powderMesh: THREE.Mesh; vaporAnchor: THREE.Object3D } {
  const g = new THREE.Group();

  // Optional subtle cradle pad when sitting on bench before placement (hidden when placed in clamp)
  const tubeWrapper = new THREE.Group();
  const radius = 0.015;
  const length = 0.15;

  const glassGeo = buildGlassTubeGeometry(radius, length);
  const glassMesh = new THREE.Mesh(glassGeo, mats.glass);
  glassMesh.renderOrder = 4;
  tubeWrapper.add(glassMesh);

  // Powder/solid mound inside bottom of tube
  const solidColor = spec.solidColor ?? 0x2f9e66;
  const powderGeo = new THREE.ConeGeometry(radius * 0.78, 0.032, 18);
  powderGeo.scale(1, -1, 1); // invert cone to sit in rounded base
  const powderMat = new THREE.MeshStandardMaterial({
    color: solidColor,
    roughness: 0.92,
    metalness: 0.02,
  });
  const powderMesh = new THREE.Mesh(powderGeo, powderMat);
  powderMesh.position.y = 0.019;
  powderMesh.renderOrder = 2;
  tubeWrapper.add(powderMesh);

  // Extra top powder cap so mound looks natural
  const capMesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.76, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    powderMat
  );
  capMesh.position.y = 0.022;
  capMesh.renderOrder = 2;
  tubeWrapper.add(capMesh);

  const vaporAnchor = new THREE.Object3D();
  vaporAnchor.position.set(0, length - 0.01, 0);
  tubeWrapper.add(vaporAnchor);

  // Position tubeWrapper so bottom is at y = 0.002 when upright on bench
  tubeWrapper.position.y = 0.002;
  if (spec.tubeTiltZ) {
    tubeWrapper.rotation.z = spec.tubeTiltZ;
    tubeWrapper.position.y = 0.02;
  }

  // Small rubber stand ring at bottom so unplaced tube rests cleanly on table
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0035, 10, 20), mats.rubber);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.0035;
  ring.userData.benchRing = true;
  g.add(ring);

  g.add(tubeWrapper);
  return { group: g, powderMesh, vaporAnchor };
}

function buildLimewaterTube(
  spec: ApparatusSpec,
  mats: LabMaterialLibrary
): { group: THREE.Group; liquidMesh: THREE.Mesh; bubbleAnchor: THREE.Object3D } {
  const g = new THREE.Group();

  // Wooden test tube rack stand (3 parts)
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.012, 0.07), mats.wood);
  standBase.position.y = 0.006;
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  g.add(standBase);

  const postGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.095, 10);
  const postL = new THREE.Mesh(postGeo, mats.wood);
  postL.position.set(-0.032, 0.055, 0);
  postL.castShadow = true;
  g.add(postL);

  const postR = new THREE.Mesh(postGeo, mats.wood);
  postR.position.set(0.032, 0.055, 0);
  postR.castShadow = true;
  g.add(postR);

  // Top collar plate with ring
  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.008, 0.045), mats.wood);
  topPlate.position.y = 0.1;
  topPlate.castShadow = true;
  g.add(topPlate);

  // Glass test tube sitting inside rack
  const radius = 0.015;
  const length = 0.165;
  const glassMesh = new THREE.Mesh(buildGlassTubeGeometry(radius, length), mats.glass);
  glassMesh.position.y = 0.015;
  glassMesh.renderOrder = 4;
  g.add(glassMesh);

  // Liquid column inside tube
  const liqH = (spec.liquidLevel ?? 0.55) * 0.13;
  const liqGeo = new THREE.CylinderGeometry(radius * 0.86, radius * 0.84, liqH, 20);
  const liqMat = new THREE.MeshPhysicalMaterial({
    color: spec.liquidColor ?? 0xdff4ff,
    transparent: true,
    opacity: spec.liquidOpacity ?? 0.34,
    roughness: 0.12,
    metalness: 0.0,
    depthWrite: false,
  });
  const liquidMesh = new THREE.Mesh(liqGeo, liqMat);
  liquidMesh.position.y = 0.025 + liqH / 2;
  liquidMesh.renderOrder = 2;
  g.add(liquidMesh);

  const bubbleAnchor = new THREE.Object3D();
  bubbleAnchor.position.set(0, 0.025, 0);
  g.add(bubbleAnchor);

  return { group: g, liquidMesh, bubbleAnchor };
}

function buildDeliveryTube(mats: LabMaterialLibrary): THREE.Group {
  const g = new THREE.Group();

  // Curve from boiling tube mouth (-0.085, 0.265, 0) -> arch -> limewater tube (0.09, 0.048, 0)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.088, 0.258, 0),
    new THREE.Vector3(-0.068, 0.292, 0),
    new THREE.Vector3(0.015, 0.305, 0),
    new THREE.Vector3(0.085, 0.275, 0),
    new THREE.Vector3(0.09, 0.19, 0),
    new THREE.Vector3(0.09, 0.05, 0),
  ]);

  const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.0042, 12, false);
  const tubeMesh = new THREE.Mesh(tubeGeo, mats.tintedGlass);
  tubeMesh.renderOrder = 3;
  g.add(tubeMesh);

  // Tapered rubber bung stopper at boiling tube mouth
  const bung = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0135, 0.024, 18), mats.rubber);
  bung.position.set(-0.087, 0.258, 0);
  bung.rotation.z = -0.42;
  bung.castShadow = true;
  g.add(bung);

  // Rubber sleeve collar on delivery tube
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.016, 12), mats.rubber);
  sleeve.position.set(0.09, 0.185, 0);
  g.add(sleeve);

  return g;
}

function buildSpiritLamp(mats: LabMaterialLibrary): { group: THREE.Group; flameAnchor: THREE.Object3D } {
  const g = new THREE.Group();

  // Lathed faceted glass reservoir
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.036, 0),
    new THREE.Vector2(0.042, 0.012),
    new THREE.Vector2(0.042, 0.048),
    new THREE.Vector2(0.016, 0.068),
    new THREE.Vector2(0.016, 0.074),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mats.glass);
  body.renderOrder = 4;
  g.add(body);

  // Methylated spirit liquid inside reservoir
  const spirit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.034, 18),
    new THREE.MeshPhysicalMaterial({
      color: 0x67d4f6,
      transparent: true,
      opacity: 0.52,
      roughness: 0.1,
      depthWrite: false,
    })
  );
  spirit.position.y = 0.025;
  spirit.renderOrder = 2;
  g.add(spirit);

  // Brass wick collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.014, 18), mats.brass);
  collar.position.y = 0.074;
  collar.castShadow = true;
  g.add(collar);

  // Nozzle tube
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, 0.014, 14), mats.brass);
  nozzle.position.y = 0.084;
  g.add(nozzle);

  // Braided cotton wick
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0028, 0.0032, 0.012, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.95 })
  );
  wick.position.y = 0.092;
  g.add(wick);

  const flameAnchor = new THREE.Object3D();
  flameAnchor.position.set(0, 0.095, 0);
  g.add(flameAnchor);

  return { group: g, flameAnchor };
}

function buildMatchbox(mats: LabMaterialLibrary): { group: THREE.Group; matchStick: THREE.Group } {
  const g = new THREE.Group();

  // Outer sleeve box
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.044), mats.matchboxSleeve);
  sleeve.position.y = 0.009;
  sleeve.castShadow = true;
  sleeve.receiveShadow = true;
  g.add(sleeve);

  // Striker strip along front side
  const striker = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.014, 0.002), mats.matchboxStriker);
  striker.position.set(0, 0.009, 0.0225);
  g.add(striker);

  // Inner tray slightly ajar
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.014, 0.039),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 })
  );
  tray.position.set(0.026, 0.0085, 0);
  tray.castShadow = true;
  g.add(tray);

  // Matchstick protruding
  const matchStick = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.052, 8), mats.wood);
  stick.rotation.z = Math.PI / 2;
  matchStick.add(stick);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.0034, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 })
  );
  head.scale.set(1.4, 1, 1);
  head.position.x = 0.026;
  matchStick.add(head);

  matchStick.position.set(0.028, 0.02, 0.008);
  matchStick.rotation.y = 0.25;
  g.add(matchStick);

  return { group: g, matchStick };
}

function buildTripodAndGauze(mats: LabMaterialLibrary): THREE.Group {
  const g = new THREE.Group();

  // Top ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.004, 10, 24), mats.castIron);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.135;
  ring.castShadow = true;
  g.add(ring);

  // 3 angled legs
  const legGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.145, 10);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const leg = new THREE.Mesh(legGeo, mats.castIron);
    leg.position.set(Math.cos(a) * 0.058, 0.068, Math.sin(a) * 0.058);
    leg.rotation.z = Math.cos(a) * 0.14;
    leg.rotation.x = -Math.sin(a) * 0.14;
    leg.castShadow = true;
    g.add(leg);
  }

  // Wire gauze square
  const gauze = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.003, 0.115),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.5 })
  );
  gauze.position.y = 0.139;
  gauze.castShadow = true;
  g.add(gauze);

  return g;
}

function buildEvaporatingDish(
  spec: ApparatusSpec,
  mats: LabMaterialLibrary
): { group: THREE.Group; powderMesh: THREE.Mesh; liquidMesh: THREE.Mesh; vaporAnchor: THREE.Object3D } {
  const g = new THREE.Group();

  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.025, 0.002),
    new THREE.Vector2(0.048, 0.02),
    new THREE.Vector2(0.054, 0.032),
    new THREE.Vector2(0.05, 0.033),
    new THREE.Vector2(0.044, 0.021),
    new THREE.Vector2(0.022, 0.005),
    new THREE.Vector2(0, 0.004),
  ];
  const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mats.porcelain);
  dish.castShadow = true;
  dish.receiveShadow = true;
  g.add(dish);

  const liquidMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.024, 0.014, 24),
    new THREE.MeshPhysicalMaterial({
      color: spec.liquidColor ?? 0xbae6fd,
      transparent: true,
      opacity: spec.liquidOpacity ?? 0.65,
      roughness: 0.12,
      depthWrite: false,
    })
  );
  liquidMesh.position.y = 0.014;
  g.add(liquidMesh);

  const powderMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.02, 0.006, 20),
    new THREE.MeshStandardMaterial({
      color: spec.solidColor ?? 0xf8fafc,
      roughness: 0.9,
      transparent: true,
      opacity: spec.solidColor !== undefined ? 0.95 : 0.0,
    })
  );
  powderMesh.position.y = 0.008;
  g.add(powderMesh);

  const vaporAnchor = new THREE.Object3D();
  vaporAnchor.position.set(0, 0.032, 0);
  g.add(vaporAnchor);

  return { group: g, powderMesh, liquidMesh, vaporAnchor };
}

function buildBeaker(
  spec: ApparatusSpec,
  mats: LabMaterialLibrary
): { group: THREE.Group; liquidMesh: THREE.Mesh; powderMesh: THREE.Mesh; bubbleAnchor: THREE.Object3D; vaporAnchor: THREE.Object3D } {
  const g = new THREE.Group();

  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.034, 0),
    new THREE.Vector2(0.036, 0.004),
    new THREE.Vector2(0.036, 0.095),
    new THREE.Vector2(0.04, 0.1),
    new THREE.Vector2(0.038, 0.101),
    new THREE.Vector2(0.033, 0.094),
    new THREE.Vector2(0.033, 0.004),
    new THREE.Vector2(0, 0.004),
  ];
  const glass = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mats.glass);
  glass.renderOrder = 4;
  g.add(glass);

  const liqH = (spec.liquidLevel ?? 0.55) * 0.075;
  const liquidMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, Math.max(liqH, 0.005), 24),
    new THREE.MeshPhysicalMaterial({
      color: spec.liquidColor ?? 0x38bdf8,
      transparent: true,
      opacity: spec.liquidOpacity ?? 0.58,
      roughness: 0.1,
      depthWrite: false,
    })
  );
  liquidMesh.position.y = 0.006 + liqH / 2;
  liquidMesh.renderOrder = 2;
  g.add(liquidMesh);

  const powderMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.026, 0.018, 18),
    new THREE.MeshStandardMaterial({
      color: spec.solidColor ?? 0x94a3b8,
      roughness: 0.9,
    })
  );
  powderMesh.position.y = 0.014;
  powderMesh.visible = spec.solidColor !== undefined;
  g.add(powderMesh);

  const bubbleAnchor = new THREE.Object3D();
  bubbleAnchor.position.set(0, 0.01, 0);
  g.add(bubbleAnchor);

  const vaporAnchor = new THREE.Object3D();
  vaporAnchor.position.set(0, 0.096, 0);
  g.add(vaporAnchor);

  return { group: g, liquidMesh, powderMesh, bubbleAnchor, vaporAnchor };
}

function buildBarMagnet(mats: LabMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const north = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.016, 0.022), mats.magnetRed);
  north.position.set(-0.0225, 0.008, 0);
  north.castShadow = true;
  g.add(north);

  const south = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.016, 0.022), mats.magnetBlue);
  south.position.set(0.0225, 0.008, 0);
  south.castShadow = true;
  g.add(south);

  const band = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.017, 0.023), mats.brushedSteel);
  band.position.set(0, 0.008, 0);
  g.add(band);
  return g;
}

function buildNichromeWire(spec: ApparatusSpec, mats: LabMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.09, 12), mats.glass);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(-0.045, 0.01, 0);
  handle.castShadow = true;
  g.add(handle);

  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.075, 8), mats.brushedSteel);
  wire.rotation.z = Math.PI / 2;
  wire.position.set(0.035, 0.01, 0);
  g.add(wire);

  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.005, 0.0012, 8, 16), mats.brushedSteel);
  loop.position.set(0.076, 0.01, 0);
  g.add(loop);

  const salt = new THREE.Mesh(
    new THREE.SphereGeometry(0.004, 10, 10),
    new THREE.MeshStandardMaterial({ color: spec.solidColor ?? 0x38bdf8, roughness: 0.7 })
  );
  salt.position.set(0.076, 0.01, 0);
  g.add(salt);

  return g;
}

function buildFilterFunnel(mats: LabMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.055, 24, 1, true), mats.glass);
  cone.position.y = 0.055;
  cone.rotation.x = Math.PI;
  cone.renderOrder = 4;
  g.add(cone);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.042, 14, 1, true), mats.glass);
  stem.position.y = 0.021;
  stem.renderOrder = 4;
  g.add(stem);

  const stopper = new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 12), mats.rubber);
  stopper.position.y = 0.007;
  g.add(stopper);
  return g;
}

function buildReagentBottle(spec: ApparatusSpec, mats: LabMaterialLibrary): { group: THREE.Group; liquidMesh: THREE.Mesh } {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.072, 20), mats.glass);
  body.position.y = 0.036;
  body.renderOrder = 4;
  g.add(body);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.022, 16), mats.glass);
  neck.position.y = 0.082;
  neck.renderOrder = 4;
  g.add(neck);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 16), mats.rubber);
  cap.position.y = 0.098;
  g.add(cap);

  const liquidMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.021, 0.05, 18),
    new THREE.MeshPhysicalMaterial({
      color: spec.liquidColor ?? 0x0ea5e9,
      transparent: true,
      opacity: spec.liquidOpacity ?? 0.68,
      roughness: 0.15,
      depthWrite: false,
    })
  );
  liquidMesh.position.y = 0.028;
  liquidMesh.renderOrder = 2;
  g.add(liquidMesh);

  return { group: g, liquidMesh };
}

export function createApparatusInstance(spec: ApparatusSpec, mats: LabMaterialLibrary): ApparatusInstance {
  let group: THREE.Group;
  let hitProxy: THREE.Mesh;
  let powderMesh: THREE.Mesh | undefined;
  let liquidMesh: THREE.Mesh | undefined;
  let flameAnchor: THREE.Object3D | undefined;
  let bubbleAnchor: THREE.Object3D | undefined;
  let vaporAnchor: THREE.Object3D | undefined;
  let matchStick: THREE.Group | undefined;

  switch (spec.kind) {
    case 'retort-stand': {
      group = buildRetortStand(mats);
      hitProxy = addHitProxy(group, 0.16, 0.34, 0.12, 0.17);
      break;
    }
    case 'boiling-tube': {
      const res = buildBoilingTube(spec, mats);
      group = res.group;
      powderMesh = res.powderMesh;
      vaporAnchor = res.vaporAnchor;
      hitProxy = addHitProxy(group, 0.13, 0.21, 0.13, 0.09);
      break;
    }
    case 'limewater-tube': {
      const res = buildLimewaterTube(spec, mats);
      group = res.group;
      liquidMesh = res.liquidMesh;
      bubbleAnchor = res.bubbleAnchor;
      hitProxy = addHitProxy(group, 0.13, 0.2, 0.13, 0.09);
      break;
    }
    case 'delivery-tube': {
      group = buildDeliveryTube(mats);
      hitProxy = addHitProxy(group, 0.24, 0.3, 0.12, 0.18);
      break;
    }
    case 'spirit-lamp': {
      const res = buildSpiritLamp(mats);
      group = res.group;
      flameAnchor = res.flameAnchor;
      hitProxy = addHitProxy(group, 0.14, 0.15, 0.14, 0.065);
      break;
    }
    case 'matchbox': {
      const res = buildMatchbox(mats);
      group = res.group;
      matchStick = res.matchStick;
      hitProxy = addHitProxy(group, 0.15, 0.1, 0.13, 0.04);
      break;
    }
    case 'tripod-gauze': {
      group = buildTripodAndGauze(mats);
      hitProxy = addHitProxy(group, 0.14, 0.16, 0.14, 0.075);
      break;
    }
    case 'evaporating-dish': {
      const res = buildEvaporatingDish(spec, mats);
      group = res.group;
      powderMesh = res.powderMesh;
      liquidMesh = res.liquidMesh;
      vaporAnchor = res.vaporAnchor;
      hitProxy = addHitProxy(group, 0.15, 0.1, 0.15, 0.035);
      break;
    }
    case 'beaker': {
      const res = buildBeaker(spec, mats);
      group = res.group;
      liquidMesh = res.liquidMesh;
      powderMesh = res.powderMesh;
      bubbleAnchor = res.bubbleAnchor;
      vaporAnchor = res.vaporAnchor;
      hitProxy = addHitProxy(group, 0.14, 0.15, 0.14, 0.065);
      break;
    }
    case 'bar-magnet': {
      group = buildBarMagnet(mats);
      hitProxy = addHitProxy(group, 0.14, 0.09, 0.11, 0.035);
      break;
    }
    case 'nichrome-wire': {
      group = buildNichromeWire(spec, mats);
      hitProxy = addHitProxy(group, 0.2, 0.09, 0.1, 0.035);
      break;
    }
    case 'filter-funnel': {
      group = buildFilterFunnel(mats);
      hitProxy = addHitProxy(group, 0.14, 0.13, 0.14, 0.055);
      break;
    }
    case 'reagent-bottle': {
      const res = buildReagentBottle(spec, mats);
      group = res.group;
      liquidMesh = res.liquidMesh;
      hitProxy = addHitProxy(group, 0.12, 0.14, 0.12, 0.065);
      break;
    }
  }

  group.position.set(spec.startPos.x, spec.startPos.y, spec.startPos.z);
  group.rotation.y = spec.startRotY ?? 0;

  const homePos = new THREE.Vector3(spec.startPos.x, spec.startPos.y, spec.startPos.z);
  const targetPos = spec.targetPos
    ? new THREE.Vector3(spec.targetPos.x, spec.targetPos.y, spec.targetPos.z)
    : homePos.clone();

  hitProxy.userData.apparatusId = spec.id;

  return {
    spec,
    group,
    hitProxy,
    powderMesh,
    liquidMesh,
    flameAnchor,
    bubbleAnchor,
    vaporAnchor,
    matchStick,
    placed: !spec.draggable,
    homePos,
    targetPos,
    homeRotY: spec.startRotY ?? 0,
    targetRotY: spec.targetRotY ?? 0,
    shakeTimer: 0,
  };
}
