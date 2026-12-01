export function createAriMascotSvg(size = 44): string {
  return `
<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="ariBodyGrad" x1="8" y1="14" x2="56" y2="58" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1E3A5F"/>
      <stop offset="100%" stop-color="#0D1F33"/>
    </linearGradient>
    <linearGradient id="ariVisorGrad" x1="16" y1="22" x2="48" y2="40" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0A1624"/>
      <stop offset="100%" stop-color="#13293D"/>
    </linearGradient>
  </defs>
  <!-- Antenna -->
  <line x1="32" y1="7" x2="32" y2="15" stroke="#4EE0B5" stroke-width="3" stroke-linecap="round"/>
  <circle cx="32" cy="6" r="3.5" fill="#4EE0B5"/>
  <!-- Ear pods -->
  <rect x="6" y="26" width="6" height="14" rx="3" fill="#4EE0B5" fill-opacity="0.85"/>
  <rect x="52" y="26" width="6" height="14" rx="3" fill="#4EE0B5" fill-opacity="0.85"/>
  <!-- Head chassis -->
  <rect x="11" y="14" width="42" height="36" rx="13" fill="url(#ariBodyGrad)" stroke="#4EE0B5" stroke-width="2"/>
  <!-- Visor screen -->
  <rect x="16" y="21" width="32" height="20" rx="8" fill="url(#ariVisorGrad)" stroke="#38BDF8" stroke-opacity="0.35" stroke-width="1.2"/>
  <!-- Eyes -->
  <circle cx="25" cy="30" r="3.5" fill="#4EE0B5"/>
  <circle cx="39" cy="30" r="3.5" fill="#4EE0B5"/>
  <circle cx="24" cy="29" r="1.2" fill="#E6FFFA"/>
  <circle cx="38" cy="29" r="1.2" fill="#E6FFFA"/>
  <!-- Friendly smile -->
  <path d="M27 36C29 38.2 35 38.2 37 36" stroke="#4EE0B5" stroke-width="2.2" stroke-linecap="round"/>
  <!-- Collar base -->
  <path d="M20 50H44L47 57H17L20 50Z" fill="#162E47" stroke="#4EE0B5" stroke-opacity="0.5" stroke-width="1.5"/>
  <!-- Mini flask emblem -->
  <path d="M30 51.5H34M31 51.5V53.5L28.5 56H35.5L33 53.5V51.5" stroke="#4EE0B5" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`.trim();
}
