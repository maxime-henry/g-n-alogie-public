/* La carte, année par année : qui vit où, et qui vit près de qui. Toutes les branches y sont, chacune avec sa couleur.
   Chaque ancêtre est un pion. Quand l'année change, il glisse de la maison de ses parents à la sienne. */
import { $, $$, calme, etat, grand, icone, largeur, placeLibre } from './outils.js';
import { ecrit, majuscule } from './texte.js';
import { cercle } from './presence.js';
import { etendue, parLieu } from './annee.js';
import { nombre } from './morceaux.js';

const RYTHME = 110;      /* une année, en millisecondes, quand le temps défile */
const ELAN = 110;        /* plus ce nombre est grand, plus un pion glisse lentement */
const PION = 36;         /* diamètre d'un pion sur un grand écran, en pixels */
const TAILLES = [1, 0.84, 0.7, 0.58, 0.46, 0.36, 0.28];   /* quand il y a foule, les pions rapetissent : les communes restent séparées */
const LISIBLE = 18;      /* plus petit, un pion perd ses initiales */
const FOULE = 8;         /* à partir de là, le nom d'un tas dit combien ils sont */
const MELES = 3;         /* un tas peut prendre jusqu'à trois personnes à une commune voisine */
const AUTOUR = 3;        /* un événement se voit quelques années avant et après */
const HAUT = 28;         /* hauteur d'un nom sur la carte */
const MOTS = 210;        /* largeur d'un événement écrit sous un nom, au plus */
const NOM = '500 100px "Garamond du livre", Garamond, Georgia, serif';

let fond, main, couverts, annee, annees, bornes, lecture = 0;
let lieux = [], grappes = [], fiances = [], rond = null, taille = PION, visee = PION, rangTaille = 0, change = 0, avant = 0;
const pions = new Map(), etiquettes = new Map();

const zone = () => $('#v-lieux .gens');
const ancetres = a => etat.donnees.presence.en(etat.donnees.ancetres, a);
const situe = g => g.point?.lat !== undefined;
const sur = g => situe(g) && fond.contient(g.point);

/* ------------------------------------------------------------------ rangement des pions */

const RANGEMENTS = new Map();
/** n pions serrés les uns contre les autres : leurs places autour du centre, et le rayon du tas. L'unité est le diamètre d'un pion. */
function rangement(n) {
  if (!RANGEMENTS.has(n)) {
    const grille = [], cotes = Math.ceil(Math.sqrt(n)) + 2;
    for (let y = -cotes; y <= cotes; y++) for (let x = -cotes; x <= cotes; x++) grille.push([x + (y & 1) / 2, y * Math.sqrt(3) / 2]);
    let mieux = null;
    for (const [cx, cy] of [[0, 0], [0.5, 0], [0.5, Math.sqrt(3) / 6]]) {
      const places = grille.map(([x, y]) => [x - cx, y - cy]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).slice(0, n);
      const mx = places.reduce((s, p) => s + p[0], 0) / n, my = places.reduce((s, p) => s + p[1], 0) / n;
      const centrees = places.map(([x, y]) => [x - mx, y - my]), rayon = Math.max(...centrees.map(p => Math.hypot(...p))) + 0.5;
      if (!mieux || rayon < mieux.rayon - 1e-6) mieux = { places: centrees.sort((a, b) => a[1] - b[1] || a[0] - b[0]), rayon };
    }
    RANGEMENTS.set(n, mieux);
  }
  return RANGEMENTS.get(n);
}

/** Les communes d'un tas, de la plus peuplée à la moins peuplée : [nom, combien d'ancêtres]. */
function communes(g) {
  const poids = new Map();
  for (const { point, gens } of g.lieux) if (gens.length || !g.gens.length) poids.set(point.commune, (poids.get(point.commune) ?? 0) + gens.length);
  return [...poids].sort((a, b) => b[1] - a[1]);
}

/** Les lieux qui se toucheraient à cette échelle, avec des pions de cette taille, se rassemblent en un seul tas. */
function rassemble(s, pion) {
  const rayon = g => g.gens.length ? rangement(g.gens.length).rayon * pion : 7;
  const tas = lieux.map(l => ({ lieux: [l], gens: l.gens, faits: l.faits, x: l.x, y: l.y }));
  for (let encore = true; encore;) {
    encore = false;
    for (let i = 0; i < tas.length; i++) for (let j = tas.length - 1; j > i; j--) {
      const a = tas[i], b = tas[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) * s > rayon(a) + rayon(b) + 5) continue;
      const na = a.gens.length || 0.01, nb = b.gens.length || 0.01;
      Object.assign(a, { x: (a.x * na + b.x * nb) / (na + nb), y: (a.y * na + b.y * nb) / (na + nb), lieux: [...a.lieux, ...b.lieux], gens: [...a.gens, ...b.gens], faits: [...a.faits, ...b.faits] });
      tas.splice(j, 1);
      encore = true;
    }
  }
  for (const g of tas) g.rayon = rayon(g);
  return tas;
}

const diametre = rang => PION * (grand.matches ? 1 : 0.84) * TAILLES[rang];

/** Les tas à cette échelle, avec les plus gros pions qui laissent chaque commune à sa place. */
function range(s) {
  const n = lieux.reduce((m, l) => m + l.gens.length, 0);
  for (let rang = n <= 34 ? 0 : n <= 70 ? 1 : 2; ; rang++) {
    const tas = rassemble(s, diametre(rang));
    if (rang === TAILLES.length - 1 || tas.every(g => g.gens.length - (communes(g)[0]?.[1] ?? 0) <= MELES)) return { rang, tas };
  }
}

/** Fait les tas de l'image. Quand les années défilent, les pions ne regrossissent pas à chaque instant. */
function repartit(s) {
  const { rang, tas } = range(s), attend = lecture && rang < rangTaille && annee - change < 12;
  if (rang !== rangTaille && !attend) [rangTaille, change] = [rang, annee];
  visee = diametre(rangTaille);
  grappes = attend ? rassemble(s, visee) : tas;
}

/* ------------------------------------------------------------------ une année */

/** Le numéro de la branche dans la rosace : les pions d'une même couleur restent ensemble. */
const ordre = g => etat.famille.brancheDe(g.personne.id)?.sosa ?? Infinity;

function pion(p) {
  if (!pions.has(p.id)) {
    const el = document.createElement('span');
    el.className = 'pion';
    el.textContent = [p.prenom, p.nom].filter(Boolean).map(mot => mot[0].toUpperCase()).join('');
    /* La lignée principale a sa couleur, tous les autres en partagent une. */
    const b = etat.famille.brancheDe(p.id), couleur = b?.id === etat.donnees.site.focus ? b.teinte : 'terre';
    el.dataset.teinte = couleur;
    el.style.setProperty('--c', `var(--${couleur})`);
    $('.pions', zone()).append(el);
    pions.set(p.id, { el, id: p.id, x: null, taille: 0 });
  }
  return pions.get(p.id);
}

/** Montre cette année-là. */
function vaEn(a) {
  annee = Math.max(bornes[0], Math.min(bornes[1], a));
  const gens = ancetres(annee), la = gens.filter(sur), { presence, evenements, lieux: fiches } = etat.donnees;
  const place = point => { const [x, y] = fond.position(point); return { x, y }; };
  lieux = parLieu(la.sort((x, y) => ordre(x) - ordre(y))).map(l => ({ ...l, ...place(l.point), faits: [] }));

  /* Les événements de ces années-là, posés là où ils ont eu lieu. */
  for (const e of evenements.filter(e => e.lieu && Math.abs(e.annee - annee) <= AUTOUR && fond.contient(fiches[e.lieu])).sort((x, y) => Math.abs(x.annee - annee) - Math.abs(y.annee - annee))) {
    const l = fiches[e.lieu], deja = lieux.find(x => x.point.id === e.lieu);
    if (deja) deja.faits.push(e);
    else lieux.push({ point: { ...l, lieu: l.id }, gens: [], faits: [e], ...place(l) });
  }

  /* Quand ils sont nombreux, seuls les mariages les plus proches se dessinent. */
  fiances = presence.fiances(la, annee).filter(f => la.length <= 70 || f.annee - annee <= 5);
  const c = la.length > 1 && cercle(la.map(g => g.point)), centre = c && place(c);
  rond = centre ? { ...centre, r: c.rayon * fond.kilometre, x0: rond?.x0 ?? centre.x, y0: rond?.y0 ?? centre.y, r0: rond?.r0 ?? c.rayon * fond.kilometre, large0: rond?.large0 } : null;

  const presents = new Map(la.map(g => [g.personne.id, g]));
  for (const g of la) pion(g.personne).el.classList.toggle('suppose', !g.sur || g.suppose);
  for (const p of pions.values()) p.la = presents.has(p.id);

  fond.choisis(fond.deLAnnee(annee).id);
  $('#v-lieux .credit').textContent = fond.courant.credit;
  raconte(gens, la);
  main.peint();
}

/** Ce que dit la carte du bas : l'année, et combien d'ancêtres vivent dans quel espace. */
function raconte(gens, la) {
  const curseur = $('#an'), e = etendue(la), situes = gens.filter(situe).length, dehors = situes - la.length, inconnus = gens.length - situes;
  curseur.value = annee;
  curseur.style.setProperty('--part', `${(annee - bornes[0]) / (bornes[1] - bornes[0]) * 100}%`);
  $('#v-lieux .an output').textContent = annee;
  const titre = e ? `${nombre(e.n, 'ancêtre')} ${e.texte}` : la.length ? 'Un seul ancêtre sur la carte' : 'Personne sur la carte';
  const autres = [dehors && `${dehors} hors carte`, inconnus && `${inconnus} sans lieu connu`].filter(Boolean).join(', ');
  const suite = [e?.temps && `${majuscule(e.temps)} à pied d'un bout à l'autre.`, autres && `${autres}.`].filter(Boolean).join(' ');
  /* Ce qui se passe cette année-là prend la place de la marche : sur la carte, la foule le cache parfois. */
  const faits = etat.donnees.evenements.filter(x => x.annee === annee).map(x => x.titre).join('. ');
  $('#v-lieux .an p').innerHTML = `<b>${ecrit(titre)}</b>${faits ? `<a href="#en-${annee}">${ecrit(faits)}</a>` : ecrit(suite)}`;
  $('#v-lieux [data-liste]').href = `#en-${annee}`;
}

/** Fait défiler les années, ou s'arrête. */
function defile(oui) {
  clearInterval(lecture);
  lecture = 0;
  const bouton = $('#v-lieux [data-defile]');
  if (bouton) {
    bouton.innerHTML = icone(oui ? 'pause' : 'joue');
    bouton.setAttribute('aria-label', oui ? 'Arrêter' : 'Faire défiler les années');
  }
  if (!oui) return;
  if (annee >= bornes[1]) vaEn(bornes[0]);
  lecture = setInterval(() => {
    if (etat.onglet !== 'lieux' || annee >= bornes[1]) defile(false);
    else vaEn(annee + 1);
  }, RYTHME);
}

/* ------------------------------------------------------------------ dessin */

/** Rapproche chaque pion de sa place. Rend vrai tant qu'il en reste un qui bouge. */
function avance(vue) {
  const t = performance.now(), dt = Math.min(50, t - avant || 16), pas = calme.matches ? 1 : 1 - Math.exp(-dt / ELAN);
  avant = t;
  let bouge = false;
  const vers = (o, cle, but, seuil) => {
    const reste = but - o[cle];
    if (Math.abs(reste) < seuil) o[cle] = but;
    else { o[cle] += reste * pas; bouge = true; }
  };
  const etatTaille = { taille };
  vers(etatTaille, 'taille', visee, 0.05);
  taille = etatTaille.taille;
  $('.pions', zone()).classList.toggle('muets', taille < LISIBLE);
  for (const g of grappes) {
    const { places } = rangement(g.gens.length || 1);
    g.gens.forEach((qui, i) => {
      const p = pions.get(qui.personne.id), [dx, dy] = places[i];
      if (p.x === null || !p.taille) Object.assign(p, { x: g.x, y: g.y, dx, dy, taille: 0 });
      const seuil = 0.3 / vue.s;
      vers(p, 'x', g.x, seuil); vers(p, 'y', g.y, seuil);
      vers(p, 'dx', dx, 0.01); vers(p, 'dy', dy, 0.01);
    });
  }
  for (const p of pions.values()) {
    vers(p, 'taille', p.la ? 1 : 0, 0.01);
    p.el.hidden = p.taille < 0.02;
    if (p.el.hidden || p.x === null) continue;
    p.px = vue.x + p.x * vue.s + p.dx * taille;
    p.py = vue.y + p.y * vue.s + p.dy * taille;
    p.el.style.transform = `translate(${p.px.toFixed(1)}px, ${p.py.toFixed(1)}px) scale(${(p.taille * (taille - 1.5) / PION).toFixed(3)})`;
  }
  if (rond) {
    const seuil = 0.3 / vue.s;
    vers(rond, 'x0', rond.x, seuil); vers(rond, 'y0', rond.y, seuil); vers(rond, 'r0', rond.r, seuil);
    /* Le cercle passe au large des pions, pas seulement de leurs maisons. */
    const large = Math.max(...grappes.filter(g => g.gens.length).map(g => Math.hypot(g.x - rond.x, g.y - rond.y) * vue.s + g.rayon)) + 9 - rond.r * vue.s;
    rond.large0 ??= large;
    vers(rond, 'large0', large, 0.3);
  }
  return bouge;
}

/** Le cercle qui contient tout le monde. Dehors, la carte s'éclaircit. */
function peintRond(crayon, vue, w, h) {
  if (!rond) return;
  const x = vue.x + rond.x0 * vue.s, y = vue.y + rond.y0 * vue.s, r = Math.max(taille, rond.r0 * vue.s + rond.large0);
  crayon.beginPath();
  crayon.rect(0, 0, w, h);
  crayon.arc(x, y, r, 0, 2 * Math.PI, true);
  crayon.fillStyle = 'rgba(255, 255, 255, .42)';
  crayon.fill();
  crayon.beginPath();
  crayon.arc(x, y, r, 0, 2 * Math.PI);
  for (const [couleur, epaisseur] of [['rgba(255, 255, 255, .95)', 5], ['#1d1d1f', 1.6]]) {
    crayon.strokeStyle = couleur;
    crayon.lineWidth = epaisseur;
    crayon.stroke();
  }
}

/** Ce tas, ou cette boîte, touche-t-il la boîte b ? */
const touche = (a, b) => a.rayon
  ? Math.hypot(Math.max(b[0] - a.px, 0, a.px - b[2]), Math.max(b[1] - a.py, 0, a.py - b[3])) < a.rayon
  : a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Un pointillé entre deux futurs époux, avec l'année du mariage là où rien ne la cache. */
function peintFiances(crayon, pris) {
  const mots = [];
  crayon.lineCap = 'round';
  for (const { un, autre, annee: noce } of fiances) {
    const a = pions.get(un.personne.id), b = pions.get(autre.personne.id), d = Math.hypot(b.px - a.px, b.py - a.py);
    if (!(d > taille * 1.7)) continue;
    const creux = Math.min(40, d * 0.2), mx = (a.px + b.px) / 2 + (b.py - a.py) / d * creux, my = (a.py + b.py) / 2 - (b.px - a.px) / d * creux;
    for (const [couleur, epaisseur, tirets] of [['rgba(255, 255, 255, .95)', 6, []], ['#1d1d1f', 2.2, [1, 6]]]) {
      crayon.strokeStyle = couleur;
      crayon.lineWidth = epaisseur;
      crayon.setLineDash(tirets);
      crayon.beginPath();
      crayon.moveTo(a.px, a.py);
      crayon.quadraticCurveTo(mx, my, b.px, b.py);
      crayon.stroke();
    }
    crayon.setLineDash([]);
    const texte = `mariés en ${noce}`, l = largeur(texte, `italic ${NOM}`) * 15 + 16;
    for (const q of [0.5, 0.4, 0.6, 0.3, 0.7]) {
      const x = (1 - q) ** 2 * a.px + 2 * q * (1 - q) * mx + q * q * b.px, y = (1 - q) ** 2 * a.py + 2 * q * (1 - q) * my + q * q * b.py, boite = [x - l / 2, y - 11, x + l / 2, y + 11];
      if (pris.some(p => touche(p, boite))) continue;
      pris.push(boite);
      mots.push([texte, x, y, l]);
      break;
    }
  }
  crayon.font = `italic ${NOM.replace('100px', '15px')}`;
  crayon.textAlign = 'center';
  for (const [texte, x, y, l] of mots) {
    crayon.fillStyle = 'rgba(255, 255, 255, .95)';
    crayon.beginPath();
    crayon.roundRect(x - l / 2, y - 11, l, 22, 11);
    crayon.fill();
    crayon.fillStyle = '#1d1d1f';
    crayon.fillText(texte, x, y + 5);
  }
}

/** Le tas où chaque commune a le plus de monde : c'est lui qui porte son nom. */
function sieges() {
  const mieux = new Map();
  for (const g of grappes) for (const [nom, n] of communes(g)) if (!(mieux.get(nom)?.n >= n)) mieux.set(nom, { g, n });
  return nom => mieux.get(nom).g;
}

/** Le nom d'un tas : la maison, la commune ou les deux communes qu'il rassemble. Au-delà, la plus peuplée « et alentours ». */
function nomDuTas(g, siege) {
  const la = g.lieux.filter(l => l.gens.length || !g.gens.length).sort((a, b) => b.gens.length - a.gens.length), noms = communes(g).map(([nom]) => nom), siens = noms.filter(nom => siege(nom) === g);
  if (la.length === 1) return la[0].point.nom;
  return siens.length === noms.length && noms.length < 3 ? noms.join(' et ') : `${siens[0] ?? la[0].point.nom} et alentours`;
}

/** La fiche d'un tas : ceux qui vivent là cette année-là, ou le lieu si personne n'y vit. */
const ouMene = g => g.gens.length ? `en-${annee}-${g.lieux[0].point.id}` : `l-${g.lieux[0].point.lieu}`;

/** Écrit le nom de chaque tas dessous, dessus ou à côté, là où il y a de la place : d'abord là où il se passe quelque chose, puis le plus peuplé.
    Une foule porte son nom sur elle s'il le faut. Les autres se taisent plutôt que de se marcher dessus. Rend la place prise. */
function nomme(vue, w, h) {
  const loin = e => e ? Math.abs(e.annee - annee) : Infinity;
  for (const g of grappes) Object.assign(g, { px: vue.x + g.x * vue.s, py: vue.y + g.y * vue.s, fait: [...g.faits].sort((a, b) => loin(a) - loin(b))[0] });
  const pris = [...grappes, ...caches()], vus = new Set(), siege = sieges();
  for (const g of [...grappes].sort((a, b) => (loin(a.fait) - loin(b.fait) || 0) || b.gens.length - a.gens.length)) {
    const id = `${g.gens.length ? 'gens' : 'fait'}-${g.lieux[0].point.id}`, nom = nomDuTas(g, siege), foule = g.gens.length >= FOULE ? g.gens.length : '', { fait } = g;
    let e = etiquettes.get(id);
    if (!e) {
      const el = document.createElement('div');
      el.className = 'foyer';
      el.innerHTML = '<i></i><span><a><b></b><em></em></a><a class="quoi"></a></span>';
      zone().append(el);
      const [lien, quoi] = $$('a', el);
      etiquettes.set(id, e = { el, lien, quoi });
    }
    const { el, lien, quoi } = e, mots = fait ? `${fait.annee} · ${fait.titre}` : '';
    if (e.nom !== nom) $('b', el).innerHTML = ecrit(e.nom = nom);
    if (e.foule !== foule) $('em', el).textContent = e.foule = foule;
    if (fait) quoi.href = `#en-${fait.annee}`;
    el.classList.toggle('fait-seul', !g.gens.length);
    lien.href = `#${ouMene(g)}`;
    lien.setAttribute('aria-label', [majuscule(nom), g.gens.length && nombre(g.gens.length, 'ancêtre')].filter(Boolean).join(', '));
    el.style.transform = `translate(${g.px.toFixed(1)}px, ${g.py.toFixed(1)}px)`;
    el.style.setProperty('--r', `${g.rayon}px`);
    vus.add(id);

    const court = largeur(nom, NOM) * 16 + 18 + (foule ? 7 + String(foule).length * 8 : 0), phrase = mots.length * 6.4, lignes = Math.ceil(phrase / MOTS);
    /* Sur deux lignes, la phrase se resserre : son cadre aussi. */
    const serree = lignes > 1 ? Math.min(MOTS, phrase / lignes + 45) : MOTS, long = Math.max(court, Math.min(serree, phrase) + 18);
    if (e.mots !== mots) {
      quoi.innerHTML = ecrit(e.mots = mots);
      quoi.style.maxWidth = `${serree}px`;
    }
    /* Où poser le nom : un côté du tas, un décalage pour le faire glisser, et l'événement écrit avec lui ou non. */
    const { px, py } = g, r = g.rayon + 3, boite = ([cote, dx, dit]) => {
      const l = dit ? long : court, t = dit ? HAUT + 17 * lignes : HAUT;
      const x = cote === 'droite' ? px + r : cote === 'gauche' ? px - r - l : px - l / 2 + dx, y = cote === 'dessus' ? py - r - t : cote === 'dessous' ? py + r : py - t / 2;
      return [x, y, x + l, y + t];
    };
    const libre = (pose, evite = pris) => { const b = boite(pose); return b[0] > 4 && b[2] < w - 4 && b[3] < h && evite.every(p => p === g || !touche(p, b)); };
    const autour = dit => {
      const glisse = [0, 0.2, -0.2, 0.4, -0.4].map(q => q * (dit ? long : court)), poses = [...glisse.map(dx => ['dessous', dx, dit]), ...glisse.map(dx => ['dessus', dx, dit]), ['droite', 0, dit], ['gauche', 0, dit]];
      /* Un nom garde sa place tant qu'il le peut : il ne saute pas d'un côté à l'autre. */
      return e.pose && e.pose[0] !== 'milieu' ? [[e.pose[0], e.pose[1], dit], ...poses] : poses;
    };
    const pose = [...(mots ? autour(true) : []), ...autour(false)].find(p => libre(p)) ?? (foule && libre(['milieu', 0], pris.filter(p => !p.rayon)) ? ['milieu', 0] : null);
    if (e.pose?.join() !== pose?.join() || !e.vu) {
      el.dataset.cote = pose?.[0] ?? '';
      el.classList.toggle('dit', !!pose?.[2]);
      el.style.setProperty('--dx', `${pose?.[1] ?? 0}px`);
    }
    Object.assign(e, { pose, vu: true, grappe: g });
    if (pose) pris.push(boite(pose));
  }
  for (const [id, { el }] of etiquettes) el.hidden = !vus.has(id);
  return pris;
}

/** Ce qui couvre la carte, mesuré une fois par année ou par taille d'écran : un nom ne s'y cache pas. */
let mesure = '', boites = [];
function caches() {
  const el = zone(), cle = [el.clientWidth, el.clientHeight, document.body.className, annee].join();
  if (cle !== mesure) [mesure, boites] = [cle, couverts()];
  return boites;
}

/* ------------------------------------------------------------------ ce que l'onglet Lieux utilise */

/** Le nombre d'ancêtres en vie, année par année, derrière le curseur. En couleur, ceux dont on connaît le lieu. */
function courbe() {
  const haut = Math.max(...annees.map(x => x.vivants)), l = Math.max(1, bornes[1] - bornes[0]);
  const aire = quoi => `M0 100${annees.map(x => `L${x.a - bornes[0]} ${(100 - x[quoi] / haut * 100).toFixed(1)}`).join('')}L${l} 100Z`;
  return `<svg viewBox="0 0 ${l} 100" preserveAspectRatio="none" aria-hidden="true"><path d="${aire('vivants')}"/><path class="situes" d="${aire('situes')}"/></svg>`;
}

export const temps = {
  get annee() { return annee; },

  /** De quoi régler l'année : à poser en bas de la carte. */
  prepare(leFond) {
    fond = leFond;
    clearInterval(lecture);
    lecture = 0;
    pions.clear();
    etiquettes.clear();
    rond = null;
    lieux = [];
    grappes = [];
    annees = [];
    for (let a = 1500; a <= new Date().getFullYear(); a++) {
      const gens = ancetres(a), la = gens.filter(sur);
      if (la.length || annees.length) annees.push({ a, vivants: gens.length, situes: la.length, surs: la.filter(g => g.sur && !g.suppose).length, rond: la.length > 1 && cercle(la.map(g => g.point)) });
    }
    while (annees.length && !annees.at(-1).situes) annees.pop();
    if (!annees.length) return '';
    bornes = [annees[0].a, annees.at(-1).a];
    /* On ouvre sur l'année la mieux connue. */
    if (!(annee >= bornes[0] && annee <= bornes[1])) annee = annees.reduce((m, x) => x.situes + 2 * x.surs > m.situes + 2 * m.surs ? x : m).a;
    return `<div class="reglette verre"><div class="an"><output for="an"></output><p></p></div>
      <div class="temps"><button class="rond fort" data-defile></button><div class="piste">${courbe()}<input class="curseur" type="range" id="an" min="${bornes[0]}" max="${bornes[1]}" aria-label="Année"></div><a class="rond" data-liste aria-label="Qui vit cette année-là ?">${icone('liste')}</a></div></div>`;
  },

  /** Commence, une fois la carte prête. `cadre` amène le cercle de l'année sous les yeux, `cache` dit ce qui couvre la carte. */
  commence(leGeste, cadre, cache) {
    main = leGeste;
    couverts = cache;
    mesure = '';
    defile(false);
    $('#an').addEventListener('input', e => { defile(false); vaEn(+e.target.value); });
    /* Une fiche « En 1840 » restée ouverte à côté suit le curseur. Sinon, la carte ne bouge que si plus personne n'est à l'écran. */
    $('#an').addEventListener('change', () => {
      const { vue } = main, libre = placeLibre(zone()), vu = ({ x, y }) => vue.x + x * vue.s > 0 && vue.x + x * vue.s < libre.droite && vue.y + y * vue.s > libre.haut && vue.y + y * vue.s < libre.bas;
      if (/^#en-/.test(location.hash)) location.replace(`#en-${annee}`);
      else if (!lieux.some(l => l.gens.length && vu(l))) cadre();
    });
    vaEn(annee);
  },

  vaEn(a) { defile(false); vaEn(a); },
  arrete() { if (lecture) defile(false); },
  bascule() {
    $('#v-lieux .astuce')?.remove();
    if (!lecture && /^#en-/.test(location.hash)) location.hash = 'lieux';
    defile(!lecture);
    return Boolean(lecture);
  },

  /** Les bords des cercles de toutes les années : la carte se cadre une fois pour toutes. */
  etendue() {
    return annees.filter(x => x.rond).flatMap(({ rond: c }) => {
      const [x, y] = fond.position(c), r = c.rayon * fond.kilometre;
      return [[x - r, y - r], [x + r, y + r]];
    });
  },
  /** La place d'une maison habitée cette année-là. */
  maison(id) { return lieux.find(l => l.point.id === id && l.gens.length); },
  /** Le cercle de l'année choisie, pour s'en approcher. */
  get cercle() { return rond; },
  /** Le rayon de ce cercle à l'écran, à l'échelle s, une fois au large de tous les pions. */
  tour(s) { return Math.max(rond.r * s, ...range(s).tas.filter(g => g.gens.length).map(g => Math.hypot(g.x - rond.x, g.y - rond.y) * s + g.rayon)) + 9; },

  peint(crayon, vue, w, h) {
    repartit(vue.s);
    const bouge = avance(vue);
    const pris = nomme(vue, w, h);
    peintRond(crayon, vue, w, h);
    peintFiances(crayon, pris);
    if (bouge) main.peint();
  },

  /** Un toucher sur un tas : on s'approche s'il réunit plusieurs lieux, sinon sa fiche s'ouvre. Un événement se raconte sur la fiche de son année. */
  touche(element, { x, y }) {
    const nom = element?.closest('.foyer'), g = nom
      ? [...etiquettes.values()].find(e => e.el === nom).grappe
      : grappes.map(g => [Math.hypot(g.px - x, g.py - y) - g.rayon, g]).filter(([d]) => d < 12).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (!g) return false;
    defile(false);
    if (element?.closest('.quoi')) { location.hash = `en-${g.fait.annee}`; return true; }
    const xs = g.lieux.map(l => l.x), ys = g.lieux.map(l => l.y), cote = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (g.lieux.length > 1 && cote * 6 > 70 && main.vue.s < 5) {
      const s = Math.min(6, Math.max(main.vue.s * 1.8, 150 / cote));
      main.va((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, s, x, y);
    } else location.hash = ouMene(g);
    return true;
  },
};
