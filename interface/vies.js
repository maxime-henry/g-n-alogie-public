/* La frise des vies : chaque ancêtre est une ligne, de sa naissance à sa mort. Les bandes sont les communes, rangées selon
   leurs distances : deux lignes proches sont deux vies proches. Toucher une ligne la détache : ses communes se resserrent pour
   tenir à l'écran, ses proches restent, les autres s'effacent derrière.
   lignes.js donne les places, ce fichier dessine. */
import { $, calme, etat, grand, largeur, placeLibre } from './outils.js';
import { de, ecrit } from './texte.js';
import { communeDe, grandesCommunes } from './arbre.js';
import { distance, longueur } from './presence.js';
import { geste } from './geste.js';
import { Lignes } from './lignes.js';

const AXE = 44;           /* hauteur des années et de l'histoire, au-dessus des lignes */
const MARGE = 178;        /* place des noms de communes, sur un grand écran */
const LISIBLE = 13;       /* écart entre deux lignes, en pixels, à partir duquel chacune porte son nom */
const SERRE = 1.7;        /* le plus petit écart entre deux lignes */
const AMPLE = 44;         /* le plus grand écart entre deux lignes, autour d'une personne */
const OMBRE = 0.13;       /* ce qui reste de ceux qui ne sont pas de sa famille */
const PRES = 14;          /* on touche une ligne à tant de pixels près */
const FORT = 7;           /* épaisseur de la vie choisie */
const DUREE = 900;
const LIVRE = '"Garamond du livre", Garamond, Georgia, serif', OUTIL = '-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, "Segoe UI", Roboto, sans-serif';

let section, scene, toile, ctx, main, lignes, plan, avant = null, depuis = 0, trame = 0, naissance = 0;
let choisi = null, annee = null, survol = null, lignee = null, couleurs = {}, teintes, points = [];

const vie = id => etat.donnees.presence.vie(id);
const personne = id => etat.donnees.personnes.get(id);
const sombre = matchMedia('(prefers-color-scheme: dark)');

/* ------------------------------------------------------------------ la place de chaque chose */

/** Le cadre où passent les lignes. */
function cadre() {
  const p = placeLibre(scene);
  return { gauche: grand.matches ? MARGE : 0, droite: p.droite, haut: p.haut + 66 + AXE, bas: grand.matches ? p.bas - 14 : p.bas - 10 };
}

/** Pose le plan dans le cadre. Autour d'une personne, sa vie prend toute la largeur, et ses communes toute la hauteur. */
function mesure(range) {
  const c = cadre(), large = c.droite - c.gauche, haut = Math.max(120, c.bas - c.haut), v = range.centre && vie(range.centre);
  const etendue = v ? Math.max(24, v.a - v.de) + 10 : range.a - range.de + 6;
  const an = v ? large / etendue : Math.max(large / etendue, grand.matches ? 0 : 3);
  const rang = v ? Math.min(AMPLE, haut / (range.hauteur + 1)) : Math.max(haut / (range.hauteur + 1), SERRE);
  return { ...range, c, an, rang, x0: v ? v.de - 5 : range.de - 3 };
}

const monde = () => [c0(plan.de - 3), 0, c0(plan.a + 3), (plan.hauteur + 1) * plan.rang];
const c0 = x => (x - plan.x0) * plan.an;
/** Année et rang vers l'écran, dans un plan et une vue. */
const versX = (x, p = plan, v = main.vue) => v.x + (x - p.x0) * p.an * v.s;
const versY = (r, p = plan, v = main.vue) => v.y + (r + 0.5) * p.rang * v.s;

function recadre(doux) {
  const c = cadre();
  avant = doux && !calme.matches && plan ? { plan, vue: { ...main.vue }, part: 1 } : null;
  plan = mesure(lignes.range(choisi, grand.matches ? 0 : 1));
  /* Sur un téléphone, on voit d'abord l'époque la mieux connue. */
  const debut = !choisi && c0(plan.a + 3) > c.droite - c.gauche + 1 ? c0(1700) : 0;
  Object.assign(main.vue, { s: 1, x: c.gauche - debut, y: c.haut });
  main.va(debut, 0, 1, c.gauche, c.haut, false);
  depuis = performance.now();
  peint();
}

/* ------------------------------------------------------------------ couleurs */

function lisCouleurs() {
  const style = getComputedStyle(document.documentElement);
  for (const nom of ['fond', 'encre', 'encre-2', 'filet', 'filet-doux', 'fond-2', 'zone-1', 'zone-2', 'zone-3', 'zone-4', 'zone-autre', 'zone-inconnue', etat.famille.teinte]) couleurs[nom] = style.getPropertyValue(`--${nom}`).trim();
}

/** La couleur dit la commune où l'on est né, comme dans l'arbre. */
function teinteVies() {
  const grandes = grandesCommunes(etat.famille.membres);
  teintes = new Map(lignes.ids.map(id => {
    const c = communeDe(personne(id)), i = grandes.indexOf(c);
    return [id, i >= 0 ? `zone-${i + 1}` : c ? 'zone-autre' : 'zone-inconnue'];
  }));
  return grandes;
}

/* ------------------------------------------------------------------ dessin */

const peint = () => { trame ||= requestAnimationFrame(t => { trame = 0; dessine(t); }); };

/** Ceux dont on descend, et ceux qui en descendent : le fil d'une personne, jusqu'à nous. */
function fil(id) {
  const vus = new Set([id]), suit = (x, vers) => vers(personne(x)).filter(y => y && teintes.has(y) && !vus.has(y)).forEach(y => { vus.add(y); suit(y, vers); });
  suit(id, p => [p.pere, p.mere]);
  suit(id, p => p.enfants);
  for (const c of personne(id).conjoints) if (teintes.has(c)) vus.add(c);
  return vus;
}

/** Une place libre pour un texte : rend vrai et la garde, ou rend faux. */
function placeur() {
  const pris = [];
  return (x, y, l, h) => {
    if (pris.some(p => x < p[0] + p[2] && p[0] < x + l && y < p[1] + p[3] && p[1] < y + h)) return false;
    pris.push([x, y, l, h]);
    return true;
  };
}

function dessine(maintenant) {
  const { clientWidth: W, clientHeight: H } = scene, ratio = Math.min(3, devicePixelRatio || 1);
  if (!W) return;
  if (toile.width !== Math.round(W * ratio) || toile.height !== Math.round(H * ratio)) [toile.width, toile.height] = [Math.round(W * ratio), Math.round(H * ratio)];
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const q = avant ? Math.min(1, (maintenant - depuis) / DUREE) : 1, e = q < 0.5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2;
  if (q >= 1) avant = null;
  const ouverture = calme.matches ? 1 : Math.min(1, (maintenant - naissance) / 1500);
  if (avant || ouverture < 1) peint();

  const c = cadre(), mix = (a, b) => a + (b - a) * e;
  const X = x => avant ? mix(versX(x, avant.plan, avant.vue), versX(x)) : versX(x);
  const pas = avant ? mix(avant.plan.rang * avant.vue.s, plan.rang * main.vue.s) : plan.rang * main.vue.s;
  /** La hauteur d'un tronçon et sa présence : il glisse d'un plan à l'autre, ou s'efface. */
  const Y = t => {
    const la = plan.rangs.get(t), ici = avant?.plan.rangs.get(t);
    if (!avant) return la === undefined ? null : { y: versY(la), o: 1 };
    if (la === undefined && ici === undefined) return null;
    const y0 = ici === undefined ? null : versY(ici, avant.plan, avant.vue), y1 = la === undefined ? null : versY(la);
    return { y: y0 === null ? y1 : y1 === null ? y0 : mix(y0, y1), o: y0 === null ? e : y1 === null ? 1 - e : 1 };
  };

  dessineFond(c, X, avant ? e : 1, W);

  const vif = survol ? fil(survol.id) : choisi ? null : lignee, v = choisi && vie(choisi), eux = choisi ? new Set([choisi, ...lignes.directs(choisi)]) : null;
  points = [];
  const epais = Math.min(4, Math.max(1.1, pas * 0.46)), fin = X(plan.de + (plan.a - plan.de) * (1 - (1 - ouverture) ** 3));
  ctx.save();
  ctx.beginPath();
  ctx.rect(c.gauche, c.haut - 4, W - c.gauche, H - c.haut + 4);
  ctx.clip();
  if (ouverture < 1) { ctx.beginPath(); ctx.rect(0, 0, fin, H); ctx.clip(); }

  const force = id => {
    if (annee && !survol) return etat.donnees.presence.vivant(id, annee) ? 1 : 0.12;
    if (choisi) return id === choisi || id === survol?.id ? 1 : !eux.has(id) ? avant ? mix(1, OMBRE) : OMBRE : 0.8;
    return vif && !vif.has(id) ? 0.13 : 1;
  };
  /* Les liens d'abord, puis les vies, et celles qu'on regarde par-dessus. */
  const rang = id => (choisi === id ? 4 : survol?.id === id ? 3 : eux ? +eux.has(id) : vif?.has(id) ? 2 : 0);
  const ordre = [...lignes.ids].sort((a, b) => rang(a) - rang(b)), noms = [];
  /* Hors de la vie choisie, tout pâlit. */
  const voile = () => {
    ctx.globalAlpha = 0.72 * e;
    ctx.fillStyle = couleurs.fond;
    if (X(v.de) > c.gauche) ctx.fillRect(c.gauche, c.haut - 4, X(v.de) - c.gauche, H);
    if (X(v.a) < W) ctx.fillRect(X(v.a), c.haut - 4, W - X(v.a), H);
    ctx.globalAlpha = 1;
  };
  for (const id of ordre) dessineLien(id, X, Y, force(id), pas, W);
  for (const id of ordre) {
    if (id === choisi) voile();
    const ts = lignes.troncons.get(id).map(t => ({ t, ...Y(t) })).filter(x => x.y !== undefined);
    if (!ts.length || X(ts.at(-1).t.a) < c.gauche || X(ts[0].t.de) > W) continue;
    const f = force(id), w = rang(id) === 4 ? mix(epais, FORT) : rang(id) === 3 ? Math.max(4, epais) : eux ? (rang(id) ? 2 : 1.2) : rang(id) ? Math.max(2, epais) : epais;
    /* Un liseré de fond passe sous la vie choisie : elle coupe les autres au lieu de s'y mêler. */
    if (rang(id) === 4) dessineVie(id, ts, X, f, w, true, 3 * e);
    dessineVie(id, ts, X, f, w, rang(id) > 0);
    if (eux ? rang(id) : f > 0.3 || vif?.has(id)) noms.push({ id, ts, f, rang: rang(id) });
  }
  if (!avant && ouverture >= 1) dessineNoms(noms, X, pas, c, W, H);
  ctx.restore();

  dessineAxe(c, X, W, H);
  dessineCommunes(c, avant ? e : 1, H);
}

/** Une bande par commune, tant qu'on y trouve quelqu'un. */
function dessineFond(c, X, e, W) {
  ctx.globalAlpha = e;
  ctx.fillStyle = couleurs['fond-2'];
  plan.bandes.forEach(b => {
    const y = versY(b.y0 - 0.6), h = versY(b.y1 - 0.4) - y;
    ctx.beginPath();
    const x = Math.max(c.gauche, X(b.de - 4)), x1 = Math.min(W + 10, X(b.a + 4));
    if (x1 <= x) return;
    ctx.roundRect(x, y, x1 - x, h, Math.min(6, h / 2));
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

/** La vie elle-même. Pleine là où le lieu est connu, pâle là où on le suppose, en pointillé quand ce sont les dates. */
function dessineVie(id, ts, X, f, w, seul, lisere = 0) {
  const v = vie(id), p = personne(id), couleur = couleurs[lisere ? 'fond-2' : teintes.get(id)];
  w += 2 * lisere;
  const courbe = i => Math.min(5, (ts[i].t.a - ts[i].t.de) / 2, ts[i + 1] ? (ts[i + 1].t.a - ts[i + 1].t.de) / 2 : 9);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = w;
  ctx.lineCap = 'butt';
  ts.forEach(({ t, y, o }, i) => {
    const suivant = ts[i + 1]?.t.de === t.a ? ts[i + 1] : null, venu = i > 0 && ts[i - 1].t.a === t.de ? courbe(i - 1) : 0;
    const de = t.de + venu, a = t.a - (suivant ? courbe(i) : 0);
    if (!lisere) points.push({ id, x0: X(t.de), x1: X(t.a), y });
    for (const m of lisere ? [{ de, a, sur: true }] : t.morceaux) {
      /* Trois parts : avant la première date connue, entre les deux, après la dernière. */
      for (const [x, z, dates] of [[m.de, Math.min(m.a, v.premiere), false], [Math.max(m.de, v.premiere), Math.min(m.a, v.derniere), true], [Math.max(m.de, v.derniere), m.a, false]]) {
        const g = Math.max(x, de), d = Math.min(z, a);
        if (d <= g) continue;
        ctx.globalAlpha = f * o * (m.sur ? 1 : 0.48);
        ctx.setLineDash(dates || lisere ? [] : [Math.max(1.5, w), Math.max(3, w * 1.6)]);
        ctx.beginPath();
        ctx.moveTo(X(g), y);
        ctx.lineTo(X(d), y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    if (!suivant) return;
    const k = courbe(i), x0 = X(t.a - k), x1 = X(t.a + k), mi = (x0 + x1) / 2;
    ctx.globalAlpha = f * Math.min(o, suivant.o) * (lisere ? 1 : seul ? 0.9 : 0.45);
    ctx.lineWidth = seul ? w : Math.max(1, w * 0.7);
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.bezierCurveTo(mi, y, mi, suivant.y, x1, suivant.y);
    ctx.stroke();
    ctx.lineWidth = w;
  });
  if (lisere) { ctx.globalAlpha = 1; return; }
  const r = Math.max(1.5, Math.min(w > 6 ? 6.5 : 4.5, w * 1.15)), net = x => x?.annee && x.precision === 'exacte';
  if (net(p.naissance) && ts[0].t.de === v.de) {
    ctx.globalAlpha = f * ts[0].o;
    ctx.fillStyle = couleur;
    ctx.beginPath();
    ctx.arc(X(v.de), ts[0].y, r, 0, 7);
    ctx.fill();
  }
  const fin = ts.at(-1);
  if (net(p.deces) && fin.t.a === v.a) {
    ctx.globalAlpha = f * fin.o;
    ctx.fillStyle = couleurs.fond;
    ctx.lineWidth = Math.max(1, r * 0.42);
    ctx.beginPath();
    ctx.arc(X(v.a), fin.y, r, 0, 7);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** De la mère, ou du père, à l'enfant qui naît. */
function dessineLien(id, X, Y, f, pas, W) {
  const p = personne(id), v = vie(id), sien = lignes.troncons.get(id)[0], la = Y(sien);
  if (!la) return;
  const parent = [p.mere, p.pere].map(x => x && lignes.troncon(x, v.de)).filter(Boolean).map(t => ({ t, ...Y(t) })).filter(x => x.y !== undefined).sort((a, b) => Math.abs(a.y - la.y) - Math.abs(b.y - la.y))[0];
  if (!parent) return;
  const x1 = X(v.de), x0 = X(v.de - 3), mi = (x0 + x1) / 2;
  if (x1 < 0 || x0 > W) return;
  ctx.globalAlpha = f * Math.min(la.o, parent.o) * (survol || choisi ? 0.75 : 0.4);
  ctx.strokeStyle = couleurs[teintes.get(id)];
  ctx.lineWidth = Math.max(0.7, Math.min(1.4, pas * 0.16));
  ctx.setLineDash(p.parentsIncertains ? [2, 3] : []);
  ctx.beginPath();
  ctx.moveTo(x0, parent.y);
  ctx.bezierCurveTo(mi, parent.y, mi, la.y, x1, la.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

/** Le nom s'écrit sur sa ligne, au début de ce qu'on en voit. */
function dessineNoms(liste, X, pas, c, W, H) {
  const libre = placeur(), tous = pas >= LISIBLE - 1;
  const police = Math.min(17, Math.max(14, pas * 0.95));
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  /* Rien ne s'écrit sur la vie choisie. Son nom se pose au-dessus ; sur un téléphone, la fiche le dit déjà. */
  if (choisi) {
    for (const p of points) if (p.id === choisi) libre(p.x0, p.y - 5, p.x1 - p.x0, 10);
    if (!grand.matches) for (const b of plan.bandes) libre(0, versY(b.y0 - 0.5), 150, 18);
  }
  for (const { id, ts, rang, f } of liste.sort((a, b) => b.rang - a.rang)) {
    if ((!tous && !rang) || (rang === 4 && !grand.matches)) continue;
    const t = rang >= 3 ? police + 3 : police, nom = personne(id).nomComplet, l = largeur(nom, `500 100px ${LIVRE}`) * t;
    for (const { t: s, y: sienne } of rang === 4 ? [...ts].sort((a, b) => (b.t.a - b.t.de) - (a.t.a - a.t.de)) : ts) {
      const y = rang === 4 ? sienne - t * 0.85 : sienne;
      const x = Math.max(X(s.de + (rang === 4 && s !== ts[0].t ? Math.min(5, (s.a - s.de) / 2) : 0)) + 9, c.gauche + 8);
      if (y < c.haut || y > H || x + l > Math.min(X(s.a) - 4, W) || !libre(x - 3, y - t * 0.42, l + 6, t * 0.84)) continue;
      ctx.font = `500 ${t}px ${LIVRE}`;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = couleurs['fond-2'];
      ctx.lineWidth = 5;
      ctx.strokeText(nom, x, y);
      ctx.globalAlpha = Math.max(0.7, f);
      ctx.fillStyle = couleurs.encre;
      ctx.fillText(nom, x, y);
      break;
    }
  }
  ctx.globalAlpha = 1;
}

function dessineAxe(c, X, W, H) {
  ctx.fillStyle = couleurs.fond;
  ctx.fillRect(0, 0, W, c.haut - 4);
  const parAn = X(1) - X(0), saut = [1, 5, 10, 25, 50, 100].find(s => s * parAn >= 56) ?? 100;
  const de = plan.x0 + (0 - main.vue.x) / (plan.an * main.vue.s) - 5, a = de + W / parAn + 10, libre = placeur(), y = c.haut - 14;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.font = `500 16px ${LIVRE}`;
  const reperes = [annee, survol?.annee].filter(Boolean);
  if (reperes.length) {
    const la = reperes.at(-1), x = X(la);
    if (x >= c.gauche) {
      ctx.strokeStyle = couleurs.encre;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(x, c.haut - 8);
      ctx.lineTo(x, H);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.font = `500 22px ${LIVRE}`;
      libre(x - 28, y - 18, 56, 22);
      ctx.fillStyle = couleurs.encre;
      ctx.fillText(la, x, y);
      ctx.font = `500 16px ${LIVRE}`;
    }
  }
  ctx.strokeStyle = couleurs.filet;
  ctx.lineWidth = 1;
  for (let x = Math.ceil(de / saut) * saut; x <= a; x += saut) {
    const px = X(x);
    if (px < c.gauche + 14 || px > W - 14) continue;
    if (libre(px - 18, y - 12, 36, 14)) { ctx.fillStyle = couleurs['encre-2']; ctx.fillText(x, px, y); }
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(px, c.haut - 9);
    ctx.lineTo(px, c.haut - 4);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  /* L'histoire autour, là où il y a la place. */
  ctx.textAlign = 'left';
  ctx.font = `400 12.5px ${OUTIL}`;
  for (const h of etat.famille.histoire) {
    const px = X(h.annee), l = ctx.measureText(h.titre).width;
    if (px < c.gauche || px + l + 8 > W || !libre(px - 1, y - 34, l + 18, 15)) continue;
    ctx.fillStyle = couleurs['encre-2'];
    ctx.beginPath();
    ctx.arc(px, y - 27, 2, 0, 7);
    ctx.fill();
    ctx.fillText(h.titre, px + 6, y - 23);
  }
}

/** Les communes, à gauche. Autour d'une personne, chacune dit à combien elle est. */
function dessineCommunes(c, e, H) {
  const libre = placeur(), large = grand.matches, corps = large ? 14 : 12.5;
  if (large) { ctx.fillStyle = couleurs.fond; ctx.fillRect(0, c.haut - 4, c.gauche, H); }
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = e;
  for (const b of [...plan.bandes].sort((x, y) => y.n - x.n)) {
    const haut = Math.max(versY(b.y0 - 0.5), c.haut), bas = Math.min(versY(b.y1 - 0.5), H - 10);
    if (bas < haut + 1) continue;
    const y = large && choisi ? haut + (b.km >= 0.5 && bas - haut > 34 ? 18 : Math.min(12, (bas - haut) / 2)) : large ? Math.min((haut + bas) / 2, Math.max(haut + 10, H / 2 + c.haut / 2)) : haut + 9;
    const nom = b.cle || 'Commune inconnue', km = b.km >= 0.5 ? longueur(b.km) : '';
    ctx.font = `500 ${corps}px ${OUTIL}`;
    const l = ctx.measureText(nom).width, tient = km && large && bas - haut > 34;
    if (!libre(0, y - (tient ? 17 : 8), large ? c.gauche : l + 70, tient ? 34 : 16)) continue;
    if (!large) {
      ctx.globalAlpha = 0.86 * e;
      ctx.fillStyle = couleurs['fond-2'];
      ctx.font = `400 ${corps}px ${OUTIL}`;
      const k = km ? ctx.measureText(km).width + 6 : 0;
      ctx.beginPath();
      ctx.roundRect(4, y - 9, l + k + 12, 18, 9);
      ctx.fill();
      ctx.globalAlpha = e;
      ctx.font = `500 ${corps}px ${OUTIL}`;
    }
    ctx.fillStyle = couleurs.encre;
    ctx.textAlign = large ? 'right' : 'left';
    const x = large ? c.gauche - 12 : 10, serre = large && km && !tient;
    ctx.font = `400 ${corps}px ${OUTIL}`;
    const lk = ctx.measureText(km).width;
    const place = !serre || l + lk + 28 < c.gauche;
    ctx.font = `500 ${corps}px ${OUTIL}`;
    ctx.fillText(nom, serre && place ? x - lk - 7 : x, tient ? y - 8 : y, c.gauche ? c.gauche - 18 : undefined);
    if (km && place) {
      ctx.font = `400 ${corps}px ${OUTIL}`;
      ctx.fillStyle = couleurs['encre-2'];
      ctx.fillText(km, large ? x : x + l + 6, tient ? y + 10 : y);
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/* ------------------------------------------------------------------ toucher */

function trouve({ x, y }, pres = PRES) {
  const c = cadre();
  if (x < c.gauche || y < c.haut - 4) return null;
  const eux = choisi && new Set([choisi, ...lignes.directs(choisi)]);
  let mieux = null;
  for (const p of points) if (x >= p.x0 - 5 && x <= p.x1 + 5) {
    const d = Math.abs(p.y - y) + (eux && !eux.has(p.id) ? 6 : 0);   /* sa famille passe avant les ombres */
    if (d <= pres && (!mieux || d < mieux.d)) mieux = { id: p.id, d };
  }
  return mieux?.id ?? null;
}

const anneeDe = x => Math.round(plan.x0 + (x - main.vue.x) / (plan.an * main.vue.s));

/** Ce que dit la ligne sous la souris : qui, où cette année-là, et à combien de la personne choisie. */
function bulle(p) {
  const el = $('.bulle', section), id = p && trouve(p, 9);
  if (!id) { el.hidden = true; if (survol) { survol = null; peint(); } scene.style.cursor = ''; return; }
  const { presence } = etat.donnees, v = vie(id), an = Math.min(v.a, Math.max(v.de, anneeDe(p.x))), ici = presence.ou(id, an);
  const la = choisi && choisi !== id && presence.vivant(choisi, an) ? presence.ou(choisi, an) : null, situe = o => o?.point.lat !== undefined;
  const km = situe(la) && situe(ici) ? distance(la.point, ici.point) : null;
  /* Le doute porte sur la commune ou sur la maison, et il se dit à côté du bon mot. */
  const bande = lignes.troncon(id, an)?.cle, maison = situe(ici) && ici.point.maison ? ici.point.nom : '';
  const a = nom => /^les? /.test(nom) ? nom.replace(/^le /, 'au ').replace(/^les /, 'aux ') : `à ${nom}`;
  const ou = !situe(ici) ? (bande ? `sans doute ${bande}` : 'commune inconnue')
    : !maison ? `${ici.commune ? '' : 'sans doute '}${ici.point.commune}`
      : ici.sur ? `${maison}, ${ici.point.commune}`
        : ici.commune ? `${ici.point.commune}, sans doute ${a(maison)}` : `sans doute ${a(maison)} (${ici.point.commune})`;
  const qui = personne(id);
  el.innerHTML = `<b>${ecrit(qui.nomComplet)}</b><span>${ecrit(qui.dates)}</span><span>${an} : ${ecrit(ou)}</span>${km === null ? '' : `<span>${ecrit(km < 0.05 ? `${ici.point.maison ? 'Même hameau' : 'Même commune'} que ${personne(choisi).court}` : `À ${longueur(km)} ${de(personne(choisi).court)}`)}</span>`}`;
  el.hidden = false;
  const c = cadre(), l = el.offsetWidth, h = el.offsetHeight;
  el.style.transform = `translate(${Math.min(p.x + 16, c.droite - l - 10)}px, ${p.y + h + 26 > scene.clientHeight ? p.y - h - 14 : p.y + 18}px)`;
  scene.style.cursor = 'pointer';
  if (survol?.id !== id || survol.annee !== an) { survol = { id, annee: an }; peint(); }
}

/* ------------------------------------------------------------------ ce que la frise utilise */

const CLES = [['nait', 'Naissance'], ['meurt', 'Mort'], ['suppose', 'Commune supposée'], ['pointille', 'Dates supposées']];

export const vies = {
  prepare(el) {
    section = el;
    lignes = new Lignes([...etat.famille.sosas.keys()], etat.donnees);
    const grandes = teinteVies();
    [plan, avant, choisi, annee, survol, lignee] = [null, null, null, null, null, null];
    el.innerHTML = `<div class="scene" tabindex="0" role="application" aria-label="Une ligne par ancêtre, de sa naissance à sa mort, rangées par commune. Flèches pour se déplacer, plus et moins pour zoomer. « Faits » donne la même histoire en liste."><canvas></canvas></div>
      <div class="cles-arbre cles-vies"><p>Né à</p>${grandes.map((nom, i) => `<p><i style="--c:var(--zone-${i + 1})"></i>${ecrit(nom)}</p>`).join('')}<p><i style="--c:var(--zone-autre)"></i>ailleurs</p>${CLES.map(([c, nom]) => `<p><i class="${c}"></i>${nom}</p>`).join('')}</div>
      <div class="bulle" hidden></div>`;
    scene = $('.scene', el);
    toile = $('canvas', el);
    ctx = toile.getContext('2d');
    lisCouleurs();
    main = geste(scene, {
      monde: () => plan ? monde() : [0, 0, 1, 1], min: () => 1, max: 14, couvre: true,
      haut: () => cadre().haut, bas: () => scene.clientHeight - cadre().bas, droite: () => scene.clientWidth - cadre().droite,
      peint,
      touche(cible, p) {
        const id = trouve(p), c = cadre();
        if (id) location.hash = `p-${id}`;
        else if (p.x > c.gauche) location.hash = `en-${anneeDe(p.x)}`;
        return true;
      },
    });
    scene.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = scene.getBoundingClientRect();
      bulle(e.buttons ? null : { x: e.clientX - r.left, y: e.clientY - r.top });
    });
    scene.addEventListener('pointerleave', () => bulle(null));
    naissance = performance.now();
    recadre(false);
    document.fonts?.load(`500 16px ${LIVRE}`).then(peint);
  },
  montre() { lisCouleurs(); recadre(false); },
  /** La lignée principale ressort, ou plus rien. */
  lignee(gens) { lignee = gens; peint(); },
  /** Une fiche s'ouvre ou se ferme. Celle d'une personne range tout le monde autour d'elle. */
  fiche(genre, objet) {
    const id = genre === 'p' && teintes.has(objet.id) ? objet.id : null, change = id !== choisi;
    annee = genre === 'en' ? objet.annee : null;
    bulle(null);
    if (genre && !id && genre !== 'en') return peint();
    choisi = id;
    if (change) recadre(true); else peint();
  },
  redimensionne() { recadre(false); },
};
sombre.addEventListener('change', () => { if (scene) { lisCouleurs(); peint(); } });
