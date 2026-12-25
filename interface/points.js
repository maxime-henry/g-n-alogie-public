/* L'arbre en points : une personne, un point ; un lien, un trait. Deux dispositions pour les mêmes points :
   « points », tout autour du centre, et « arbre », du bas vers le haut. De l'une à l'autre, chaque point glisse à sa place.
   Qui a plusieurs cases, parce qu'on descend de lui par plusieurs chemins, garde un point par case dans « points ».
   Dans « arbre », ses points se rejoignent en un seul, d'où part un trait vers chacun de ses enfants.
   La couleur dit la branche : une par arrière-grand-parent, comme sur la page « Branches ». */
import { $, calme, etat, grand, largeur, placeLibre } from './outils.js';
import { ecrit } from './texte.js';
import { geste } from './geste.js';
import { arc, couleurs as nuancier, tension } from './passage.js';

const LIVRE = '"Garamond du livre", Garamond, Georgia, serif', POLICE = `600 100px ${LIVRE}`;
const RESERVE = ['canard', 'rose', 'orange', 'olive', 'violet', 'brun', 'ardoise'];
/* À partir de cette échelle, tous les noms qui ont la place s'écrivent. */
const DE_PRES = 1.5;
/* De tout près, l'arbre ne grandit plus qu'en largeur : les voisins s'écartent, et parents et enfants restent à portée de vue. */
const HAUTEUR_MAX = 8;
/* La plus grande échelle du cercle de points. Celle de l'arbre se calcule : voir « ecarte ». */
const CERCLE_MAX = 24;
/* La largeur qu'un nom peut toujours prendre avant de passer à la ligne. */
const ETROIT = 70;
const DUREE = 1500, DECALAGE = 0.4;
/* La hauteur de chaque génération au-dessus de la précédente, et la distance entre deux cercles : les plus proches ont la place d'écrire leur nom. */
const MARCHES = [0, 78, 92, 96, 62, 50, 42, 36], CERCLES = [0, 44, 58, 62, 46, 40];
const somme = (pas, g) => Array.from({ length: g }, (_, i) => pas[i + 1] ?? pas.at(-1)).reduce((a, b) => a + b, 0);
const etage = n => 31 - Math.clz32(n);
const doux = x => x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
const borne = x => Math.max(0, Math.min(1, x));

let famille, axeDe, noeuds, hauteur, scene, toile, main, disposition = 'points', avant = null, debut = 0, trame = 0, elus = null, vises = [], survol = 0, boites = [], teintes = new Map(), arbreMax = 14;

/* ------------------------------------------------------------------ les places */

const enHauteur = s => disposition === 'arbre' ? Math.min(s, HAUTEUR_MAX) : s;

const connu = n => n === 1 || famille.cases.has(n) || famille.anonymes.has(n);
/** La branche d'un point : celle de l'arrière-grand-parent, ou du grand-parent dans l'arbre d'un seul couple. */
const rang = () => famille.parties.length ? 3 : 2;
const racine = n => n >> Math.max(0, etage(n) - rang());

function place() {
  const large = grand.matches ? 1240 : 620, bouts = new Map(), tiges = new Map();
  /* De toutes les cases d'une personne, la plus haute la porte dans l'arbre : chacun reste au-dessus de tous ses enfants. */
  for (const [n, p] of famille.cases) { const t = tiges.get(p.id); if (!t || etage(n) > etage(t) || (etage(n) === etage(t) && n < t)) tiges.set(p.id, n); }
  const tige = n => tiges.get(famille.cases.get(n)?.id) ?? n;
  const parentsDe = n => [2 * n, 2 * n + 1].filter(k => connu(k) && tige(k) === k);
  const compte = n => { const l = parentsDe(n); bouts.set(n, l.length ? l.reduce((s, k) => s + compte(k), 0) : 1); return bouts.get(n); };
  compte(1);
  noeuds = new Map();
  const hautes = new Map();
  hauteur = 0;
  const pose = (n, a0, a1) => {
    const parents = parentsDe(n), g = etage(n);
    /* Les huit branches ont la même largeur. Au-delà, chacun a selon le nombre de ses ancêtres. */
    const poids = k => g < rang() ? 1 : bouts.get(k), total = parents.reduce((s, k) => s + poids(k), 0);
    let a = a0;
    const xs = parents.map(k => { const b = a + (a1 - a0) * poids(k) / total, x = pose(k, a, b); a = b; return x; });
    const x = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : (a0 + a1) / 2;
    hautes.set(n, [(x - 0.5) * large, -somme(MARCHES, g), 0, -1]);
    return x;
  };
  pose(1, 0, 1);
  const ajoute = n => {
    /* Tout autour du centre, chacun est dans l'axe de sa case du cercle : de l'un à l'autre, il ne fait que glisser le long de son rayon. */
    const g = etage(n), angle = axeDe(n), r = somme(CERCLES, g);
    hauteur = Math.max(hauteur, g);
    noeuds.set(n, {
      n, g, p: famille.cases.get(n), double: tige(n) !== n, copie: tige(n >> 1) !== n >> 1, tige: tige(n), incertain: famille.incertaine(n), ecart: Infinity,
      /* x, y, puis la direction dans laquelle partent les parents */
      points: [r * Math.sin(angle), -r * Math.cos(angle), Math.sin(angle), -Math.cos(angle)],
      arbre: hautes.get(tige(n)),
      graine: [0, 0, Math.sin(angle), -Math.cos(angle)],
    });
    [2 * n, 2 * n + 1].filter(connu).forEach(ajoute);
  };
  ajoute(1);
  ecarte();

  /* Chaque branche garde sa couleur, sauf si une autre l'a déjà : deux branches ne se confondent jamais. */
  teintes = new Map();
  const voulues = racines().map(n => famille.branche(n).teinte), reserve = RESERVE.filter(x => !voulues.includes(x));
  racines().forEach((n, i) => teintes.set(n, voulues.indexOf(voulues[i]) === i ? voulues[i] : reserve.shift() ?? voulues[i]));
}

/** Dans l'arbre, la distance de chacun à son plus proche voisin, et l'échelle à partir de laquelle tous les noms tiennent côte à côte. */
function ecarte() {
  arbreMax = 14;
  for (let g = 0; g <= hauteur; g++) {
    const l = [...noeuds.values()].filter(k => k.g === g && !k.double).sort((a, b) => a.arbre[0] - b.arbre[0]);
    l.forEach((k, i) => { k.ecart = Math.min(...[l[i - 1], l[i + 1]].filter(Boolean).map(v => Math.abs(v.arbre[0] - k.arbre[0]))); });
    for (const k of l) if (k.p && k.ecart < Infinity) arbreMax = Math.max(arbreMax, (cadreDuNom(k, ETROIT).w + 12) / k.ecart);
  }
}

/** Le rectangle des points choisis, avec de quoi écrire les noms du bord. */
function mesure(garde = () => true) {
  const l = [...noeuds.values()].filter(garde).map(k => k[disposition]), xs = l.map(k => k[0]), ys = l.map(k => k[1]), bas = disposition === 'arbre' ? 44 : 10;
  return [Math.min(...xs) - 10, Math.min(...ys) - 10, Math.max(...xs) + 10, Math.max(...ys) + bas];
}

const avance = () => avant ? borne((performance.now() - debut) / DUREE) : 1;
/** Où est ce point maintenant. Les plus proches du centre partent les premiers. */
const elan = (k, t) => doux(borne(t * (1 + DECALAGE) - DECALAGE * k.g / hauteur));
function ici(k, t) {
  if (t >= 1) return k[disposition];
  const e = elan(k, t), a = k[avant], b = k[disposition];
  return a.map((v, i) => v + (b[i] - v) * e);
}

/** De 0, chaque case a son point, à 1, les points d'une même personne n'en font plus qu'un. */
const reunion = (k, t) => disposition === 'arbre' ? (avant === 'points' ? elan(k, t) : 1) : avant === 'arbre' ? 1 - elan(k, t) : 0;
const cache = k => k.double && disposition === 'arbre';
/** Ce qui ressort. Dans l'arbre, une personne ressort avec le point qui la porte. */
const choisit = cases => { elus = cases && new Set(disposition === 'arbre' ? [...cases].flatMap(n => [n, noeuds.get(n)?.tige ?? n]) : cases); };

/* ------------------------------------------------------------------ dessin */

const dates = p => { const [a, b] = [p.naissance, p.deces].map(d => d?.annee ?? ''); return a || b ? `${a || '?'}–${b || '?'}` : ''; };

/** Coupe un nom en lignes qui tiennent dans cette largeur. */
function lignesDe(texte, corps, max) {
  const lignes = [];
  for (const mot of texte.split(' ')) {
    const suite = lignes.length ? `${lignes.at(-1)} ${mot}` : mot;
    if (lignes.length && largeur(suite, POLICE) * corps <= max) lignes[lignes.length - 1] = suite;
    else lignes.push(mot);
  }
  return lignes;
}

/** Les lignes d'un nom et de ses dates, et la place qu'elles prennent. */
function cadreDuNom(k, max) {
  const texte = k.p?.nomComplet ?? (k.n === 1 && disposition === 'arbre' ? 'Notre famille' : '');
  if (!texte) return null;
  const corps = k.n === 1 ? 24 : k.g === 2 ? 18 : k.g === 3 ? 15.5 : 14, petit = Math.max(12.5, corps * 0.8);
  const lignes = lignesDe(texte, corps, max), quand = k.p ? dates(k.p) : '';
  const w = Math.max(...lignes.map(l => largeur(l, POLICE) * corps), quand ? largeur(quand, POLICE) * petit : 0), h = lignes.length * corps * 1.1 + (quand ? petit * 1.2 : 0);
  return { k, lignes, quand, corps, petit, w, h };
}

/** Les places possibles d'un nom, la meilleure d'abord : sous le point dans l'arbre ; dans le cercle, à côté du point, sinon dessous, dessus ou de l'autre côté. */
function etiquettes(k, x, y, r, s) {
  const pose = (max, cote, dessus = false) => {
    const b = cadreDuNom(k, max);
    if (!b) return [];
    const x0 = cote ? x + cote * (r + 6) - (cote < 0 ? b.w : 0) : x - b.w / 2, y0 = cote ? y - b.h / 2 : dessus ? y - r - 5 - b.h : y + r + 5;
    return [{ ...b, cote, x0, y0, x1: x0 + b.w, y1: y0 + b.h }];
  };
  if (k.n === 1) return pose(400, 0);
  if (disposition === 'arbre') return pose(Math.max(ETROIT, k.ecart * s - 10), 0);
  const cote = k.points[0] < -1 ? -1 : 1;
  return [...pose(150, cote), ...(s < DE_PRES ? [] : [...pose(ETROIT, 0), ...pose(ETROIT, 0, true), ...pose(150, -cote)])];
}

function ecris(c, b, couleurs) {
  c.textAlign = b.cote ? (b.cote > 0 ? 'left' : 'right') : 'center';
  c.textBaseline = 'alphabetic';
  c.lineJoin = 'round';
  c.lineWidth = 4;
  c.strokeStyle = couleurs.fond;
  const x = b.cote ? (b.cote > 0 ? b.x0 : b.x1) : (b.x0 + b.x1) / 2;
  let y = b.y0;
  for (const l of [...b.lignes, b.quand].filter(Boolean)) {
    const date = l === b.quand, corps = date ? b.petit : b.corps;
    c.font = `${date ? 500 : 600} ${corps}px ${LIVRE}`;
    y += corps * (date ? 1.05 : 0.9);
    c.strokeText(l, x, y);
    c.fillStyle = date ? couleurs.gris : couleurs.encre;
    c.fillText(l, x, y);
    y += corps * (date ? 0.15 : 0.2);
  }
}

/** Toutes les cases de cette personne, si elle en a plusieurs. */
const doubles = n => { const p = famille.cases.get(n), l = p ? famille.casesDe(p.id) : []; return l.length > 1 ? l : []; };

const rayon = (k, grossi) => (k.g === 0 ? 6 : k.g < 3 ? 5 : k.g === 3 ? 4.2 : k.g < 6 ? 2.9 : 2.3) * grossi;
const grossissement = s => Math.max(0.8, Math.min(2.6, s ** 0.6));

function peint({ x: ox, y: oy, s }) {
  const W = scene.clientWidth, H = scene.clientHeight, ratio = Math.min(3, devicePixelRatio || 1);
  if (!W) return;
  if (toile.width !== Math.round(W * ratio) || toile.height !== Math.round(H * ratio)) { toile.width = Math.round(W * ratio); toile.height = Math.round(H * ratio); }
  const c = toile.getContext('2d'), css = getComputedStyle(document.documentElement), lit = nom => css.getPropertyValue(`--${nom}`).trim();
  const couleurs = { fond: lit('fond'), encre: lit('encre'), gris: lit('encre-2') }, encres = new Map([...teintes].map(([n, nom]) => [n, lit(nom)]));
  const teinte = n => etage(n) < 2 ? couleurs.encre : encres.get(racine(n)) ?? encres.get(2 * n) ?? couleurs.gris;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, W, H);

  const t = avance(), grossi = grossissement(s), sy = enHauteur(s), places = new Map();
  for (const k of noeuds.values()) { const [x, y, dx, dy] = ici(k, t); places.set(k.n, { k, x: x * s + ox, y: y * sy + oy, dx, dy, r: rayon(k, grossi), uni: reunion(k, t) }); }
  const pale = n => elus && !elus.has(n);

  c.lineWidth = Math.min(1.6, 0.9 * grossi);
  for (const { k, x, y, dx, dy, uni } of places.values()) {
    const enfant = places.get(k.n >> 1);
    /* Au-dessus de deux points réunis, les traits de l'un couvrent ceux de l'autre : un seul suffit. */
    if (!enfant || (k.copie && uni >= 1)) continue;
    const d = tension(x - enfant.x, y - enfant.y, k.double ? uni : 0);
    c.globalAlpha = (pale(k.n) || pale(k.n >> 1) ? 0.1 : elus ? 0.85 : 0.5) * (k.copie ? 1 - uni : 1);
    c.strokeStyle = teinte(k.n);
    c.setLineDash(k.incertain ? [2, 3.5] : []);
    c.beginPath();
    c.moveTo(enfant.x, enfant.y);
    c.bezierCurveTo(enfant.x + enfant.dx * d, enfant.y + enfant.dy * d, x - dx * d, y - dy * d, x, y);
    c.stroke();
  }
  c.setLineDash([]);
  /* Tout autour du centre, un arc relie les points d'une même personne. */
  const memes = disposition === 'points' && t >= 1 ? vises.length ? vises : doubles(survol) : [];
  memes.slice(1).forEach((n, i) => {
    const a = places.get(memes[i]), b = places.get(n);
    c.globalAlpha = 0.9;
    c.lineWidth = 1.8;
    c.strokeStyle = couleurs.encre;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(...arc([a.x, a.y], [b.x, b.y], [ox, oy]), b.x, b.y);
    c.stroke();
  });
  for (const { k, x, y, r, uni } of places.values()) {
    if (k.double && uni >= 1) continue;
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    c.globalAlpha = (pale(k.n) ? 0.16 : k.incertain ? 0.6 : 1) * (k.double ? 1 - uni : 1);
    c.fillStyle = teinte(k.n);
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fill();
    if (vises.includes(k.n) || memes.includes(k.n)) { c.globalAlpha = 1; c.lineWidth = 2; c.strokeStyle = couleurs.encre; c.beginPath(); c.arc(x, y, r + 4, 0, 2 * Math.PI); c.stroke(); }
  }

  /* Un nom ne s'écrit que s'il ne couvre ni un autre nom, ni un autre point. En chemin, seuls les plus proches gardent le leur. */
  boites = [];
  const visibles = [...places.values()].filter(({ k, x, y }) => !cache(k) && x > -80 && y > -40 && x < W + 80 && y < H + 40);
  const ordre = visibles.filter(({ k }) => !pale(k.n) && (k.g < 3 || (t >= 1 && (k.g < 4 || elus || s >= DE_PRES)))).sort((a, b) => vises.includes(b.k.n) - vises.includes(a.k.n) || a.k.g - b.k.g || a.x - b.x);
  for (const { k, x, y, r } of ordre) {
    const libre = b => boites.every(o => b.x1 + 5 < o.x0 || b.x0 - 5 > o.x1 || b.y1 + 2 < o.y0 || b.y0 - 2 > o.y1)
      && (k.g < 3 || vises.includes(k.n) || visibles.every(o => o.k === k || o.x + o.r < b.x0 || o.x - o.r > b.x1 || o.y + o.r < b.y0 || o.y - o.r > b.y1));
    const b = etiquettes(k, x, y, r, s).find(libre);
    if (b && (vises.includes(k.n) || (b.x0 > 2 && b.x1 < W - 2))) boites.push(b);
  }
  c.globalAlpha = 1;
  for (const b of boites) ecris(c, b, couleurs);
  const vu = t >= 1 && places.get(survol);
  if (vu && !boites.some(b => b.k.n === survol)) { const [b] = etiquettes(vu.k, vu.x, vu.y, vu.r, s); if (b) ecris(c, b, couleurs); }

  if (t < 1) { cancelAnimationFrame(trame); trame = requestAnimationFrame(() => peint(main.vue)); } else avant = null;
}

/* ------------------------------------------------------------------ gestes */

/** Le point le plus près du doigt, ou la personne dont on touche le nom. */
function vise({ x, y }, portee) {
  const { x: ox, y: oy, s } = main.vue, sy = enHauteur(s);
  let n = 0, mieux = portee;
  for (const k of noeuds.values()) { if (cache(k)) continue; const [a, b] = k[disposition], d = Math.hypot(a * s + ox - x, b * sy + oy - y); if (d < mieux) { mieux = d; n = k.n; } }
  return n || (boites.find(b => x > b.x0 - 4 && x < b.x1 + 4 && y > b.y0 - 4 && y < b.y1 + 4)?.k.n ?? 0);
}

/** La place que laissent la fiche et les réglages, en haut et en bas. */
function degage() {
  const l = placeLibre(scene);
  return { ...l, haut: l.haut + 58, bas: Math.min(l.bas, $('#v-arbre .bas-de-vue').offsetTop || l.bas) };
}

const tout = (glisse = true) => main.cadre(mesure(), degage(), grand.matches ? 26 : 14, glisse, 1.3);
const racines = () => [...noeuds.keys()].filter(n => etage(n) === rang() && famille.cases.has(n));

export const points = {
  /** `axe(n)` : la direction de cette case dans le cercle, en radians depuis le haut. */
  prepare(element, axe) {
    axeDe = axe;
    famille = etat.famille;
    scene = element;
    scene.innerHTML = '<canvas aria-hidden="true"></canvas>';
    toile = $('canvas', scene);
    elus = null;
    vises = [];
    survol = 0;
    place();
    main = geste(scene, {
      monde: mesure, hauteur: enHauteur, get max() { return disposition === 'arbre' ? arbreMax : CERCLE_MAX; }, peint,
      min: () => { const [x0, y0, x1, y1] = mesure(); return Math.min(scene.clientWidth / (x1 - x0), scene.clientHeight / (y1 - y0)) * 0.6; },
      touche(_, point) {
        const n = vise(point, 20), p = famille.cases.get(n);
        if (!n) return false;
        location.hash = p ? `p-${p.id}` : 'branches';
        return true;
      },
    });
    scene.onpointermove = e => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const r = scene.getBoundingClientRect(), n = vise({ x: e.clientX - r.left, y: e.clientY - r.top }, 12);
      if (n === survol) return;
      survol = n;
      scene.style.cursor = n ? 'pointer' : '';
      main.peint();
    };
    document.fonts?.load(`600 20px ${LIVRE}`).then(() => { ecarte(); main.peint(); });
  },
  /** Passe à une disposition : les points y glissent depuis `depuis`, sortent du centre (« graine »), ou y sont tout de suite. */
  dispose(nouvelle, depuis = null) {
    /* Les deux dispositions n'ont pas la même hauteur de près : ce qui est au milieu de l'écran y reste. */
    const milieu = scene.clientHeight / 2, y = (milieu - main.vue.y) / enHauteur(main.vue.s);
    disposition = nouvelle;
    main.vue.y = milieu - y * enHauteur(main.vue.s);
    avant = calme.matches ? null : depuis;
    debut = performance.now();
    elus = null;
    vises = [];
    tout(avant && avant !== 'graine');
  },
  /** Où est chaque point à l'écran, pour passer à une autre forme. */
  releve() {
    const { x, y, s } = main.vue, sy = enHauteur(s), t = avance(), grossi = grossissement(s), lit = nuancier();
    return new Map([...noeuds.values()].map(k => {
      const [a, b, dx, dy] = ici(k, t), teinte = k.g < 2 ? 'encre' : teintes.get(racine(k.n)) ?? teintes.get(2 * k.n) ?? 'encre-2';
      return [k.n, { x: a * s + x, y: b * sy + y, r: rayon(k, grossi), couleur: lit(teinte), voile: cache(k) ? 0 : k.incertain ? 0.6 : 1, dx, dy, plat: k.double ? reunion(k, t) : 0, tirets: k.incertain }];
    }));
  },
  /** La légende : une couleur par branche. */
  cles: () => racines().map(n => {
    const b = famille.branche(n), gens = new Set([...noeuds.values()].filter(k => k.p && racine(k.n) === n).map(k => k.p.id));
    return `<button data-racine="${n}" aria-pressed="false"><i style="--c:var(--${teintes.get(n)})"></i>${ecrit(b.nom)}<span>${gens.size}</span></button>`;
  }).join(''),
  /** Fait ressortir la branche d'une clé de la légende, ou plus rien. */
  allume(n) { vises = []; choisit(n ? [...noeuds.keys()].filter(k => racine(k) === n) : null); main.peint(); },
  /** Une personne, et le chemin qui la relie au centre. */
  fiche(p) {
    const cases = p ? famille.casesDe(p.id).filter(n => noeuds.has(n)) : [];
    vises = cases;
    choisit(cases.length ? cases.flatMap(n => Array.from({ length: etage(n) + 1 }, (_, i) => n >> i)) : null);
    if (!cases.length) return main.peint();
    /* Dans l'arbre, un seul point : on montre les chemins qui descendent de lui jusqu'au centre. */
    if (cases.length > 1 && disposition === 'arbre') return main.cadre(mesure(k => elus.has(k.n)), degage(), 40, true, 2);
    if (cases.length > 1) return main.cadre(mesure(k => cases.includes(k.n)), degage(), 40, true, 2);
    const [x, y] = noeuds.get(cases[0])[disposition], l = degage();
    main.va(x, y, Math.max(2.2, main.vue.s), (l.gauche + l.droite) / 2, (l.haut + l.bas) / 2);
  },
  branche(b) {
    vises = [];
    const siens = [...noeuds.keys()].filter(n => famille.cases.has(n) && famille.branche(n) === b), poses = siens.filter(n => !cache(noeuds.get(n)));
    choisit(siens);
    main.cadre(mesure(k => (poses.length ? poses : siens).includes(k.n)), degage(), 50, true, 3);
  },
  zoome: facteur => main.zoome(facteur),
  tout,
  montre: () => main.peint(),
  redimensionne() { place(); tout(false); },
};
