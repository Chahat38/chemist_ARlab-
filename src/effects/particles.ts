import * as THREE from 'three';

function createSoftParticleTexture(innerColor: string, midColor: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, midColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBubbleTexture(): THREE.CanvasTexture {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(c, c, c - 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(224, 247, 255, 0.22)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c - 5, c - 5, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class FlameEffect {
  public readonly group = new THREE.Group();
  private readonly count = 34;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly ages: Float32Array;
  private readonly speeds: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly points: THREE.Points;
  private readonly light: THREE.PointLight;
  private readonly coreMesh: THREE.Mesh;
  private active = false;
  private tintColor = new THREE.Color(0xff7b1c);
  private coreColor = new THREE.Color(0xfff099);

  constructor() {
    this.positions = new Float32Array(this.count * 3);
    this.colors = new Float32Array(this.count * 3);
    this.ages = new Float32Array(this.count);
    this.speeds = new Float32Array(this.count);

    for (let i = 0; i < this.count; i++) {
      this.ages[i] = Math.random();
      this.speeds[i] = 1.4 + Math.random() * 1.1;
      this.resetParticle(i);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const tex = createSoftParticleTexture('rgba(255,255,255,1)', 'rgba(255,170,40,0.65)');
    const mat = new THREE.PointsMaterial({
      size: 0.028,
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    // Inner luminous core teardrop
    const coreGeo = new THREE.ConeGeometry(0.009, 0.032, 12);
    coreGeo.translate(0, 0.016, 0);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.group.add(this.coreMesh);

    this.light = new THREE.PointLight(0xff8c2b, 0, 0.8, 2);
    this.light.position.set(0, 0.03, 0);
    this.group.add(this.light);

    this.group.visible = false;
  }

  private resetParticle(i: number): void {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * 0.0055;
    this.positions[i * 3] = Math.cos(angle) * r;
    this.positions[i * 3 + 1] = Math.random() * 0.005;
    this.positions[i * 3 + 2] = Math.sin(angle) * r;
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.group.visible = active;
    if (!active) {
      this.light.intensity = 0;
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public setTint(hex: number): void {
    this.tintColor.setHex(hex);
    this.light.color.setHex(hex);
    (this.coreMesh.material as THREE.MeshBasicMaterial).color.copy(this.tintColor).lerp(new THREE.Color(0xffffff), 0.45);
  }

  public resetTint(): void {
    this.tintColor.setHex(0xff7b1c);
    this.light.color.setHex(0xff8c2b);
    (this.coreMesh.material as THREE.MeshBasicMaterial).color.setHex(0xffe484);
  }

  public update(delta: number, elapsed: number): void {
    if (!this.active) return;

    const dt = Math.min(delta, 0.05);
    const flicker = 0.85 + Math.sin(elapsed * 23) * 0.08 + Math.sin(elapsed * 37) * 0.07;
    this.light.intensity = 0.55 * flicker;
    this.coreMesh.scale.set(0.95 + Math.sin(elapsed * 19) * 0.08, 0.9 + flicker * 0.16, 0.95);
    this.coreMesh.rotation.z = Math.sin(elapsed * 11) * 0.06;

    for (let i = 0; i < this.count; i++) {
      this.ages[i] += dt * this.speeds[i];
      if (this.ages[i] >= 1) {
        this.ages[i] %= 1;
        this.resetParticle(i);
      }
      const t = this.ages[i];
      // Taper inward near tip + gentle sway
      const sway = Math.sin(elapsed * 8 + i) * 0.0025 * t;
      this.positions[i * 3] += sway * dt * 10;
      this.positions[i * 3 + 1] = t * 0.056;
      this.positions[i * 3] *= 1 - dt * 2.2;
      this.positions[i * 3 + 2] *= 1 - dt * 2.2;

      // Color gradient: yellow-white base -> orange/tint tip -> fade
      const r = THREE.MathUtils.lerp(this.coreColor.r, this.tintColor.r, t) * (1 - t * 0.55);
      const g = THREE.MathUtils.lerp(this.coreColor.g, this.tintColor.g, t) * (1 - t * 0.72);
      const b = THREE.MathUtils.lerp(this.coreColor.b, this.tintColor.b, t) * (1 - t * 0.82);
      this.colors[i * 3] = r;
      this.colors[i * 3 + 1] = g;
      this.colors[i * 3 + 2] = b;
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class BubbleEffect {
  public readonly group = new THREE.Group();
  private readonly count = 18;
  private readonly positions: Float32Array;
  private readonly ages: Float32Array;
  private readonly speeds: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private active = false;
  private readonly height = 0.068;
  private readonly radius = 0.011;

  constructor() {
    this.positions = new Float32Array(this.count * 3);
    this.ages = new Float32Array(this.count);
    this.speeds = new Float32Array(this.count);

    for (let i = 0; i < this.count; i++) {
      this.ages[i] = Math.random();
      this.speeds[i] = 0.55 + Math.random() * 0.65;
      this.resetBubble(i);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.0075,
      map: createBubbleTexture(),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(this.geometry, mat);
    points.frustumCulled = false;
    this.group.add(points);
    this.group.visible = false;
  }

  private resetBubble(i: number): void {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * this.radius;
    this.positions[i * 3] = Math.cos(a) * r;
    this.positions[i * 3 + 1] = 0;
    this.positions[i * 3 + 2] = Math.sin(a) * r;
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.group.visible = active;
  }

  public update(delta: number, elapsed: number): void {
    if (!this.active) return;
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < this.count; i++) {
      this.ages[i] += dt * this.speeds[i];
      if (this.ages[i] >= 1) {
        this.ages[i] %= 1;
        this.resetBubble(i);
      }
      const t = this.ages[i];
      this.positions[i * 3 + 1] = t * this.height;
      this.positions[i * 3] += Math.sin(elapsed * 7 + i * 1.7) * 0.00018;
    }
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class VaporEffect {
  public readonly group = new THREE.Group();
  private readonly count = 22;
  private readonly positions: Float32Array;
  private readonly ages: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private active = false;

  constructor(color = 'rgba(230, 245, 255, 0.45)') {
    this.positions = new Float32Array(this.count * 3);
    this.ages = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      this.ages[i] = Math.random();
      this.resetParticle(i);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.026,
      map: createSoftParticleTexture(color, 'rgba(220,235,255,0.12)'),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(this.geometry, mat);
    points.frustumCulled = false;
    this.group.add(points);
    this.group.visible = false;
  }

  private resetParticle(i: number): void {
    this.positions[i * 3] = (Math.random() - 0.5) * 0.018;
    this.positions[i * 3 + 1] = 0;
    this.positions[i * 3 + 2] = (Math.random() - 0.5) * 0.018;
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.group.visible = active;
  }

  public update(delta: number, elapsed: number): void {
    if (!this.active) return;
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < this.count; i++) {
      this.ages[i] += dt * 0.55;
      if (this.ages[i] >= 1) {
        this.ages[i] %= 1;
        this.resetParticle(i);
      }
      const t = this.ages[i];
      this.positions[i * 3 + 1] = t * 0.09;
      this.positions[i * 3] += Math.sin(elapsed * 3 + i) * 0.00025;
    }
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class PulseGuideBox {
  public readonly group = new THREE.Group();
  private readonly wireMat: THREE.LineBasicMaterial;
  private readonly fillMat: THREE.MeshBasicMaterial;
  private readonly edgesMesh: THREE.LineSegments;
  private readonly baseMesh: THREE.Mesh;
  private emphasized = false;

  constructor() {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const edges = new THREE.EdgesGeometry(unitBox);
    unitBox.dispose();

    this.wireMat = new THREE.LineBasicMaterial({
      color: 0x4ee0b5,
      transparent: true,
      opacity: 0.9,
    });
    this.edgesMesh = new THREE.LineSegments(edges, this.wireMat);
    this.group.add(this.edgesMesh);

    const baseGeo = new THREE.PlaneGeometry(1, 1);
    baseGeo.rotateX(-Math.PI / 2);
    this.fillMat = new THREE.MeshBasicMaterial({
      color: 0x4ee0b5,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.baseMesh = new THREE.Mesh(baseGeo, this.fillMat);
    this.baseMesh.position.y = -0.49;
    this.group.add(this.baseMesh);

    this.group.visible = false;
  }

  public show(center: THREE.Vector3, size: THREE.Vector3): void {
    this.group.position.copy(center);
    this.group.scale.copy(size);
    this.group.visible = true;
  }

  public hide(): void {
    this.group.visible = false;
    this.emphasized = false;
  }

  public setEmphasized(v: boolean): void {
    this.emphasized = v;
  }

  public update(elapsed: number): void {
    if (!this.group.visible) return;
    const speed = this.emphasized ? 7.5 : 3.8;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * speed);
    this.wireMat.opacity = 0.55 + pulse * 0.45;
    this.fillMat.opacity = (this.emphasized ? 0.18 : 0.08) + pulse * 0.14;
    const s = 1 + pulse * (this.emphasized ? 0.08 : 0.035);
    this.edgesMesh.scale.set(s, s, s);
  }
}
