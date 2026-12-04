import * as THREE from 'three';
import { createApparatusInstance } from '../apparatus/builder.ts';
import type { LabMaterialLibrary } from '../apparatus/materials.ts';
import { BubbleEffect, FlameEffect, PulseGuideBox, VaporEffect } from '../effects/particles.ts';
import type {
  ApparatusInstance,
  ExperimentConfig,
  ExperimentStep,
  FloatingLabelData,
} from '../types.ts';
import { labAudio } from '../utils/audio.ts';

export interface EngineCallbacks {
  onStateChange: () => void;
  onWarningHint: (message: string) => void;
  onReactionTick?: (progress: number, remainingSeconds: number, totalSeconds: number) => void;
  onExperimentComplete?: (config: ExperimentConfig) => void;
}

const _fromColor = new THREE.Color();
const _toColor = new THREE.Color();
const _guideSize = new THREE.Vector3();
const _guideCenter = new THREE.Vector3();

interface PooledFloatingLabel {
  data: FloatingLabelData;
  worldPos: THREE.Vector3;
}

export class ExperimentEngine {
  public readonly labRoot = new THREE.Group();
  private readonly apparatusContainer = new THREE.Group();
  private readonly guideBox = new PulseGuideBox();
  private readonly flameEffect = new FlameEffect();
  private readonly bubbleEffect = new BubbleEffect();
  private readonly vaporEffect = new VaporEffect();

  private readonly materials: LabMaterialLibrary;
  private readonly callbacks: EngineCallbacks;

  private config!: ExperimentConfig;
  private instances = new Map<string, ApparatusInstance>();
  private hitProxiesCache: THREE.Object3D[] = [];
  private floatingLabelsPool = new Map<string, PooledFloatingLabel>();
  private readonly activeLabelsBuf: FloatingLabelData[] = [];

  private stepIndex = 0;
  private completed = false;
  private reactionActive = false;
  private reactionProgress = 0;
  private autoAdvanceTimer = 0;
  private draggingId: string | null = null;
  private helpActive = false;
  private helpTimer = 0;
  private matchReturnTimer = -1;

  constructor(materials: LabMaterialLibrary, callbacks: EngineCallbacks) {
    this.materials = materials;
    this.callbacks = callbacks;

    this.labRoot.add(this.apparatusContainer);
    this.labRoot.add(this.guideBox.group);
  }

  public loadExperiment(config: ExperimentConfig): void {
    this.config = config;
    this.clearApparatus();

    this.stepIndex = 0;
    this.completed = false;
    this.reactionActive = false;
    this.reactionProgress = 0;
    this.autoAdvanceTimer = 0;
    this.draggingId = null;
    this.helpActive = false;
    this.helpTimer = 0;
    this.matchReturnTimer = -1;

    this.flameEffect.setActive(false);
    this.flameEffect.resetTint();
    this.bubbleEffect.setActive(false);
    this.vaporEffect.setActive(false);

    for (const spec of config.apparatus) {
      const inst = createApparatusInstance(spec, this.materials);
      // Lay delivery tube flat on bench until snapped into position
      if (spec.kind === 'delivery-tube' && !inst.placed) {
        inst.group.rotation.x = -Math.PI / 2;
      }

      if (inst.flameAnchor) {
        inst.flameAnchor.add(this.flameEffect.group);
      }
      if (inst.bubbleAnchor) {
        inst.bubbleAnchor.add(this.bubbleEffect.group);
      }
      if (inst.vaporAnchor && !this.vaporEffect.group.parent) {
        inst.vaporAnchor.add(this.vaporEffect.group);
      }

      this.instances.set(spec.id, inst);
      this.apparatusContainer.add(inst.group);
    }

    this.rebuildHitProxiesCache();
    this.syncStepGuide();
    this.callbacks.onStateChange();
  }

  private clearApparatus(): void {
    this.flameEffect.group.removeFromParent();
    this.bubbleEffect.group.removeFromParent();
    this.vaporEffect.group.removeFromParent();

    for (const inst of this.instances.values()) {
      this.apparatusContainer.remove(inst.group);
      inst.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (!mesh.userData?.sharedGeo && !mesh.geometry?.userData?.sharedGeo) {
            mesh.geometry.dispose();
          }
        }
      });
    }
    this.instances.clear();
    this.hitProxiesCache.length = 0;
    this.floatingLabelsPool.clear();
    this.activeLabelsBuf.length = 0;
  }

  private rebuildHitProxiesCache(): void {
    this.hitProxiesCache.length = 0;
    for (const inst of this.instances.values()) {
      if (inst.spec.draggable && !inst.placed) {
        this.hitProxiesCache.push(inst.hitProxy);
      }
    }
  }

  public restart(): void {
    this.loadExperiment(this.config);
  }

  public getConfig(): ExperimentConfig {
    return this.config;
  }

  public getStepIndex(): number {
    return this.stepIndex;
  }

  public getCurrentStep(): ExperimentStep | null {
    return this.config.steps[this.stepIndex] ?? null;
  }

  public isCompleted(): boolean {
    return this.completed;
  }

  public isReactionActive(): boolean {
    return this.reactionActive;
  }

  public getReactionProgress(): number {
    return this.reactionProgress;
  }

  public getHitProxies(): THREE.Object3D[] {
    return this.hitProxiesCache;
  }

  public getApparatusInstance(id: string): ApparatusInstance | undefined {
    return this.instances.get(id);
  }

  public setDragging(id: string | null): void {
    this.draggingId = id;
  }

  public isDraggingId(id: string): boolean {
    return this.draggingId === id;
  }

  public moveDraggedToLocal(id: string, localPos: THREE.Vector3): void {
    const inst = this.instances.get(id);
    if (!inst || inst.placed) return;
    // Slight hover lift while dragging so it clears bench geometry
    const hoverY = inst.spec.kind === 'delivery-tube' ? 0.04 : Math.max(localPos.y, 0.02);
    inst.group.position.set(localPos.x, hoverY, localPos.z);

    // Subtle magnetic assist toward target when dragging the active step's item close to the box
    const step = this.getCurrentStep();
    if (step?.dragApparatusId === id) {
      const snapRadius = (step.snapRadius ?? 0.12) * 1.35;
      const horizDist = Math.hypot(
        inst.group.position.x - inst.targetPos.x,
        inst.group.position.z - inst.targetPos.z
      );
      if (horizDist < snapRadius) {
        const pull = (1 - horizDist / snapRadius) * 0.42;
        inst.group.position.x = THREE.MathUtils.lerp(inst.group.position.x, inst.targetPos.x, pull);
        inst.group.position.z = THREE.MathUtils.lerp(inst.group.position.z, inst.targetPos.z, pull);
      }
    }

    // If dragging delivery tube near its target, gently stand it upright for intuitive alignment
    if (inst.spec.kind === 'delivery-tube') {
      const dist = inst.group.position.distanceTo(inst.targetPos);
      const t = THREE.MathUtils.clamp(1 - dist / 0.28, 0, 1);
      inst.group.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, 0, t);
      inst.group.position.y = THREE.MathUtils.lerp(0.03, 0, t);
    } else if (
      inst.spec.kind === 'boiling-tube' ||
      inst.spec.kind === 'evaporating-dish' ||
      inst.spec.kind === 'beaker' ||
      inst.spec.kind === 'nichrome-wire'
    ) {
      const dist = inst.group.position.distanceTo(inst.targetPos);
      const t = THREE.MathUtils.clamp(1 - dist / 0.24, 0, 1);
      inst.group.position.y = THREE.MathUtils.lerp(0.025, inst.targetPos.y, t);
    }
  }

  private commitSnap(inst: ApparatusInstance, step: ExperimentStep): void {
    inst.placed = true;
    this.rebuildHitProxiesCache();
    inst.snapAnim = {
      from: inst.group.position.clone(),
      to: inst.targetPos.clone(),
      fromRotY: inst.group.rotation.y,
      toRotY: inst.targetRotY,
      progress: 0,
    };

    // Hide bench support ring on boiling tube once mounted in clamp
    inst.group.traverse((child) => {
      if (child.userData.benchRing) {
        child.visible = false;
      }
    });

    if (inst.spec.kind === 'matchbox') {
      labAudio.playIgnition();
      labAudio.haptic([16, 28, 22]);
      this.flameEffect.setActive(true);
      this.matchReturnTimer = 0.65;
    } else {
      labAudio.playSuccess();
      labAudio.haptic([12, 22, 14]);
    }

    if (step.flameColor !== undefined) {
      this.flameEffect.setTint(step.flameColor);
    }

    if (step.triggerReaction) {
      this.activateReactionEffects();
    }

    this.helpActive = false;
    this.stepIndex++;
    this.autoAdvanceTimer = 0;

    const nextStep = this.getCurrentStep();
    if (nextStep?.flameColor !== undefined) {
      this.flameEffect.setTint(nextStep.flameColor);
    }
    if (nextStep?.triggerReaction) {
      this.activateReactionEffects();
    }
    if (nextStep?.autoAdvanceSeconds) {
      this.callbacks.onReactionTick?.(0, nextStep.autoAdvanceSeconds, nextStep.autoAdvanceSeconds);
    }

    if (!nextStep) {
      this.completed = true;
      labAudio.playComplete();
      labAudio.haptic([18, 35, 28]);
      this.callbacks.onExperimentComplete?.(this.config);
    }

    this.syncStepGuide();
    this.callbacks.onStateChange();
  }

  public placeCurrentStepItem(): boolean {
    if (this.completed) return false;
    const step = this.getCurrentStep();
    if (!step?.dragApparatusId) return false;
    const inst = this.instances.get(step.dragApparatusId);
    if (!inst || inst.placed) return false;
    this.draggingId = null;
    this.commitSnap(inst, step);
    return true;
  }

  public tryDrop(id: string, forgivingMobile = false): 'snapped' | 'wrong-step' | 'miss' {
    const inst = this.instances.get(id);
    const step = this.getCurrentStep();
    this.draggingId = null;

    if (!inst || !step) return 'miss';

    if (step.dragApparatusId !== id) {
      inst.shakeTimer = 0.45;
      labAudio.playError();
      labAudio.haptic(35);
      const targetInst = step.dragApparatusId ? this.instances.get(step.dragApparatusId) : undefined;
      this.callbacks.onWarningHint(
        targetInst
          ? `Follow step order: tap or drag ${targetInst.spec.label} first.`
          : 'Complete the current step first.'
      );
      return 'wrong-step';
    }

    const baseRadius = step.snapRadius ?? 0.12;
    const snapRadius = forgivingMobile ? baseRadius * 1.55 : baseRadius * 1.15;
    const dist = inst.group.position.distanceTo(inst.targetPos);
    // Also check XZ horizontal distance so height differences during tabletop drag remain forgiving
    const dx = inst.group.position.x - inst.targetPos.x;
    const dz = inst.group.position.z - inst.targetPos.z;
    const horizDist = Math.hypot(dx, dz);

    if (dist <= snapRadius || horizDist <= snapRadius) {
      this.commitSnap(inst, step);
      return 'snapped';
    }

    inst.shakeTimer = 0.45;
    labAudio.playError();
    labAudio.haptic(30);
    this.callbacks.onWarningHint('Drop closer to the glowing box — or tap the item / Place button.');
    return 'miss';
  }

  private activateReactionEffects(): void {
    this.reactionActive = true;
    let hasFlame = false;
    for (const inst of this.instances.values()) {
      if (inst.flameAnchor) {
        hasFlame = true;
        break;
      }
    }
    if (hasFlame && this.config.id !== 'magnetic-separation' && this.config.id !== 'mixing-liquids') {
      this.flameEffect.setActive(true);
    }
    this.bubbleEffect.setActive(true);
    if (
      this.config.id === 'sublimation' ||
      this.config.id === 'salt-recovery' ||
      this.config.id === 'naphthalene-sand' ||
      this.config.id === 'copper-sulphate'
    ) {
      this.vaporEffect.setActive(true);
    }
  }

  private syncStepGuide(): void {
    const step = this.getCurrentStep();
    if (!step || !step.dragApparatusId) {
      this.guideBox.hide();
      return;
    }

    const inst = this.instances.get(step.dragApparatusId);
    if (!inst) {
      this.guideBox.hide();
      return;
    }

    if (step.destinationSize) {
      _guideSize.set(step.destinationSize.x, step.destinationSize.y, step.destinationSize.z);
    } else {
      _guideSize.set(0.11, 0.11, 0.11);
    }

    _guideCenter.copy(inst.targetPos);
    if (inst.spec.kind === 'delivery-tube') {
      _guideCenter.set(0.03, 0.15, 0);
    } else if (inst.spec.kind === 'boiling-tube') {
      _guideCenter.y += 0.06;
    } else {
      _guideCenter.y += _guideSize.y * 0.45;
    }

    this.guideBox.show(_guideCenter, _guideSize);
  }

  public triggerHelp(): void {
    this.helpActive = true;
    this.helpTimer = 3.5;
    this.guideBox.setEmphasized(true);
    labAudio.playTap();
  }

  public update(delta: number, elapsed: number): void {
    const dt = Math.min(delta, 0.05);

    if (this.helpActive) {
      this.helpTimer -= dt;
      if (this.helpTimer <= 0) {
        this.helpActive = false;
        this.guideBox.setEmphasized(false);
      }
    }

    // Matchbox gracefully returns to resting spot on bench after lighting the wick
    if (this.matchReturnTimer > 0) {
      this.matchReturnTimer -= dt;
      if (this.matchReturnTimer <= 0) {
        const matchInst = this.instances.get('matchbox');
        if (matchInst) {
          matchInst.snapAnim = {
            from: matchInst.group.position.clone(),
            to: matchInst.homePos.clone(),
            fromRotY: matchInst.group.rotation.y,
            toRotY: matchInst.homeRotY,
            progress: 0,
          };
        }
      }
    }

    // Animate snap eases & wrong-drop shakes
    for (const inst of this.instances.values()) {
      if (inst.snapAnim) {
        inst.snapAnim.progress = Math.min(1, inst.snapAnim.progress + dt * 4.5);
        const t = 1 - Math.pow(1 - inst.snapAnim.progress, 3);
        inst.group.position.lerpVectors(inst.snapAnim.from, inst.snapAnim.to, t);
        inst.group.rotation.y = THREE.MathUtils.lerp(inst.snapAnim.fromRotY, inst.snapAnim.toRotY, t);
        if (inst.spec.kind === 'delivery-tube' && inst.placed) {
          inst.group.rotation.x = THREE.MathUtils.lerp(inst.group.rotation.x, 0, t);
        }
        if (inst.snapAnim.progress >= 1) {
          inst.snapAnim = undefined;
        }
      } else if (inst.shakeTimer > 0) {
        inst.shakeTimer = Math.max(0, inst.shakeTimer - dt);
        const shake = Math.sin(elapsed * 46) * 0.012 * (inst.shakeTimer / 0.45);
        inst.group.position.lerp(inst.homePos, Math.min(1, dt * 12));
        inst.group.position.x += shake;
        if (inst.spec.kind === 'delivery-tube') {
          inst.group.rotation.x = THREE.MathUtils.lerp(inst.group.rotation.x, -Math.PI / 2, Math.min(1, dt * 10));
        }
        if (inst.shakeTimer === 0) {
          inst.group.position.copy(inst.homePos);
        }
      } else if (!inst.placed && this.draggingId !== inst.spec.id) {
        // Gentle idle emphasis if Help Me is active for current step
        const step = this.getCurrentStep();
        if (this.helpActive && step?.dragApparatusId === inst.spec.id) {
          inst.group.position.y = inst.homePos.y + Math.abs(Math.sin(elapsed * 6)) * 0.014;
        } else {
          inst.group.position.y = THREE.MathUtils.damp(inst.group.position.y, inst.homePos.y, 10, dt);
        }
      }
    }

    // Auto-advance reaction observation step (5s countdown)
    const step = this.getCurrentStep();
    if (step?.autoAdvanceSeconds && !this.completed) {
      this.autoAdvanceTimer += dt;
      this.reactionProgress = THREE.MathUtils.clamp(this.autoAdvanceTimer / step.autoAdvanceSeconds, 0, 1);
      this.applyReactionLerp(this.reactionProgress);
      const remaining = Math.max(0, step.autoAdvanceSeconds - this.autoAdvanceTimer);
      this.callbacks.onReactionTick?.(this.reactionProgress, remaining, step.autoAdvanceSeconds);

      if (this.autoAdvanceTimer >= step.autoAdvanceSeconds) {
        this.applyReactionLerp(1);
        this.stepIndex++;
        if (this.stepIndex >= this.config.steps.length) {
          this.completed = true;
          labAudio.playComplete();
          labAudio.haptic([18, 35, 28]);
          this.callbacks.onExperimentComplete?.(this.config);
        }
        this.syncStepGuide();
        this.callbacks.onStateChange();
      }
    } else if (this.reactionActive && this.reactionProgress < 0.18) {
      // Subtle early transition as soon as reaction triggers
      this.reactionProgress = Math.min(0.18, this.reactionProgress + dt * 0.12);
      this.applyReactionLerp(this.reactionProgress);
    }

    this.guideBox.update(elapsed);
    this.flameEffect.update(dt, elapsed);
    this.bubbleEffect.update(dt, elapsed);
    this.vaporEffect.update(dt, elapsed);
  }

  private applyReactionLerp(t: number): void {
    for (const inst of this.instances.values()) {
      const spec = inst.spec;

      if (inst.powderMesh && spec.solidColor !== undefined && spec.solidTargetColor !== undefined) {
        const mat = inst.powderMesh.material as THREE.MeshStandardMaterial;
        _fromColor.setHex(spec.solidColor);
        _toColor.setHex(spec.solidTargetColor);
        mat.color.copy(_fromColor).lerp(_toColor, t);
      }

      if (inst.liquidMesh) {
        const mat = inst.liquidMesh.material as THREE.MeshPhysicalMaterial;
        if (spec.liquidColor !== undefined && spec.liquidTargetColor !== undefined) {
          _fromColor.setHex(spec.liquidColor);
          _toColor.setHex(spec.liquidTargetColor);
          mat.color.copy(_fromColor).lerp(_toColor, t);
        }
        if (spec.liquidOpacity !== undefined && spec.liquidTargetOpacity !== undefined) {
          mat.opacity = THREE.MathUtils.lerp(spec.liquidOpacity, spec.liquidTargetOpacity, t);
        }
      }
    }
  }

  private acquirePooledLabel(
    id: string,
    kicker: string,
    text: string,
    variant: FloatingLabelData['variant'],
    x: number,
    y: number,
    z: number
  ): FloatingLabelData {
    let entry = this.floatingLabelsPool.get(id);
    if (!entry) {
      const worldPos = new THREE.Vector3();
      entry = {
        worldPos,
        data: {
          id,
          kicker,
          text,
          variant,
          worldPos,
          visible: true,
        },
      };
      this.floatingLabelsPool.set(id, entry);
    } else {
      entry.data.kicker = kicker;
      entry.data.text = text;
      entry.data.variant = variant;
      entry.data.visible = true;
    }
    entry.worldPos.set(x, y, z).applyMatrix4(this.labRoot.matrixWorld);
    return entry.data;
  }

  public getFloatingLabels(): FloatingLabelData[] {
    this.activeLabelsBuf.length = 0;
    // Update only labRoot's own world matrix instead of recursively traversing all apparatus children every frame
    this.labRoot.updateWorldMatrix(true, false);

    if (this.completed) {
      for (const rl of this.config.result.labels) {
        const inst = this.instances.get(rl.apparatusId);
        if (!inst) continue;
        this.activeLabelsBuf.push(
          this.acquirePooledLabel(
            `result-${rl.apparatusId}`,
            rl.title,
            rl.subtitle,
            'result',
            inst.group.position.x,
            inst.group.position.y + (rl.offsetY ?? 0.16),
            inst.group.position.z
          )
        );
      }
      return this.activeLabelsBuf;
    }

    const step = this.getCurrentStep();
    if (step?.dragApparatusId) {
      const inst = this.instances.get(step.dragApparatusId);
      if (inst) {
        const baseY = inst.spec.kind === 'delivery-tube' ? 0.08 : 0.14;
        const dragLift = this.draggingId === inst.spec.id ? 0.045 : 0;
        this.activeLabelsBuf.push(
          this.acquirePooledLabel(
            `apparatus-${inst.spec.id}`,
            'APPARATUS',
            inst.spec.label,
            'apparatus',
            inst.group.position.x,
            inst.group.position.y + baseY + dragLift,
            inst.group.position.z
          )
        );

        if (this.guideBox.group.visible) {
          this.activeLabelsBuf.push(
            this.acquirePooledLabel(
              `dest-${step.id}`,
              'DESTINATION',
              step.destinationLabel ?? inst.spec.label,
              'destination',
              this.guideBox.group.position.x,
              this.guideBox.group.position.y + this.guideBox.group.scale.y * 0.55 + 0.03,
              this.guideBox.group.position.z
            )
          );
        }
      }
    } else if (this.reactionActive) {
      // Show live reaction labels during heating/observation step
      for (const rl of this.config.result.labels) {
        const inst = this.instances.get(rl.apparatusId);
        if (!inst) continue;
        this.activeLabelsBuf.push(
          this.acquirePooledLabel(
            `live-${rl.apparatusId}`,
            inst.spec.label.toUpperCase(),
            rl.subtitle,
            'apparatus',
            inst.group.position.x,
            inst.group.position.y + (rl.offsetY ?? 0.16),
            inst.group.position.z
          )
        );
      }
    }

    return this.activeLabelsBuf;
  }
}
