import * as THREE from 'three';
import type { ExperimentEngine } from '../experiments/engine.ts';
import type { FloatingLabelData, PlatformMode, ScreenMode } from '../types.ts';
import { labAudio } from '../utils/audio.ts';
import { createAriMascotSvg } from './ariSvg.ts';

export interface AROverlayHandlers {
  onPlaceLab: () => void;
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

  // Dynamic elements updated cleanly without rebuilding sliders during drag
  private surfaceTitleEl!: HTMLElement;
  private placeLabBtn!: HTMLButtonElement;
  private modeTagEl!: HTMLElement;
  private stepCountEl!: HTMLElement;
  private instructionEl!: HTMLElement;
  private hintEl!: HTMLElement;
  private infoChipEl!: HTMLElement;
  private resultCardEl!: HTMLElement;
  private resultHeadlineEl!: HTMLElement;
  private resultTextEl!: HTMLElement;
  private resultEqEl!: HTMLElement;
  private scaleSliderEl!: HTMLInputElement;
  private scaleValEl!: HTMLElement;
  private cameraBgBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private dockToggleBtn!: HTMLButtonElement;
  private dockPanelEl!: HTMLElement;

  private learnTitleEl!: HTMLElement;
  private learnExpEl!: HTMLElement;
  private learnEqEl!: HTMLElement;
  private learnObsEl!: HTMLElement;
  private learnSafetyEl!: HTMLElement;

  private labelPool = new Map<string, PooledLabelRecord>();
  private readonly leftItemsBuf: ProjectedItem[] = [];
  private readonly rightItemsBuf: ProjectedItem[] = [];
  private labelFrameToken = 0;
  private screenMode: ScreenMode = 'menu';
  private platformMode: PlatformMode = 'fallback-3d';
  private surfaceReady = false;
  private dockCollapsed = false;
  private infoExpanded = false;
  private tempWarning = '';
  private warningTimer = 0;

  // Cached safe vertical boundaries so side callout labels never collide with side HUD cards
  private leftSafeMinY = 170;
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
        <div class="flex justify-between items-start gap-2.5">
          <div class="lab-panel rounded-2xl px-3.5 py-2.5 flex items-center gap-3 pointer-events-auto max-w-xs sm:max-w-sm">
            <div class="shrink-0">${createAriMascotSvg(36)}</div>
            <div>
              <div class="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#4ee0b5]">SURFACE DETECTION / AR</div>
              <div id="surface-title" class="text-xs sm:text-sm font-semibold text-white">Move phone slowly over a flat table…</div>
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

        <div class="flex justify-end pb-1">
          <div class="lab-panel rounded-2xl p-3.5 w-full max-w-xs flex flex-col gap-2.5 pointer-events-auto text-left">
            <p class="text-xs text-slate-300">Point at a well-lit tabletop until the teal grid locks onto the surface.</p>
            <button
              type="button"
              id="place-lab-btn"
              disabled
              class="min-h-[46px] w-full rounded-xl bg-[#4ee0b5] disabled:bg-slate-700 disabled:text-slate-400 text-[#071824] font-display font-bold text-sm transition-colors"
            >
              Scanning flat surface…
            </button>
          </div>
        </div>
      </div>

      <!-- Active Experiment Overlay: Side-Pinned HUD leaving central 3D scene 100% open -->
      <div id="experiment-view" class="fixed inset-0 h-dvh flex flex-col md:flex-row justify-between md:items-stretch safe-area-hud md:p-4 pointer-events-none hidden z-20 touch-none">
        <!-- LEFT SIDE RAIL: Ari Instruction + Chemistry Note + Result -->
        <div id="left-hud-stack" class="flex flex-col items-start gap-1.5 w-full md:w-[292px] md:shrink-0">
          <div class="flex items-start justify-between gap-2 w-full">
            <div class="lab-panel rounded-2xl p-2.5 sm:p-3 flex-1 min-w-0 pointer-events-auto">
              <div class="flex items-start gap-2">
                <div class="shrink-0 pt-0.5">${createAriMascotSvg(30)}</div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1.5">
                    <span id="ari-mode-tag" class="text-[9.5px] sm:text-[10.5px] font-semibold tracking-wider text-[#4ee0b5] truncate">THERMAL DECOMPOSITION</span>
                    <span id="ari-step-count" class="font-mono-chem text-[9.5px] sm:text-[10.5px] text-slate-400 shrink-0">Step 1 / 5</span>
                  </div>
                  <div id="ari-instruction" class="font-display text-[12.5px] sm:text-[14px] font-semibold text-white mt-0.5 leading-snug"></div>
                  <div id="ari-hint" class="text-[10.5px] sm:text-[11.5px] text-slate-300 mt-0.5 leading-snug"></div>
                </div>
              </div>
            </div>

            <!-- Mobile-only Sound shortcut at top-right corner -->
            <button
              type="button"
              id="audio-mute-btn-mobile"
              aria-label="Toggle sound"
              class="md:hidden pointer-events-auto min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-xl lab-panel text-slate-200 hover:text-[#4ee0b5] text-[11px] font-medium shrink-0"
            >
              Sound
            </button>
          </div>

          <!-- Compact Chemistry Info Chip (tucked on left edge; tap to expand) -->
          <button
            type="button"
            id="info-chip"
            class="lab-panel rounded-xl px-2.5 py-1.5 w-auto max-w-[78%] md:w-full md:max-w-full text-left text-[10.5px] sm:text-[11.5px] text-slate-200 leading-snug pointer-events-auto line-clamp-1 sm:line-clamp-2 md:line-clamp-3"
          ></button>

          <!-- Result Summary Card (Left side when experiment finishes) -->
          <div id="result-card" class="lab-panel rounded-2xl p-2.5 sm:p-3.5 w-full max-w-[85%] md:max-w-full pointer-events-auto hidden border-[#4ee0b5]/60">
            <div class="text-[10px] font-semibold tracking-wider text-[#4ee0b5]">EXPERIMENT RESULT</div>
            <div id="result-headline" class="font-display font-bold text-xs sm:text-sm text-white mt-0.5"></div>
            <p id="result-text" class="text-[11px] sm:text-xs text-slate-200 mt-1 leading-relaxed"></p>
            <div id="result-eq" class="font-mono-chem text-[11px] sm:text-xs text-[#4ee0b5] mt-1.5 pt-1.5 border-t border-slate-700/60"></div>
          </div>
        </div>

        <!-- RIGHT SIDE RAIL: Sound button (top-right on desktop) + Collapsible Controls Dock (bottom-right) -->
        <div class="flex flex-col justify-end md:justify-between items-end w-full md:w-[278px] md:shrink-0 gap-1.5">
          <button
            type="button"
            id="audio-mute-btn"
            aria-label="Toggle sound"
            class="hidden md:flex pointer-events-auto min-h-[40px] px-3 items-center justify-center rounded-xl lab-panel text-slate-200 hover:text-[#4ee0b5] text-xs font-medium shrink-0"
          >
            Sound
          </button>

          <div id="right-dock-stack" class="flex flex-col items-end w-full gap-1.5">
            <button
              type="button"
              id="dock-toggle-btn"
              aria-expanded="true"
              class="pointer-events-auto min-h-[34px] px-3.5 py-1 rounded-full lab-panel text-[11px] font-medium text-[#4ee0b5] hover:text-white tracking-wide transition-colors"
            >
              Hide controls
            </button>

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
                  class="min-h-[40px] sm:min-h-[42px] px-1.5 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-[11px] font-medium text-slate-100 whitespace-nowrap"
                >
                  Turn left
                </button>
                <button
                  type="button"
                  id="turn-right-btn"
                  class="min-h-[40px] sm:min-h-[42px] px-1.5 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-[11px] font-medium text-slate-100 whitespace-nowrap"
                >
                  Turn right
                </button>
                <button
                  type="button"
                  id="camera-bg-btn"
                  class="min-h-[40px] sm:min-h-[42px] px-1.5 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-sky-400/40 text-[11px] font-medium text-sky-200 whitespace-nowrap"
                >
                  Camera BG
                </button>
              </div>

              <!-- Actions row: Help me, Learn, Restart, Move lab, Menu -->
              <div class="grid grid-cols-5 md:grid-cols-3 gap-1.5 w-full">
                <button type="button" id="btn-help" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-[#4ee0b5]/15 hover:bg-[#4ee0b5]/25 border border-[#4ee0b5]/45 text-[#4ee0b5] text-[10.5px] sm:text-[11px] font-semibold whitespace-nowrap">Help me</button>
                <button type="button" id="btn-learn" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Learn</button>
                <button type="button" id="btn-restart" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Restart</button>
                <button type="button" id="btn-move" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Move lab</button>
                <button type="button" id="btn-menu" class="min-h-[42px] px-1 py-1.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/80 border border-slate-600/60 text-slate-100 text-[10.5px] sm:text-[11px] font-medium whitespace-nowrap">Menu</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Learn Science Explanation Modal -->
      <div id="learn-modal" class="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4 hidden pointer-events-auto">
        <div class="lab-panel rounded-3xl p-5 sm:p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto flex flex-col gap-4 border-[#4ee0b5]/40">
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

    this.surfaceTitleEl = this.root.querySelector('#surface-title')!;
    this.placeLabBtn = this.root.querySelector('#place-lab-btn')!;
    this.modeTagEl = this.root.querySelector('#ari-mode-tag')!;
    this.stepCountEl = this.root.querySelector('#ari-step-count')!;
    this.instructionEl = this.root.querySelector('#ari-instruction')!;
    this.hintEl = this.root.querySelector('#ari-hint')!;
    this.infoChipEl = this.root.querySelector('#info-chip')!;
    this.resultCardEl = this.root.querySelector('#result-card')!;
    this.resultHeadlineEl = this.root.querySelector('#result-headline')!;
    this.resultTextEl = this.root.querySelector('#result-text')!;
    this.resultEqEl = this.root.querySelector('#result-eq')!;
    this.scaleSliderEl = this.root.querySelector('#table-size-slider')!;
    this.scaleValEl = this.root.querySelector('#table-size-val')!;
    this.cameraBgBtn = this.root.querySelector('#camera-bg-btn')!;
    this.muteBtn = this.root.querySelector('#audio-mute-btn')!;
    this.dockToggleBtn = this.root.querySelector('#dock-toggle-btn')!;
    this.dockPanelEl = this.root.querySelector('#dock-panel')!;

    this.learnTitleEl = this.root.querySelector('#learn-title')!;
    this.learnExpEl = this.root.querySelector('#learn-exp')!;
    this.learnEqEl = this.root.querySelector('#learn-eq')!;
    this.learnObsEl = this.root.querySelector('#learn-obs')!;
    this.learnSafetyEl = this.root.querySelector('#learn-safety')!;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.placeLabBtn.addEventListener('click', () => this.handlers.onPlaceLab());
    this.root.querySelector('#surface-menu-btn')?.addEventListener('click', () => this.handlers.onBackToMenu());

    this.infoChipEl.addEventListener('click', () => {
      this.infoExpanded = !this.infoExpanded;
      this.infoChipEl.classList.toggle('line-clamp-1', !this.infoExpanded);
      this.infoChipEl.classList.toggle('sm:line-clamp-2', !this.infoExpanded);
      this.infoChipEl.classList.toggle('md:line-clamp-3', !this.infoExpanded);
      this.safeZoneDirty = true;
    });

    this.dockToggleBtn.addEventListener('click', () => {
      labAudio.playTap();
      this.setDockCollapsed(!this.dockCollapsed);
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
      const mobileBtn = this.root.querySelector('#audio-mute-btn-mobile');
      if (mobileBtn) mobileBtn.textContent = label;
    };
    this.muteBtn.addEventListener('click', toggleAudio);
    this.root.querySelector('#audio-mute-btn-mobile')?.addEventListener('click', toggleAudio);

    this.root.querySelector('#btn-help')?.addEventListener('click', () => this.handlers.onHelpMe());
    this.root.querySelector('#btn-learn')?.addEventListener('click', () => this.openLearnModal());
    this.root.querySelector('#btn-restart')?.addEventListener('click', () => this.handlers.onRestart());
    this.root.querySelector('#btn-move')?.addEventListener('click', () => this.handlers.onMoveLab());
    this.root.querySelector('#btn-menu')?.addEventListener('click', () => this.handlers.onBackToMenu());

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

    const leftHudBottom = leftRect.height > 0 ? leftRect.bottom : 150;
    const rightDockTop = rightRect.height > 0 ? rightRect.top : height - 180;

    if (isDesktop) {
      this.leftSafeMinY = Math.min(leftHudBottom + 24, height - 90);
      this.leftSafeMaxY = height - 28;
      this.rightSafeMinY = 76;
      this.rightSafeMaxY = Math.max(120, rightDockTop - 24);
    } else {
      this.leftSafeMinY = Math.min(leftHudBottom + 18, height - 140);
      this.leftSafeMaxY = Math.max(this.leftSafeMinY + 50, rightDockTop - 20);
      this.rightSafeMinY = Math.min(leftHudBottom + 18, height - 140);
      this.rightSafeMaxY = Math.max(this.rightSafeMinY + 50, rightDockTop - 20);
    }

    for (const rec of this.labelPool.values()) {
      const w = rec.cardEl.offsetWidth;
      if (w > 0) rec.cardWidth = w;
    }
  }

  private setDockCollapsed(collapsed: boolean): void {
    this.dockCollapsed = collapsed;
    this.dockPanelEl.classList.toggle('hidden', collapsed);
    this.dockToggleBtn.textContent = collapsed ? 'Show controls' : 'Hide controls';
    this.dockToggleBtn.setAttribute('aria-expanded', String(!collapsed));
    this.safeZoneDirty = true;
  }

  public setMode(screen: ScreenMode, platform: PlatformMode): void {
    this.screenMode = screen;
    this.platformMode = platform;

    if (screen === 'menu') {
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
    this.placeLabBtn.textContent = ready ? 'Place lab' : 'Scanning flat surface…';
    this.surfaceTitleEl.textContent = ready
      ? 'Surface ready – place your lab'
      : 'Move phone slowly over a flat table…';
  }

  public resetSlider(): void {
    this.scaleSliderEl.value = '100';
    this.scaleValEl.textContent = '100%';
    this.cameraBgBtn.textContent = 'Camera BG';
    this.cameraBgBtn.classList.remove('border-[#4ee0b5]');
    this.setDockCollapsed(false);
    this.infoExpanded = false;
    this.infoChipEl.classList.add('line-clamp-1', 'sm:line-clamp-2', 'md:line-clamp-3');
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

  public syncExperimentUI(): void {
    if (this.screenMode !== 'experiment') return;
    const cfg = this.engine.getConfig();
    if (!cfg) return;

    const modeSuffix = this.platformMode === 'webxr-ar' ? 'AR' : '3D';
    this.modeTagEl.textContent = `${cfg.categoryLabel} · ${modeSuffix}`;

    const total = cfg.steps.length;
    const idx = Math.min(this.engine.getStepIndex() + 1, total);
    this.stepCountEl.textContent = this.engine.isCompleted() ? 'Complete' : `Step ${idx} / ${total}`;

    const step = this.engine.getCurrentStep();
    if (this.engine.isCompleted()) {
      this.instructionEl.textContent = 'Practical complete — review observations.';
      this.hintEl.textContent = 'Tap Learn for the balanced equation or Restart.';
      this.infoChipEl.classList.add('hidden');
      this.resultCardEl.classList.remove('hidden');
      this.resultHeadlineEl.textContent = cfg.result.headline;
      this.resultTextEl.textContent = cfg.result.text;
      this.resultEqEl.textContent = cfg.learn.equation;
    } else if (step) {
      this.instructionEl.textContent = step.instruction;
      this.hintEl.textContent = this.tempWarning ? this.tempWarning : step.hint;
      this.hintEl.classList.toggle('text-amber-300', Boolean(this.tempWarning));
      this.hintEl.classList.toggle('text-slate-300', !this.tempWarning);
      this.infoChipEl.classList.remove('hidden');
      this.infoChipEl.textContent = step.chemistryInfo;
      this.resultCardEl.classList.add('hidden');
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
    const gap = width >= 640 ? 48 : 42;

    // Clamp & push downward to avoid vertical overlap
    let prevY = minY - gap;
    for (let i = 0; i < items.length; i++) {
      const desired = Math.max(minY, Math.min(maxY, items[i].ay));
      const placed = Math.max(desired, prevY + gap);
      items[i].targetY = placed;
      prevY = placed;
    }

    // Pull upward if bottom item exceeded maxY
    const overflow = items[items.length - 1].targetY - maxY;
    if (overflow > 0) {
      let nextCeiling = maxY;
      for (let i = items.length - 1; i >= 0; i--) {
        items[i].targetY = Math.max(minY, Math.min(items[i].targetY, nextCeiling));
        nextCeiling = items[i].targetY - gap;
      }
    }

    const edgeMargin = width >= 640 ? 16 : 8;
    const cardAnchorX = side === 'left' ? edgeMargin : width - edgeMargin;

    for (let i = 0; i < items.length; i++) {
      const { rec, ax, ay, targetY, cardWidth } = items[i];
      if (!rec.visible) {
        rec.visible = true;
        rec.el.style.opacity = '1';
        rec.lineEl.style.opacity = '0.85';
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
        const innerEdgeX = side === 'left' ? cardAnchorX + cardWidth + 4 : cardAnchorX - cardWidth - 4;
        const elbowX = side === 'left' ? Math.min(ax, innerEdgeX + 18) : Math.max(ax, innerEdgeX - 18);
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
        kickerEl.className = `text-[8.5px] sm:text-[9px] font-semibold tracking-wider ${
          lbl.variant === 'destination'
            ? 'text-[#4ee0b5]'
            : lbl.variant === 'result'
              ? 'text-amber-300'
              : 'text-sky-300'
        }`;
        kickerEl.textContent = lbl.kicker;

        const textEl = document.createElement('div');
        textEl.className = 'text-[10px] sm:text-[11px] font-semibold leading-tight break-words';
        textEl.textContent = lbl.text;

        card.appendChild(kickerEl);
        card.appendChild(textEl);
        wrapper.appendChild(card);
        this.labelsLayer.appendChild(wrapper);

        const strokeColor = variantStrokeColor(lbl.variant);
        const lineEl = document.createElementNS(SVG_NS, 'polyline');
        lineEl.setAttribute('fill', 'none');
        lineEl.setAttribute('stroke', strokeColor);
        lineEl.setAttribute('stroke-width', '1.4');
        lineEl.setAttribute('stroke-dasharray', lbl.variant === 'destination' ? '4 3' : 'none');
        lineEl.style.opacity = '0';
        this.leaderSvg.appendChild(lineEl);

        const dotEl = document.createElementNS(SVG_NS, 'circle');
        dotEl.setAttribute('r', '3.5');
        dotEl.setAttribute('fill', strokeColor);
        dotEl.setAttribute('stroke', '#091523');
        dotEl.setAttribute('stroke-width', '1.5');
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
          cardWidth: card.offsetWidth || (width >= 640 ? 148 : 112),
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

      const ax = THREE.MathUtils.clamp((_proj.x * 0.5 + 0.5) * width, 24, width - 24);
      const ay = THREE.MathUtils.clamp((-_proj.y * 0.5 + 0.5) * height, 24, height - 24);

      const item: ProjectedItem = { rec, ax, ay, targetY: ay, cardWidth: rec.cardWidth };
      if (ax < width * 0.5) {
        this.leftItemsBuf.push(item);
      } else {
        this.rightItemsBuf.push(item);
      }
    }

    this.layoutSideColumn(this.leftItemsBuf, 'left', this.leftSafeMinY, this.leftSafeMaxY, width);
    this.layoutSideColumn(this.rightItemsBuf, 'right', this.rightSafeMinY, this.rightSafeMaxY, width);

    // Remove stale labels without Set allocation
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
