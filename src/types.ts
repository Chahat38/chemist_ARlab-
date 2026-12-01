import type * as THREE from 'three';

export type ScreenMode = 'menu' | 'surface' | 'experiment';

export type PlatformMode = 'webxr-ar' | 'fallback-3d';

export type ApparatusKind =
  | 'retort-stand'
  | 'boiling-tube'
  | 'limewater-tube'
  | 'delivery-tube'
  | 'spirit-lamp'
  | 'matchbox'
  | 'beaker'
  | 'evaporating-dish'
  | 'tripod-gauze'
  | 'bar-magnet'
  | 'nichrome-wire'
  | 'filter-funnel'
  | 'reagent-bottle';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface ApparatusSpec {
  id: string;
  label: string;
  kind: ApparatusKind;
  startPos: Vec3Tuple;
  targetPos?: Vec3Tuple;
  startRotY?: number;
  targetRotY?: number;
  draggable: boolean;
  /** Optional powder/solid or liquid colors */
  solidColor?: number;
  solidTargetColor?: number;
  liquidColor?: number;
  liquidTargetColor?: number;
  liquidOpacity?: number;
  liquidTargetOpacity?: number;
  liquidLevel?: number;
  /** Sub-options for visual realism */
  tubeTiltZ?: number;
  labelOffsetY?: number;
}

export interface ExperimentStep {
  id: string;
  instruction: string;
  hint: string;
  chemistryInfo: string;
  /** Apparatus id to drag (or 'auto' for observation step) */
  dragApparatusId?: string;
  /** Destination label shown on pulsing box */
  destinationLabel?: string;
  /** Destination box size */
  destinationSize?: Vec3Tuple;
  /** Snap threshold distance in lab-local meters */
  snapRadius?: number;
  /** Reaction triggered when this step completes or begins */
  triggerReaction?: boolean;
  /** Auto-advance duration in seconds for heating/reaction steps */
  autoAdvanceSeconds?: number;
  /** Optional flame tint override (e.g. flame test) */
  flameColor?: number;
}

export interface ResultLabelSpec {
  apparatusId: string;
  title: string;
  subtitle: string;
  offsetY?: number;
}

export interface ExperimentConfig {
  id: string;
  number: string;
  name: string;
  categoryLabel: string;
  shortTag: string;
  summary: string;
  apparatus: ApparatusSpec[];
  steps: ExperimentStep[];
  result: {
    headline: string;
    text: string;
    labels: ResultLabelSpec[];
  };
  learn: {
    title: string;
    explanation: string;
    equation: string;
    safetyTip: string;
    observations: string[];
  };
}

export interface ApparatusInstance {
  spec: ApparatusSpec;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  /** Optional dynamic parts for reaction animation */
  powderMesh?: THREE.Mesh;
  liquidMesh?: THREE.Mesh;
  crystalsMesh?: THREE.Mesh;
  flameAnchor?: THREE.Object3D;
  bubbleAnchor?: THREE.Object3D;
  vaporAnchor?: THREE.Object3D;
  matchStick?: THREE.Group;
  /** Animation state */
  placed: boolean;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  homeRotY: number;
  targetRotY: number;
  shakeTimer: number;
  snapAnim?: {
    from: THREE.Vector3;
    to: THREE.Vector3;
    fromRotY: number;
    toRotY: number;
    progress: number;
  };
}

export interface FloatingLabelData {
  id: string;
  kicker: string;
  text: string;
  variant: 'apparatus' | 'destination' | 'result';
  worldPos: THREE.Vector3;
  visible: boolean;
}
