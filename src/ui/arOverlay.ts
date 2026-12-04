import * as THREE from 'three';
import { getNextExperiment } from '../experiments/configs.ts';
import type { ExperimentEngine } from '../experiments/engine.ts';
import type { ExperimentConfig, FloatingLabelData, PlatformMode, ScreenMode } from '../types.ts';
import { labAudio } from '../utils/audio.ts';
import { createAriMascotSvg } from './ariSvg.ts';

export interface AROverlayHandlers {
  onPlaceLab: () => void;
  onPlaceCurrentStep: () => void;
  onNextExperiment: (nextExp: ExperimentConfig) => void;
  onScaleChange: (scale: number) => void;
  onTurnLeft: () => void;
  onTurnRight: () => void;
  onHelpMe: () => void;
  onRestart: () => void;
  onMoveLab: () => void;
  onBackToMenu: () => void;
  onToggleCameraBg: () => Promise<boolean>;
}

const _proj = new THREE.Vector3();
const SVG_NS = 'http://www.w3.org/2000/svg';

interface PooledLabelRecord {
  el: HTMLDivElement;
  cardEl: HTMLDivElement;
  kickerEl: HTMLDivElement;
  textEl: HTMLDivElement;
  lineEl: SVGPolylineElement;
  dotEl: SVGCircleElement;
  x: number;
  y: number;
  ax: number;
  ay: number;
  cardWidth: number;
  side: 'left' | 'right';
  visible: boolean;
  kicker: string;
  text: string;
  variant: FloatingLabelData['variant'];
  seenToken: number;
}

interface ProjectedItem {
  rec: PooledLabelRecord;
  ax: number;
  ay: number;
  targetY: number;
  cardWidth: number;
}

function variantStrokeColor(variant: FloatingLabelData['variant']): string {
  if (variant === 'destination') return '#4ee0b5';
  if (variant === 'result') return '#fbbf24';
  return '#38bdf8';
}

export class AROverlayUI {
  private readonly root: HTMLElement;
  private readonly engine: ExperimentEngine;
  private readonly handlers: AROverlayHandlers;

  private labelsLayer!: HTMLElement;
  private leaderSvg!: SVGSVGElement;
  private surfaceView!: HTMLElement;
  private experimentView!: HTMLElement;
  private leftHudStackEl!: HTMLElement;
  private rightDockStackEl!: HTMLElement;
  private learnModal!: HTMLElement;
  private nextModal!: HTMLElement;

  // Dynamic elements updated cleanly without rebuilding sliders during drag
  private surfaceTitleEl!: HTMLElement;
  private placeLabBtn!: HTMLButtonElement;
  private modeTagEl!: HTMLElement;
  private stepCountEl!: HTMLElement;
  private instructionEl!: HTMLElement;
  private hintEl!: HTMLElement;
  private infoToggleBtn!: HTMLButtonElement;
  private infoChipEl!: HTMLElement;
  private resultCardEl!: HTMLElement;
  private resultHeadlineEl!: HTMLElement;
  private resultTextEl!: HTMLElement;
  private resultEqEl!: HTMLElement;

  // Beginner-friendly primary bottom thumb action + 5s reaction timer bar
  private quickPlaceBtn!: HTMLButtonElement;
  private quickPlaceLabelEl!: HTMLElement;
  private reactionBarWrapEl!: HTMLElement;
  private reactionTimeEl!: HTMLElement;
  private reactionFillEl!: HTMLElement;
  private quickNextBtn!: HTMLButtonElement;

  private scaleSliderEl!: HTMLInputElement;
  private scaleValEl!: HTMLElement;
  private cameraBgBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private muteBtnMobile!: HTMLButtonElement;
  private dockToggleBtn!: HTMLButtonElement;
  private dockPanelEl!: HTMLElement;

  // Learn modal elements
  private learnTitleEl!: HTMLElement;
  private learnExpEl!: HTMLElement;
  private learnEqEl!: HTMLElement;
  private learnObsEl!: HTMLElement;
  private learnSafetyEl!: HTMLElement;

  // Next Practical completion popup elements
  private nextModalKickerEl!: HTMLElement;
  private nextModalHeadlineEl!: HTMLElement;
  private nextModalTextEl!: HTMLElement;
  private nextModalEqEl!: HTMLElement;
  private nextModalGoBtn!: HTMLButtonElement;
  private nextModalTargetExp: ExperimentConfig | null = null;

  private labelPool = new Map<string, PooledLabelRecord>();
  private readonly leftItemsBuf: ProjectedItem[] = [];
  private readonly rightItemsBuf: ProjectedItem[] = [];
  private labelFrameToken = 0;
  private screenMode: ScreenMode = 'menu';
  private platformMode: PlatformMode = 'fallback-3d';
  private surfaceReady = false;
  private dockCollapsed = false;
  private infoVisibleMobile = false;
  private tempWarning = '';
  private warningTimer = 0;
  private lastTimerDisplay = '';

  // Cached safe vertical boundaries so side callout labels never collide with HUD cards
  private leftSafeMinY = 140;
  private leftSafeMaxY = 520;
  private rightSafeMinY = 72;
  private rightSafeMaxY = 440;
  private safeZoneDirty = true;

  constructor(root: HTMLElement, engine: ExperimentEngine, handlers: AROverlayHandlers) {
    this.root = root;
    this.engine = engine;
    this.handlers = handlers;
    this.buildDom();
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <!-- Side-Routed 3D-to-2D CSS Callout Labels + SVG Leader Lines -->
      <div id="floating-labels-layer" class="fixed inset-0 pointer-events-none overflow-hidden z-10">
        <svg id="label-leader-svg" class="absolute inset-0 w-full h-full pointer-events-none"></svg>
      </div>

      <!-- Surface Detection Overlay (WebXR AR) -->
      <div id="surface-view" class="fixed inset-0 h-dvh flex flex-col justify-between safe-area-hud sm:p-5 pointer-events-none hidden z-20">
        <div class="flex justify-between items-start gap-2">
          <div class="lab-panel rounded-2xl px-3 py-2.5 flex items-center gap-2.5 pointer-events-auto max-w-[82%] sm:max-w-sm">
            <div class="shrink-0">${createAriMascotSvg(32)}</div>
            <div class="min-w-0">
              <div class="text-[10px] font-semibold tracking-wider text-[#4ee0b5]">AR PLACEMENT</div>
              <div id="surface-title" class="text-xs sm:text-sm font-semibold text-white leading-snug">Point phone at a flat table…</div>
            </div>
          </div>
          <button
            type="button"
            id="surface-menu-btn"
            class="pointer-events-auto min-h-[44px] px-3.5 py-2 rounded-xl lab-panel text-slate-200 hover:text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0"
          >
            Menu
          </button>
        </div>

        <div class="flex justify-center md:justify-end pb-1">
          <div class="lab-panel rounded-2xl p-3.5 w-full max-w-sm md:max-w-xs flex flex-col gap-2.5 pointer-events-auto">
            <div class="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
              1. Tilt phone down at a bright flat table · 2. Wait for the teal grid · 3. Tap <span class="text-[#4ee0b5] font-semibold">Place Lab</span>
            </div>
            <button
              type="button"
              id="place-lab-btn"
              disabled
              class="min-h-[50px] w-full rounded-xl bg-[#4ee0b5] disabled:bg-slate-700 disabled:text-slate-400 text-[#071824] font-display font-bold text-sm sm:text-base transition-colors active:scale-[0.98]"
            >
              Scanning flat surface…
            </button>
          </div>
        </div>
      </div>

      <!-- Active Experiment Overlay: Compact Phone-First Thumb Layout / Side-Pinned Desktop Rails -->
      <div id="experiment-view" class="fixed inset-0 h-dvh flex flex-col md:flex-row justify-between md:items-stretch safe-area-hud md:p-4 pointer-events-none hidden z-20 touch-none">
        <!-- LEFT SIDE RAIL (Top compact strip on phone) -->
        <div id="left-hud-stack" class="flex flex-col items-start gap-1.5 w-full md:w-[292px] md:shrink-0">
          <div class="flex items-start justify-between gap-1.5 w-full">
            <div class="lab-panel rounded-2xl px-2.5 py-2 sm:p-3 flex-1 min-w-0 pointer-events-auto">
              <div class="flex items-center md:items-start gap-2">
                <div class="shrink-0">${createAriMascotSvg(28)}</div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1.5">
                    <span id="ari-mode-tag" class="text-[9.5px] sm:text-[10.5px] font-semibold tracking-wider text-[#4ee0b5] truncate">THERMAL DECOMPOSITION</span>
                    <span id="ari-step-count" class="font-mono-chem text-[9.5px] sm:text-[10.5px] text-slate-300 shrink-0">1 / 5</span>
                  </div>
                  <div id="ari-instruction" class="font-display text-[13px] sm:text-[14px] font-semibold text-white mt-0.5 leading-snug"></div>
                  <div id="ari-hint" class="hidden md:block text-[11px] text-slate-300 mt-0.5 leading-snug"></div>
                </div>
              </div>
            </div>

            <!-- Mobile-only compact Info & Sound buttons -->
            <div class="flex md:hidden items-center gap-1 shrink-0">
              <button
                type="button"
                id="mobile-info-toggle"
                aria-label="Chemistry note"
                aria-expanded="false"
                class="pointer-events-auto min-h-[44px] min-w-[42px] px-2 flex items-center justify-center rounded-xl lab-panel text-[#4ee0b5] text-xs font-semibold"
              >
                Info
              </button>
              <button
                type="button"
                id="audio-mute-btn-mobile"
                aria-label="Toggle sound"
                class="pointer-events-auto min-h-[44px] min-w-[44px] px-2 flex items-center justify-center rounded-xl lab-panel text-slate-200 hover:text-[#4ee0b5] text-[11px] font-medium"
              >
                Sound
              </button>
            </div>
          </div>

          <!-- Chemistry Info Chip (hidden by default on phone to keep 3D lab huge; always visible on desktop) -->
          <div
            id="info-chip"
            class="hidden md:block lab-panel rounded-xl px-3 py-2 w-full text-left text-[11px] sm:text-[11.5px] text-slate-200 leading-snug pointer-events-auto"
          ></div>

          <!-- Result Summary Card (Desktop side reference when user inspects 3D after popup) -->
          <div id="result-card" class="hidden lab-panel rounded-2xl p-2.5 sm:p-3.5 w-full pointer-events-auto border-[#4ee0b5]/60">
            <div class="text-[10px] font-semibold tracking-wider text-[#4ee0b5]">EXPERIMENT RESULT</div>
            <div id="result-headline" class="font-display font-bold text-xs sm:text-sm text-white mt-0.5"></div>
            <p id="result-text" class="hidden md:block text-[11px] sm:text-xs text-slate-200 mt-1 leading-relaxed"></p>
            <div id="result-eq" class="font-mono-chem text-[11px] sm:text-xs text-[#4ee0b5] mt-1 pt-1 border-t border-slate-700/60"></div>
          </div>
        </div>

        <!-- RIGHT SIDE RAIL (Bottom thumb zone on phone) -->
        <div class="flex flex-col justify-end md:justify-between items-end w-full md:w-[288px] md:shrink-0 gap-1.5">
          <button
            type="button"
            id="audio-mute-btn"
            aria-label="Toggle sound"
            class="hidden md:flex pointer-events-auto min-h-[40px] px-3 items-center justify-center rounded-xl lab-panel text-slate-200 hover:text-[#4ee0b5] text-xs font-medium shrink-0"
          >
            Sound
          </button>

          <div id="right-dock-stack" class="flex flex-col items-stretch md:items-end w-full gap-1.5">
            <!-- Collapsible Extra Controls Panel (Collapsed by default on mobile!) -->
            <div id="dock-panel" class="lab-panel rounded-2xl p-2.5 w-full flex flex-col gap-2 pointer-events-auto">
              <!-- Table size slider -->
              <label class="flex items-center gap-2 w-full min-h-[34px]" for="table-size-slider">
                <span class="text-[11px] font-medium text-slate-300 whitespace-nowrap">Size</span>
                <input
                  id="table-size-slider"
                  type="range"
                  min="50"
                  max="250"
                  step="5"
                  value="100"
                  class="lab-slider flex-1"
                />
                <span id="table-size-val" class="font-mono-chem text-[11px] text-[#4ee0b5] w-9 text-right">100%</span>
              </label>

              <!-- Turn & Camera BG row -->
              <div class="grid grid-cols-3 gap-1.5 w-full">
                <button
                  type="button"
                  id="turn-left-btn"
                  class="min-h-[42px] px-1.5 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-[11px] font-medium text-slate-100 whitespace-nowrap"
                >
                  Turn left
                </button>
                <button
                  type="button"
                  id="turn-right-btn"
                  class="min-h-[42px] px-1.5 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-[11px] font-medium text-slate-100 whitespace-nowrap"
                >
                  Turn right
                </button>
                <button
                  type="button"
                  id="camera-bg-btn"
                  class="min-h-[42px] px-1.5 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-sky-400/40 text-[11px] font-medium text-sky-200 whitespace-nowrap"
                >
                  Camera BG
                </button>
              </div>

              <!-- Secondary Actions row -->
              <div class="grid grid-cols-5 md:grid-cols-3 gap-1.5 w-full">
                <button type="button" id="btn-help" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-[#4ee0b5]/15 hover:bg-[#4ee0b5]/25 border border-[#4ee0b5]/45 text-[#4ee0b5] text-[10.5px] sm:text-[11px] font-semibold whitespace-nowrap">Help me</button>
                <button type="button" id="btn-learn" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Learn</button>
                <button type="button" id="btn-restart" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Restart</button>
                <button type="button" id="btn-move" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Move lab</button>
                <button type="button" id="btn-menu" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Menu</button>
              </div>
            </div>

            <!-- Live 5-Second Reaction Countdown Bar (shown during observation/heating step) -->
            <div id="reaction-bar-wrap" class="hidden lab-panel rounded-2xl px-3.5 py-2.5 w-full pointer-events-auto border-amber-400/45">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-display font-semibold text-white">Reaction in progress…</span>
                <span id="reaction-time-label" class="font-mono-chem font-semibold text-[#4ee0b5]">5.0s</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden mt-1.5">
                <div id="reaction-bar-fill" class="h-full rounded-full bg-gradient-to-r from-[#4ee0b5] to-amber-300 transition-[width] duration-75" style="width: 0%"></div>
              </div>
            </div>

            <!-- Primary One-Tap Beginner Thumb Row (Always easy to reach!) -->
            <div class="flex items-center gap-1.5 w-full pointer-events-auto">
              <!-- Easy One-Tap Place Button (for drag steps) -->
              <button
                type="button"
                id="quick-place-btn"
                class="flex-1 min-h-[48px] px-3 py-2 rounded-2xl bg-[#4ee0b5] hover:bg-[#3fd0a5] active:scale-[0.98] text-[#071824] font-display font-bold text-xs sm:text-sm shadow-lg shadow-[#4ee0b5]/25 transition-transform flex flex-col items-center justify-center leading-tight"
              >
                <span id="quick-place-label" class="truncate max-w-full">Tap to Place</span>
                <span class="text-[9.5px] font-sans font-medium text-[#071824]/75">or drag / tap object</span>
              </button>

              <!-- Quick Next Practical Button (shown after completion if popup was closed) -->
              <button
                type="button"
                id="quick-next-btn"
                class="hidden flex-1 min-h-[48px] px-3 py-2 rounded-2xl bg-[#4ee0b5] hover:bg-[#3fd0a5] active:scale-[0.98] text-[#071824] font-display font-bold text-xs sm:text-sm shadow-lg shadow-[#4ee0b5]/25 transition-transform truncate"
              >
                Next Practical →
              </button>

              <!-- Quick Controls Dock Toggle -->
              <button
                type="button"
                id="dock-toggle-btn"
                aria-expanded="false"
                class="min-h-[48px] px-3 sm:px-3.5 py-2 rounded-2xl lab-panel text-[11px] sm:text-xs font-semibold text-slate-100 hover:text-[#4ee0b5] whitespace-nowrap shrink-0 transition-colors"
              >
                Controls
              </button>

              <!-- Quick Menu button on mobile when dock is collapsed -->
              <button
                type="button"
                id="quick-menu-btn"
                class="md:hidden min-h-[48px] px-3 py-2 rounded-2xl lab-panel text-[11px] font-medium text-slate-200 hover:text-white whitespace-nowrap shrink-0"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Next Practical Popup Modal (Auto-appears after 5-second reaction completes!) -->
      <div id="next-modal" class="fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-3 sm:p-4 hidden pointer-events-auto">
        <div class="lab-modal-pop lab-panel rounded-3xl p-4 sm:p-6 w-full max-w-md flex flex-col gap-3.5 border-[#4ee0b5]/55">
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="shrink-0">${createAriMascotSvg(38)}</div>
              <div class="min-w-0">
                <div id="next-modal-kicker" class="text-[10.5px] font-semibold tracking-wider text-[#4ee0b5]">PRACTICAL COMPLETE · 5s REACTION DONE</div>
                <h2 id="next-modal-headline" class="font-display text-base sm:text-lg font-bold text-white leading-snug mt-0.5"></h2>
              </div>
            </div>
            <button
              type="button"
              id="next-modal-close"
              aria-label="Inspect 3D scene"
              class="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800/85 text-slate-300 hover:text-white text-sm font-semibold shrink-0"
            >
              ✕
            </button>
          </div>

          <p id="next-modal-text" class="text-xs sm:text-sm text-slate-200 leading-relaxed"></p>

          <div class="rounded-xl bg-[#091523] border border-[#4ee0b5]/30 px-3.5 py-2.5">
            <div class="text-[10px] tracking-wider text-slate-400">Chemical Equation</div>
            <div id="next-modal-eq" class="font-mono-chem text-xs sm:text-sm text-[#4ee0b5] font-semibold mt-0.5"></div>
          </div>

          <!-- Primary Next Button -->
          <button
            type="button"
            id="next-modal-go-btn"
            class="min-h-[50px] w-full px-4 py-3 rounded-2xl bg-[#4ee0b5] hover:bg-[#3fd0a5] active:scale-[0.98] text-[#071824] font-display font-bold text-sm sm:text-base shadow-lg shadow-[#4ee0b5]/25 transition-transform"
          >
            Next Practical →
          </button>

          <!-- Secondary Row -->
          <div class="grid grid-cols-3 gap-2">
            <button
              type="button"
              id="next-modal-repeat"
              class="min-h-[44px] px-2 py-2 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-xs font-medium"
            >
              Repeat
            </button>
            <button
              type="button"
              id="next-modal-learn"
              class="min-h-[44px] px-2 py-2 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-xs font-medium"
            >
              Learn
            </button>
            <button
              type="button"
              id="next-modal-inspect"
              class="min-h-[44px] px-2 py-2 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-xs font-medium"
            >
              View 3D
            </button>
          </div>
        </div>
      </div>

      <!-- Learn Science Explanation Modal -->
      <div id="learn-modal" class="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 hidden pointer-events-auto">
        <div class="lab-modal-pop lab-panel rounded-3xl p-5 sm:p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto flex flex-col gap-4 border-[#4ee0b5]/40">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="text-xs font-semibold tracking-wider text-[#4ee0b5]">CHEMISTRY EXPLANATION</div>
              <h2 id="learn-title" class="font-display text-xl font-bold text-white mt-0.5"></h2>
            </div>
            <button type="button" id="learn-close-top" class="min-h-[44px] min-w-[44px] rounded-xl bg-slate-800/80 text-slate-200 hover:text-white text-sm font-semibold">✕</button>
          </div>

          <div class="rounded-xl bg-[#091523] border border-[#4ee0b5]/30 px-4 py-3">
            <div class="text-[11px] uppercase tracking-wider text-slate-400">Balanced Equation</div>
            <div id="learn-eq" class="font-mono-chem text-sm sm:text-base text-[#4ee0b5] font-semibold mt-1"></div>
          </div>

          <div>
            <div class="text-xs font-semibold text-slate-300 mb-1">How it works</div>
            <p id="learn-exp" class="text-sm text-slate-200 leading-relaxed"></p>
          </div>

          <div>
            <div class="text-xs font-semibold text-slate-300 mb-1">Key Observations</div>
            <ul id="learn-obs" class="list-disc list-inside text-sm text-slate-200 space-y-1"></ul>
          </div>

          <div class="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-2.5 text-xs text-amber-100">
            <span class="font-semibold">Lab Safety: </span><span id="learn-safety"></span>
          </div>

          <button type="button" id="learn-close-btn" class="min-h-[46px] w-full rounded-xl bg-[#4ee0b5] text-[#071824] font-display font-bold text-sm">
            Back to practical
          </button>
        </div>
      </div>
    `;

    this.labelsLayer = this.root.querySelector('#floating-labels-layer')!;
    this.leaderSvg = this.root.querySelector('#label-leader-svg')!;
    this.surfaceView = this.root.querySelector('#surface-view')!;
    this.experimentView = this.root.querySelector('#experiment-view')!;
    this.leftHudStackEl = this.root.querySelector('#left-hud-stack')!;
    this.rightDockStackEl = this.root.querySelector('#right-dock-stack')!;
    this.learnModal = this.root.querySelector('#learn-modal')!;
    this.nextModal = this.root.querySelector('#next-modal')!;

    this.surfaceTitleEl = this.root.querySelector('#surface-title')!;
    this.placeLabBtn = this.root.querySelector('#place-lab-btn')!;
    this.modeTagEl = this.root.querySelector('#ari-mode-tag')!;
    this.stepCountEl = this.root.querySelector('#ari-step-count')!;
    this.instructionEl = this.root.querySelector('#ari-instruction')!;
    this.hintEl = this.root.querySelector('#ari-hint')!;
    this.infoToggleBtn = this.root.querySelector('#mobile-info-toggle')!;
    this.infoChipEl = this.root.querySelector('#info-chip')!;
    this.resultCardEl = this.root.querySelector('#result-card')!;
    this.resultHeadlineEl = this.root.querySelector('#result-headline')!;
    this.resultTextEl = this.root.querySelector('#result-text')!;
    this.resultEqEl = this.root.querySelector('#result-eq')!;

    this.quickPlaceBtn = this.root.querySelector('#quick-place-btn')!;
    this.quickPlaceLabelEl = this.root.querySelector('#quick-place-label')!;
    this.reactionBarWrapEl = this.root.querySelector('#reaction-bar-wrap')!;
    this.reactionTimeEl = this.root.querySelector('#reaction-time-label')!;
    this.reactionFillEl = this.root.querySelector('#reaction-bar-fill')!;
    this.quickNextBtn = this.root.querySelector('#quick-next-btn')!;

    this.scaleSliderEl = this.root.querySelector('#table-size-slider')!;
    this.scaleValEl = this.root.querySelector('#table-size-val')!;
    this.cameraBgBtn = this.root.querySelector('#camera-bg-btn')!;
    this.muteBtn = this.root.querySelector('#audio-mute-btn')!;
    this.muteBtnMobile = this.root.querySelector('#audio-mute-btn-mobile')!;
    this.dockToggleBtn = this.root.querySelector('#dock-toggle-btn')!;
    this.dockPanelEl = this.root.querySelector('#dock-panel')!;

    this.learnTitleEl = this.root.querySelector('#learn-title')!;
    this.learnExpEl = this.root.querySelector('#learn-exp')!;
    this.learnEqEl = this.root.querySelector('#learn-eq')!;
    this.learnObsEl = this.root.querySelector('#learn-obs')!;
    this.learnSafetyEl = this.root.querySelector('#learn-safety')!;

    this.nextModalKickerEl = this.root.querySelector('#next-modal-kicker')!;
    this.nextModalHeadlineEl = this.root.querySelector('#next-modal-headline')!;
    this.nextModalTextEl = this.root.querySelector('#next-modal-text')!;
    this.nextModalEqEl = this.root.querySelector('#next-modal-eq')!;
    this.nextModalGoBtn = this.root.querySelector('#next-modal-go-btn')!;

    this.bindEvents();
    this.setDockCollapsed(window.innerWidth < 768);
  }

  private bindEvents(): void {
    this.placeLabBtn.addEventListener('click', () => this.handlers.onPlaceLab());
    this.root.querySelector('#surface-menu-btn')?.addEventListener('click', () => this.handlers.onBackToMenu());

    this.quickPlaceBtn.addEventListener('click', () => {
      this.handlers.onPlaceCurrentStep();
    });

    this.quickNextBtn.addEventListener('click', () => {
      const cfg = this.engine.getConfig();
      if (cfg) {
        labAudio.playTap();
        this.showNextPopup(cfg);
      }
    });

    this.infoToggleBtn.addEventListener('click', () => {
      labAudio.playTap();
      this.infoVisibleMobile = !this.infoVisibleMobile;
      this.infoChipEl.classList.toggle('hidden', !this.infoVisibleMobile);
      this.infoToggleBtn.setAttribute('aria-expanded', String(this.infoVisibleMobile));
      this.infoToggleBtn.classList.toggle('bg-[#4ee0b5]/20', this.infoVisibleMobile);
      this.safeZoneDirty = true;
    });

    this.dockToggleBtn.addEventListener('click', () => {
      labAudio.playTap();
      this.setDockCollapsed(!this.dockCollapsed);
    });

    this.root.querySelector('#quick-menu-btn')?.addEventListener('click', () => {
      this.closeNextPopup();
      this.handlers.onBackToMenu();
    });

    this.scaleSliderEl.addEventListener('input', () => {
      const pct = Number(this.scaleSliderEl.value);
      this.scaleValEl.textContent = `${pct}%`;
      this.handlers.onScaleChange(pct / 100);
    });

    this.root.querySelector('#turn-left-btn')?.addEventListener('click', () => this.handlers.onTurnLeft());
    this.root.querySelector('#turn-right-btn')?.addEventListener('click', () => this.handlers.onTurnRight());

    this.cameraBgBtn.addEventListener('click', async () => {
      const active = await this.handlers.onToggleCameraBg();
      this.cameraBgBtn.textContent = active ? '3D Table' : 'Camera BG';
      this.cameraBgBtn.classList.toggle('border-[#4ee0b5]', active);
    });

    const toggleAudio = () => {
      const next = !labAudio.isMuted();
      labAudio.setMuted(next);
      const label = next ? 'Muted' : 'Sound';
      this.muteBtn.textContent = label;
      this.muteBtnMobile.textContent = label;
    };
    this.muteBtn.addEventListener('click', toggleAudio);
    this.muteBtnMobile.addEventListener('click', toggleAudio);

    this.root.querySelector('#btn-help')?.addEventListener('click', () => this.handlers.onHelpMe());
    this.root.querySelector('#btn-learn')?.addEventListener('click', () => this.openLearnModal());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => {
      this.closeNextPopup();
      this.handlers.onRestart();
    });
    this.root.querySelector('#btn-move')?.addEventListener('click', () => {
      this.closeNextPopup();
      this.handlers.onMoveLab();
    });
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => {
      this.closeNextPopup();
      this.handlers.onBackToMenu();
    });

    // Next practical popup buttons
    this.nextModalGoBtn.addEventListener('click', () => {
      if (!this.nextModalTargetExp) return;
      const target = this.nextModalTargetExp;
      labAudio.playTap();
      this.closeNextPopup();
      this.handlers.onNextExperiment(target);
    });

    this.root.querySelector('#next-modal-repeat')?.addEventListener('click', () => {
      labAudio.playTap();
      this.closeNextPopup();
      this.handlers.onRestart();
    });

    this.root.querySelector('#next-modal-learn')?.addEventListener('click', () => {
      this.closeNextPopup();
      this.openLearnModal();
    });

    const inspectHandler = () => {
      labAudio.playTap();
      this.closeNextPopup();
    };
    this.root.querySelector('#next-modal-inspect')?.addEventListener('click', inspectHandler);
    this.root.querySelector('#next-modal-close')?.addEventListener('click', inspectHandler);

    this.root.querySelector('#learn-close-top')?.addEventListener('click', () => this.closeLearnModal());
    this.root.querySelector('#learn-close-btn')?.addEventListener('click', () => this.closeLearnModal());

    window.addEventListener('resize', () => {
      this.safeZoneDirty = true;
    });
  }

  private refreshSafeZones(width: number, height: number): void {
    this.safeZoneDirty = false;
    const isDesktop = width >= 768;
    const leftRect = this.leftHudStackEl.getBoundingClientRect();
    const rightRect = this.rightDockStackEl.getBoundingClientRect();

    const leftHudBottom = leftRect.height > 0 ? leftRect.bottom : 110;
    const rightDockTop = rightRect.height > 0 ? rightRect.top : height - 110;

    if (isDesktop) {
      this.leftSafeMinY = Math.min(leftHudBottom + 24, height - 90);
      this.leftSafeMaxY = height - 28;
      this.rightSafeMinY = 76;
      this.rightSafeMaxY = Math.max(120, rightDockTop - 24);
    } else {
      this.leftSafeMinY = Math.min(leftHudBottom + 16, height - 120);
      this.leftSafeMaxY = Math.max(this.leftSafeMinY + 46, rightDockTop - 18);
      this.rightSafeMinY = this.leftSafeMinY;
      this.rightSafeMaxY = this.leftSafeMaxY;
    }

    for (const rec of this.labelPool.values()) {
      const w = rec.cardEl.offsetWidth;
      if (w > 0) rec.cardWidth = w;
    }
  }

  private setDockCollapsed(collapsed: boolean): void {
    this.dockCollapsed = collapsed;
    this.dockPanelEl.classList.toggle('hidden', collapsed);
    this.dockToggleBtn.textContent = collapsed ? 'Controls' : 'Hide';
    this.dockToggleBtn.setAttribute('aria-expanded', String(!collapsed));
    this.dockToggleBtn.classList.toggle('border-[#4ee0b5]/60', !collapsed);
    this.dockToggleBtn.classList.toggle('text-[#4ee0b5]', !collapsed);
    this.safeZoneDirty = true;
  }

  public setMode(screen: ScreenMode, platform: PlatformMode): void {
    this.screenMode = screen;
    this.platformMode = platform;

    if (screen === 'menu') {
      this.closeNextPopup();
      this.root.classList.add('hidden');
      this.surfaceView.classList.add('hidden');
      this.experimentView.classList.add('hidden');
      this.clearLabels();
      return;
    }

    this.root.classList.remove('hidden');
    this.surfaceView.classList.toggle('hidden', screen !== 'surface');
    this.experimentView.classList.toggle('hidden', screen !== 'experiment');
    this.cameraBgBtn.classList.toggle('hidden', platform === 'webxr-ar');
    this.safeZoneDirty = true;

    this.syncExperimentUI();
  }

  public setSurfaceReady(ready: boolean): void {
    this.surfaceReady = ready;
    this.placeLabBtn.disabled = !ready;
    this.placeLabBtn.textContent = ready ? 'Place Lab Here' : 'Scanning flat surface…';
    this.surfaceTitleEl.textContent = ready
      ? 'Surface ready — tap Place Lab'
      : 'Point phone at a flat table…';
  }

  public resetSlider(): void {
    this.scaleSliderEl.value = '100';
    this.scaleValEl.textContent = '100%';
    this.cameraBgBtn.textContent = 'Camera BG';
    this.cameraBgBtn.classList.remove('border-[#4ee0b5]');
    // Keep controls collapsed by default on mobile phones so the 3D table is completely clear
    this.setDockCollapsed(window.innerWidth < 768);
    this.infoVisibleMobile = false;
    this.infoChipEl.classList.add('hidden');
    this.infoToggleBtn.setAttribute('aria-expanded', 'false');
    this.infoToggleBtn.classList.remove('bg-[#4ee0b5]/20');
    this.closeNextPopup();
    this.safeZoneDirty = true;
  }

  public showWarningHint(message: string): void {
    this.tempWarning = message;
    if (this.warningTimer) window.clearTimeout(this.warningTimer);
    this.syncExperimentUI();
    this.warningTimer = window.setTimeout(() => {
      this.tempWarning = '';
      this.syncExperimentUI();
    }, 2600);
  }

  public updateReactionCountdown(progress: number, remainingSeconds: number, _totalSeconds: number): void {
    const pct = Math.min(100, Math.max(0, progress * 100));
    this.reactionFillEl.style.width = `${pct.toFixed(1)}%`;
    const display = remainingSeconds > 0.05 ? `${remainingSeconds.toFixed(1)}s` : 'Done!';
    if (display !== this.lastTimerDisplay) {
      this.lastTimerDisplay = display;
      this.reactionTimeEl.textContent = display;
    }
  }

  public showNextPopup(completedExp: ExperimentConfig): void {
    const nextExp = getNextExperiment(completedExp.id);
    this.nextModalTargetExp = nextExp;
    this.nextModalKickerEl.textContent = `${completedExp.number} ${completedExp.name.toUpperCase()} · COMPLETE`;
    this.nextModalHeadlineEl.textContent = completedExp.result.headline;
    this.nextModalTextEl.textContent = completedExp.result.text;
    this.nextModalEqEl.textContent = completedExp.learn.equation;
    this.nextModalGoBtn.textContent = `Next: ${nextExp.number} ${nextExp.name} →`;
    this.nextModal.classList.remove('hidden');
  }

  public closeNextPopup(): void {
    this.nextModal.classList.add('hidden');
  }

  public syncExperimentUI(): void {
    if (this.screenMode !== 'experiment') return;
    const cfg = this.engine.getConfig();
    if (!cfg) return;

    const modeSuffix = this.platformMode === 'webxr-ar' ? 'AR' : '3D';
    this.modeTagEl.textContent = `${cfg.number} ${cfg.name.toUpperCase()} · ${modeSuffix}`;

    const total = cfg.steps.length;
    const idx = Math.min(this.engine.getStepIndex() + 1, total);
    this.stepCountEl.textContent = this.engine.isCompleted() ? 'Done' : `${idx} / ${total}`;

    const step = this.engine.getCurrentStep();
    if (this.engine.isCompleted()) {
      this.instructionEl.textContent = 'Practical complete!';
      this.hintEl.textContent = 'Tap Next Practical to continue, or inspect the 3D result.';
      this.hintEl.classList.remove('text-amber-300');
      this.hintEl.classList.add('text-slate-300');
      this.infoChipEl.classList.add('hidden', 'md:hidden');
      this.infoToggleBtn.classList.add('hidden');
      this.resultCardEl.classList.remove('hidden');
      this.resultHeadlineEl.textContent = cfg.result.headline;
      this.resultTextEl.textContent = cfg.result.text;
      this.resultEqEl.textContent = cfg.learn.equation;

      this.quickPlaceBtn.classList.add('hidden');
      this.reactionBarWrapEl.classList.add('hidden');
      const nextExp = getNextExperiment(cfg.id);
      this.quickNextBtn.textContent = `Next: ${nextExp.name} →`;
      this.quickNextBtn.classList.remove('hidden');
    } else if (step) {
      this.infoToggleBtn.classList.remove('hidden');
      this.infoChipEl.classList.remove('md:hidden');
      this.infoChipEl.classList.add('md:block');
      this.infoChipEl.classList.toggle('hidden', !this.infoVisibleMobile);
      this.infoChipEl.textContent = step.chemistryInfo;
      this.resultCardEl.classList.add('hidden');

      this.instructionEl.textContent = this.tempWarning ? this.tempWarning : step.instruction;
      this.instructionEl.classList.toggle('text-amber-300', Boolean(this.tempWarning));
      this.instructionEl.classList.toggle('text-white', !this.tempWarning);
      this.hintEl.textContent = this.tempWarning ? this.tempWarning : step.hint;
      this.hintEl.classList.toggle('text-amber-300', Boolean(this.tempWarning));
      this.hintEl.classList.toggle('text-slate-300', !this.tempWarning);

      this.quickNextBtn.classList.add('hidden');

      if (step.dragApparatusId) {
        const inst = this.engine.getApparatusInstance(step.dragApparatusId);
        const itemLabel = inst?.spec.label ?? 'Item';
        const isMatch = inst?.spec.kind === 'matchbox';
        this.quickPlaceLabelEl.textContent = isMatch ? `Light Lamp (${itemLabel})` : `Place ${itemLabel}`;
        this.quickPlaceBtn.classList.remove('hidden');
        this.reactionBarWrapEl.classList.add('hidden');
      } else if (step.autoAdvanceSeconds) {
        this.quickPlaceBtn.classList.add('hidden');
        this.reactionBarWrapEl.classList.remove('hidden');
        this.lastTimerDisplay = '';
        this.updateReactionCountdown(
          this.engine.getReactionProgress(),
          step.autoAdvanceSeconds * (1 - this.engine.getReactionProgress()),
          step.autoAdvanceSeconds
        );
      } else {
        this.quickPlaceBtn.classList.add('hidden');
        this.reactionBarWrapEl.classList.add('hidden');
      }
    }
    this.safeZoneDirty = true;
  }

  public openLearnModal(): void {
    const cfg = this.engine.getConfig();
    if (!cfg) return;
    labAudio.playTap();
    this.learnTitleEl.textContent = cfg.learn.title;
    this.learnEqEl.textContent = cfg.learn.equation;
    this.learnExpEl.textContent = cfg.learn.explanation;
    this.learnSafetyEl.textContent = cfg.learn.safetyTip;
    this.learnObsEl.innerHTML = cfg.learn.observations
      .map((o) => `<li>${o}</li>`)
      .join('');
    this.learnModal.classList.remove('hidden');
  }

  public closeLearnModal(): void {
    labAudio.playTap();
    this.learnModal.classList.add('hidden');
  }

  private clearLabels(): void {
    for (const rec of this.labelPool.values()) {
      rec.el.remove();
      rec.lineEl.remove();
      rec.dotEl.remove();
    }
    this.labelPool.clear();
  }

  private layoutSideColumn(
    items: ProjectedItem[],
    side: 'left' | 'right',
    minY: number,
    maxY: number,
    width: number
  ): void {
    if (items.length === 0) return;

    items.sort((a, b) => a.ay - b.ay);
    const gap = width >= 640 ? 48 : 38;

    let prevY = minY - gap;
    for (let i = 0; i < items.length; i++) {
      const desired = Math.max(minY, Math.min(maxY, items[i].ay));
      const placed = Math.max(desired, prevY + gap);
      items[i].targetY = placed;
      prevY = placed;
    }

    const overflow = items[items.length - 1].targetY - maxY;
    if (overflow > 0) {
      let nextCeiling = maxY;
      for (let i = items.length - 1; i >= 0; i--) {
        items[i].targetY = Math.max(minY, Math.min(items[i].targetY, nextCeiling));
        nextCeiling = items[i].targetY - gap;
      }
    }

    const edgeMargin = width >= 640 ? 16 : 6;
    const cardAnchorX = side === 'left' ? edgeMargin : width - edgeMargin;

    for (let i = 0; i < items.length; i++) {
      const { rec, ax, ay, targetY, cardWidth } = items[i];
      if (!rec.visible) {
        rec.visible = true;
        rec.el.style.opacity = '1';
        rec.lineEl.style.opacity = '0.82';
        rec.dotEl.style.opacity = '1';
      }

      if (rec.side !== side) {
        rec.side = side;
        rec.cardEl.classList.toggle('is-left', side === 'left');
        rec.cardEl.classList.toggle('is-right', side === 'right');
      }

      const movedCard = Math.abs(cardAnchorX - rec.x) > 0.4 || Math.abs(targetY - rec.y) > 0.4;
      const movedDot = Math.abs(ax - rec.ax) > 0.4 || Math.abs(ay - rec.ay) > 0.4;

      if (movedCard) {
        rec.x = cardAnchorX;
        rec.y = targetY;
        rec.el.style.transform = `translate3d(${cardAnchorX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0)`;
      }

      if (movedCard || movedDot) {
        rec.ax = ax;
        rec.ay = ay;
        const innerEdgeX = side === 'left' ? cardAnchorX + cardWidth + 3 : cardAnchorX - cardWidth - 3;
        const elbowLen = width >= 640 ? 18 : 10;
        const elbowX = side === 'left' ? Math.min(ax, innerEdgeX + elbowLen) : Math.max(ax, innerEdgeX - elbowLen);
        rec.lineEl.setAttribute(
          'points',
          `${innerEdgeX.toFixed(1)},${targetY.toFixed(1)} ${elbowX.toFixed(1)},${targetY.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)}`
        );
        rec.dotEl.setAttribute('cx', ax.toFixed(1));
        rec.dotEl.setAttribute('cy', ay.toFixed(1));
      }
    }
  }

  public updateFloatingLabels(
    labels: FloatingLabelData[],
    camera: THREE.Camera,
    width: number,
    height: number
  ): void {
    if (this.safeZoneDirty) {
      this.refreshSafeZones(width, height);
    }

    const token = ++this.labelFrameToken;
    this.leftItemsBuf.length = 0;
    this.rightItemsBuf.length = 0;

    for (let i = 0; i < labels.length; i++) {
      const lbl = labels[i];
      let rec = this.labelPool.get(lbl.id);
      if (!rec) {
        const wrapper = document.createElement('div');
        wrapper.className = 'floating-label-3d';
        wrapper.style.opacity = '0';

        const card = document.createElement('div');
        card.className = `floating-label-card is-left ${
          lbl.variant === 'destination'
            ? 'is-destination'
            : lbl.variant === 'result'
              ? 'is-result'
              : ''
        }`;

        const kickerEl = document.createElement('div');
        kickerEl.className = `text-[7.5px] sm:text-[9px] font-semibold tracking-wider truncate ${
          lbl.variant === 'destination'
            ? 'text-[#4ee0b5]'
            : lbl.variant === 'result'
              ? 'text-amber-300'
              : 'text-sky-300'
        }`;
        kickerEl.textContent = lbl.kicker;

        const textEl = document.createElement('div');
        textEl.className = 'text-[9.5px] sm:text-[11px] font-semibold leading-tight break-words';
        textEl.textContent = lbl.text;

        card.appendChild(kickerEl);
        card.appendChild(textEl);
        wrapper.appendChild(card);
        this.labelsLayer.appendChild(wrapper);

        const strokeColor = variantStrokeColor(lbl.variant);
        const lineEl = document.createElementNS(SVG_NS, 'polyline');
        lineEl.setAttribute('fill', 'none');
        lineEl.setAttribute('stroke', strokeColor);
        lineEl.setAttribute('stroke-width', '1.3');
        lineEl.setAttribute('stroke-dasharray', lbl.variant === 'destination' ? '4 3' : 'none');
        lineEl.style.opacity = '0';
        this.leaderSvg.appendChild(lineEl);

        const dotEl = document.createElementNS(SVG_NS, 'circle');
        dotEl.setAttribute('r', '3.2');
        dotEl.setAttribute('fill', strokeColor);
        dotEl.setAttribute('stroke', '#091523');
        dotEl.setAttribute('stroke-width', '1.4');
        dotEl.style.opacity = '0';
        this.leaderSvg.appendChild(dotEl);

        rec = {
          el: wrapper,
          cardEl: card,
          kickerEl,
          textEl,
          lineEl,
          dotEl,
          x: -9999,
          y: -9999,
          ax: -9999,
          ay: -9999,
          cardWidth: card.offsetWidth || (width >= 640 ? 140 : 84),
          side: 'left',
          visible: false,
          kicker: lbl.kicker,
          text: lbl.text,
          variant: lbl.variant,
          seenToken: token,
        };
        this.labelPool.set(lbl.id, rec);
      } else {
        rec.seenToken = token;
        if (rec.kicker !== lbl.kicker) {
          rec.kicker = lbl.kicker;
          rec.kickerEl.textContent = lbl.kicker;
        }
        if (rec.text !== lbl.text) {
          rec.text = lbl.text;
          rec.textEl.textContent = lbl.text;
          rec.cardWidth = rec.cardEl.offsetWidth || rec.cardWidth;
        }
      }

      _proj.copy(lbl.worldPos).project(camera);
      const inFront = _proj.z < 1 && _proj.z > -1;
      if (!inFront) {
        if (rec.visible) {
          rec.visible = false;
          rec.el.style.opacity = '0';
          rec.lineEl.style.opacity = '0';
          rec.dotEl.style.opacity = '0';
        }
        continue;
      }

      const ax = THREE.MathUtils.clamp((_proj.x * 0.5 + 0.5) * width, 20, width - 20);
      const ay = THREE.MathUtils.clamp((-_proj.y * 0.5 + 0.5) * height, 20, height - 20);

      const item: ProjectedItem = { rec, ax, ay, targetY: ay, cardWidth: rec.cardWidth };
      if (ax < width * 0.5) {
        this.leftItemsBuf.push(item);
      } else {
        this.rightItemsBuf.push(item);
      }
    }

    this.layoutSideColumn(this.leftItemsBuf, 'left', this.leftSafeMinY, this.leftSafeMaxY, width);
    this.layoutSideColumn(this.rightItemsBuf, 'right', this.rightSafeMinY, this.rightSafeMaxY, width);

    for (const [id, rec] of this.labelPool.entries()) {
      if (rec.seenToken !== token) {
        rec.el.remove();
        rec.lineEl.remove();
        rec.dotEl.remove();
        this.labelPool.delete(id);
      }
    }
  }
}
