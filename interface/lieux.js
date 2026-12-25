/* La carte des lieux. Elle se lit de deux façons : année par année, avec tous les ancêtres en vie cette année-là (temps.js),
   ou tous les lieux à la fois, avec le chemin de la famille. */
import { $, $$, etat, grand, icone, largeur, placeLibre } from './outils.js';
import { ecrit, majuscule } from './texte.js';
import { geste } from './geste.js';
import { rangLieu, rangs, teinte } from './morceaux.js';
import { fermeGuide, ouvreGuide, guideOuvert } from './guide.js';
import { Fond } from './fond.js';
import { temps } from './temps.js';

let zone, famille, fond, main, mode, cible = null, suivi = null, trajet = -1, reperes = [];

const plan = () => $('#v-lieux .plan');
const fiche = id => etat.donnees.lieux[id];
const position = l => fond.position(l);

/** Les familles dont on connaît le chemin, de lieu en lieu. */
const marcheurs = () => famille.simples.filter(f => f.chemin?.length);

/* ------------------------------------------------------------------ dessin */

function peintChemin(crayon, vue, f) {
  const etapes = f.chemin.map(e => {
    const [x, y] = position(fiche(e.lieu));
    return { x: vue.x + x * vue.s, y: vue.y + y * vue.s, incertain: e.incertain };
  }).slice(0, suivi === f ? trajet + 1 : undefined);
  const couleur = getComputedStyle(document.documentElement).getPropertyValue(`--${f.teinte}`);
  crayon.lineJoin = crayon.lineCap = 'round';
  for (const [trait, epaisseur] of [['#fff', 7], [couleur, 3.6]]) {
    crayon.strokeStyle = trait;
    crayon.lineWidth = epaisseur;
    etapes.slice(1).forEach((b, i) => {
      const a = etapes[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, creux = Math.min(26, d * 0.13);
      crayon.setLineDash(a.incertain && trait !== '#fff' ? [7, 7] : []);
      crayon.beginPath();
      crayon.moveTo(a.x, a.y);
      crayon.quadraticCurveTo((a.x + b.x) / 2 - dy / d * creux, (a.y + b.y) / 2 + dx / d * creux, b.x, b.y);
      crayon.stroke();
    });
  }
  crayon.setLineDash([]);
}

/** Place les repères et leurs noms. Ceux qui se marcheraient dessus se cachent, les plus importants d'abord. */
function placeReperes(vue, w, h) {
  const points = [], noms = [];
  const place = placeLibre(plan());
  const interdits = [[0, 0, w, place.haut + 60], [0, place.bas - 60, w, h], ...(place.droite < w ? [[place.droite, 0, w, h]] : [])];
  const croise = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  for (const r of reperes) {
    r.px = vue.x + r.x * vue.s;
    r.py = vue.y + r.y * vue.s;
    r.vu = false;
    r.el.style.transform = `translate(${r.px}px, ${r.py}px)`;
  }
  const rangs = [r => r.lieu.id === cible, r => r.maison, r => !r.maison && (r.lieu.genre === 'bourg' || vue.s > 1.15)];
  for (const duRang of rangs) {
    const l = reperes.filter(r => !r.vu && duRang(r)
      && !points.some(p => Math.hypot(p.px - r.px, p.py - r.py) < 20)
      && !noms.some(n => croise(n, [r.px - 11, r.py - 11, r.px + 11, r.py + 11])));
    for (const r of l) { r.vu = true; points.push(r); }
    for (const r of l) {
      const choisi = r.lieu.id === cible;
      const aDroite = [r.px + 13, r.py - 16, r.px + 16 + r.largeur, r.py + 16], aGauche = [r.px - 16 - r.largeur, r.py - 16, r.px - 13, r.py + 16];
      const libre = b => b[0] > 2 && b[2] < w - 2 && !noms.some(n => croise(n, b)) && !interdits.some(z => croise(z, b))
        && !points.some(p => p !== r && p.px > b[0] - 9 && p.px < b[2] + 9 && p.py > b[1] - 7 && p.py < b[3] + 7);
      const droite = libre(aDroite), gauche = !droite && (libre(aGauche) || (choisi && aDroite[2] > w - 2));
      r.el.classList.toggle('a-gauche', gauche);
      r.el.classList.toggle('muet', !droite && !gauche && !choisi);
      if (droite || gauche || choisi) noms.push(gauche ? aGauche : aDroite);
    }
  }
  for (const r of reperes) {
    r.el.hidden = !r.vu;
    r.el.classList.toggle('choisi', r.lieu.id === cible);
  }
}

/** Là où la carte s'arrête avant l'écran, ses bords s'effacent doucement dans le papier. */
function estompe(crayon, vue, w, h) {
  const gauche = vue.x, droite = vue.x + zone.largeur * vue.s, haut = vue.y, pied = vue.y + zone.hauteur * vue.s;
  const bande = (x0, y0, x1, y1, boite) => {
    const fondu = crayon.createLinearGradient(x0, y0, x1, y1);
    fondu.addColorStop(0, 'rgba(207, 204, 187, 0)');
    fondu.addColorStop(1, 'rgb(207, 204, 187)');
    crayon.fillStyle = fondu;
    crayon.fillRect(...boite);
  };
  const bord = Math.min(80, w * 0.12);
  if (gauche > 0) bande(gauche + bord, 0, gauche, 0, [gauche - 1, 0, bord + 1, h]);
  if (droite < w) bande(droite - bord, 0, droite, 0, [droite - bord, 0, bord + 1, h]);
  if (haut > 0) bande(0, haut + bord, 0, haut, [0, haut - 1, w, bord + 1]);
  if (pied < h) bande(0, pied - bord, 0, pied, [0, pied - bord, w, bord + 1]);
}

function peint(vue) {
  const el = plan(), toile = $('canvas', el), w = el.clientWidth, h = el.clientHeight;
  if (!w) return;
  const densite = Math.min(devicePixelRatio || 1, 2), lw = Math.round(w * densite), lh = Math.round(h * densite);
  if (toile.width !== lw || toile.height !== lh) Object.assign(toile, { width: lw, height: lh });
  const crayon = toile.getContext('2d');
  crayon.setTransform(densite, 0, 0, densite, 0, 0);
  crayon.clearRect(0, 0, w, h);
  fond.peint(crayon, vue, densite, w, h);
  estompe(crayon, vue, w, h);
  if (mode === 'temps') return temps.peint(crayon, vue, w, h);
  for (const f of suivi ? [suivi] : marcheurs()) peintChemin(crayon, vue, f);
  placeReperes(vue, w, h);
}

/* ------------------------------------------------------------------ choix */

const repere = id => reperes.some(r => r.lieu.id === id);

/** « Année par année », ou « Tous les lieux ». */
function passeA(suivant) {
  if (mode === suivant) return;
  fermeGuide();
  mode = suivant;
  const vue = $('#v-lieux'), enTemps = mode === 'temps';
  if (!enTemps) temps.arrete();
  $$('[data-mode]', vue).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  vue.classList.toggle('en-temps', enTemps);
  $('.gens', vue).hidden = !enTemps;
  $('.reperes', vue).hidden = enTemps;
  $('.epoques', vue).hidden = enTemps;
  $$('[data-suis]', vue).forEach(b => { b.hidden = enTemps; });
  if ($('.reglette', vue)) $('.reglette', vue).hidden = !enTemps;
  if (!enTemps) $('.astuce', vue)?.remove();
  if (enTemps) temps.vaEn(temps.annee);
  else choisisFond(fond.courant.id);
  main.peint();
}

function choisisFond(id) {
  fond.choisis(id);
  $$('#v-lieux [data-fond]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fond === fond.courant.id)));
  $('#v-lieux .credit').textContent = fond.courant.credit;
}

/** Sur un téléphone, ce que la fiche ou la réglette cachent en bas de la carte. */
function basPris() {
  if (grand.matches) return 0;
  const h = plan().clientHeight, fiche = $('#fiche').classList.contains('ouverte') ? h - placeLibre(plan()).bas : 0;
  return mode === 'temps' ? Math.max(fiche, h - $('#v-lieux .bas-de-vue').offsetTop - $('#v-lieux .reglette').offsetTop) : fiche;
}

/** La place que laissent les boutons du haut, et ceux du bas. */
function place() {
  const p = placeLibre(plan()), large = mode === 'temps' && grand.matches;
  p.haut += large ? 14 : 58;
  p.bas = mode === 'lieux' ? p.bas - 62 : large ? p.bas - 14 : plan().clientHeight - basPris() - 8;
  return p;
}

/** La place de ce qui est posé sur la carte : [x0, y0, x1, y1]. */
function poses(...noms) {
  const { left, top } = plan().getBoundingClientRect();
  return $$(`#v-lieux :is(${noms})`).filter(b => b.offsetHeight).map(b => b.getBoundingClientRect()).map(b => [b.left - left, b.top - top, b.right - left, b.bottom - top]);
}
const boutons = () => poses('.reglette', '.haut-de-vue .segments', '.zoom');

/** Tout ce qui couvre la carte : la barre du haut, les boutons, la source, la fiche ouverte. */
function couverts() {
  const { haut, droite, bas } = placeLibre(plan()), w = plan().clientWidth, h = plan().clientHeight;
  return [[0, 0, w, haut], [droite, 0, w, h], [0, bas, w, h], ...boutons(), ...poses('.credit')].filter(([x0, y0, x1, y1]) => x1 > x0 && y1 > y0);
}

/** La place d'un cercle sur la carte : près du milieu. Sur un grand écran, il s'écarte des boutons, et rapetisse s'il le faut. */
function loge(r) {
  const p = place(), mx = (p.gauche + p.droite) / 2, my = (p.haut + p.bas) / 2, evite = grand.matches ? boutons() : [];
  const degage = (x, y) => evite.every(([x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) >= r + 8);
  const loin = ([x, y]) => Math.hypot(x - mx, y - my);
  r = Math.min(r, (p.droite - p.gauche) / 2, (p.bas - p.haut) / 2);
  for (; r > 60; r *= 0.97) {
    const places = [];
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) places.push([p.gauche + r + (p.droite - p.gauche - 2 * r) * i / 10, p.haut + r + (p.bas - p.haut - 2 * r) * j / 10]);
    const la = places.filter(q => degage(...q)).sort((a, b) => loin(a) - loin(b))[0];
    if (la) return { x: la[0], y: la[1], r };
  }
  return { x: mx, y: my, r };
}

/** S'approche du cercle de l'année choisie, ou d'une de ses maisons. */
function cadreAnnee(id, doux = true) {
  const p = place(), maison = id && temps.maison(id), rond = temps.cercle;
  if (maison) {
    /* Près du bord de la carte, il faut grossir un peu pour amener la maison au milieu. */
    const { x, y } = maison, cx = (p.gauche + p.droite) / 2, cy = (p.haut + p.bas) / 2, { haut, droite } = placeLibre(plan()), bas = plan().clientHeight - basPris();
    const s = Math.max(1.1, main.vue.s, cx / x, (droite - cx) / (zone.largeur - x), (cy - haut) / y, (bas - cy) / (zone.hauteur - y));
    main.va(x, y, Math.min(3, s), cx, cy, doux);
  } else rond ? approcheRond(rond, s => temps.tour(s), doux) : toutVoir(doux);
}

/** Montre un cercle de la carte en entier. `tour` donne son rayon à l'écran, à une échelle donnée. */
function approcheRond({ x, y }, tour, doux) {
  let s = 1.9;
  const l = loge(tour(s));
  while (tour(s) > l.r && s > main.minimum()) s *= 0.96;
  main.va(x, y, s, l.x, l.y, doux);
}

/** Montre toute la carte utile : les lieux où l'on a vécu, ou le chemin de la famille, ou ses maisons si l'écran est trop étroit. */
function toutVoir(doux = true) {
  const boite = l => [l.map(r => r[0]), l.map(r => r[1])].map(v => [Math.min(...v), Math.max(...v)]);
  const libre = place(), tient = ([[a, b]]) => (b - a) * main.minimum() + 60 <= libre.droite - libre.gauche;
  const maisons = reperes.filter(r => r.maison), chemin = new Set(marcheurs().flatMap(f => f.chemin).map(e => e.lieu)), xy = l => l.map(r => [r.x, r.y]);
  const listes = mode === 'temps' ? [temps.etendue()] : [xy(reperes.filter(r => r.maison || chemin.has(r.lieu.id))), xy(maisons), xy(reperes)];
  const choix = listes.filter(l => l.length).map(boite);
  if (!choix.length) return main.cadre([0, 0, zone.largeur, zone.hauteur], libre, 0, doux);
  const [[x0, x1], [y0, y1]] = choix.find(tient) ?? choix.at(mode === 'lieux' && maisons.length ? 1 : -1);
  if (mode === 'temps') return approcheRond({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, s => Math.max(x1 - x0, y1 - y0) / 2 * s + 24, doux);
  main.cadre([x0, y0, x1, y1], libre, 34, doux, 2.4);
}

function approche(id, s = Math.max(2.3, Math.min(4, main.vue.s))) {
  cible = id;
  const p = placeLibre(plan()), [x, y] = position(fiche(id));
  main.va(x, y, s, (p.gauche + p.droite) / 2, (p.haut + p.bas) / 2 + 20);
}

/** « Suivre la famille » : de lieu en lieu, avec la carte de l'époque. */
function suis(f) {
  const { chemin } = f;
  suivi = f;
  ouvreGuide({
    vue: $('#v-lieux'), nom: 'Suivre la famille', suivant: 'Étape suivante', precedent: 'Avant',
    etapes: chemin.map(e => {
      const l = fiche(e.lieu);
      return { titre: majuscule(l.nom), detail: `${e.annee} · ${l.genre === 'bourg' ? 'commune' : l.commune}`, texte: e.texte, lien: `l-${e.lieu}` };
    }),
    montre(i, carte) {
      const e = chemin[i], [x, y] = position(fiche(e.lieu)), [xa, ya] = i ? position(fiche(chemin[i - 1].lieu)) : [x, y];
      trajet = i;
      cible = e.lieu;
      choisisFond(fond.deLAnnee(e.annee).id);
      const s = Math.max(1.15, Math.min(3.4, 170 / (Math.hypot(xa - x, ya - y) || 100) + 0.75)), w = plan().clientWidth, h = plan().clientHeight;
      main.va(x, y, s, grand.matches ? (w + 420) / 2 : w / 2, grand.matches ? h / 2 : (placeLibre(plan()).haut + 60 + carte.offsetTop) / 2);
    },
    fin() { trajet = -1; suivi = cible = null; main.peint(); },
  });
}

/** Un toucher sur la carte de tous les lieux : le repère touché, ou le plus proche. */
function toucheLieu(element, point) {
  const nom = element?.closest('.repere')?.querySelector('a');
  const proche = reperes.filter(r => r.vu).map(r => [Math.hypot(r.px - point.x, r.py - point.y), r]).sort((a, b) => a[0] - b[0])[0];
  const id = nom ? nom.hash.slice(3) : proche?.[0] < 27 ? proche[1].lieu.id : null;
  if (id) location.hash = `l-${id}`;
  return Boolean(id);
}

/* ------------------------------------------------------------------ ce que le reste de la page utilise */

export const lieux = {
  prepare(section) {
    famille = etat.famille;
    zone = famille.carte;
    cible = suivi = mode = null;
    temps.arrete();
    if (!zone) {
      main = null;
      section.onclick = null;
      section.innerHTML = `<div class="defile sans-carte"><div class="page recit"><h2 class="enseigne">Lieux</h2><p class="chapeau">Pas encore de carte ancienne pour cette famille.</p>${rangs(famille.lieux.map(rangLieu))}</div></div>`;
      return;
    }
    fond = new Fond(zone, () => main?.peint());
    const lignee = famille.simples.find(f => f.id === etat.donnees.site.focus);
    const reglette = temps.prepare(fond), seule = marcheurs().length === 1 && famille.simples.length === 1;
    section.innerHTML = `<div class="plan" tabindex="0" role="application" aria-label="Carte. Flèches pour se déplacer, plus et moins pour zoomer."><canvas></canvas><div class="reperes"></div><div class="gens"><div class="pions" aria-hidden="true"></div></div></div>
      <div class="haut-de-vue">${reglette ? '<div class="segments verre" role="group" aria-label="Que montrer sur la carte ?"><button data-mode="temps">Année par année</button><button data-mode="lieux">Tous les lieux</button></div>' : ''}
        <div class="segments verre epoques" role="group" aria-label="Époque de la carte">${zone.fonds.map(f => `<button data-fond="${f.id}">${ecrit(f.nom)}<small>${ecrit(f.detail)}</small></button>`).join('')}</div></div>
      <div class="bas-de-vue">${marcheurs().map(f => `<button class="bouton fort" data-suis="${f.id}" ${teinte(f.teinte)}>${icone('marche')}${seule ? 'Suivre la famille' : `Suivre les ${ecrit(f.nom)}`}</button>`).join('')}${reglette}
        <div class="zoom verre"><button class="rond" data-zoom="1.6" aria-label="Agrandir">${icone('plus')}</button><button class="rond" data-zoom="0.625" aria-label="Réduire">${icone('moins')}</button><button class="rond tout" data-zoom="tout" aria-label="Voir toute la carte">${icone('entier')}</button></div></div>
      ${reglette ? `<p class="astuce verre">${ecrit(`Un rond par ancêtre${lignee ? `, les ${lignee.nom} en ${lignee.teinte}` : ''}. Plein : lieu connu. Vide : lieu supposé.`)}</p>` : ''}
      <p class="credit"></p>`;
    const ordre = l => (famille.maisons.has(l) ? 0 : l.genre === 'bourg' ? 1 : 2);
    reperes = famille.lieux.filter(l => famille.surLaCarte(l)).sort((a, b) => ordre(a) - ordre(b)).map(l => {
      const el = document.createElement('div'), maison = ordre(l) === 0, [x, y] = position(l);
      el.className = `repere${l.genre === 'bourg' ? ' bourg' : maison ? '' : ' voisin'}`;
      el.innerHTML = `<a href="#l-${l.id}"><i></i><span>${ecrit(l.nom)}</span></a>`;
      $('.reperes', section).append(el);
      return { lieu: l, el, x, y, maison, largeur: 0 };
    });
    const mesure = () => reperes.forEach(r => { r.largeur = largeur(r.lieu.nom, '500 100px "Garamond du livre", Garamond, Georgia, serif') * 16 + 20; });
    mesure();
    main = geste(plan(), {
      couvre: true, max: 7, peint,
      /* Les bords de la carte s'effacent : elle peut s'écarter un peu, pour laisser voir le cercle à côté des boutons. */
      marge: () => mode === 'temps' ? plan().clientWidth * (grand.matches ? 0.3 : 0.15) : 0,
      haut: () => placeLibre(plan()).haut, bas: basPris, droite: () => plan().clientWidth - placeLibre(plan()).droite,
      /* Année par année, on peut reculer plus que la carte ne couvre l'écran, pour voir tout le cercle. */
      min: () => {
        const large = plan().clientWidth / zone.largeur;
        return mode === 'temps' ? large * (grand.matches ? 0.22 : 0.7) : Math.max(large, (plan().clientHeight - placeLibre(plan()).haut) / zone.hauteur);
      },
      monde: () => [0, 0, zone.largeur, zone.hauteur],
      touche: (element, point) => mode === 'temps' ? temps.touche(element, point) : toucheLieu(element, point),
    });
    if (reglette) temps.commence(main, cadreAnnee, couverts);
    passeA(reglette ? 'temps' : 'lieux');
    reglette ? cadreAnnee(null, false) : toutVoir(false);
    document.fonts?.load('500 16px "Garamond du livre"').then(() => { mesure(); main.peint(); });
    setTimeout(() => $('.astuce', section)?.remove(), 9000);
    section.onclick = e => {
      const choix = e.target.closest('[data-fond]'), zoom = e.target.closest('[data-zoom]')?.dataset.zoom, vers = e.target.closest('[data-mode]')?.dataset.mode;
      const suivre = e.target.closest('[data-suis]')?.dataset.suis;
      if (choix) choisisFond(choix.dataset.fond);
      if (vers && vers !== mode) { passeA(vers); vers === 'temps' ? cadreAnnee() : toutVoir(); }
      if (zoom) zoom === 'tout' ? toutVoir() : main.zoome(+zoom);
      if (suivre) suis(famille.simples.find(f => f.id === suivre));
      /* Quand les années défilent, la carte montre d'avance la place de tous leurs cercles. */
      if (e.target.closest('[data-defile]') && temps.bascule()) toutVoir();
    };
  },
  montre() { main?.peint(); },

  /** La fiche d'un lieu s'ouvre ou se ferme. */
  fiche(l) {
    if (!zone || (guideOuvert() && !l)) return;
    if (l && repere(l.id)) { passeA('lieux'); approche(l.id); return; }
    cible = null;
    /* La fiche fermée, la carte reprend sa place. */
    if (l) main.peint();
    else if (mode === 'temps') cadreAnnee();
    else main.zoome(1);
  },

  /** La fiche d'une année s'ouvre : la carte se règle dessus. */
  annee({ annee, lieu }) {
    if (!zone || !$('#v-lieux .reglette')) return;
    passeA('temps');
    temps.vaEn(annee);
    cadreAnnee(lieu);
  },

  /** « Voir sur la carte » : un lieu, une année, ou le nom d'un fond, « cassini ». */
  va(id) {
    if (!zone) return;
    if (/^\d{3,4}$/.test(id)) return this.annee({ annee: +id });
    if (zone.fonds.some(f => f.id === id)) { passeA('lieux'); choisisFond(id); } else if (repere(id)) { passeA('lieux'); approche(id, 2.6); }
  },
  redimensionne() { main?.peint(); },
};
