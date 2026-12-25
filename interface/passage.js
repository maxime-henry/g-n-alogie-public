/* D'une forme de l'arbre à l'autre : chaque personne glisse de sa case à son point, ou à sa ligne.
   Une forme se décrit par une carte : numéro de case → { x, y, couleur, voile } à l'écran, avec
     r                   un rond ;
     trace, axe          une part d'anneau : 24 points autour de (x, y), et la direction qu'elle regarde ;
     dx, dy, tirets      la direction du trait qui part vers ses parents, quand la forme en dessine ;
     plat                1 pour un long trait couché entre deux générations, 0 pour les autres. */
import { calme } from './outils.js';

const DUREE = 1350, DECALAGE = 0.45, DEMI = 12;
/** Le temps que mettent les noms à s'effacer avant le départ, puis à paraître à l'arrivée. */
const EFFACE = 220, PARAIT = 320;

const borne = x => Math.max(0, Math.min(1, x));
const doux = x => x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
const entre = (a, b, e) => a + (b - a) * e;
/** De combien un trait s'élance dans l'axe de ses bouts. Un long trait de l'arbre se couche entre deux générations au lieu de faire un grand S. */
export const tension = (x, y, plat = 0) => entre(Math.hypot(x, y) * 0.5, Math.min(Math.hypot(x, y) * 0.5, Math.abs(y) * 0.9), plat);
/** L'arc qui relie deux places d'une même personne : son point de contrôle, tiré vers le centre du cercle. */
export const arc = ([x0, y0], [x1, y1], [cx, cy] = [0, 0]) => [entre((x0 + x1) / 2, cx, 0.45), entre((y0 + y1) / 2, cy, 0.45)];
const etage = n => 31 - Math.clz32(n);

/** Une couleur de la feuille de style, « #1f4e79 » ou « #fff », en trois nombres. */
const rvb = hexa => { const h = hexa.length === 4 ? [...hexa.slice(1)].map(c => c + c).join('') : hexa.slice(1); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
export const couleurs = () => {
  const css = getComputedStyle(document.documentElement), lues = new Map();
  return nom => lues.get(nom) ?? lues.set(nom, rvb(css.getPropertyValue(`--${nom}`).trim())).get(nom);
};

/** Une part d'anneau : l'arc du dehors dans un sens, celui du dedans dans l'autre. */
export function anneau(cx, cy, r0, r1, a0, a1, reste) {
  const axe = (a0 + a1) / 2, r = (r0 + r1) / 2, x = r * Math.sin(axe), y = -r * Math.cos(axe), trace = [];
  for (let i = 0; i < DEMI; i++) { const a = entre(a0, a1, i / (DEMI - 1)); trace.push([r1 * Math.sin(a) - x, -r1 * Math.cos(a) - y]); }
  for (let i = 0; i < DEMI; i++) { const a = entre(a1, a0, i / (DEMI - 1)); trace.push([r0 * Math.sin(a) - x, -r0 * Math.cos(a) - y]); }
  return { x: cx + x, y: cy + y, axe, trace, ...reste };
}
/** Le même tour, pour un rond : ses 24 points se suivent dans le même ordre. */
const rond = (r, axe) => Array.from({ length: 2 * DEMI }, (_, i) => { const a = axe - Math.PI / 2 + Math.PI * (i % DEMI) / (DEMI - 1) + (i < DEMI ? 0 : Math.PI); return [r * Math.sin(a), -r * Math.cos(a)]; });

/** Qui manque d'un côté sort de son plus proche descendant, ou y rentre. */
const absent = (n, carte, autre) => { let k = n; while (k > 1 && !carte.has(k)) k >>= 1; const { x, y } = carte.get(k) ?? autre; return { ...autre, x, y, trace: undefined, dx: undefined, dy: undefined, r: 0, voile: 0 }; };

let cours = null;
export const enPassage = () => Boolean(cours);

/** Où en est chacun maintenant. Un passage interrompu repart de là. */
function maintenant() {
  const t = borne((performance.now() - cours.debut) / DUREE), carte = new Map();
  for (const { n, a, b, retard } of cours.paires) {
    const e = doux(borne(t * (1 + DECALAGE) - DECALAGE * retard)), axe = a.axe ?? b.axe ?? 0;
    const p = { x: entre(a.x, b.x, e), y: entre(a.y, b.y, e), couleur: a.couleur.map((v, i) => entre(v, b.couleur[i], e)), voile: entre(a.voile, b.voile, e), tirets: a.tirets || b.tirets };
    if (a.trace || b.trace) {
      const de = a.trace ?? rond(a.r, axe), vers = b.trace ?? rond(b.r, axe);
      p.axe = axe;
      p.trace = de.map(([x, y], i) => [entre(x, vers[i][0], e), entre(y, vers[i][1], e)]);
    } else p.r = entre(a.r, b.r, e);
    /* Les traits s'effacent en quittant une forme qui en a, et paraissent en arrivant dans une autre. */
    if (a.dx !== undefined || b.dx !== undefined) {
      const [u, v] = [a.dx === undefined ? b : a, b.dx === undefined ? a : b];
      p.dx = entre(u.dx, v.dx, e);
      p.dy = entre(u.dy, v.dy, e);
      p.plat = entre(u.plat ?? 0, v.plat ?? 0, e);
      p.trait = entre(a.trait ?? (a.dx === undefined ? 0 : 1), b.dx === undefined ? 0 : 1, borne(b.dx === undefined ? e * 3 : e * 2 - 1));
    }
    carte.set(n, p);
  }
  return carte;
}

function peint(toile) {
  const { clientWidth: W, clientHeight: H } = toile, ratio = Math.min(2, devicePixelRatio || 1), c = toile.getContext('2d'), carte = maintenant();
  if (toile.width !== Math.round(W * ratio) || toile.height !== Math.round(H * ratio)) { toile.width = Math.round(W * ratio); toile.height = Math.round(H * ratio); }
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, W, H);
  c.lineWidth = 0.8;
  for (const [n, p] of carte) {
    const enfant = carte.get(n >> 1);
    if (!p.trait || !enfant || enfant.dx === undefined) continue;
    const d = tension(p.x - enfant.x, p.y - enfant.y, p.plat);
    c.globalAlpha = 0.5 * p.trait;
    c.strokeStyle = `rgb(${p.couleur})`;
    c.setLineDash(p.tirets ? [2, 3.5] : []);
    c.beginPath();
    c.moveTo(enfant.x, enfant.y);
    c.bezierCurveTo(enfant.x + enfant.dx * d, enfant.y + enfant.dy * d, p.x - p.dx * d, p.y - p.dy * d, p.x, p.y);
    c.stroke();
  }
  for (const { x, y, r, trace, couleur, voile } of carte.values()) {
    if (x < -200 || y < -200 || x > W + 200 || y > H + 200 || voile <= 0) continue;
    c.globalAlpha = voile;
    c.fillStyle = `rgb(${couleur})`;
    c.beginPath();
    if (trace) { for (const [i, [u, v]] of trace.entries()) i ? c.lineTo(x + u, y + v) : c.moveTo(x + u, y + v); c.closePath(); }
    else c.arc(x, y, Math.max(0, r), 0, 2 * Math.PI);
    c.fill();
  }
}

function range() {
  cancelAnimationFrame(cours.trame);
  for (const a of cours.fondus) a.cancel();
  cours.toile.remove();
  const { fin } = cours;
  cours = null;
  fin();
}

/**
 * Passe d'une forme à l'autre.
 * @param section   la vue ;  ancien, nouveau : les éléments des deux formes
 * @param avant     rend la carte de l'ancienne forme ;  apres : celle de la nouvelle, une fois en place
 * @param change    met la nouvelle forme en place, tout de suite
 * @param fin       cache ce qui ne sert plus
 */
export function passe({ section, ancien, nouveau, avant, apres, change, fin }) {
  if (calme.matches || !section.clientWidth) { if (cours) range(); change(); fin(); return; }
  const de = cours ? maintenant() : avant();
  if (cours) range();
  change();
  const vers = apres(), numeros = [...new Set([...de.keys(), ...vers.keys()])].sort((x, y) => x - y), fond = Math.max(1, ...numeros.map(etage));
  const toile = document.createElement('canvas');
  toile.className = 'passage';
  toile.setAttribute('aria-hidden', 'true');
  section.append(toile);
  const paires = numeros.map(n => { const a = de.get(n) ?? absent(n, de, vers.get(n)), b = vers.get(n) ?? absent(n, vers, a); return { n, a, b, retard: etage(n) / fond }; });
  const total = DUREE + PARAIT, fondus = [];
  ancien.hidden = false;
  if (ancien !== nouveau) fondus.push(ancien.animate([{ opacity: 1 }, { opacity: 0 }], { duration: EFFACE, fill: 'forwards' }));
  fondus.push(nouveau.animate([{ opacity: 0 }, { opacity: 0, offset: DUREE / total }, { opacity: 1 }], { duration: total }));
  cours = { toile, paires, debut: performance.now(), fondus, trame: 0, fin };
  const pas = () => {
    if (!toile.isConnected) { if (cours?.toile === toile) range(); return; }
    peint(toile);
    const ecoule = performance.now() - cours.debut;
    toile.style.opacity = ecoule < DUREE + PARAIT / 2 ? 1 : 1 - borne((ecoule - DUREE - PARAIT / 2) / (PARAIT / 2));
    if (ecoule < total) cours.trame = requestAnimationFrame(pas);
    else range();
  };
  pas();
}
