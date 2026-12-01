import { EXPERIMENTS } from '../experiments/configs.ts';
import type { ExperimentConfig } from '../types.ts';
import { labAudio } from '../utils/audio.ts';
import { createAriMascotSvg } from './ariSvg.ts';

export interface MenuScreenHandlers {
  onSelectExperiment: (exp: ExperimentConfig) => void;
  onStartExperiment: (exp: ExperimentConfig) => void;
}

export class MenuScreen {
  private readonly root: HTMLElement;
  private readonly handlers: MenuScreenHandlers;
  private selectedId = 'decomposition';
  private xrSupported = false;
  private showOverview = false;

  constructor(root: HTMLElement, handlers: MenuScreenHandlers) {
    this.root = root;
    this.handlers = handlers;
  }

  public setXRSupported(supported: boolean): void {
    this.xrSupported = supported;
    this.render();
  }

  public show(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public getSelected(): ExperimentConfig {
    return EXPERIMENTS.find((e) => e.id === this.selectedId) ?? EXPERIMENTS[EXPERIMENTS.length - 1];
  }

  public render(): void {
    const selected = this.getSelected();

    const inIframe = window.self !== window.top;
    const platformBanner = this.xrSupported
      ? `<div class="flex items-center gap-2.5 text-xs text-slate-300 bg-[#0b1929]/75 border border-[#4ee0b5]/30 rounded-xl px-3.5 py-2.5">
           <span class="text-[#4ee0b5] font-semibold shrink-0">WebXR AR Ready</span>
           <span aria-hidden="true" class="text-slate-500">·</span>
           <span>Detects a real flat table surface before placing the lab.</span>
         </div>`
      : `<div class="flex items-center gap-2.5 text-xs text-slate-300 bg-[#0b1929]/75 border border-sky-400/30 rounded-xl px-3.5 py-2.5">
           <span class="text-sky-300 font-semibold shrink-0">3D Table Mode</span>
           <span aria-hidden="true" class="text-slate-500">·</span>
           <span>${
             inIframe
               ? 'Open the HTTPS link directly in Android Chrome (not embedded preview) for real plane-surface AR.'
               : 'Plane-surface WebXR AR requires Android Chrome with ARCore; using interactive 3D table mode.'
           }</span>
         </div>`;

    const cardsHtml = EXPERIMENTS.map((exp) => {
      const isSelected = exp.id === this.selectedId;
      return `
        <button
          type="button"
          data-exp-id="${exp.id}"
          aria-pressed="${isSelected}"
          class="group text-left rounded-xl sm:rounded-2xl p-2.5 sm:p-4 transition-all duration-150 min-h-[78px] sm:min-h-[88px] flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-[#4ee0b5] ${
            isSelected
              ? 'bg-[#123344]/95 border-2 border-[#4ee0b5] shadow-[0_0_24px_rgba(78,224,181,0.2)]'
              : 'bg-[#0b1928]/80 border border-slate-700/60 hover:border-slate-500/80 hover:bg-[#102235]/85'
          }"
        >
          <div class="flex items-center justify-between gap-1 w-full">
            <span class="font-mono-chem text-[11px] sm:text-xs font-semibold ${isSelected ? 'text-[#4ee0b5]' : 'text-slate-400'}">${exp.number}</span>
            ${
              exp.id === 'decomposition'
                ? `<span class="text-[10px] sm:text-[11px] font-medium ${isSelected ? 'text-[#4ee0b5]' : 'text-slate-400'}">Key</span>`
                : ''
            }
          </div>
          <div class="mt-1.5">
            <div class="font-display font-semibold text-[12.5px] sm:text-base leading-tight break-words ${isSelected ? 'text-white' : 'text-slate-100'}">${exp.name}</div>
            <div class="hidden sm:block text-xs text-slate-400 mt-0.5 line-clamp-1">${exp.shortTag}</div>
          </div>
        </button>
      `;
    }).join('');

    const overviewDrawer = this.showOverview
      ? `<div class="mt-2 rounded-2xl bg-[#0a1726]/90 border border-slate-700/70 p-3.5 sm:p-4 text-xs sm:text-sm text-slate-300 space-y-1.5">
           <div class="font-display font-semibold text-white">Selected Practical: ${selected.number} ${selected.name}</div>
           <p class="leading-relaxed">${selected.summary}</p>
           <div class="font-mono-chem text-[#4ee0b5] pt-1">${selected.learn.equation}</div>
         </div>`
      : '';

    this.root.innerHTML = `
      <div class="relative min-h-dvh w-full lab-backdrop-scene flex items-center justify-center safe-area-hud sm:p-6">
        <!-- Blurred decorative laboratory glassware backdrop -->
        <div class="pointer-events-none fixed inset-0 overflow-hidden opacity-45 blur-2xl" aria-hidden="true">
          <div class="absolute -top-16 -left-12 w-72 h-72 rounded-full bg-[#4ee0b5]/20"></div>
          <div class="absolute top-1/3 right-4 w-80 h-80 rounded-full bg-sky-500/20"></div>
          <div class="absolute bottom-4 left-1/3 w-64 h-64 rounded-full bg-amber-400/15"></div>
        </div>

        <div class="relative w-full max-w-3xl lab-menu-glass rounded-2xl sm:rounded-3xl p-4 sm:p-7 flex flex-col gap-3.5 sm:gap-5">
          <!-- Header -->
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="shrink-0">${createAriMascotSvg(42)}</div>
              <div>
                <div class="text-[11px] sm:text-xs font-medium tracking-wider text-[#4ee0b5]">AR CHEMISTRY PRACTICAL LAB</div>
                <h1 class="font-display text-xl sm:text-3xl font-bold text-white tracking-tight text-balance">Choose your practical</h1>
              </div>
            </div>
          </div>

          ${platformBanner}

          <!-- 3x3 Practical Grid -->
          <div class="grid grid-cols-3 gap-2 sm:gap-3.5" role="listbox" aria-label="Chemistry practicals">
            ${cardsHtml}
          </div>

          ${overviewDrawer}

          <!-- Bottom Actions -->
          <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 pt-1 border-t border-slate-700/50">
            <button
              type="button"
              id="menu-back-btn"
              class="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl border border-slate-600/70 bg-slate-800/60 hover:bg-slate-700/70 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap shrink-0"
            >
              Back to menu
            </button>
            <button
              type="button"
              id="menu-try-btn"
              class="min-h-[48px] px-5 sm:px-6 py-3 rounded-xl bg-[#4ee0b5] hover:bg-[#3fd0a5] active:scale-[0.99] text-[#071824] font-display font-bold text-sm sm:text-base transition-all shadow-lg shadow-[#4ee0b5]/20 whitespace-nowrap shrink-0"
            >
              Try AR: ${selected.name}
            </button>
          </div>
        </div>
      </div>
    `;

    // Wire events
    this.root.querySelectorAll<HTMLButtonElement>('[data-exp-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.expId;
        if (!id) return;
        labAudio.playTap();
        this.selectedId = id;
        this.handlers.onSelectExperiment(this.getSelected());
        this.render();
      });
    });

    const backBtn = this.root.querySelector<HTMLButtonElement>('#menu-back-btn');
    backBtn?.addEventListener('click', () => {
      labAudio.playTap();
      this.showOverview = !this.showOverview;
      this.render();
    });

    const tryBtn = this.root.querySelector<HTMLButtonElement>('#menu-try-btn');
    tryBtn?.addEventListener('click', () => {
      labAudio.playTap();
      this.handlers.onStartExperiment(this.getSelected());
    });
  }
}
