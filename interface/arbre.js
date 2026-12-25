/* L'arbre en rosace. Le couple est au centre ; chaque cercle remonte d'une génération.
   Un arbre commun partage le cercle en huit branches égales. La lignée principale monte tout droit. La couleur dit la commune, l'époque, la lignée ou la preuve. */
import { $, $$, etat, grand, icone, largeur, oublieLargeurs, placeLibre } from './outils.js';
import { ecrit, protege } from './texte.js';
import { generation } from './famille.js';
import { geste } from './geste.js';
import { fermeGuide, ouvreGuide, guideOuvert } from './guide.js';
import { extrait, rangPersonne, rangs } from './morceaux.js';
import { points } from './points.js';
import { anneau, arc, couleurs, enPassage, passe as glisse } from './passage.js';

const COEUR = 80, ANNEAU = 47;
const rayon = g => (g < 1 ? 0 : COEUR + (g - 1) * ANNEAU);
/** Une lignée monte de père en fils depuis une des deux personnes du centre : 2, 4, 8… et 3, 6, 12… */
const lignee = n => [2, 3].includes(n >> generation(n)) && n === (n >> generation(n)) << generation(n);

/* Largeur minimale d'une case, par génération : les plus proches restent lisibles. */
const MINIMUM = [0, 7, 3.5, 2, 1.5];
const minimum = n => MINIMUM[generation(n)] ?? 1;

const fixe = x => x.toFixed(2);
const polaire = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];
const pt = (r, a) => polaire(r, a).map(fixe).join(' ');
const POLICE = '600 100px "Garamond du livre", Garamond, Georgia, serif';

/* ------------------------------------------------------------------ ce que disent les couleurs */

let mode = 'commune', communes = null;
const focus = () => famille.simples.find(f => f.id === etat.donnees.site.focus) ?? famille.simples[0];
const annee = p => p.naissance?.annee ?? etat.donnees.presence.vie(p.id)?.de;

/** La première commune où on la trouve : sa naissance le plus souvent. */
export function communeDe(p) {
  const { presence } = etat.donnees, { fortes, faibles } = presence.traces(p.id), ne = p.faits.find(f => f.lieu && ['BIRT', 'BAPM', 'CHR'].includes(f.genre));
  return ne ? presence.point(ne).commune : (fortes[0] ?? faibles[0])?.point.commune;
}

/** Les quatre communes où l'on trouve le plus d'ancêtres ont une couleur. */
export function grandesCommunes(membres = famille.membres) {
  const n = new Map();
  for (const p of membres) { const c = communeDe(p); if (c) n.set(c, (n.get(c) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => c);
}

const ERES = [[1850, 'Après 1850'], [1800, '1800-1849'], [1750, '1750-1799'], [1700, '1700-1749'], [1650, '1650-1699'], [0, 'Avant 1650']];

/** Pour chaque mode : la couleur d'une personne, et le nom de chaque couleur. */
const MODES = {
  commune: {
    couleur: p => { const c = communeDe(p), i = communes.indexOf(c); return i >= 0 ? `zone-${i + 1}` : c ? 'zone-autre' : 'zone-inconnue'; },
    noms: () => ({ ...Object.fromEntries(communes.map((c, i) => [`zone-${i + 1}`, c])), 'zone-autre': 'Autre commune', 'zone-inconnue': 'Inconnue' }),
  },
  epoque: {
    couleur: p => { const a = annee(p); return a ? `ere-${ERES.findIndex(([x]) => a >= x) + 1}` : 'zone-inconnue'; },
    noms: () => ({ ...Object.fromEntries(ERES.map(([, nom], i) => [`ere-${i + 1}`, nom])), 'zone-inconnue': 'Inconnue' }),
  },
  lignee: {
    couleur: (p, n) => famille.branche(n).id === focus().id ? focus().teinte : 'reste',
    noms: () => ({ [focus().teinte]: `Les ${focus().nom}`, reste: 'Les autres' }),
  },
  preuve: {
    couleur: p => p.preuve === 'arbre-en-ligne' ? 'en-ligne' : 'lu',
    noms: () => ({ lu: 'Lu dans un acte', 'en-ligne': 'Arbre en ligne, à vérifier' }),
  },
};
const cleDe = n => MODES[mode].couleur(famille.cases.get(n), n);
/* Sur ces couleurs-là, un nom s'écrit en noir. */
const CLAIRES = new Set(['zone-2', 'zone-3', 'zone-autre', 'ere-1', 'ere-2', 'ere-3']), GRISES = new Set(['zone-inconnue', 'reste', 'en-ligne']);

let famille, angles, boite, main, noms, axes, dernierS, enAvant = null;

/* ------------------------------------------------------------------ géométrie */

/** Donne à chacun sa part de cercle, d'après le nombre de ses ancêtres connus. */
function partage() {
  const connu = n => famille.cases.has(n) || famille.anonymes.has(n);
  const parents = n => connu(2 * n) || connu(2 * n + 1);
  /* Un arbre commun donne la même place à ses huit branches. */
  const poids = n => famille.parties.length && generation(n) === 2 ? 1 : connu(n) && parents(n) ? Math.max(minimum(n), poids(2 * n) + poids(2 * n + 1)) : minimum(n);
  angles = new Map();
  const place = (n, a0, a1) => {
    angles.set(n, [a0, a1]);
    if (!parents(n)) return;
    /* Les épouses de la lignée passent à gauche, puis à droite : la lignée reste au milieu. */
    const mereDAbord = lignee(n) && generation(n) % 2 === 0;
    const [a, b] = mereDAbord ? [2 * n + 1, 2 * n] : [2 * n, 2 * n + 1];
    const milieu = a0 + (a1 - a0) * poids(a) / (poids(a) + poids(b));
    place(a, a0, milieu);
    place(b, milieu, a1);
  };

  /* Un seul côté connu prend tout le cercle. Deux côtés se le partagent, le premier en haut. La racine carrée laisse au plus petit de quoi respirer. */
  const cotes = [2, 3].filter(parents), [pere, mere] = [2, 3].map(n => parents(n) ? Math.sqrt(poids(n)) : 0);
  const demi = cotes.length ? Math.PI * pere / (pere + mere) : Math.PI;
  angles.set(2, [-demi, demi]).set(3, [demi, 2 * Math.PI - demi]);
  if (pere) place(2, -demi, demi);
  if (mere) place(3, demi, 2 * Math.PI - demi);

  /* La première lignée monte tout droit. */
  let sommet = pere ? 2 : 3;
  while (connu(2 * sommet)) sommet *= 2;
  const [s0, s1] = angles.get(sommet), decalage = (s0 + s1) / 2;
  if (cotes.length) for (const [n, [a0, a1]] of angles) angles.set(n, [a0 - decalage, a1 - decalage]);
  boite = mesure();
}

/** Le rectangle qui contient toutes les cases, ancêtres à trouver compris, ou seulement celles qu'on choisit. */
function mesure(garde = () => true, avecCoeur = true) {
  const xs = avecCoeur ? [-COEUR, COEUR] : [], ys = [...xs];
  for (const [n, [a0, a1]] of angles) if (generation(n) > 0 && garde(n)) {
    const g = generation(n), dernier = famille.cases.has(n) && !angles.has(2 * n) && !angles.has(2 * n + 1);
    for (let i = 0; i <= 12; i++) {
      const [x, y] = polaire(rayon(g + (dernier ? 2 : 1)), a0 + (a1 - a0) * i / 12);
      xs.push(x);
      ys.push(y);
    }
  }
  return [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4];
}

/** Une part d'anneau aux coins arrondis. */
function part(r0, r1, a0, a1, jeu = 1.6, coin = 7) {
  r0 += jeu * 0.9;
  r1 -= jeu * 0.9;
  const c = Math.max(0, Math.min(coin, (r1 - r0) / 2.2, ((a1 - a0) * r0 - 2 * jeu) / 2.2));
  const h0 = a0 + jeu / r1, h1 = a1 - jeu / r1, b0 = a0 + jeu / r0, b1 = a1 - jeu / r0;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(r1, h0 + c / r1)}A${fixe(r1)} ${fixe(r1)} 0 ${large} 1 ${pt(r1, h1 - c / r1)}Q${pt(r1, h1)} ${pt(r1 - c, h1)}`
    + `L${pt(r0 + c, b1)}Q${pt(r0, b1)} ${pt(r0, b1 - c / r0)}A${fixe(r0)} ${fixe(r0)} 0 ${large} 0 ${pt(r0, b0 + c / r0)}Q${pt(r0, b0)} ${pt(r0 + c, b0)}`
    + `L${pt(r1 - c, h0)}Q${pt(r1, h0)} ${pt(r1, h0 + c / r1)}Z`;
}
const R = COEUR - 4;
const MOITIE = { 2: `M${-R} -1.6A${R} ${R} 0 0 1 ${R} -1.6Z`, 3: `M${R} 1.6A${R} ${R} 0 0 1 ${-R} 1.6Z`, seul: `M${-R} 0A${R} ${R} 0 0 1 ${R} 0A${R} ${R} 0 0 1 ${-R} 0Z` };
const couple = () => [2, 3].filter(n => famille.cases.has(n) || famille.anonymes.has(n));

function centreDe(n) {
  const g = generation(n);
  if (g < 1) return couple().length > 1 ? [0, n === 2 ? -36 : 36] : [0, 0];
  const [a0, a1] = angles.get(n);
  return polaire((rayon(g) + rayon(g + 1)) / 2, axes.get(n) ?? (a0 + a1) / 2);
}

/* ------------------------------------------------------------------ dessin */

const style = (n, g) => `style="--c:var(--${famille.cases.has(n) ? cleDe(n) : 'reste'});--g:${g}"`;

/** Une personne. */
function dessineCase(n, trace) {
  const preuve = famille.cases.get(n)?.preuve ?? 'acte';
  return `<g class="case" data-n="${n}" data-preuve="${preuve}" ${style(n, generation(n))}><path class="fond" d="${trace}"/><path class="couleur" d="${trace}"/>`
    + `${preuve === 'lien-a-prouver' ? `<path class="hachures" d="${trace}"/>` : ''}<path class="contour" d="${trace}"/></g>`;
}

/** Un ancêtre à trouver : une case vide, avec une hermine. */
function dessineVide(g, a0, a1) {
  const r = rayon(g) + ANNEAU / 2, [x, y] = polaire(r, (a0 + a1) / 2), t = Math.min(13, (a1 - a0) * r * 0.4);
  return `<path d="${part(rayon(g), rayon(g + 1), a0, a1)}"/>`
    + (t > 4 ? `<use href="#i-hermine" x="${fixe(x - t / 3)}" y="${fixe(y - t / 2)}" width="${fixe(t * 2 / 3)}" height="${fixe(t)}"/>` : '');
}

function dessine() {
  const fond = $('#v-arbre .scene > svg');
  let cercles = '', cases = '', vides = '';
  const generations = Math.max(...[...famille.cases.keys()].map(generation)) + 1;
  for (let g = 1; g <= generations; g++) cercles += `<circle r="${rayon(g + 1)}"/>`;
  const milieu = couple();
  /* Le couple du milieu d'un arbre commun n'a pas de nom : un seul cercle le remplace. */
  if (famille.parties.length) cases += `<g class="case coeur" data-n="1" style="--g:0"><circle class="couleur" r="${R}"/><circle class="contour" r="${R}"/></g>`;
  else for (const n of milieu) cases += dessineCase(n, milieu.length > 1 ? MOITIE[n] : MOITIE.seul);
  for (const [n, [a0, a1]] of angles) {
    const g = generation(n);
    if (g < 1) continue;
    if (!famille.cases.has(n) && !famille.anonymes.has(n)) { vides += dessineVide(g, a0, a1); continue; }
    cases += dessineCase(n, part(rayon(g), rayon(g + 1), a0, a1));
    if (!angles.has(2 * n) && !angles.has(2 * n + 1)) vides += dessineVide(g + 1, a0, (a0 + a1) / 2) + dessineVide(g + 1, (a0 + a1) / 2, a1);
  }
  fond.innerHTML = `<defs><pattern id="hachures" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V6"/></pattern><g id="arcs"></g></defs>`
    + `<g id="camera"><g class="cercles">${cercles}</g><g class="vides">${vides}</g><g class="cases">${cases}</g><path class="double"/><g class="noms"></g><g class="grands"></g></g>`;
  ecritNoms();
}

/* ------------------------------------------------------------------ noms, posés le long des cercles */

/** « 1750–1822 », « 1721 ?–1799 » quand la date reste à prouver, « né en 1863 ». */
function annees(p) {
  const { naissance: ne, deces: mort } = p, e = p.sexe === 'F' ? 'e' : '';
  const court = d => ({ vers: 'v. ', avant: 'av. ', apres: 'ap. ' }[d.precision] ?? '') + d.annee + (d.precision === 'peut-etre' ? '\u00a0?' : '');
  const long = d => `${{ vers: 'vers', avant: 'avant', apres: 'après' }[d.precision] ?? 'en'} ${d.annee}${d.precision === 'peut-etre' ? '\u00a0?' : ''}`;
  if (ne?.annee && mort?.annee) return `${court(ne)}–${court(mort)}`;
  if (ne?.annee) return `né${e} ${long(ne)}`;
  return mort?.annee ? `mort${e} ${long(mort)}` : '';
}

/** Cherche la façon la plus lisible d'écrire un nom : une, deux ou trois lignes, avec ou sans dates. */
function meilleurNom(p, r, demi, bas) {
  const prenom = p.prenom || '?', nom = p.nom || 'nom perdu', mots = prenom.split(' ');
  const choix = [[`${prenom} ${nom}`], [prenom, nom]];
  if (mots.length > 1) choix.push([mots[0], mots.slice(1).join(' '), nom]);
  const date = annees(p);
  let meilleur = null;
  for (const lignes of choix) for (const avecDate of date ? [true, false] : [false]) {
    const toutes = avecDate ? [...lignes, date] : lignes, t = toutes.length;
    let f = Math.min(17, 39 / t / 1.08);
    toutes.forEach((texte, i) => {
      const petit = avecDate && i === t - 1 ? 0.86 : 1, y = ((t - 1) / 2 - i) * f * 1.08;
      const place = 2 * (demi * (r + (bas ? -y : y) - f * 0.3) - 5);
      f = Math.min(f, place / (largeur(texte, POLICE) * petit));
    });
    const note = f * (avecDate ? 1.15 : 1);
    if (!meilleur || note > meilleur.note) meilleur = { note, f, lignes: toutes, avecDate };
  }
  return meilleur;
}

const encre = n => { const c = cleDe(n); return GRISES.has(c) ? 'sur-clair' : CLAIRES.has(c) ? 'sur-or' : ''; };

function ecritNoms() {
  oublieLargeurs();
  let arcs = '', texte = '', rang = 0;
  /* Un texte courbe. En bas de la rosace, il tourne dans l'autre sens pour rester à l'endroit. */
  const courbe = (r, a, demi, bas) => {
    const id = `arc-${rang++}`, d = bas
      ? `M${pt(r, a + demi)}A${fixe(r)} ${fixe(r)} 0 0 0 ${pt(r, a - demi)}`
      : `M${pt(r, a - demi)}A${fixe(r)} ${fixe(r)} 0 0 1 ${pt(r, a + demi)}`;
    arcs += `<path id="${id}" d="${d}"/>`;
    return id;
  };
  const enBas = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > Math.PI * 0.56;
  const surArc = (mots, r, a, demi, bas, attributs) => `<text ${attributs}><textPath href="#${courbe(r, a, demi, bas)}" startOffset="50%">${protege(mots)}</textPath></text>`;

  noms = [];
  axes = new Map();
  if (famille.parties.length) {
    texte += '<g data-n="1" class="anonyme" style="--g:0"><text y="-5" font-size="29">Notre</text><text y="25" font-size="29">famille</text></g>';
    noms.push([1, 29]);
  }
  for (const [n, p] of famille.cases) {
    const g = generation(n);
    if (g < 1) {
      const y = couple().length > 1 ? (n === 2 ? -46 : 24) : -11, lignes = [...new Set([p.prenom, p.nom])].filter(Boolean);
      texte += `<g data-n="${n}" class="${encre(n)}" style="--g:0">${lignes.map((l, i) => `<text y="${y + i * 19}" font-size="${Math.min(19, 116 / largeur(l, POLICE)).toFixed(1)}">${protege(l)}</text>`).join('')}<text class="date" y="${y + lignes.length * 19 - 1}" font-size="14.5">${annees(p)}</text></g>`;
      noms.push([n, 17]);
      continue;
    }
    const [a0, a1] = angles.get(n), r = (rayon(g) + rayon(g + 1)) / 2;
    const essaie = a => {
      const demi = Math.min(a - a0, a1 - a, 1.25), bas = enBas(a);
      return { a, demi, bas, ...meilleurNom(p, r, demi, bas) };
    };
    /* Les noms de la lignée s'alignent sur l'axe du haut, tant que la case leur laisse assez de place. */
    let pose = essaie((a0 + a1) / 2);
    if (lignee(n) && a0 < 0 && a1 > 0) {
      const surLAxe = essaie(0);
      if (surLAxe.f >= pose.f * 0.9) pose = surLAxe;
    }
    const { a, bas, demi, f, lignes, avecDate } = pose;
    axes.set(n, a);
    texte += `<g data-n="${n}" class="${encre(n)}" style="--g:${g}">${lignes.map((l, i) => {
      const y = ((lignes.length - 1) / 2 - i) * f * 1.08, date = avecDate && i === lignes.length - 1;
      return surArc(l, r + (bas ? -y : y) + f * (bas ? 0.33 : -0.33), a, demi, bas, `font-size="${fixe(date ? f * 0.86 : f)}"${date ? ' class="date"' : ''}`);
    }).join('')}</g>`;
    noms.push([n, f]);
  }

  /* De loin, un seul nom par branche, écrit sur ses propres cases : là où elles se suivent sur la plus grande longueur, toutes claires ou toutes foncées. */
  let grands = '';
  const suites = new Map();
  for (const n of [...famille.cases.keys()].filter(n => generation(n) > 0).sort((x, y) => generation(x) - generation(y) || angles.get(x)[0] - angles.get(y)[0])) {
    const b = famille.branche(n), g = generation(n), [a0, a1] = angles.get(n), siennes = suites.get(b) ?? suites.set(b, []).get(b), derniere = siennes.at(-1);
    if (derniere?.g === g && Math.abs(derniere.a1 - a0) < 1e-6 && encre(derniere.n) === encre(n)) derniere.a1 = a1;
    else siennes.push({ g, a0, a1, n });
  }
  for (const [b, siennes] of suites) {
    const longueur = x => Math.min(x.a1 - x.a0, 2) * rayon(x.g + 0.5), { g, a0, a1, n } = siennes.reduce((m, x) => longueur(x) > longueur(m) ? x : m);
    const r = rayon(g + 0.5), a = (a0 + a1) / 2, demi = Math.min((a1 - a0) / 2, 1), f = Math.min(40, (2 * demi * r - 30) / largeur(b.nom, POLICE)), bas = enBas(a);
    grands += surArc(b.nom, r + f * (bas ? 0.33 : -0.33), a, demi, bas, `class="${encre(n)}" data-f="${fixe(f)}" font-size="${fixe(f)}"`);
  }
  $('#arcs').innerHTML = arcs;
  $('#v-arbre .noms').innerHTML = texte;
  $('#v-arbre .grands').innerHTML = grands;
  dernierS = 0;
  if (enAvant) souligne(...enAvant);
}

/** De près, tous les noms. De loin, les grands noms seulement : jamais de texte illisible. */
function peint(vue) {
  $('#camera').setAttribute('transform', `translate(${fixe(vue.x)} ${fixe(vue.y)}) scale(${vue.s.toFixed(4)})`);
  if (Math.abs(vue.s / dernierS - 1) < 0.025) return;
  dernierS = vue.s;
  const loin = vue.s < 0.56;
  const taille = new Map(noms);
  for (const g of $$('#v-arbre .noms > g')) g.style.display = (!loin || g.classList.contains('anonyme')) && taille.get(+g.dataset.n) * vue.s >= 7.6 ? '' : 'none';
  for (const t of $$('#v-arbre .grands > text')) t.style.display = loin && t.dataset.f * vue.s >= 9 ? '' : 'none';
}

/* ------------------------------------------------------------------ gestes et choix */

const scene = () => $('#v-arbre .scene');

/** La place qui reste entre les réglages du haut et ceux du bas. */
function entreReglages() {
  const place = placeLibre(scene()), haut = $('#v-arbre .haut-de-vue'), bas = $('#v-arbre .bas-de-vue').offsetTop;
  return { ...place, haut: Math.max(place.haut, haut.offsetTop + haut.offsetHeight), bas: Math.min(place.bas, bas || place.bas) };
}

/** La vue d'ouverture : toute la rosace. Sur un téléphone, une seule famille s'ouvre de plus près, sur la lignée qui monte. */
function depart(doux = false) {
  const place = placeLibre(scene());
  if (grand.matches || famille.parties.length) return main.cadre(boite, place, grand.matches ? 22 : 12, doux, 1.1);
  const haut = place.haut + 62, bas = place.bas - 66, s = Math.max(0.5, Math.min(0.96, (bas - haut) / (COEUR + 6 - boite[1])));
  main.va(0, 0, s, (place.gauche + place.droite) / 2, Math.min(bas - (COEUR + 6) * s, haut - boite[1] * s), doux);
}

/** Garde la couleur de quelques cases, et éclaircit les autres. Les `elues` sont entourées. */
function souligne(cases, elues = []) {
  const dessin = $('#v-arbre .scene > svg');
  enAvant = cases && [cases, elues];
  $$('.sur-chemin, .choisie', dessin).forEach(e => e.classList.remove('sur-chemin', 'choisie'));
  dessin.classList.toggle('choix', Boolean(cases));
  for (const n of cases ?? []) $$(`[data-n="${n}"]`, dessin).forEach(e => e.classList.add('sur-chemin'));
  for (const elle of elues.map(n => $(`.case[data-n="${n}"]`, dessin))) {
    elle.classList.add('choisie');
    elle.parentNode.append(elle);
  }
  /* Un arc relie les cases d'une même personne. */
  const centres = elues.map(centreDe);
  $('.double', dessin).setAttribute('d', centres.slice(1).map((b, i) => `M${centres[i].map(fixe).join(' ')}Q${arc(centres[i], b).map(fixe).join(' ')} ${b.map(fixe).join(' ')}`).join(''));
}

/** Met en avant une personne et le chemin qui la relie au centre. Tous ses chemins, si l'on descend d'elle plusieurs fois. */
function choisis(n) {
  if (n === null) return souligne(null);
  const elues = famille.casesDe(famille.cases.get(n).id);
  souligne([1, ...new Set(elues.flatMap(k => Array.from({ length: generation(k) + 1 }, (_, i) => k >> i)))], elues);
}

function approche(n, s = Math.max(1.35, Math.min(2.4, main.vue.s))) {
  const place = placeLibre(scene()), [x, y] = centreDe(n);
  main.va(x, y, s, (place.gauche + place.droite) / 2, (place.haut + place.bas) / 2);
}

function liste() {
  const groupes = new Map(), vus = new Set();
  for (const n of [...famille.cases.keys()].sort((a, b) => a - b)) {
    const p = famille.cases.get(n), g = generation(n);
    if (vus.has(p)) continue;
    vus.add(p);
    groupes.set(g, [...groupes.get(g) ?? [], p]);
  }
  return `<div class="page">${[...groupes].map(([g, l]) => `<h3>${g < 1 ? 'Au centre' : g === 1 ? '1<sup>re</sup> génération' : `${g}<sup>e</sup> génération`}</h3>${rangs(l.map(p => rangPersonne(p)))}`).join('')}</div>`;
}

/* Quatre façons de voir les mêmes personnes. Chacune a son adresse : #arbre-points, par exemple. */
const FORMES = { cercle: 'Cercle', points: 'Points', arbre: 'Arbre', liste: 'Liste' };
let forme = 'cercle', prete = 0;
const enListe = () => forme === 'liste', enPoints = () => ['points', 'arbre'].includes(forme);

/** L'élément qui dessine une forme. */
const dessinDe = f => $(f === 'liste' ? '#v-arbre .liste-arbre' : ['points', 'arbre'].includes(f) ? '#v-arbre .nuage' : '#v-arbre .scene');

/** Où est chacun à l'écran, dans cette forme : de quoi glisser vers une autre. */
function releve(f) {
  if (f === 'points' || f === 'arbre') return points.releve();
  const lit = couleurs(), carte = new Map();
  if (f === 'liste') {
    const bord = $('#v-arbre').getBoundingClientRect(), css = getComputedStyle(document.documentElement), pale = +css.getPropertyValue('--pale'), lignes = new Map();
    for (const m of $$('.liste-arbre .rang .medaillon', $('#v-arbre'))) {
      const c = m.getBoundingClientRect(), y = c.top + c.height / 2 - bord.top, hors = y > bord.height + 60;
      /* Les lignes plus bas que l'écran attendent toutes juste dessous : personne ne traverse la page en un éclair. */
      lignes.set(m.closest('.rang').hash.slice(3), { x: c.left + c.width / 2 - bord.left, y: hors ? bord.height + 60 : Math.max(-60, y), r: hors ? 3 : c.width / 2, couleur: lit(m.dataset.teinte), voile: m.dataset.preuve === 'arbre-en-ligne' ? pale : 1 });
    }
    for (const [n, p] of famille.cases) if (lignes.has(p.id)) carte.set(n, lignes.get(p.id));
    return carte;
  }
  const { x, y, s } = main.vue;
  if (famille.parties.length) carte.set(1, { x, y, r: R * s, couleur: lit('coeur'), voile: 1 });
  else for (const n of couple()) { const [a, b] = centreDe(n); carte.set(n, { x: x + a * s, y: y + b * s, r: R * s / 2, couleur: lit(famille.cases.has(n) ? cleDe(n) : 'reste'), voile: 1 }); }
  for (const [n, [a0, a1]] of angles) {
    const g = generation(n);
    if (g < 1 || (!famille.cases.has(n) && !famille.anonymes.has(n))) continue;
    const r0 = rayon(g) + 1.4, r1 = rayon(g + 1) - 1.4, jeu = Math.min(1.6 / r0, (a1 - a0) / 3);
    carte.set(n, anneau(x, y, r0 * s, r1 * s, a0 + jeu, a1 - jeu, { couleur: lit(famille.cases.has(n) ? cleDe(n) : 'reste'), voile: 1 }));
  }
  return carte;
}

/** Ne laisse voir que la forme choisie, et les réglages qui vont avec. Les couleurs au choix et « Remonter la lignée » n'existent que dans le cercle. */
function montreForme() {
  const vue = $('#v-arbre');
  for (const f of ['cercle', 'points', 'liste']) dessinDe(f).hidden = dessinDe(f) !== dessinDe(forme);
  $('.bas-de-vue', vue).hidden = enListe();
  $('.modes', vue).hidden = $('[data-remonte]', vue).hidden = forme !== 'cercle';
  $$('[data-forme]', vue).forEach(a => a.dataset.forme === forme ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
}

/** Change de forme. Chacun glisse de sa place dans l'ancienne à sa place dans la nouvelle. */
function prends(nouvelle) {
  const vue = $('#v-arbre'), avant = forme, neuve = performance.now() - prete < 400;
  if (guideOuvert()) fermeGuide();
  if (avant === nouvelle) return montreForme();
  const change = depuis => {
    forme = nouvelle;
    montreForme();
    $('.cles-arbre', vue).innerHTML = enPoints() ? points.cles() : cles();
    if (enPoints()) points.dispose(forme, depuis);
    else if (forme === 'cercle') { souligne(null); depart(); }
  };
  /* Quand la page s'ouvre sur cette forme, il n'y a rien à quitter. Entre « Points » et « Arbre », les points savent glisser seuls. */
  if (neuve) return change('graine');
  $('.scene > svg', vue).classList.remove('ouverture');
  const ensemble = ['points', 'arbre'].includes(avant) && ['points', 'arbre'].includes(nouvelle);
  if (ensemble && !enPassage()) return change(avant);
  glisse({
    section: vue, ancien: dessinDe(avant), nouveau: dessinDe(nouvelle), avant: () => releve(avant), apres: () => releve(nouvelle), change: () => change(null), fin: montreForme,
  });
}

/** Change ce que disent les couleurs du cercle. */
function passe(nouveau) {
  const vue = $('#v-arbre'), avant = mode;
  if (guideOuvert()) fermeGuide();
  mode = nouveau;
  $$('[data-mode]', vue).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  if (avant === mode) return;
  enAvant = null;
  $('.scene > svg', vue).classList.remove('ouverture', 'choix');
  $('.cles-arbre', vue).innerHTML = cles();
  dessine();
  peint(main.vue);
}

/** Les couleurs et ce qu'elles veulent dire. Une clé touchée fait ressortir ses cases. */
function cles() {
  const { noms: mots } = MODES[mode], n = new Map();
  for (const k of famille.cases.keys()) { const c = cleDe(k); n.set(c, new Set([...n.get(c) ?? [], famille.cases.get(k).id])); }
  return Object.entries(mots()).filter(([c]) => n.has(c)).map(([c, mot]) => `<button data-cle="${c}" aria-pressed="false"><i style="--c:var(--${c})"></i>${ecrit(mot)}<span>${n.get(c).size}</span></button>`).join('')
    + ([...famille.cases.values()].some(p => p.preuve === 'lien-a-prouver') ? '<p><i class="raye"></i>Lien à prouver</p>' : '');
}

/** « Remonter la lignée » : une étape par génération. */
function remonte() {
  const etapes = focus().etapes ?? focus().lignee.filter(p => lignee(focus().sosa(p.id)) && focus().sosa(p.id) !== 3)
    .map(p => ({ personne: p.id, titre: p.court, texte: p.texte ?? '' }));
  ouvreGuide({
    vue: $('#v-arbre'), nom: 'Remonter la lignée', suivant: 'Plus haut', precedent: 'Plus bas',
    etapes: etapes.map(e => {
      const p = etat.donnees.personnes.get(e.personne), lien = famille.lien(p), pourVous = famille.lienAvec(p);
      const m = p.ecriture;
      return {
        titre: e.titre, texte: e.texte, lien: `p-${p.id}`,
        detail: e.dates ?? [p.dates, pourVous || lien].filter(Boolean).join(' · '),
        image: m ? extrait(m.document, bandeau(m.cadre), m.legende) : '',
      };
    }),
    montre(i, carte) {
      const n = famille.sosa(etapes[i].personne), place = placeLibre(scene()), [x, y] = generation(n) ? centreDe(n) : [0, 0];
      choisis(n);
      const [px, py] = grand.matches ? [scene().clientWidth / 2, scene().clientHeight / 2] : [scene().clientWidth / 2, (place.haut + 50 + carte.offsetTop) / 2];
      main.va(x, y, grand.matches ? 1.5 : 1.35, px, py);
    },
    fin: () => choisis(null),
  });
}
/** Garde une bande basse d'un extrait, pour laisser de la place à l'arbre. */
const bandeau = ([x, y, l, h]) => { const t = Math.min(h, l / 3.6); return [x, y + (h - t) * 0.75, l, t]; };

/* ------------------------------------------------------------------ ce que le reste de la page utilise */

export const arbre = {
  prepare(section) {
    famille = etat.famille;
    enAvant = null;
    communes = grandesCommunes();
    section.innerHTML = `<div class="scene" tabindex="0" role="application" aria-label="Arbre en rosace. Flèches pour se déplacer, plus et moins pour zoomer. La liste donne les mêmes personnes."><svg class="ouverture" aria-hidden="true"></svg></div>
      <div class="scene nuage" tabindex="0" role="application" aria-label="Arbre en points. Flèches pour se déplacer, plus et moins pour zoomer. La liste donne les mêmes personnes." hidden></div>
      <div class="haut-de-vue"><nav class="segments verre formes" aria-label="Forme de l'arbre">${Object.entries(FORMES).map(([f, nom]) => `<a href="#arbre-${f}" data-forme="${f}">${nom}</a>`).join('')}</nav><div class="segments verre modes" role="group" aria-label="Couleurs de l'arbre">${[['commune', 'Communes'], ['epoque', 'Époques'], ['lignee', focus().nom], ['preuve', 'Actes lus']].map(([m, nom]) => `<button data-mode="${m}" aria-pressed="${m === mode}">${ecrit(nom)}</button>`).join('')}</div></div>
      <div class="bas-de-vue"><div class="pied-arbre"><div class="cles-arbre verre" role="group" aria-label="Légende">${cles()}</div><button class="bouton fort" data-remonte>${icone('monte')}Remonter les ${ecrit(focus().nom)}</button></div>
        <div class="zoom verre"><button class="rond" data-zoom="1.6" aria-label="Agrandir">${icone('plus')}</button><button class="rond" data-zoom="0.625" aria-label="Réduire">${icone('moins')}</button><button class="rond tout" data-zoom="tout" aria-label="Voir toute la rosace">${icone('entier')}</button></div></div>
      <div class="liste-arbre defile" hidden></div>`;
    partage();
    dessine();
    $('.liste-arbre', section).innerHTML = liste();
    main = geste(scene(), {
      monde: () => boite, max: 6,
      min: () => Math.min(scene().clientWidth / (boite[2] - boite[0]), scene().clientHeight / (boite[3] - boite[1])) * 0.7,
      peint,
      touche(cible) {
        const n = +(cible?.closest('.case')?.dataset.n ?? 0), p = famille.cases.get(n);
        if (!n) return false;
        location.hash = p ? `p-${p.id}` : 'branches';
        return true;
      },
    });
    depart();
    points.prepare($('.nuage', section), n => { const [a0, a1] = angles.get(n) ?? [0, 0]; return (a0 + a1) / 2; });
    const voulue = forme;
    forme = 'cercle';
    prete = performance.now();
    prends(voulue);
    setTimeout(() => $('.scene > svg', section)?.classList.remove('ouverture'), 1800);
    section.onclick = e => {
      const vers = e.target.closest('[data-mode]'), cle = e.target.closest('[data-cle]'), zoom = e.target.closest('[data-zoom]');
      if (vers) passe(vers.dataset.mode);
      const branche = e.target.closest('[data-racine]');
      if (branche) {
        const allume = branche.getAttribute('aria-pressed') !== 'true';
        $$('[data-racine]', section).forEach(b => b.setAttribute('aria-pressed', String(allume && b === branche)));
        points.allume(allume ? +branche.dataset.racine : 0);
      }
      if (cle) {
        const allume = cle.getAttribute('aria-pressed') !== 'true';
        $$('[data-cle]', section).forEach(b => b.setAttribute('aria-pressed', String(allume && b === cle)));
        souligne(allume ? [1, ...[...famille.cases.keys()].filter(n => cleDe(n) === cle.dataset.cle)] : null);
      }
      if (zoom && enPoints()) zoom.dataset.zoom === 'tout' ? points.tout() : points.zoome(+zoom.dataset.zoom);
      else if (zoom) zoom.dataset.zoom === 'tout' ? main.cadre(boite, placeLibre(scene()), 14) : main.zoome(+zoom.dataset.zoom);
      if (e.target.closest('[data-remonte]')) remonte();
    };
    /* La police arrive parfois après le dessin : on remesure les noms. */
    document.fonts?.load('600 20px "Garamond du livre"').then(() => { if (famille === etat.famille) { ecritNoms(); peint(main.vue); } });
  },
  montre() { if (enPoints()) points.montre(); else peint(main.vue); },
  /** « cercle », « points », « arbre » ou « liste » : une forme, si c'en est une. */
  forme(nom) {
    if (!Object.hasOwn(FORMES, nom)) return false;
    prends(nom);
    return true;
  },
  /** Une fiche s'ouvre ou se ferme : on montre la personne dans l'arbre. */
  fiche(p) {
    if (enPoints()) return points.fiche(p);
    if (guideOuvert() && !p) return;
    const n = p && famille.sosa(p.id);
    choisis(n ?? null);
    /* Qui a plusieurs cases se montre avec toutes, et le centre où ses chemins se rejoignent. */
    const cases = p ? famille.casesDe(p.id) : [];
    if (cases.length > 1 && !enListe()) main.cadre(mesure(k => cases.includes(k)), entreReglages(), 16, true, 1.35);
    else if (cases.length && !enListe()) approche(n);
  },
  /** La fiche d'une branche : toute la branche ressort, et l'arbre se cadre sur elle. */
  branche(b) {
    if (enPoints()) return points.branche(b);
    if (enListe()) return;
    souligne([...famille.cases.keys()].filter(n => famille.branche(n) === b));
    main.cadre(mesure(n => famille.branche(n) === b, generation(b.sosa) < 1), placeLibre(scene()), 24, true, 1.6);
  },
  /** #f-henry : la famille principale a sa couleur, les autres ressortent. */
  famille(id) {
    if (!enPoints() || id === focus().id) prends('cercle');
    if (id === focus().id) return passe('lignee');
    const f = famille.simples.find(f => f.id === id), b = f && [...famille.branches.values()].find(b => b.id === id);
    if (b) this.branche(b);
  },
  /** Le lien « Voir dans l'arbre » d'une fiche. */
  va(p) {
    const n = famille.sosa(p.id);
    if (n === undefined) return;
    if (enPoints()) return points.fiche(p);
    if (enListe()) prends('cercle');
    choisis(n);
    approche(n, 1.8);
  },
  redimensionne() { if (enPoints()) points.redimensionne(); else if (!guideOuvert() && !$('#fiche').classList.contains('ouverte')) depart(); },
};
