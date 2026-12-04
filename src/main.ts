import './index.css';
import { createLabMaterials } from './apparatus/materials.ts';
import { EXPERIMENTS } from './experiments/configs.ts';
import { ExperimentEngine } from './experiments/engine.ts';
import { AROverlayUI } from './ui/arOverlay.ts';
import { MenuScreen } from './ui/menuScreen.ts';
import { createLabRenderer } from './utils/rendererGuard.ts';
import { XRSceneManager } from './xr/xrManager.ts';

function bootstrap(): void {
  const webglHost = document.getElementById('webgl-host');
  const menuRoot = document.getElementById('menu-root');
  const arOverlayRoot = document.getElementById('ar-overlay-root');
  const cameraBgVideo = document.getElementById('camera-bg-video') as HTMLVideoElement | null;

  if (!webglHost || !menuRoot || !arOverlayRoot || !cameraBgVideo) {
    throw new Error('Required DOM mount nodes are missing in index.html.');
  }

  const { renderer, isSoftwareGl, isMobile, envTexture } = createLabRenderer(webglHost);

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });

  const materials = createLabMaterials(
    isSoftwareGl,
    Math.min(renderer.capabilities.getMaxAnisotropy(), isMobile ? 4 : 16)
  );

  let overlayUI: AROverlayUI;

  const engine = new ExperimentEngine(materials, {
    onStateChange: () => {
      overlayUI?.syncExperimentUI();
    },
    onWarningHint: (message) => {
      overlayUI?.showWarningHint(message);
    },
    onReactionTick: (progress, remainingSeconds, totalSeconds) => {
      overlayUI?.updateReactionCountdown(progress, remainingSeconds, totalSeconds);
    },
    onExperimentComplete: (completedConfig) => {
      overlayUI?.showNextPopup(completedConfig);
    },
  });

  // Preload default practical so scene shaders warm up cleanly
  engine.loadExperiment(EXPERIMENTS[EXPERIMENTS.length - 1]);

  let xrSupported = false;

  const xrManager = new XRSceneManager(renderer, isSoftwareGl, isMobile, envTexture, materials, engine, {
    onSurfaceStateChange: (ready) => {
      overlayUI.setSurfaceReady(ready);
    },
    onModeChange: (screen, platform) => {
      overlayUI.setMode(screen, platform);
    },
    onLabelsFrame: (labels, camera, width, height) => {
      overlayUI.updateFloatingLabels(labels, camera, width, height);
    },
    onSessionEnded: () => {
      menuScreen.show();
      overlayUI.setMode('menu', 'fallback-3d');
    },
    onError: (msg) => {
      overlayUI.showWarningHint(msg);
    },
  });

  if (!isSoftwareGl) {
    renderer.compile(xrManager.scene, xrManager.camera);
  }

  const menuScreen = new MenuScreen(menuRoot, {
    onSelectExperiment: () => {
      // Selection reflected immediately on MenuScreen cards & primary CTA
    },
    onStartExperiment: async (exp) => {
      engine.loadExperiment(exp);
      menuScreen.hide();
      overlayUI.resetSlider();
      await xrManager.launchExperiment(arOverlayRoot, xrSupported);
    },
  });

  overlayUI = new AROverlayUI(arOverlayRoot, engine, {
    onPlaceLab: () => {
      xrManager.placeLabAtReticle();
    },
    onPlaceCurrentStep: () => {
      engine.placeCurrentStepItem();
    },
    onNextExperiment: (nextExp) => {
      engine.loadExperiment(nextExp);
      overlayUI.syncExperimentUI();
    },
    onScaleChange: (scale) => {
      xrManager.setTableScale(scale);
    },
    onTurnLeft: () => {
      xrManager.rotateLab(-15);
    },
    onTurnRight: () => {
      xrManager.rotateLab(15);
    },
    onHelpMe: () => {
      engine.triggerHelp();
      const step = engine.getCurrentStep();
      if (step) {
        overlayUI.showWarningHint(`Tap the glowing item, drag it, or press Place: ${step.hint}`);
      }
    },
    onRestart: () => {
      engine.restart();
      overlayUI.syncExperimentUI();
    },
    onMoveLab: () => {
      xrManager.enterSurfacePlacementMode();
    },
    onBackToMenu: async () => {
      await xrManager.exitToMenu(cameraBgVideo);
      overlayUI.setMode('menu', 'fallback-3d');
      menuScreen.show();
    },
    onToggleCameraBg: async () => {
      return xrManager.toggleCameraBackground(cameraBgVideo);
    },
  });

  menuScreen.show();

  void XRSceneManager.isWebXRARSupported().then((supported) => {
    xrSupported = supported;
    menuScreen.setXRSupported(supported);
  });
}

bootstrap();
