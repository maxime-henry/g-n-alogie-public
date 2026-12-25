/* La famille en chiffres : prénoms, âges, saisons, mariages entre cousins, distance entre époux.
   Tout se calcule sur les personnes que la page montre. Chaque chiffre dit sur combien de personnes il porte.
   Un point est une personne ou un couple : on le touche pour ouvrir sa fiche. */
import { $, $$, etat } from './outils.js';
import { ecrit, majuscule } from './texte.js';
import { nombre } from './morceaux.js';
import { sommaire } from './recit.js';
import { distance, longueur, marche } from './presence.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const ROMAINS = { 15: 'XVIe', 16: 'XVIIe', 17: 'XVIIIe', 18: 'XIXe', 19: 'XXe' };
const TOUS = 'tous';
let siecle = TOUS, sexe = 'F', calculs = null, cibles = new Map();

/* ------------------------------------------------------------------ calculs */

const milieu = liste => {
  const l = [...liste].sort((a, b) => a - b), m = l.length >> 1;
  return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
};
const exacte = d => Boolean(d?.annee) && d.precision === 'exacte';
/** L'âge en années révolues. Sans le jour ou le mois, il peut manquer un an. */
const age = (ne, date) => {
  const avant = ne.mois && date.mois && (date.mois < ne.mois || (date.mois === ne.mois && ne.jour && date.jour && date.jour < ne.jour));
  return date.annee - ne.annee - (avant ? 1 : 0);
};

function couples(gens) {
  const vus = new Set(), liste = [];
  for (const femme of gens.values()) if (femme.sexe === 'F') for (const u of femme.unions) {
    const mari = gens.get(u.conjoint), cle = `${femme.id} ${mari?.id}`;
    if (!mari || vus.has(cle)) continue;
    vus.add(cle);
    liste.push({ femme, mari, union: u });
  }
  return liste;
}

/** Tous les ancêtres d'une personne, elle comprise, avec le chemin le plus court qui y mène. */
function ascendance(gens, id) {
  const chemins = new Map([[id, [id]]]);
  for (const [x, chemin] of chemins) for (const parent of [gens.get(x).pere, gens.get(x).mere]) {
    if (parent && !chemins.has(parent)) chemins.set(parent, [...chemin, parent]);
  }
  return chemins;
}

/** Les ancêtres communs les plus proches de deux groupes de personnes, un couple d'ancêtres à la fois. */
function boucles(gens, gauche, droite) {
  const plusCourt = groupe => {
    const chemins = new Map();
    for (const id of groupe) for (const [x, c] of ascendance(gens, id)) if (!(chemins.get(x)?.length <= c.length)) chemins.set(x, c);
    return chemins;
  };
  const a = plusCourt(gauche), b = plusCourt(droite), communs = [...a.keys()].filter(id => b.has(id)), faites = new Set(), liste = [];
  for (const id of communs) {
    const [ca, cb] = [a.get(id), b.get(id)];
    /* Si les deux chemins passent par le même enfant, l'ancêtre commun le plus proche est plus bas. */
    if (faites.has(id) || (ca.length > 1 && cb.length > 1 && ca.at(-2) === cb.at(-2)) || ca.length < 2 || cb.length < 2) continue;
    const conjoint = gens.get(id).conjoints.find(c => a.has(c) && b.has(c) && a.get(c).at(-2) === ca.at(-2) && b.get(c).at(-2) === cb.at(-2));
    faites.add(id).add(conjoint);
    liste.push({ tete: [id, conjoint].filter(Boolean), gauche: ca.slice(0, -1).reverse(), droite: cb.slice(0, -1).reverse() });
  }
  return liste;
}

/** Deux chemins de même longueur : 2 générations pour des cousins germains, 3 pour des cousins issus de germains. */
function parente({ gauche, droite }) {
  const g = gauche.length, d = droite.length;
  if (g === 2 && d === 2) return 'Cousins germains';
  if (g === 3 && d === 3) return 'Cousins issus de germains';
  return g === d ? `Cousins, ${g} générations plus bas` : `Cousins, ${Math.min(g, d)} et ${Math.max(g, d)} générations plus bas`;
}

function calcule() {
  const { personnes: gens, ancetres, familles, site } = etat.donnees, tous = [...gens.values()], unis = couples(gens);
  const variantes = site.prenoms ?? {}, premier = p => { const x = p.prenom.split(/[\s-]/)[0]; return variantes[x] ?? x; };

  const nommes = tous.filter(p => p.prenom && p.naissance?.annee), prenoms = {};
  for (const s of ['F', 'M']) {
    const du = nommes.filter(p => p.sexe === s), par = Map.groupBy(du, premier);
    prenoms[s] = { total: du.length, rangs: [...par].map(([nom, l]) => ({ nom, gens: l.sort((a, b) => a.naissance.annee - b.naissance.annee) })).sort((a, b) => b.gens.length - a.gens.length).slice(0, 10) };
  }
  const annees = nommes.map(p => p.naissance.annee);

  const deces = ancetres.map(id => gens.get(id)).filter(p => exacte(p.naissance) && exacte(p.deces)).map(p => ({ p, x: age(p.naissance, p.deces), siecle: Math.floor(p.naissance.annee / 100) }));

  /* Le premier mariage connu de chacun. */
  const noces = Object.fromEntries(['F', 'M'].map(s => [s, tous.filter(p => p.sexe === s && exacte(p.naissance) && p.unions.length && p.unions.every(exacte)).map(p => {
    const u = [...p.unions].sort((a, b) => a.annee - b.annee)[0];
    return { p, x: age(p.naissance, u), quand: u.annee };
  })]));

  const parMois = liste => { const m = Array(12).fill(0); for (const d of liste) m[d.mois - 1]++; return m; };
  const datees = liste => liste.filter(d => d?.mois && exacte(d));
  const saisons = [['Naissances', tous.map(p => p.naissance)], ['Mariages', unis.map(c => c.union)], ['Décès', tous.map(p => p.deces)]].map(([titre, l]) => ({ titre, mois: parMois(datees(l)), n: datees(l).length }));

  const situe = p => Number.isFinite(p.naissance?.lat);
  const ecarts = unis.filter(c => situe(c.femme) && situe(c.mari)).map(c => ({ ...c, p: c.femme, x: distance(c.femme.naissance, c.mari.naissance) }));

  /* Les couples parents entre eux, chacun par ses ancêtres communs les plus proches, puis les familles que réunit l'arbre commun : son couple du milieu n'est jamais nommé. */
  const entre = familles.filter(f => f.parties.length === 2).flatMap(f => boucles(gens, ...f.parties.map(x => x.racine.filter(id => gens.has(id)))).map(b => ({ ...b, noms: f.parties.map(x => x.nom) })));
  const proches = (a, b) => a.gauche.length + a.droite.length - b.gauche.length - b.droite.length;
  const cousins = unis.flatMap(c => boucles(gens, [c.mari.id], [c.femme.id]).sort(proches).slice(0, 1).map(b => ({ ...b, bas: [c.mari.id, c.femme.id], annee: c.union.annee })));
  const boucle = [...cousins.sort(proches), ...entre.sort(proches)];

  const places = familles.find(f => f.parties.length)?.cases.size ?? 0;
  return { prenoms, de: Math.floor(Math.min(...annees) / 50) * 50, a: Math.ceil(Math.max(...annees) / 50) * 50, deces, ancetres: ancetres.length, noces, saisons, ecarts, unis: unis.length, boucle, places };
}

/* ------------------------------------------------------------------ dessins */

const texte = (x, y, t, plus = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${plus}>${ecrit(t)}</text>`;

/** Des points empilés, un par personne. Rend le dessin et la place de chaque point. */
function pile(liste, { large, de, a, pas, unite, marques, haut = 0, garde = () => true }) {
  const colonnes = Array.from({ length: Math.ceil((a - de) / pas) }, () => []), bord = 14, cote = (large - 2 * bord) / colonnes.length;
  for (const o of liste) colonnes[Math.min(colonnes.length - 1, Math.max(0, Math.floor((o.x - de) / pas)))].push(o);
  const max = Math.max(haut, ...colonnes.map(c => c.length));
  /* Sur un écran large, les colonnes se dédoublent plutôt que de devenir des tours. */
  const front = Math.max(1, Math.min(4, Math.floor(cote / 9))), jour = Math.min(cote / front, 13), r = Math.max(2, jour / 2 - 1), rangsMax = Math.ceil(max / front), sol = rangsMax * jour + 30;
  const x = v => bord + (v - de) / pas * cote, points = [];
  const ronds = colonnes.map((c, i) => c.sort((p, q) => garde(q) - garde(p) || p.x - q.x).map((o, k) => {
    const cx = bord + (i + 0.5) * cote + (k % front - (front - 1) / 2) * jour, cy = sol - 3 - r - Math.floor(k / front) * jour;
    points.push({ x: cx, y: cy, o, vif: garde(o) });
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}"${garde(o) ? '' : ' class="pale"'}/>`;
  }).join('')).join('');
  const vifs = liste.filter(garde).map(o => o.x), m = vifs.length ? milieu(vifs) : null, xm = m === null ? 0 : x(m), cale = xm > large - 90 ? 'end' : xm < 90 ? 'start' : 'middle';
  const repere = m === null ? '' : `<line class="milieu" x1="${xm.toFixed(1)}" x2="${xm.toFixed(1)}" y1="22" y2="${sol}"/>${texte(xm, 15, unite(m), `class="valeur" text-anchor="${cale}"`)}`;
  return {
    points, haut: sol + 24,
    svg: `${ronds}<line class="sol" x1="0" x2="${large}" y1="${sol}" y2="${sol}"/>${marques.map(v => texte(x(v), sol + 18, String(v), 'text-anchor="middle"')).join('')}${repere}`,
  };
}

const svg = ({ svg: dedans, haut }, large, titre) => `<svg viewBox="0 0 ${large} ${haut}" width="${large}" height="${haut}" role="img" aria-label="${ecrit(titre)}">${dedans}</svg>`;

/** Pose un dessin dans sa place, et retient où sont ses points. */
function pose(section, nom, dessin, titre, dit) {
  const place = $(`[data-dessin="${nom}"]`, section);
  place.innerHTML = svg(dessin, place.clientWidth, titre);
  cibles.set(place, { points: dessin.points, dit });
}

const ans = v => `${Math.floor(v)} ans`;

function dessinePrenoms(section) {
  const { prenoms, de, a } = calculs, { rangs, total } = prenoms[sexe], place = $('[data-dessin="prenoms"]', section);
  $('[data-note="prenoms"]', section).innerHTML = ecrit(`Premier prénom de ${total} ${sexe === 'F' ? 'femmes' : 'hommes'} dont la naissance est datée. Les orthographes proches sont réunies.`);
  const pc = annee => (annee - de) / (a - de) * 100;
  const reperes = []; for (let y = Math.ceil(de / 100) * 100; y <= a; y += 100) reperes.push(y);
  place.innerHTML = `${rangs.map(r => `<details class="prenom"><summary><b>${ecrit(r.nom)}</b><span class="portee" aria-hidden="true">${r.gens.map(p => `<i style="left:${pc(p.naissance.annee).toFixed(2)}%"></i>`).join('')}</span><span class="combien">${r.gens.length}</span></summary>
      <p>${r.gens.map(p => `<a href="#p-${p.id}">${ecrit(p.nomComplet)}<small>${ecrit(p.dates)}</small></a>`).join('')}</p></details>`).join('')}
    <div class="prenom echelle" aria-hidden="true"><b></b><span class="portee">${reperes.map(y => `<em style="left:${pc(y).toFixed(2)}%">${y}</em>`).join('')}</span><span class="combien"></span></div>`;
}

function dessineDeces(section) {
  const { deces, ancetres } = calculs, garde = o => siecle === TOUS || o.siecle === siecle, vifs = deces.filter(garde);
  pose(section, 'deces', pile(deces, { large: $('[data-dessin="deces"]', section).clientWidth, de: 25, a: 100, pas: 5, unite: ans, marques: [30, 40, 50, 60, 70, 80, 90, 100], garde }),
    `Âge au décès de ${vifs.length} ancêtres, ${ans(milieu(vifs.map(o => o.x)))} au milieu`, o => [o.p.nomComplet, `${ans(o.x)}, ${o.p.dates}`]);
  $('[data-note="deces"]', section).innerHTML = ecrit(`${siecle === TOUS ? `${deces.length} ancêtres sur ${ancetres}, ceux dont les deux dates sont exactes` : `${vifs.length} ancêtres nés entre ${siecle}00 et ${siecle}99`}. La moitié a dépassé l'âge marqué. Tous ont eu des enfants : ceux qui sont morts jeunes n'y sont pas, et ce n'est donc pas l'espérance de vie de l'époque.`);
}

function dessineNoces(section) {
  const { noces } = calculs, a = Math.ceil((Math.max(...[...noces.F, ...noces.M].map(o => o.x)) + 1) / 2) * 2, marques = [];
  for (let v = 15; v < a; v += 5) marques.push(v);
  for (const s of ['F', 'M']) {
    const nom = `noces-${s}`;
    pose(section, nom, pile(noces[s], { large: $(`[data-dessin="${nom}"]`, section).clientWidth, de: 14, a, pas: 2, unite: ans, marques }),
      `Âge au premier mariage de ${noces[s].length} ${s === 'F' ? 'femmes' : 'hommes'}, ${ans(milieu(noces[s].map(o => o.x)))} au milieu`, o => [o.p.nomComplet, `${ans(o.x)}, en ${o.quand}`]);
  }
}

function dessineEcarts(section) {
  const { ecarts } = calculs, loin = Math.ceil(Math.max(...ecarts.map(o => o.x)) / 5) * 5, marques = Array.from({ length: loin / 5 + 1 }, (_, i) => i * 5);
  pose(section, 'ecarts', pile(ecarts, { large: $('[data-dessin="ecarts"]', section).clientWidth, de: 0, a: loin, pas: 1, unite: km => `${longueur(km)}, ${marche(km)} à pied`, marques }),
    `Distance entre les lieux de naissance de ${ecarts.length} couples`, o => [`${o.femme.nomComplet} et ${o.mari.nomComplet}`, o.x < 0.05 ? 'Même lieu' : longueur(o.x)]);
}

/** Un tableau de douze barres. La plus haute et la plus basse portent leur nombre. */
function saison({ titre, mois, n }) {
  const max = Math.max(...mois), min = Math.min(...mois);
  return `<figure><figcaption><b>${ecrit(titre)}</b><small>${n}</small></figcaption><div class="mois" role="img" aria-label="${ecrit(`${titre} : ${mois.map((v, i) => `${MOIS[i]} ${v}`).join(', ')}`)}">${mois.map((v, i) => `<span data-dit="${ecrit(`${majuscule(MOIS[i])} : ${v}`)}"><em>${v === max || v === min ? v : ''}</em><i style="--n:${(v / max).toFixed(3)}"></i><small>${MOIS[i][0].toUpperCase()}</small></span>`).join('')}</div></figure>`;
}

/** Deux chemins qui partent des mêmes ancêtres et se rejoignent. Un trait pointillé est un lien probable. */
function boucle(b) {
  const gens = etat.donnees.personnes, large = 340, axe = large / 2, creux = 30, etages = Math.max(b.gauche.length, b.droite.length), pas = 40, haut = 34, bas = haut + (etages + 1) * pas;
  const nom = id => { const p = gens.get(id); return [p.prenom.split(' ')[0], p.nom].filter(Boolean).join(' '); };
  const cote = (chemin, sens) => {
    /* Entre deux familles, tout le chemin est nommé, et le bas porte le nom de la famille. Entre époux, le bas est le couple. */
    const n = chemin.length + (b.noms ? 1 : 0), y = i => haut + (bas - haut) * i / n, x = i => axe + sens * creux * Math.sin(Math.PI * Math.min(i, n) / n) ** 0.6;
    const lieux = [[axe, haut], ...chemin.map((_, i) => [x(i + 1), y(i + 1)]), ...(b.noms ? [[axe, bas]] : [])];
    const traits = lieux.slice(1).map(([px, py], i) => `<line x1="${lieux[i][0].toFixed(1)}" y1="${lieux[i][1].toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}"${chemin[i] && gens.get(chemin[i]).parentsIncertains ? ' class="probable"' : ''}/>`).join('');
    const noms = chemin.slice(0, b.noms ? undefined : -1).map((id, i) => `<a href="#p-${id}"><circle cx="${x(i + 1).toFixed(1)}" cy="${y(i + 1).toFixed(1)}" r="4.5"/>${texte(x(i + 1) + sens * 12, y(i + 1) + 5, nom(id), `text-anchor="${sens < 0 ? 'end' : 'start'}"`)}</a>`).join('');
    return traits + noms;
  };
  const lien = (id, x, y, cale) => `<a href="#p-${id}">${texte(x, y, nom(id), `class="fort" text-anchor="${cale}"`)}</a>`;
  const paire = (ids, y) => ids.length === 2 ? `${lien(ids[0], axe - 12, y, 'end')}${texte(axe, y, 'et', 'text-anchor="middle"')}${lien(ids[1], axe + 12, y, 'start')}` : lien(ids[0], axe, y, 'middle');
  const titre = b.noms ? `Les ${b.noms[0]} et les ${b.noms[1]}` : parente(b);
  const detail = b.noms ? 'Ancêtres communs' : b.annee ? `Mariés en ${b.annee}` : 'Date de mariage inconnue';
  return `<li><h4>${ecrit(titre)}</h4><small>${ecrit(detail)}</small><svg viewBox="0 0 ${large} ${bas + 30}" role="group" aria-label="${ecrit(titre)}">${cote(b.gauche, -1)}${cote(b.droite, 1)}<circle class="noeud" cx="${axe}" cy="${haut}" r="6"/><circle class="noeud" cx="${axe}" cy="${bas}" r="6"/>
    ${paire(b.tete, 16)}${b.noms ? `${texte(axe - 12, bas + 24, `Les ${b.noms[0]}`, 'class="fort" text-anchor="end"')}${texte(axe + 12, bas + 24, `Les ${b.noms[1]}`, 'class="fort" text-anchor="start"')}` : paire(b.bas, bas + 24)}</svg></li>`;
}

/* ------------------------------------------------------------------ toucher un point */

function vise(e) {
  const place = e.target.closest?.('[data-dessin]'), c = place && cibles.get(place);
  if (!c?.points) return null;
  const cadre = place.getBoundingClientRect(), x = e.clientX - cadre.left, y = e.clientY - cadre.top;
  let proche = null, mieux = 18;
  for (const p of c.points) { const d = Math.hypot(p.x - x, p.y - y); if (p.vif && d < mieux) { mieux = d; proche = p; } }
  return proche && { ...proche, dit: c.dit(proche.o), cadre };
}

function bulle(section, x, y, lignes) {
  const b = $('.bulle-chiffre', section);
  b.hidden = !lignes;
  if (!lignes) return;
  b.innerHTML = lignes.map((l, i) => i ? `<small>${ecrit(l)}</small>` : `<b>${ecrit(l)}</b>`).join('');
  const demi = b.offsetWidth / 2 + 8;
  b.style.left = `${Math.min(innerWidth - demi, Math.max(demi, x))}px`;
  b.style.top = `${y}px`;
}

function dessine(section) {
  cibles = new Map();
  dessinePrenoms(section);
  dessineNoces(section);
  dessineDeces(section);
  dessineEcarts(section);
}

const segments = (nom, choix, actif) => `<div class="segments" role="group">${choix.map(([v, t]) => `<button data-${nom}="${v}" aria-pressed="${String(v) === String(actif)}">${ecrit(t)}</button>`).join('')}</div>`;
let section = null;

export const chiffres = {
  prepare(ici) {
    section = ici;
    calculs = calcule();
    siecle = TOUS;
    const { saisons, noces, ecarts, unis, boucle: liens, places, ancetres, deces } = calculs;
    /* Un siècle avec moins de quinze ancêtres ne dit rien : il n'a pas de bouton. */
    const siecles = [...new Set(deces.map(o => o.siecle))].sort().filter(s => deces.filter(o => o.siecle === s).length >= 15);
    section.innerHTML = `<div class="page chiffres">${sommaire('chiffres')}<h2 class="enseigne">En chiffres</h2>
      <section><h3>Prénoms</h3>${segments('sexe', [['F', 'Femmes'], ['M', 'Hommes']], sexe)}<div data-dessin="prenoms"></div><p class="source" data-note="prenoms"></p></section>
      <section><h3>Âge au mariage</h3><h4>Femmes</h4><div data-dessin="noces-F"></div><h4>Hommes</h4><div data-dessin="noces-M"></div>
        <p class="source">${ecrit(`Premier mariage connu de ${noces.F.length} femmes et ${noces.M.length} hommes, dates exactes seulement. La moitié s'est mariée avant l'âge marqué.`)}</p></section>
      <section><h3>Âge au décès</h3>${segments('siecle', [[TOUS, 'Tous'], ...siecles.map(s => [s, ROMAINS[s]])], siecle)}<div data-dessin="deces"></div><p class="source" data-note="deces"></p></section>
      <section><h3>Saisons</h3><div class="saisons">${saisons.map(saison).join('')}</div><p class="source">${ecrit('Actes dont le mois est connu. L\'Église ne mariait pas pendant le carême ni l\'avent : mars et décembre sont presque vides.')}</p></section>
      ${liens.length ? `<section><h3>Ancêtres en commun</h3><p class="source">${ecrit(`${places} places dans l'arbre pour ${ancetres} ancêtres différents : ${nombre(places - ancetres, 'place')} en double. Trait pointillé : lien probable. Les autres liens ne sont pas tous vérifiés dans un acte.`)}</p><ul class="boucles">${liens.map(boucle).join('')}</ul></section>` : ''}
      <section><h3>Distance entre époux</h3><div data-dessin="ecarts"></div><p class="source">${ecrit(`Kilomètres à vol d'oiseau entre les lieux de naissance des époux, pour ${ecarts.length} couples sur ${unis}. La moitié est née plus près que la distance marquée.`)}</p></section>
      <div class="bulle-chiffre" hidden></div></div>`;
    dessine(section);
    section.onclick = e => {
      const s = e.target.closest('[data-sexe]'), c = e.target.closest('[data-siecle]'), bouton = s ?? c;
      if (bouton) {
        $$('button', bouton.parentElement).forEach(b => b.setAttribute('aria-pressed', String(b === bouton)));
        if (s) { sexe = s.dataset.sexe; dessinePrenoms(section); }
        else { siecle = c.dataset.siecle === TOUS ? TOUS : +c.dataset.siecle; dessineDeces(section); }
        return;
      }
      const p = vise(e);
      if (p) { bulle(section); location.hash = `p-${p.o.p.id}`; }
    };
    section.onpointermove = e => {
      const p = vise(e), m = e.target.closest?.('[data-dit]');
      section.classList.toggle('sur-un-point', Boolean(p));
      if (p) bulle(section, p.cadre.left + p.x, p.cadre.top + p.y, p.dit);
      else if (m) { const r = m.getBoundingClientRect(); bulle(section, r.left + r.width / 2, r.top + 12, [m.dataset.dit]); }
      else bulle(section);
    };
    section.onpointerleave = () => bulle(section);
    section.onscroll = () => bulle(section);
  },
  redimensionne() { if (section) dessine(section); },
};
