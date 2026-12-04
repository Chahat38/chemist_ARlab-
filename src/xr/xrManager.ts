import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { LabMaterialLibrary } from '../apparatus/materials.ts';
import { ChemistryLabEnvironment } from '../environment/labRoom.ts';
import type { ExperimentEngine } from '../experiments/engine.ts';
import type { FloatingLabelData, PlatformMode, ScreenMode } from '../types.ts';
import { labAudio } from '../utils/audio.ts';

function createARGridTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(78, 224, 181, 0.65)';
  ctx.lineWidth = 2;

  const step = 32;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Radial fade mask
  ctx.globalCompositeOperation = 'destination-in';
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface XRManagerCallbacks {
  onSurfaceStateChange: (ready: boolean) => void;
  onModeChange: (screen: ScreenMode, platform: PlatformMode) => void;
  onLabelsFrame: (labels: FloatingLabelData[], camera: THREE.Camera, width: number, height: number) => void;
  onSessionEnded: () => void;
  onError: (msg: string) => void;
}

const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);
const _ndc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();
const _localHit = new THREE.Vector3();
const _dragPlane = new THREE.Plane();
const _planeNormal = new THREE.Vector3();
const _labWorldPos = new THREE.Vector3();
const _dragOffset = new THREE.Vector3();

export class XRSceneManager {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly isSoftwareGl: boolean;
  private readonly isMobile: boolean;
  private readonly engine: ExperimentEngine;
  private readonly callbacks: XRManagerCallbacks;

  private readonly benchMesh: THREE.Mesh;
  private readonly benchGridMesh: THREE.Mesh;
  private readonly shadowCatcher: THREE.Mesh;
  private readonly labRoom: ChemistryLabEnvironment;
  private readonly reticleGroup = new THREE.Group();
  private readonly keyLight: THREE.DirectionalLight;

  private xrSession: XRSession | null = null;
  private hitTestSource: XRHitTestSource | null = null;
  private hitTestRequested = false;
  private surfaceDetected = false;
  private currentScreen: ScreenMode = 'menu';
  private platformMode: PlatformMode = 'fallback-3d';

  private targetScale = 1.0;
  private targetRotY = 0;
  private draggingId: string | null = null;
  private activePointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartTime = 0;
  private dragMovedPx = 0;
  private dragIsTouch = false;
  private overlayRootEl: HTMLElement | null = null;
  private latestHitResult: XRHitTestResult | null = null;
  private labAnchor: XRAnchor | null = null;

  private cameraStream: MediaStream | null = null;
  private cameraBgActive = false;

  private clock = new THREE.Clock();
  private loopRunning = false;
  private frameTimer = 0;
  private orientationTimer = 0;
  private cachedWidth = window.innerWidth || 1;
  private cachedHeight = window.innerHeight || 1;

  constructor(
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean,
    isMobile: boolean,
    envTexture: THREE.Texture,
    materials: LabMaterialLibrary,
    engine: ExperimentEngine,
    callbacks: XRManagerCallbacks
  ) {
    this.renderer = renderer;
    this.isSoftwareGl = isSoftwareGl;
    this.isMobile = isMobile;
    this.engine = engine;
    this.callbacks = callbacks;

    const w = renderer.domElement.clientWidth || window.innerWidth;
    const h = renderer.domElement.clientHeight || window.innerHeight;
    this.cachedWidth = w;
    this.cachedHeight = h;
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.03, 25);
    this.camera.position.set(0.02, 0.34, 0.56);

    this.scene.environment = envTexture;
    this.scene.background = new THREE.Color(0xc2ced9);
    this.scene.fog = new THREE.Fog(0xc2ced9, 2.5, 7.2);

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobile ? 4 : 16);
    this.labRoom = new ChemistryLabEnvironment(materials, maxAniso);
    this.scene.add(this.labRoom.group);

    // Balanced daylight + clinical lab overhead lighting rig
    const hemi = new THREE.HemisphereLight(0xf3f7fc, 0x5c6670, 1.1);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff6ea, 2.05);
    this.keyLight.position.set(0.65, 1.35, 0.75);
    this.keyLight.castShadow = !isSoftwareGl;
    const shadowRes = isMobile ? 512 : 1024;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 0.2;
    this.keyLight.shadow.camera.far = 3.5;
    const d = 0.65;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.015;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Cool natural daylight fill from left lab window
    const windowFill = new THREE.DirectionalLight(0xd2e9ff, 0.85);
    windowFill.position.set(-1.6, 0.95, 0.45);
    this.scene.add(windowFill);

    // Soft overhead room ceiling troffer bounce (zero extra shadow map cost)
    const roomBounce = new THREE.PointLight(0xfff6ea, 1.35, 6.5, 1.35);
    roomBounce.position.set(0, 1.62, 0.15);
    this.scene.add(roomBounce);

    // Fallback virtual lab bench disc
    const benchGeo = new THREE.CylinderGeometry(0.55, 0.56, 0.02, 48);
    const benchMat = new THREE.MeshStandardMaterial({
      color: 0x0e1c2c,
      roughness: 0.76,
      metalness: 0.14,
    });
    this.benchMesh = new THREE.Mesh(benchGeo, benchMat);
    this.benchMesh.position.y = -0.011;
    this.benchMesh.receiveShadow = true;
    this.engine.labRoot.add(this.benchMesh);

    const gridTex = createARGridTexture();
    gridTex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobile ? 4 : 16);
    this.benchGridMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({
        map: gridTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    this.benchGridMesh.rotation.x = -Math.PI / 2;
    this.benchGridMesh.position.y = 0.001;
    this.engine.labRoot.add(this.benchGridMesh);

    // Shadow-catcher ground plane for AR & camera background mode
    this.shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.ShadowMaterial({ opacity: 0.44 })
    );
    this.shadowCatcher.rotation.x = -Math.PI / 2;
    this.shadowCatcher.position.y = 0.0005;
    this.shadowCatcher.receiveShadow = true;
    this.engine.labRoot.add(this.shadowCatcher);

    this.scene.add(this.engine.labRoot);

    // AR Reticle + Teal Translucent Plane Grid
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.072, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x4ee0b5, side: THREE.DoubleSide })
    );
    this.reticleGroup.add(ring);

    const centerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.012, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x4ee0b5, side: THREE.DoubleSide })
    );
    this.reticleGroup.add(centerDot);

    const arGrid = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.55).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: gridTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    arGrid.position.y = -0.001;
    this.reticleGroup.add(arGrid);

    this.reticleGroup.matrixAutoUpdate = false;
    this.reticleGroup.visible = false;
    this.scene.add(this.reticleGroup);

    // OrbitControls for Fallback 3D mode
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enableDamping = !isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = isMobile ? 0.78 : 1.0;
    this.controls.zoomSpeed = isMobile ? 0.85 : 1.0;
    this.controls.target.set(0, 0.11, 0);
    this.controls.minDistance = 0.34;
    this.controls.maxDistance = 1.38;
    this.controls.maxPolarAngle = Math.PI * 0.482;
    this.controls.minPolarAngle = 0.2;
    this.controls.enablePan = false;
    this.controls.update();

    this.bindEvents();
  }

  public static async isWebXRARSupported(): Promise<boolean> {
    if (!('xr' in navigator) || !navigator.xr) return false;
    try {
      return await navigator.xr.isSessionSupported('immersive-ar');
    } catch {
      return false;
    }
  }

  private bindEvents(): void {
    // Use capture phase on window so apparatus drag runs before OrbitControls and works in WebXR dom-overlay
    window.addEventListener('pointerdown', this.onPointerDown, { capture: true });
    window.addEventListener('pointermove', this.onPointerMove, { capture: true });
    window.addEventListener('pointerup', this.onPointerUp, { capture: true });
    window.addEventListener('pointercancel', this.onPointerUp, { capture: true });
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.onPointerDown, { capture: true });
    window.removeEventListener('pointermove', this.onPointerMove, { capture: true });
    window.removeEventListener('pointerup', this.onPointerUp, { capture: true });
    window.removeEventListener('pointercancel', this.onPointerUp, { capture: true });
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.orientationTimer) {
      window.clearTimeout(this.orientationTimer);
      this.orientationTimer = 0;
    }
    if (this.overlayRootEl) {
      this.overlayRootEl.removeEventListener('beforexrselect', this.onBeforeXRSelect as EventListener);
    }
    this.clearLabAnchor();
    this.labRoom.dispose();
    this.stopLoop();
    void this.endXRSession();
    this.stopCameraBackground();
  }

  private applyResponsiveCameraPose(resetPosition: boolean): void {
    const parent = this.renderer.domElement.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    this.cachedWidth = w;
    this.cachedHeight = h;
    const aspect = Math.max(w / Math.max(h, 1), 0.35);

    this.camera.aspect = aspect;
    if (aspect < 1) {
      // Expand vertical FOV on portrait phones so the full bench fills the screen comfortably
      const horizRad = THREE.MathUtils.degToRad(58);
      const vFovRad = 2 * Math.atan(Math.tan(horizRad / 2) / aspect);
      this.camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vFovRad), 48, 74);
      if (resetPosition) {
        this.camera.position.set(0, 0.39, 0.76);
        this.controls.target.set(0, 0.08, 0.02);
      }
    } else {
      this.camera.fov = 46;
      if (resetPosition) {
        this.camera.position.set(0.02, 0.34, 0.56);
        this.controls.target.set(0, 0.11, 0);
      }
    }
    this.camera.updateProjectionMatrix();
    if (resetPosition) {
      this.controls.update();
    }
  }

  private onOrientationChange = (): void => {
    if (this.orientationTimer) window.clearTimeout(this.orientationTimer);
    this.orientationTimer = window.setTimeout(() => {
      this.orientationTimer = 0;
      this.onResize();
    }, 120);
  };

  private onVisibilityChange = (): void => {
    if (this.xrSession || this.currentScreen === 'menu') return;
    if (document.hidden) {
      this.stopLoop();
    } else {
      this.clock.getDelta();
      this.startLoop();
    }
  };

  private onResize = (): void => {
    const vv = window.visualViewport;
    this.cachedWidth = Math.round(vv?.width || window.innerWidth || 1);
    this.cachedHeight = Math.round(vv?.height || window.innerHeight || 1);
    if (this.xrSession) return;
    this.applyResponsiveCameraPose(false);
    this.renderer.setSize(this.cachedWidth, this.cachedHeight);
  };

  private updateNDC(clientX: number, clientY: number): void {
    if (this.xrSession) {
      const w = this.cachedWidth || window.innerWidth || 1;
      const h = this.cachedHeight || window.innerHeight || 1;
      _ndc.x = (clientX / w) * 2 - 1;
      _ndc.y = -(clientY / h) * 2 + 1;
      return;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    const w = rect.width || this.cachedWidth || 1;
    const h = rect.height || this.cachedHeight || 1;
    _ndc.x = ((clientX - rect.left) / w) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / h) * 2 + 1;
  }

  private getActiveCamera(): THREE.Camera {
    if (this.xrSession) {
      const xrCam = this.renderer.xr.getCamera();
      const subCam = xrCam.cameras && xrCam.cameras.length > 0 ? xrCam.cameras[0] : xrCam;
      return subCam;
    }
    return this.camera;
  }

  private onBeforeXRSelect = (e: Event): void => {
    const target = e.target as HTMLElement | null;
    if (this.currentScreen === 'experiment' || target?.closest('button, input, label, #learn-modal, #next-modal')) {
      e.preventDefault();
    }
  };

  private findTouchedProxyId(clientX: number, clientY: number, isTouch: boolean): string | undefined {
    const proxies = this.engine.getHitProxies();
    if (proxies.length === 0) return undefined;

    const cam = this.getActiveCamera();
    this.updateNDC(clientX, clientY);
    _raycaster.setFromCamera(_ndc, cam);
    let hits = _raycaster.intersectObjects(proxies, false);
    if (hits.length > 0) {
      return hits[0].object.userData.apparatusId as string | undefined;
    }

    // Fat-finger touch tolerance on mobile phones: probe 4 small offsets (±18px) if exact center misses
    if (isTouch || this.isMobile) {
      const r = 18;
      const offsets: readonly [number, number][] = [
        [0, -r],
        [-r, 0],
        [r, 0],
        [0, r],
      ];
      for (let i = 0; i < offsets.length; i++) {
        this.updateNDC(clientX + offsets[i][0], clientY + offsets[i][1]);
        _raycaster.setFromCamera(_ndc, cam);
        hits = _raycaster.intersectObjects(proxies, false);
        if (hits.length > 0) {
          // Restore center ray so drag offset matches finger position cleanly
          this.updateNDC(clientX, clientY);
          _raycaster.setFromCamera(_ndc, cam);
          return hits[0].object.userData.apparatusId as string | undefined;
        }
      }
    }
    return undefined;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.currentScreen !== 'experiment') return;
    if (!e.isPrimary) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, label, #learn-modal, #next-modal, #menu-root')) return;

    const isTouch = e.pointerType === 'touch';
    const id = this.findTouchedProxyId(e.clientX, e.clientY, isTouch);
    if (id) {
      // Prevent OrbitControls from hijacking touch drag on mobile
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();

      this.draggingId = id;
      this.activePointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragStartTime = performance.now();
      this.dragMovedPx = 0;
      this.dragIsTouch = isTouch;
      this.engine.setDragging(id);
      this.controls.enabled = false;
      labAudio.playTap();
      labAudio.haptic(10);

      // Build horizontal plane at lab table surface in world space
      this.engine.labRoot.updateMatrixWorld(true);
      _labWorldPos.setFromMatrixPosition(this.engine.labRoot.matrixWorld);
      _planeNormal.set(0, 1, 0).transformDirection(this.engine.labRoot.matrixWorld).normalize();
      _dragPlane.setFromNormalAndCoplanarPoint(_planeNormal, _labWorldPos);

      if (_raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
        const inst = this.engine.getApparatusInstance(id);
        if (inst) {
          _localHit.copy(_hitPoint);
          this.engine.labRoot.worldToLocal(_localHit);
          _dragOffset.copy(inst.group.position).sub(_localHit);
          _dragOffset.y = 0;
        }
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.draggingId || this.currentScreen !== 'experiment') return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    if (e.cancelable) e.preventDefault();
    const moveDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
    if (moveDist > this.dragMovedPx) this.dragMovedPx = moveDist;

    this.updateNDC(e.clientX, e.clientY);
    const cam = this.getActiveCamera();
    _raycaster.setFromCamera(_ndc, cam);

    if (_raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
      _localHit.copy(_hitPoint);
      this.engine.labRoot.worldToLocal(_localHit);
      _localHit.add(_dragOffset);

      _localHit.x = THREE.MathUtils.clamp(_localHit.x, -0.36, 0.36);
      _localHit.z = THREE.MathUtils.clamp(_localHit.z, -0.26, 0.34);
      _localHit.y = 0;

      this.engine.moveDraggedToLocal(this.draggingId, _localHit);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.draggingId) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;

    const id = this.draggingId;
    const isQuickTap = this.dragMovedPx < 14 && performance.now() - this.dragStartTime < 420;
    const forgivingMobile = this.dragIsTouch || this.isMobile;
    this.draggingId = null;
    this.activePointerId = null;

    const step = this.engine.getCurrentStep();
    if (isQuickTap && step?.dragApparatusId === id) {
      // Beginner-friendly tap-to-place: tapping the active item smoothly places it in the glowing box
      this.engine.placeCurrentStepItem();
    } else {
      this.engine.tryDrop(id, forgivingMobile);
    }

    if (!this.xrSession) {
      this.controls.enabled = true;
    }
  };

  public async launchExperiment(overlayRoot: HTMLElement, preferAR: boolean): Promise<void> {
    this.targetScale = 1.0;
    this.targetRotY = 0;
    this.engine.labRoot.scale.setScalar(1);
    this.engine.labRoot.rotation.set(0, 0, 0);

    if (preferAR && (await XRSceneManager.isWebXRARSupported())) {
      try {
        await this.startARSession(overlayRoot);
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to start AR session.';
        this.callbacks.onError(`AR session unavailable (${message}). Launching 3D Lab mode.`);
      }
    }

    this.enterFallback3D();
  }

  private clearLabAnchor(): void {
    if (this.labAnchor) {
      try {
        this.labAnchor.delete();
      } catch {
        // Ignore if session already ended
      }
      this.labAnchor = null;
    }
  }

  private async startARSession(overlayRoot: HTMLElement): Promise<void> {
    if (!navigator.xr) throw new Error('WebXR unavailable');

    this.stopLoop();
    if (this.overlayRootEl !== overlayRoot) {
      this.overlayRootEl?.removeEventListener('beforexrselect', this.onBeforeXRSelect as EventListener);
      this.overlayRootEl = overlayRoot;
      overlayRoot.addEventListener('beforexrselect', this.onBeforeXRSelect as EventListener);
    }

    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'local-floor', 'anchors'],
      domOverlay: { root: overlayRoot },
    });

    this.xrSession = session;
    this.platformMode = 'webxr-ar';
    this.hitTestRequested = false;
    this.hitTestSource = null;
    this.surfaceDetected = false;
    this.latestHitResult = null;
    this.clearLabAnchor();

    // Transparent background + hide solid virtual bench & room in AR
    this.scene.background = null;
    this.scene.fog = null;
    this.labRoom.setVisible(false);
    this.benchMesh.visible = false;
    this.benchGridMesh.visible = false;
    this.shadowCatcher.visible = true;
    this.controls.enabled = false;
    this.engine.labRoot.visible = false;

    session.addEventListener('select', () => {
      if (this.currentScreen === 'surface' && this.surfaceDetected && this.reticleGroup.visible) {
        this.placeLabAtReticle();
      }
    });

    session.addEventListener('end', () => {
      this.clearLabAnchor();
      this.xrSession = null;
      this.hitTestSource = null;
      this.hitTestRequested = false;
      this.latestHitResult = null;
      this.reticleGroup.visible = false;
      this.callbacks.onSessionEnded();
    });

    this.cachedWidth = window.innerWidth || 1;
    this.cachedHeight = window.innerHeight || 1;
    await this.renderer.xr.setSession(session);
    this.enterSurfacePlacementMode();
    this.startLoop();
  }

  public enterSurfacePlacementMode(): void {
    this.clearLabAnchor();
    if (this.xrSession) {
      this.currentScreen = 'surface';
      this.surfaceDetected = false;
      this.latestHitResult = null;
      this.engine.labRoot.visible = false;
      this.reticleGroup.visible = false;
      this.callbacks.onSurfaceStateChange(false);
      this.callbacks.onModeChange('surface', 'webxr-ar');
    } else {
      // In Fallback 3D mode, "Move lab" resets camera & bench orientation
      this.applyResponsiveCameraPose(true);
      this.targetRotY = 0;
      this.currentScreen = 'experiment';
      this.callbacks.onModeChange('experiment', 'fallback-3d');
    }
  }

  public placeLabAtReticle(): boolean {
    if (!this.xrSession || !this.surfaceDetected || !this.reticleGroup.visible) {
      return false;
    }

    this.engine.labRoot.position.setFromMatrixPosition(this.reticleGroup.matrix);
    this.engine.labRoot.visible = true;
    this.reticleGroup.visible = false;

    // Create a persistent XRAnchor on the detected surface when supported
    const hitRes = this.latestHitResult as (XRHitTestResult & { createAnchor?: () => Promise<XRAnchor> }) | null;
    if (hitRes && typeof hitRes.createAnchor === 'function') {
      void hitRes.createAnchor().then((anchor) => {
        if (this.currentScreen === 'experiment') {
          this.labAnchor = anchor;
        } else {
          anchor.delete();
        }
      }).catch(() => {
        // Anchors optional; world pose already set from hit-test matrix
      });
    }

    // Keep shadow light centered over placed lab
    this.keyLight.position.set(
      this.engine.labRoot.position.x + 0.6,
      this.engine.labRoot.position.y + 1.2,
      this.engine.labRoot.position.z + 0.7
    );
    this.keyLight.target.position.copy(this.engine.labRoot.position);

    this.currentScreen = 'experiment';
    labAudio.playSuccess();
    this.callbacks.onModeChange('experiment', 'webxr-ar');
    return true;
  }

  public enterFallback3D(): void {
    this.platformMode = 'fallback-3d';
    this.currentScreen = 'experiment';
    this.engine.labRoot.position.set(0, 0, 0);
    this.engine.labRoot.visible = true;
    this.reticleGroup.visible = false;

    this.applyFallbackBackdrop();
    this.applyResponsiveCameraPose(true);
    this.controls.enabled = true;
    this.controls.update();

    this.keyLight.position.set(0.6, 1.2, 0.7);
    this.keyLight.target.position.set(0, 0, 0);

    this.callbacks.onModeChange('experiment', 'fallback-3d');
    this.startLoop();
  }

  private applyFallbackBackdrop(): void {
    if (this.cameraBgActive) {
      this.scene.background = null;
      this.scene.fog = null;
      this.labRoom.setVisible(false);
      this.benchMesh.visible = false;
      this.benchGridMesh.visible = true;
      this.shadowCatcher.visible = true;
    } else {
      this.scene.background = new THREE.Color(0xc2ced9);
      this.scene.fog = new THREE.Fog(0xc2ced9, 2.5, 7.2);
      this.labRoom.setVisible(true);
      this.benchMesh.visible = false;
      this.benchGridMesh.visible = false;
      this.shadowCatcher.visible = false;
    }
  }

  public async toggleCameraBackground(videoEl: HTMLVideoElement): Promise<boolean> {
    if (this.cameraBgActive) {
      this.stopCameraBackground(videoEl);
      return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onError('Camera access is not supported in this browser.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      this.cameraStream = stream;
      videoEl.srcObject = stream;
      videoEl.classList.remove('hidden');
      await videoEl.play();
      this.cameraBgActive = true;
      this.applyFallbackBackdrop();
      return true;
    } catch {
      this.callbacks.onError('Camera permission denied or unavailable.');
      return false;
    }
  }

  public stopCameraBackground(videoEl?: HTMLVideoElement): void {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
      videoEl.classList.add('hidden');
    }
    this.cameraBgActive = false;
    if (!this.xrSession) {
      this.applyFallbackBackdrop();
    }
  }

  public isCameraBackgroundActive(): boolean {
    return this.cameraBgActive;
  }

  public setTableScale(scale: number): void {
    this.targetScale = THREE.MathUtils.clamp(scale, 0.5, 2.5);
  }

  public rotateLab(deltaDeg: number): void {
    this.targetRotY += THREE.MathUtils.degToRad(deltaDeg);
    labAudio.playTap();
  }

  public async exitToMenu(videoEl?: HTMLVideoElement): Promise<void> {
    this.currentScreen = 'menu';
    this.stopCameraBackground(videoEl);
    await this.endXRSession();
    this.stopLoop();
  }

  private async endXRSession(): Promise<void> {
    if (this.xrSession) {
      const s = this.xrSession;
      this.xrSession = null;
      try {
        await s.end();
      } catch {
        // Session may already be ended by browser
      }
    }
  }

  private startLoop(): void {
    if (this.loopRunning) return;
    this.loopRunning = true;
    this.clock.start();

    if (this.xrSession || !this.isSoftwareGl) {
      this.renderer.setAnimationLoop(this.tick);
    } else {
      this.tickSoftware(0);
    }
  }

  private stopLoop(): void {
    this.loopRunning = false;
    this.renderer.setAnimationLoop(null);
    if (this.frameTimer) {
      window.clearTimeout(this.frameTimer);
      this.frameTimer = 0;
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!this.loopRunning) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameTimer = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameTimer = window.setTimeout(cb, 80);
        }
      };
      this.frameTimer = window.setTimeout(poll, 5);
    } else {
      this.frameTimer = window.setTimeout(cb, 80);
    }
  }

  private tickSoftware = (_timestamp: number): void => {
    if (!this.loopRunning) return;
    this.tick(performance.now());
    this.afterDraw(() => this.tickSoftware(performance.now()));
  };

  private tick = (_time: number, frame?: XRFrame): void => {
    const delta = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    // Handle WebXR Hit Test when in surface placement mode
    if (frame && this.xrSession) {
      const refSpace = this.renderer.xr.getReferenceSpace();
      if (!this.hitTestRequested && refSpace) {
        this.hitTestRequested = true;
        void this.xrSession.requestReferenceSpace('viewer').then((viewerSpace) => {
          return this.xrSession?.requestHitTestSource?.({ space: viewerSpace });
        }).then((source) => {
          if (source) this.hitTestSource = source;
        }).catch(() => {
          // Hit-test not ready
        });
      }

      if (this.currentScreen === 'surface' && this.hitTestSource && refSpace) {
        const results = frame.getHitTestResults(this.hitTestSource);
        let horizontalPose: XRPose | null = null;
        let horizontalHit: XRHitTestResult | null = null;

        for (const res of results) {
          const pose = res.getPose(refSpace);
          // Column-major matrix[5] is Y component of surface normal; > 0.85 ensures a flat upward horizontal plane
          if (pose && pose.transform.matrix[5] > 0.85) {
            horizontalPose = pose;
            horizontalHit = res;
            break;
          }
        }

        if (horizontalPose && horizontalHit) {
          this.reticleGroup.visible = true;
          this.reticleGroup.matrix.fromArray(horizontalPose.transform.matrix);
          this.latestHitResult = horizontalHit;
          if (!this.surfaceDetected) {
            this.surfaceDetected = true;
            this.callbacks.onSurfaceStateChange(true);
          }
        } else {
          this.reticleGroup.visible = false;
          this.latestHitResult = null;
          if (this.surfaceDetected) {
            this.surfaceDetected = false;
            this.callbacks.onSurfaceStateChange(false);
          }
        }
      } else if (this.currentScreen === 'experiment' && this.labAnchor && refSpace) {
        const anchorPose = frame.getPose(this.labAnchor.anchorSpace, refSpace);
        if (anchorPose) {
          const p = anchorPose.transform.position;
          this.engine.labRoot.position.set(p.x, p.y, p.z);
        }
      }
    }

    // Smoothly damp lab scale & rotation
    const curScale = this.engine.labRoot.scale.x;
    const nextScale = THREE.MathUtils.damp(curScale, this.targetScale, 10, delta);
    this.engine.labRoot.scale.setScalar(nextScale);
    this.engine.labRoot.rotation.y = THREE.MathUtils.damp(
      this.engine.labRoot.rotation.y,
      this.targetRotY,
      10,
      delta
    );

    if (!this.xrSession && this.controls.enabled) {
      this.controls.update();
    }

    this.engine.update(delta, elapsed);

    const activeCam = this.getActiveCamera();
    this.renderer.render(this.scene, this.xrSession ? this.camera : activeCam);

    if (this.currentScreen === 'experiment') {
      const labels = this.engine.getFloatingLabels();
      this.callbacks.onLabelsFrame(labels, activeCam, this.cachedWidth, this.cachedHeight);
    }
  };

  public getPlatformMode(): PlatformMode {
    return this.platformMode;
  }
}
