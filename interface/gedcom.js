/* Lecture d'un fichier GEDCOM (5.5, 5.5.1 ou 7), tel que l'exportent Geneanet et les logiciels de généalogie.
   Ce fichier ne dépend pas de la page : les scripts du dossier outils/ s'en servent aussi. */
import { identifiant } from './texte.js';

/** Découpe le fichier en lignes, et range chaque ligne sous celle qui la contient : { niveau, ref, balise, valeur, enfants }. */
export function noeudsGedcom(texte) {
  const racine = { niveau: -1, enfants: [] };
  let pile = [racine];
  for (const brute of texte.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const m = brute.match(/^\s*(\d+)\s+(?:@([^@\s][^@]*)@\s+)?([A-Za-z0-9_]+)(?: (.*))?$/);
    if (!m) continue;
    const noeud = { niveau: +m[1], ref: m[2], balise: m[3].toUpperCase(), valeur: m[4] ?? '', enfants: [] };
    pile = pile.slice(0, noeud.niveau + 1);
    const parent = pile.at(-1);
    if (noeud.balise === 'CONC') { parent.valeur += noeud.valeur; continue; }
    if (noeud.balise === 'CONT') { parent.valeur += '\n' + noeud.valeur; continue; }
    parent.enfants.push(noeud);
    pile[noeud.niveau + 1] = noeud;
  }
  return racine.enfants;
}

const tous = (noeud, balise) => noeud?.enfants.filter(e => e.balise === balise) ?? [];
const un = (noeud, balise) => noeud?.enfants.find(e => e.balise === balise);
const cible = valeur => valeur.replace(/@/g, '').trim();

const MOIS = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const MOIS_REPUBLICAINS = ['VEND', 'BRUM', 'FRIM', 'NIVO', 'PLUV', 'VENT', 'GERM', 'FLOR', 'PRAI', 'MESS', 'THER', 'FRUC', 'COMP'];
/* Jour de septembre où commence chaque année du calendrier républicain, de l'an 1 à l'an 14. */
const NOUVEL_AN = [22, 22, 22, 23, 22, 22, 22, 23, 23, 23, 23, 24, 23, 23];

/** Une date simple : « 26 MAR 1721 », « MAR 1721 », « 1721 », « @#DFRENCH R@ 5 VEND 4 ». */
function jour(texte) {
  const republicain = /FRENCH/i.test(texte);
  const t = texte.replace(/@#[^@]*@/g, ' ').replace(/FRENCH_R|GREGORIAN|JULIAN/gi, ' ').trim().toUpperCase();
  const m = t.match(/^(?:(\d{1,2})\s+)?(?:([A-Z]{3,4})\s+)?(\d{1,4})(?:\/\d{2})?\b/);
  if (!m) return null;
  if (republicain) {
    const an = +m[3], rang = MOIS_REPUBLICAINS.indexOf(m[2]);
    if (an < 1 || an > 14) return null;
    if (rang < 0) return { annee: 1791 + an };
    const d = new Date(Date.UTC(1791 + an, 8, NOUVEL_AN[an - 1] + rang * 30 + (+m[1] || 1) - 1));
    return { annee: d.getUTCFullYear(), mois: d.getUTCMonth() + 1, jour: m[1] ? d.getUTCDate() : undefined };
  }
  return { annee: +m[3], mois: MOIS[m[2]], jour: m[1] && MOIS[m[2]] ? +m[1] : undefined };
}

/**
 * Une date GEDCOM complète.
 * precision : « exacte », « vers » (ABT, CAL), « peut-etre » (EST), « avant », « apres », « entre ».
 */
export function litDate(texte) {
  const t = (texte ?? '').trim();
  if (!t) return null;
  const m = t.match(/^(ABT|CAL|EST|BEF|AFT|FROM|TO|INT|BET)\s+(.*)$/i);
  const mot = m ? m[1].toUpperCase() : '', reste = m ? m[2] : t;
  const d = jour(reste.split(/\s+(?:AND|TO)\s+/i)[0].replace(/\(.*$/, ''));
  if (!d) return null;
  const precision = { ABT: 'vers', CAL: 'vers', EST: 'peut-etre', BEF: 'avant', TO: 'avant', AFT: 'apres', BET: 'entre' }[mot] ?? 'exacte';
  const fin = precision === 'entre' ? jour(reste.split(/\s+AND\s+/i)[1] ?? '')?.annee : undefined;
  return { ...d, precision, ...(fin ? { fin } : {}) };
}

/** « HENRY » devient « Henry », « LE SAGE » devient « Le Sage ». Un nom déjà en minuscules ne change pas. */
const nomPropre = nom => (nom && nom === nom.toUpperCase() && /[A-ZÀ-Ý]{2}/.test(nom))
  ? nom.toLowerCase().replace(/(^|[\s'’-])([a-zà-ÿ])/g, (_, avant, lettre) => avant + lettre.toUpperCase())
  : nom;

/** « N48.2461 » ou « W2.006 », en degrés. */
const degres = valeur => {
  const m = (valeur ?? '').trim().match(/^([NSEW]?)(-?[\d.]+)$/i);
  return m ? (/[SW]/i.test(m[1]) ? -m[2] : +m[2]) : undefined;
};

function evenement(noeud) {
  if (!noeud) return null;
  const date = litDate(un(noeud, 'DATE')?.valeur), place = un(noeud, 'PLAC'), carte = un(place, 'MAP');
  const lieu = place?.valeur.split(',').map(x => x.trim()).filter(Boolean).join(', ') || undefined;
  const lat = degres(un(carte, 'LATI')?.valeur), lon = degres(un(carte, 'LONG')?.valeur);
  return { ...(date ?? {}), lieu, ...(Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : {}) };
}

/* Ce qui dit où une personne vivait, une année donnée. */
const FAITS = ['BIRT', 'BAPM', 'CHR', 'CENS', 'RESI', 'OCCU', 'DEAT', 'BURI'];

/**
 * Lit le fichier. Rend une Map : identifiant -> personne.
 * `alias` relie un identifiant calculé à celui des autres fichiers : { "jean-henry-1721": "jean-hery-1721" }.
 */
export function litGedcom(texte, alias = {}) {
  const noeuds = noeudsGedcom(texte), parRef = new Map(), personnes = new Map();

  for (const n of noeuds.filter(n => n.balise === 'INDI')) {
    const nomComplet = un(n, 'NAME'), ecrit = (nomComplet?.valeur ?? '').match(/^([^/]*)(?:\/([^/]*)\/?)?/) ?? [];
    const prenom = (ecrit[1] ?? '').trim() || (un(nomComplet, 'GIVN')?.valeur ?? '').trim();
    const nom = nomPropre((ecrit[2] ?? '').trim() || (un(nomComplet, 'SURN')?.valeur ?? '').trim());
    const naissance = evenement(un(n, 'BIRT') ?? un(n, 'BAPM') ?? un(n, 'CHR'));
    const deces = evenement(un(n, 'DEAT') ?? un(n, 'BURI'));
    const refn = tous(n, 'REFN').find(r => /^[a-z][a-z0-9-]*$/.test(r.valeur))?.valeur;
    const famc = tous(n, 'FAMC');
    const lien = famc.find(f => /birth/i.test(un(f, 'PEDI')?.valeur ?? 'birth')) ?? famc[0];
    let id = refn ?? identifiant(prenom, nom, naissance?.annee, deces?.annee);
    id = alias[id] ?? id;
    for (let k = 2, base = id; personnes.has(id); k++) id = `${base}-${k}`;
    const p = {
      id, ref: n.ref, prenom, nom, naissance, deces, enfants: [], conjoints: [],
      sexe: un(n, 'SEX')?.valeur.trim().toUpperCase()[0] === 'F' ? 'F' : 'M',
      parentsIncertains: /challenged/i.test(un(lien, 'STAT')?.valeur ?? ''),
      unions: [],
      metiers: tous(n, 'OCCU').map(o => o.valeur.trim()).filter(Boolean),
      faits: n.enfants.filter(e => FAITS.includes(e.balise)).map(e => ({ genre: e.balise, ...evenement(e) })).filter(f => f.annee && f.lieu),
    };
    personnes.set(id, p);
    parRef.set(n.ref, p);
  }

  for (const n of noeuds.filter(n => n.balise === 'FAM')) {
    const de = balise => tous(n, balise).map(x => parRef.get(cible(x.valeur))).filter(Boolean);
    const [mari] = de('HUSB'), [femme] = de('WIFE');
    const mariage = evenement(un(n, 'MARR') ?? un(n, 'MARL') ?? un(n, 'ENGA'));
    if (mari && femme) {
      mari.conjoints.push(femme.id);
      femme.conjoints.push(mari.id);
      mari.unions.push({ conjoint: femme.id, ...mariage });
      femme.unions.push({ conjoint: mari.id, ...mariage });
    }
    for (const enfant of de('CHIL')) {
      if (mari) { enfant.pere ??= mari.id; mari.enfants.push(enfant.id); }
      if (femme) { enfant.mere ??= femme.id; femme.enfants.push(enfant.id); }
    }
  }
  return personnes;
}
