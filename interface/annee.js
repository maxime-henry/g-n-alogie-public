/* Qui vivait près de qui : la fiche d'une année (#en-1782), d'une maison cette année-là (#en-1782-gaufetiere),
   et les voisins d'une personne. Les calculs sont dans presence.js. */
import { etat } from './outils.js';
import { ecrit, majuscule } from './texte.js';
import { cercle, distance, longueur, marche } from './presence.js';
import { dates, entete, groupe, medaillon, nombre, rang, rangPersonne, rangs, section } from './morceaux.js';

const PRES = 12;       /* au-delà, en kilomètres, on n'est plus voisin */
const VOISINS = 6;     /* autant de voisins sur la fiche d'une personne, partagés entre les familles du site */
const FOULE = 8;       /* au-delà, une commune se résume sur la fiche de l'année */
const NOCES = 4;       /* autant de futurs couples sur la fiche de l'année, les autres se déplient */

const situe = g => g.point?.lat !== undefined;

/** Ceux qui vivent cette année-là, rangés par lieu : [{ point, gens }], du plus peuplé au moins peuplé. */
export function parLieu(gens) {
  const lieux = new Map();
  for (const g of gens.filter(situe)) lieux.set(g.point.id, { point: g.point, gens: [...lieux.get(g.point.id)?.gens ?? [], g] });
  return [...lieux.values()].sort((a, b) => b.gens.length - a.gens.length || a.point.nom.localeCompare(b.point.nom, 'fr'));
}

/** Dans quel espace ils vivent tous : « dans un cercle de 9 km », et le temps pour le traverser à pied. */
export function etendue(gens) {
  const la = gens.filter(situe);
  if (la.length < 2) return null;
  const km = 2 * cercle(la.map(g => g.point)).rayon;
  return { n: la.length, km, texte: km < 0.05 ? 'au même endroit' : `dans un cercle de ${longueur(km)}`, temps: km < 0.3 ? '' : marche(km) };
}

/** Une personne et son âge cette année-là : « 32 ans, laboureur, sans doute ici ». */
function rangAge(g) {
  const ans = g.age === null ? 'âge inconnu' : g.age === 0 ? 'naît cette année-là' : `${g.age} an${g.age > 1 ? 's' : ''}`;
  const metier = g.age === null || g.age >= 16 ? g.personne.metier : '';
  const doute = g.suppose ? (g.personne.sexe === 'F' ? 'si elle vit encore' : 's\'il vit encore') : g.point && !g.sur ? 'sans doute ici' : '';
  return rangPersonne(g.personne, [ans, metier, doute].filter(Boolean).join(', '));
}

/** « La Gaufetière, Landujan », ou « Landujan » quand on ne connaît que la commune. */
const nomDuLieu = p => p.nom === p.commune ? p.nom : `${majuscule(p.nom)}, ${p.commune}`;

/** Une ligne pour une personne seule, ou pour un couple. */
const rangGens = (gens, detail) => gens.length === 1 ? rangPersonne(gens[0], detail)
  : rang({ lien: `p-${gens[0].id}`, avant: `<span class="deux">${gens.map(p => medaillon(p)).join('')}</span>`, titre: gens.map(p => p.nomComplet).join(' et '), detail });

/** De futurs époux, déjà voisins avant leur mariage. */
const rangFiances = ({ un, autre, annee, km }) => rangGens([un.personne, autre.personne],
  `Mariage en ${annee}. ${km >= 0.05 ? `Ils vivent à ${longueur(km)} l'un de l'autre` : un.point.maison ? 'Ils vivent déjà au même endroit' : 'Ils vivent dans la même commune'}.`);

function ficheMaison(ici, places, annee, carte) {
  const autour = places.filter(l => l !== ici).map(l => ({ ...l, km: distance(ici.point, l.point) })).filter(l => l.km <= PRES).sort((a, b) => a.km - b.km);
  const qui = gens => gens.slice(0, 4).map(g => g.personne.court).join(', ') + (gens.length > 4 ? '…' : '.');
  return `${entete(`${majuscule(ici.point.nom)}, en ${annee}`, `<p>${ecrit(nombre(ici.gens.length, 'ancêtre'))}</p>`)}
    <div class="premier">${rangs(ici.gens.map(rangAge))}</div>
    ${section('Cette année-là', dates(etat.donnees.evenements.filter(e => e.annee === annee && e.lieu === ici.point.lieu), { ici: ici.point.lieu, annee: false }))}
    ${section('Tout près, la même année', rangs(autour.map(l => rang({
      lien: `en-${annee}-${l.point.id}`, avant: `<span class="signe combien">${l.gens.length}</span>`,
      titre: nomDuLieu(l.point), detail: `${qui(l.gens)} À ${longueur(l.km)}, ${marche(l.km)} à pied.`,
    }))))}
    <div class="actions-fiche"><a class="bouton" href="#en-${annee}">Toute l’année ${annee}</a>${ici.point.lieu ? `<a class="bouton" href="#l-${ici.point.lieu}">Fiche du lieu</a>` : ''}${carte}</div>`;
}

/** Ceux d'un même lieu. Une foule se résume : les premiers, puis un lien vers tous. */
function foyer({ point, gens }, annee) {
  if (gens.length <= FOULE) return groupe(nomDuLieu(point), gens.map(rangAge));
  return groupe(nomDuLieu(point), [...gens.slice(0, FOULE - 3).map(rangAge), rang({ lien: `en-${annee}-${point.id}`, avant: `<span class="signe combien">${gens.length}</span>`, titre: 'Tous ceux qui vivent là', detail: `${nombre(gens.length, 'ancêtre')} en ${annee}` })]);
}

export function ficheAnnee({ annee, lieu }) {
  const { ancetres, presence } = etat.donnees, gens = presence.en(ancetres, annee), places = parLieu(gens), ailleurs = gens.filter(g => !situe(g));
  const ici = places.find(l => l.point.id === lieu), carte = etat.onglet === 'lieux' ? '' : `<a class="bouton" href="#lieux-${annee}">Voir sur la carte</a>`;
  if (ici) return ficheMaison(ici, places, annee, carte);
  /* Celui qui est parti au loin ne compte pas dans le cercle : il est hors de la carte. */
  const noces = presence.fiances(gens, annee).map(rangFiances), reste = noces.length - NOCES;
  const situes = gens.filter(situe), e = etendue(situes.filter(g => etat.famille.couvre(g.point))) ?? etendue(situes);
  /* La vie de la famille d'abord, puis celle du pays. */
  const passe = [...etat.donnees.evenements, ...etat.famille.histoire].filter(x => x.annee === annee);
  return `${entete(`En ${annee}`, `<p>${ecrit(`${nombre(gens.length, 'ancêtre')} en vie`)}</p>`)}
    ${e ? `<p>${ecrit(`On sait où vivent ${situes.length} d'entre eux${e.n < situes.length ? `, dont ${e.n} ` : ' : '}${e.texte}.${e.temps ? ` D'un bout à l'autre, il y a ${e.temps} à pied.` : ''}`)}</p>` : ''}
    ${section('Cette année-là', dates(passe, { annee: false }))}
    ${section('Bientôt mariés', rangs(reste > 1 ? noces.slice(0, NOCES) : noces) + (reste > 1 ? `<details class="repli"><summary>${ecrit(`${reste} autres couples`)}</summary>${rangs(noces.slice(NOCES))}</details>` : ''))}
    ${section('Où vivent-ils ?', places.map(l => foyer(l, annee)).join(''))}
    ${ailleurs.length ? `<details class="repli"><summary>${ecrit(`${nombre(ailleurs.length, 'ancêtre')} sans lieu connu`)}</summary>${rangs(ailleurs.map(rangAge))}</details>` : ''}
    ${carte ? '' : `<p class="source">${ecrit('Sur la carte, un rond plein dit qu\'un acte ou l\'arbre donne ce lieu à quatre ans près. Un rond vide, qu\'on le suppose d\'après les dates les plus proches.')}</p>`}
    <div class="actions-fiche">${carte}</div>`;
}

/**
 * Les ancêtres des autres branches qui ont vécu le plus près de cette personne, chacun avec les années où il en était le plus près.
 */
export function toutPres(p) {
  const { famille, donnees } = etat, sienne = famille.brancheDe(p.id);
  const autres = donnees.ancetres.filter(id => famille.sosa(id) === undefined || famille.brancheDe(id) !== sienne);
  const voisins = donnees.presence.voisins(p.id, autres).filter(v => v.km <= PRES), [premier] = voisins;
  if (!premier) return '';
  const ou = v => v.km < 0.05 ? (v.maison ? 'dans le même hameau' : 'dans la même commune') : `à ${longueur(v.km)}`;
  const quand = v => (v.de === v.a ? `en ${v.de}` : `de ${v.de} à ${v.a}`).replaceAll(' ', '\u00a0'), milieu = (premier.de + premier.a) >> 1;
  return `${rangs(voisins.slice(0, VOISINS).map(v => rangGens(v.gens, `${majuscule(`${v.sur ? '' : 'sans doute '}${ou(v)}`)}, ${quand(v)}`)))}
    <div class="liens"><a class="petit" href="#en-${milieu}">Tous les voisins en ${milieu}</a></div>`;
}
