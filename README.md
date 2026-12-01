# AR Chemistry Practical Lab

Interactive WebXR Augmented Reality & 3D Chemistry Practical Lab built with Vite, TypeScript, Three.js, and the WebXR Device API. All laboratory apparatus, PBR materials, particles, and WebAudio feedback are procedurally generated with zero external asset downloads.

## Features
- **9 Guided Practicals**: Sublimation, Flame test, Ethyl alcohol, Magnetic separation, Salt recovery, Naphthalene & sand, Copper sulphate, Mixing liquids, and full animated **Thermal Decomposition (`CuCO3 → CuO + CO2`)**.
- **WebXR `immersive-ar` Mode (Android Chrome)**: Plane hit-test reticle with translucent teal grid, anchored table placement, and persistent `dom-overlay` HUD with Ari the lab robot.
- **Fallback 3D + Camera Background Mode (Desktop / iOS Safari)**: Interactive `OrbitControls` tabletop view with optional `getUserMedia` rear-camera background pass-through.
- **Touch Drag-and-Drop**: Raycasted horizontal table dragging with pulsing teal destination boxes, floating 3D-to-2D apparatus labels, snap easing, wrong-step shake feedback, and synthesized WebAudio cues.

## Local Setup & Running
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Build for production:
   ```bash
   npm run build
   ```

## Deploy to Vercel (Automatic HTTPS for WebXR)
Vercel serves your app over **HTTPS** out of the box, which is required for WebXR `immersive-ar` and `getUserMedia` camera access on mobile devices. `vercel.json` is pre-configured with Vite build settings, asset caching, and `Permissions-Policy` headers (`camera`, `xr-spatial-tracking`, `accelerometer`, `gyroscope`).

- **Git Import**: Push this repository to GitHub/GitLab/Bitbucket and import it in the Vercel dashboard (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
- **Vercel CLI**:
  ```bash
  npx vercel --prod
  ```

## Testing WebXR AR on Android Chrome (HTTPS Required)
WebXR (`immersive-ar`) and `getUserMedia` camera access require a **secure context (HTTPS)** or `localhost` via USB port forwarding:

### Option A: `chrome://inspect` USB Port Forwarding (Fastest)
1. Enable **USB Debugging** on your Android phone and connect via USB.
2. Open `chrome://inspect#devices` on desktop Chrome.
3. Click **Port forwarding…**, add `3000 -> localhost:3000`, and check **Enable port forwarding**.
4. Open `http://localhost:3000` in Chrome on your Android device (Chrome treats `localhost` as a secure context).

### Option B: HTTPS Tunnel via `ngrok`
1. Run `npm run dev` on port `3000`.
2. In another terminal, run:
   ```bash
   ngrok http 3000
   ```
3. Open the generated `https://...ngrok-free.app` URL on Android Chrome (ensure Google Play Services for AR / ARCore is installed).

## Known Limitations
- **iOS Safari / Desktop Browsers**: Apple iOS Safari does not currently support WebXR `immersive-ar`; the app automatically provides a clear notice and runs in interactive 3D Fallback mode (with optional rear-camera background on phones).
- **WebXR Hit-Test Lighting**: Surface detection relies on well-lit textured tabletops; glossy white or dark featureless surfaces take longer for ARCore to track.
- **Simplified 01–08 Models**: Practical `09 Decomposition` features full custom retort stand, clamped boiling tube, arched delivery tube, limewater rack, and spirit lamp alignment; practicals `01–08` reuse the procedural glassware/burner/magnet kit with tailored step configs, colors, and equations.
