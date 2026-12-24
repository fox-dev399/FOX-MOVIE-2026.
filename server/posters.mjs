/**
 * FOX MOVIE — affiches et bannières SVG générées (noir & or métallique).
 * Aucune image externe n'est requise : les visuels sont produits à la volée,
 * puis remplacés par l'admin lorsqu'une affiche officielle est téléversée.
 */
import crypto from 'node:crypto';

const PALETTES = [
  ['#f5d17a', '#8a5c14', '#1b1206'],
  ['#eac36a', '#6d3f10', '#140d0a'],
  ['#ffd98a', '#a06a1f', '#0d0b10'],
  ['#d9b25c', '#5c3a12', '#161008'],
  ['#f0c674', '#7a4a1a', '#100a12'],
  ['#e6c07a', '#3d2a44', '#120c18'],
];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function hashOf(str) {
  const h = crypto.createHash('sha1').update(String(str)).digest();
  return h;
}

function metrics(text, size, maxWidth) {
  // Largeur moyenne des glyphes en serif gras ~0.58 em
  const per = size * 0.56;
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (test.length * per > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}

function wrapSvg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">${body}</svg>`;
}

/** Affiche verticale 600×900 : dégradé, rakhi de lumière, titre serif, sceau FOX. */
export function posterSvg({ id, title, subtitle, category, year, rating, seed }) {
  const W = 600;
  const H = 900;
  const h = hashOf(seed || id || title);
  const [gold, deep, dark] = PALETTES[h[0] % PALETTES.length];
  const rot = (h[1] % 40) - 20;
  const cx = 120 + (h[2] % 360);
  const cy = 180 + (h[3] % 300);
  const lines = metrics(title, 62, 500);
  const startY = 470 - (lines.length - 1) * 34;
  const titleMarkup = lines
    .map((l, i) => `<text x="300" y="${startY + i * 76}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="62" font-weight="700" letter-spacing="1" fill="url(#gold)">${esc(l)}</text>`)
    .join('');
  const stars = Array.from({ length: 26 }, (_, i) => {
    const x = (h[(i * 3) % 20] / 255) * W;
    const y = (h[(i * 5) % 20] / 255) * H;
    const r = 0.6 + (h[i % 20] % 18) / 12;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${gold}" opacity="${(0.15 + (h[(i + 7) % 20] % 45) / 100).toFixed(2)}"/>`;
  }).join('');

  return wrapSvg(W, H, `
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0.6" y2="1">
    <stop offset="0" stop-color="${dark}"/><stop offset="0.55" stop-color="#080604"/><stop offset="1" stop-color="#000000"/>
  </linearGradient>
  <radialGradient id="glow" cx="${(cx / W).toFixed(2)}" cy="${(cy / H).toFixed(2)}" r="0.75">
    <stop offset="0" stop-color="${gold}" stop-opacity="0.62"/><stop offset="0.45" stop-color="${deep}" stop-opacity="0.35"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0.4">
    <stop offset="0" stop-color="#fff3c9"/><stop offset="0.3" stop-color="${gold}"/><stop offset="0.62" stop-color="#c8952f"/><stop offset="0.85" stop-color="${gold}"/><stop offset="1" stop-color="#fff0bd"/>
  </linearGradient>
  <linearGradient id="beam" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${gold}" stop-opacity="0"/><stop offset="0.5" stop-color="${gold}" stop-opacity="0.22"/><stop offset="1" stop-color="${gold}" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="fade" x1="0" y1="0.55" x2="0" y2="1">
    <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.92"/>
  </linearGradient>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="0.08"/></feComponentTransfer></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#glow)"/>
<g opacity="0.5">${stars}</g>
<g transform="rotate(${rot} 300 450)"><rect x="-160" y="300" width="920" height="240" fill="url(#beam)"/></g>
<g opacity="0.9" fill="none" stroke="url(#gold)">
  <rect x="26" y="26" width="${W - 52}" height="${H - 52}" stroke-width="2"/>
  <rect x="38" y="38" width="${W - 76}" height="${H - 76}" stroke-width="0.8" opacity="0.6"/>
  <path d="M26 26 L66 26 M26 26 L26 66 M574 26 L534 26 M574 26 L574 66 M26 874 L66 874 M26 874 L26 834 M574 874 L534 874 M574 874 L574 834" stroke-width="3"/>
</g>
<text x="300" y="116" text-anchor="middle" font-family="Georgia, serif" font-size="24" letter-spacing="9" fill="url(#gold)" opacity="0.95">FOX MOVIE</text>
<line x1="150" y1="138" x2="450" y2="138" stroke="url(#gold)" stroke-width="1" opacity="0.6"/>
<g filter="url(#grain)"><rect width="${W}" height="${H}" fill="#000" opacity="0.25"/></g>
<rect width="${W}" height="${H}" fill="url(#fade)"/>
${titleMarkup}
<line x1="220" y1="${startY + lines.length * 76 - 6}" x2="380" y2="${startY + lines.length * 76 - 6}" stroke="url(#gold)" stroke-width="1.4" opacity="0.85"/>
<text x="300" y="${startY + lines.length * 76 + 30}" text-anchor="middle" font-family="Georgia, serif" font-size="20" letter-spacing="5" fill="${gold}" opacity="0.9">${esc(String(subtitle || category || '').toUpperCase()).slice(0, 34)}</text>
<text x="300" y="806" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="17" letter-spacing="3" fill="#d9c08a" opacity="0.85">${esc([year, rating ? `★ ${rating}` : ''].filter(Boolean).join('  ·  '))}</text>
<text x="300" y="842" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" letter-spacing="6" fill="#9d8category" opacity="0.0">.</text>
<text x="300" y="846" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" letter-spacing="5" fill="#b99cuador" opacity="0.0">.</text>
<text x="300" y="850" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="13" letter-spacing="5" fill="#b39355">100% GRATUIT · SANS ABONNEMENT</text>
`);
}

/** Bannière panoramique 1600×900 pour le hero et les pages de détail. */
export function backdropSvg({ id, title, subtitle, category, seed, year, rating }) {
  const W = 1600;
  const H = 900;
  const h = hashOf(seed || id || title);
  const [gold, deep, dark] = PALETTES[h[4] % PALETTES.length];
  const rings = Array.from({ length: 5 }, (_, i) => {
    const r = 180 + i * 130 + (h[i] % 60);
    return `<circle cx="${(h[(i + 1) % 20] / 255) * W}" cy="${(h[(i + 9) % 20] / 255) * H}" r="${r}" fill="none" stroke="${gold}" stroke-width="${1.2 - i * 0.15}" opacity="${0.28 - i * 0.045}"/>`;
  }).join('');

  return wrapSvg(W, H, `
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="0.8">
    <stop offset="0" stop-color="${dark}"/><stop offset="0.5" stop-color="#0a0705"/><stop offset="1" stop-color="#000"/>
  </linearGradient>
  <radialGradient id="g1" cx="0.74" cy="0.42" r="0.62">
    <stop offset="0" stop-color="${gold}" stop-opacity="0.72"/><stop offset="0.4" stop-color="${deep}" stop-opacity="0.4"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="g2" cx="0.2" cy="0.85" r="0.55">
    <stop offset="0" stop-color="${deep}" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0.3">
    <stop offset="0" stop-color="#fff2c4"/><stop offset="0.45" stop-color="${gold}"/><stop offset="1" stop-color="#b8842a"/>
  </linearGradient>
  <linearGradient id="leftfade" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#000" stop-opacity="0.86"/><stop offset="0.55" stop-color="#000" stop-opacity="0.25"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
  </linearGradient>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="0.07"/></feComponentTransfer></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#g1)"/>
<rect width="${W}" height="${H}" fill="url(#g2)"/>
<g>${rings}</g>
<g transform="rotate(-18 1100 450)" opacity="0.5">
  <rect x="780" y="120" width="180" height="900" fill="${gold}" opacity="0.06"/>
  <rect x="1010" y="120" width="60" height="900" fill="${gold}" opacity="0.09"/>
</g>
<g filter="url(#grain)"><rect width="${W}" height="${H}" fill="#000" opacity="0.3"/></g>
<rect width="${W}" height="${H}" fill="url(#leftfade)"/>
<text x="92" y="150" font-family="Georgia, serif" font-size="30" letter-spacing="12" fill="url(#gold)">FOX MOVIE</text>
<text x="94" y="190" font-family="Georgia, serif" font-size="16" letter-spacing="6" fill="#caa25e" opacity="0.85">THE WORLD OF ENTERTAINMENT</text>
<text x="92" y="640" font-family="Georgia, serif" font-size="92" font-weight="700" fill="url(#gold)">${esc(String(title).slice(0, 22))}</text>
<text x="94" y="700" font-family="Helvetica, Arial, sans-serif" font-size="22" letter-spacing="6" fill="#d8bd85" opacity="0.9">${esc(String(subtitle || category || '').toUpperCase())}</text>
<text x="94" y="760" font-family="Helvetica, Arial, sans-serif" font-size="18" letter-spacing="4" fill="#a98f5b">${esc([year, rating ? `★ ${rating}` : ''].filter(Boolean).join('   ·   '))}</text>
<line x1="92" y1="800" x2="560" y2="800" stroke="url(#gold)" stroke-width="1" opacity="0.5"/>
`);
}

/** Logo / favicon FOX MOVIE (or sur noir). */
export function logoMarkSvg(size = 64) {
  return wrapSvg(size, size, `
<defs>
  <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff3c9"/><stop offset="0.5" stop-color="#e6bd63"/><stop offset="1" stop-color="#9c6f1d"/>
  </linearGradient>
</defs>
<rect width="${size}" height="${size}" rx="${size * 0.22}" fill="#0a0705"/>
<rect x="${size * 0.06}" y="${size * 0.06}" width="${size * 0.88}" height="${size * 0.88}" rx="${size * 0.18}" fill="none" stroke="url(#lg)" stroke-width="${size * 0.035}"/>
<text x="50%" y="${size * 0.66}" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="${size * 0.52}" fill="url(#lg)">F</text>
`);
}

/** Miniature d'épisode / vignette de collection. */
export function stillSvg({ id, title, subtitle, seed }) {
  const W = 640;
  const H = 360;
  const h = hashOf(seed || id || title);
  const [gold, deep, dark] = PALETTES[h[6] % PALETTES.length];
  const lines = metrics(title, 34, 520);
  return wrapSvg(W, H, `
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${dark}"/><stop offset="1" stop-color="#000"/></linearGradient>
  <radialGradient id="gl" cx="0.65" cy="0.35" r="0.7"><stop offset="0" stop-color="${gold}" stop-opacity="0.6"/><stop offset="0.5" stop-color="${deep}" stop-opacity="0.3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  <linearGradient id="gd" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="#fff3c9"/><stop offset="0.5" stop-color="${gold}"/><stop offset="1" stop-color="#b07c24"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#gl)"/>
<g transform="rotate(${(h[1] % 30) - 15} 320 180)"><rect x="-100" y="130" width="880" height="100" fill="${gold}" opacity="0.07"/></g>
<rect x="12" y="12" width="${W - 24}" height="${H - 24}" fill="none" stroke="url(#gd)" stroke-width="1.4" opacity="0.8"/>
${lines.map((l, i) => `<text x="36" y="${H - 58 - (lines.length - 1 - i) * 40}" font-family="Georgia, serif" font-size="34" font-weight="700" fill="url(#gd)">${esc(l)}</text>`).join('')}
<text x="36" y="${H - 28}" font-family="Helvetica, Arial, sans-serif" font-size="15" letter-spacing="4" fill="#c7a468">${esc(String(subtitle || '').toUpperCase().slice(0, 46))}</text>
<text x="${W - 34}" y="44" text-anchor="end" font-family="Georgia, serif" font-size="15" letter-spacing="6" fill="url(#gd)">FOX MOVIE</text>
`);
}
