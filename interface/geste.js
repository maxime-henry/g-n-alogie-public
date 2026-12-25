/* Déplacer et zoomer un dessin : au doigt, à la souris, à la molette ou au clavier.
   L'arbre, la carte et la visionneuse partagent ce code. */
import { calme } from './outils.js';

const limite = (x, min, max) => Math.min(max, Math.max(min, x));
/** Entre deux bornes, dans un ordre ou dans l'autre : un dessin plus petit que la zone y reste tout entier. */
const entre = (x, a, b, marge) => limite(x, Math.min(a, b) - marge, Math.max(a, b) + marge);

/**
 * @param {HTMLElement} el  la zone qui reçoit les gestes
 * @param {object} o
 *   monde()      limites du dessin : [x0, y0, x1, y1]
 *   min()        plus petite échelle ;  max : plus grande échelle
 *   hauteur(s)   l'échelle verticale quand le dessin est à l'échelle s, si ce n'est pas la même
 *   couvre       vrai si le dessin ne quitte pas les bords de la zone (la carte) ;  marge() : de combien il le peut quand même
 *   haut(), bas(), droite()   ce que cachent la barre du haut, les réglages du bas et la fiche : le dessin peut s'arrêter là
 *   peint(vue)   dessine, avec vue = { x, y, s }
 *   touche(cible, point)   rend vrai si le toucher a servi à quelque chose
 */
export function geste(el, o) {
  const vue = { x: 0, y: 0, s: 1 };
  const doigts = new Map();
  let trame = 0, course = 0, chemin = 0, debut = 0, depart = null, trace = [], toucheAvant = 0;

  const peint = () => { trame ||= requestAnimationFrame(() => { trame = 0; o.peint(vue); }); };
  const arrete = () => { cancelAnimationFrame(course); course = 0; };
  const echelle = s => limite(s, o.min(), o.max);
  const haute = s => o.hauteur?.(s) ?? s;
  const barre = () => o.haut?.() ?? 0, pied = () => o.bas?.() ?? 0, cote = () => o.droite?.() ?? 0;

  /** L'endroit permis le plus proche de (x, y), à l'échelle s. */
  function cale(x, y, s) {
    const w = el.clientWidth, h = el.clientHeight, [x0, y0, x1, y1] = o.monde().map((v, i) => v * (i % 2 ? haute(s) : s)), marge = o.marge?.() ?? 0;
    return o.couvre
      ? [entre(x, w - cote() - x1, -x0, marge), entre(y, h - pied() - y1, barre() - y0, marge)]
      : [limite(x, w * 0.4 - x1, w * 0.6 - x0), limite(y, h * 0.4 - y1, h * 0.6 - y0)];
  }

  function borne() {
    vue.s = echelle(vue.s);
    [vue.x, vue.y] = cale(vue.x, vue.y, vue.s);
  }

  function zoomeVers(facteur, px, py) {
    const s = echelle(vue.s * facteur);
    vue.x = px - (px - vue.x) * s / vue.s;
    vue.y = py - (py - vue.y) * haute(s) / haute(vue.s);
    vue.s = s;
    borne();
    peint();
  }

  /** Amène le point (x, y) du dessin au point (px, py) de l'écran, à l'échelle s, en un seul mouvement. */
  function va(x, y, s, px = el.clientWidth / 2, py = el.clientHeight / 2, doux = true) {
    arrete();
    const w = el.clientWidth;
    s = echelle(s);
    if (o.couvre && w) {
      const [vx, vy] = cale(px - x * s, py - y * haute(s), s);
      x = (px - vx) / s;
      y = (py - vy) / haute(s);
    }
    if (!doux || calme.matches || !w) {
      Object.assign(vue, { s, x: px - x * s, y: py - y * haute(s) });
      peint();
      return;
    }
    const s0 = vue.s, xa = (px - vue.x) / s0, ya = (py - vue.y) / haute(s0);
    const distance = Math.hypot(x - xa, y - ya) * Math.min(s, s0), t0 = performance.now();
    const duree = Math.min(1100, 420 + distance * 0.5 + Math.abs(Math.log(s / s0)) * 160);
    const recul = Math.min(0.45, distance / 2600);
    const pas = t => {
      const q = Math.min(1, (t - t0) / duree), e = q < 0.5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2;
      vue.s = Math.exp(Math.log(s0) + (Math.log(s) - Math.log(s0)) * e) * (1 - recul * Math.sin(Math.PI * e));
      vue.x = px - (xa + (x - xa) * e) * vue.s;
      vue.y = py - (ya + (y - ya) * e) * haute(vue.s);
      peint();
      course = q < 1 ? requestAnimationFrame(pas) : 0;
    };
    course = requestAnimationFrame(pas);
  }

  /** Montre toute une boîte du dessin dans une partie de l'écran. */
  function cadre([x0, y0, x1, y1], place, marge = 20, doux = true, max = Infinity) {
    const w = place.droite - place.gauche - 2 * marge, h = place.bas - place.haut - 2 * marge;
    const s = Math.min(w / (x1 - x0), h / (y1 - y0), max);
    va((x0 + x1) / 2, (y0 + y1) / 2, s, (place.gauche + place.droite) / 2, (place.haut + place.bas) / 2, doux);
  }

  const point = e => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    arrete();
    try { el.setPointerCapture(e.pointerId); } catch { /* geste déjà fini */ }
    doigts.set(e.pointerId, point(e));
    if (doigts.size > 1) { chemin = Infinity; return; }
    chemin = 0; debut = e.timeStamp; depart = point(e); trace = [];
  });

  el.addEventListener('pointermove', e => {
    const avant = doigts.get(e.pointerId);
    if (!avant) return;
    const ici = point(e);
    if (doigts.size === 1) {
      chemin = Math.max(chemin, Math.hypot(ici.x - depart.x, ici.y - depart.y));
      if (chemin <= 7) return;
      trace.push([e.timeStamp, ici.x, ici.y]);
      if (trace.length > 6) trace.shift();
      vue.x += ici.x - avant.x;
      vue.y += ici.y - avant.y;
      borne();
      peint();
    } else if (doigts.size === 2) {
      const autre = [...doigts].find(([id]) => id !== e.pointerId)[1];
      vue.x += (ici.x - avant.x) / 2;
      vue.y += (ici.y - avant.y) / 2;
      const ecart = p => Math.hypot(p.x - autre.x, p.y - autre.y) || 1;
      zoomeVers(ecart(ici) / ecart(avant), (ici.x + autre.x) / 2, (ici.y + autre.y) / 2);
    }
    doigts.set(e.pointerId, ici);
  });

  function lache(e) {
    if (!doigts.delete(e.pointerId) || doigts.size) return;
    if (e.type === 'pointerup' && chemin < 8 && e.timeStamp - debut < 600) {
      const p = point(e);
      if (o.touche?.(document.elementFromPoint(e.clientX, e.clientY), p)) return;
      if (e.timeStamp - toucheAvant < 320) {
        toucheAvant = 0;
        va((p.x - vue.x) / vue.s, (p.y - vue.y) / haute(vue.s), vue.s * 2, p.x, p.y);
      } else toucheAvant = e.timeStamp;
      return;
    }
    const [a, b] = [trace[0], trace.at(-1)];
    if (!a || b[0] - a[0] < 12 || e.timeStamp - b[0] > 60 || calme.matches) return;
    let vx = (b[1] - a[1]) / (b[0] - a[0]) * 16, vy = (b[2] - a[2]) / (b[0] - a[0]) * 16;
    const glisse = () => {
      vx *= 0.94; vy *= 0.94;
      vue.x += vx; vue.y += vy;
      borne();
      peint();
      course = Math.hypot(vx, vy) > 0.4 ? requestAnimationFrame(glisse) : 0;
    };
    course = requestAnimationFrame(glisse);
  }
  el.addEventListener('pointerup', lache);
  el.addEventListener('pointercancel', lache);

  el.addEventListener('wheel', e => {
    e.preventDefault();
    arrete();
    const p = point(e);
    zoomeVers(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), p.x, p.y);
  }, { passive: false });
  el.addEventListener('gesturestart', e => e.preventDefault());

  /* La souris et le doigt passent par « touche ». Seul le clavier déclenche encore les liens. */
  el.addEventListener('click', e => { if (e.detail) { e.preventDefault(); e.stopPropagation(); } }, true);

  el.addEventListener('keydown', e => {
    const fleche = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70] }[e.key];
    if (fleche) {
      vue.x += fleche[0]; vue.y += fleche[1];
      borne();
      peint();
    } else if (e.key === '+' || e.key === '=') zoome(1.35);
    else if (e.key === '-') zoome(1 / 1.35);
    else return;
    e.preventDefault();
  });

  function zoome(facteur) {
    const px = el.clientWidth / 2, py = el.clientHeight / 2;
    va((px - vue.x) / vue.s, (py - vue.y) / haute(vue.s), vue.s * facteur, px, py);
  }

  return { vue, peint, va, cadre, zoome, arrete, minimum: () => o.min() };
}
