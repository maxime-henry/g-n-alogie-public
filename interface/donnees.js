/* Charge les fichiers du dossier donnees/ et les relie entre eux. Les scripts du dossier outils/ s'en servent aussi. */
import { litGedcom } from './gedcom.js';
import { vivants, retire } from './vivants.js';
import { Famille } from './famille.js';
import { Presence } from './presence.js';

const dossier = new URL('../donnees/', import.meta.url);

async function lit(fichier, genre = 'json') {
  const reponse = await fetch(new URL(fichier, dossier));
  if (!reponse.ok) throw new Error(`donnees/${fichier} ne répond pas (${reponse.status})`);
  return reponse[genre]();
}

/** « 1750 », « vers 1762 », « peut-être 1721 ». */
function annee(date) {
  if (!date?.annee) return '';
  const mot = { vers: 'vers ', 'peut-etre': 'peut-être ', avant: 'avant ', apres: 'après ' }[date.precision] ?? '';
  return date.precision === 'entre' && date.fin ? `entre ${date.annee} et ${date.fin}` : mot + date.annee;
}

/** « 1721 – 1799 », « né en 1863 », « morte en 1802 ». */
function dates(p) {
  const e = p.sexe === 'F' ? 'e' : '', ne = annee(p.naissance), mort = annee(p.deces);
  const en = (date, texte) => (date.precision === 'exacte' ? 'en ' : '') + texte;
  if (ne && mort) return `${ne} – ${mort}`;
  if (ne) return `né${e} ${en(p.naissance, ne)}`;
  if (mort) return `mort${e} ${en(p.deces, mort)}`;
  return 'dates inconnues';
}

/** Ajoute à une personne du GEDCOM ce que dit personnes.json, et ce que la page affiche partout. */
function complete(p, fiche = {}) {
  Object.assign(p, fiche);
  p.nomComplet = fiche.nomAffiche ?? ([p.prenom, p.nom].filter(Boolean).join(' ') || 'Une personne sans nom');
  p.court ??= p.prenom || p.nom || '?';
  p.dates = fiche.datesAffichees ?? dates(p);
  p.metier ??= p.metiers.map(m => m[0].toLowerCase() + m.slice(1)).join(', ');
}

/** Les personnes du GEDCOM, complétées par personnes.json. */
export function assemble(gedcom, fiches) {
  const alias = {};
  for (const [id, fiche] of Object.entries(fiches)) for (const autre of fiche.alias ?? []) alias[autre] = id;
  const personnes = litGedcom(gedcom, alias);
  for (const p of personnes.values()) complete(p, fiches[p.id]);
  return personnes;
}

/** Les familles de familles.json, prêtes à être montrées. Un arbre commun attend les deux familles qu'il réunit. */
export function prepareFamilles(d) {
  const fiches = new Map(d.familles.map(f => [f.id, f])), pretes = new Map();
  const montrable = f => Boolean(f) && (f.reunit ? f.reunit.every(id => montrable(fiches.get(id))) : d.personnes.has(f.racine[0]));
  const prepare = id => pretes.get(id) ?? pretes.set(id, new Famille(fiches.get(id), d, prepare)).get(id);
  return d.familles.filter(f => {
    if (montrable(f)) return true;
    console.error(`familles.json : « ${f.id} » n'est pas affichée. ${f.reunit ? `Il lui faut ${f.reunit.join(' et ')}` : `« ${f.racine[0]} » n'est pas dans ${d.site.arbre}`}.`);
    return false;
  }).map(f => prepare(f.id));
}

/** Relie les fichiers entre eux, une fois lus. */
export function relie(d, gedcom, recits) {
  d.personnes = assemble(gedcom, d.personnes);

  /* Une personne vivante disparaît, avec les documents et les événements qui la citent. */
  const caches = new Set(vivants(d.personnes)), montrable = x => !x.personnes?.some(id => caches.has(id));
  retire(d.personnes, caches);
  d.documents = d.documents.filter(montrable);
  d.evenements = d.evenements.filter(montrable);

  for (const [id, lieu] of Object.entries(d.lieux)) lieu.id = id;
  d.document = new Map(d.documents.map(x => [x.id, x]));
  for (const x of [...d.documents, ...d.evenements]) x.personnes = (x.personnes ?? []).filter(id => d.personnes.has(id));

  /* Être nommé dans un acte lu suffit, sauf si le lien de cet acte avec la famille reste à prouver. personnes.json peut dire autre chose. */
  const nommes = new Set(d.documents.filter(x => x.genre === 'acte' && !x.lien).flatMap(x => x.personnes));
  for (const p of d.personnes.values()) p.preuve ??= nommes.has(p.id) ? 'acte' : 'arbre-en-ligne';

  /* Une curiosité s'ouvre dans la visionneuse, comme un document. */
  d.curiosites.curiosites = d.curiosites.curiosites.filter(montrable);
  for (const x of d.curiosites.curiosites) Object.assign(x, { genre: 'curiosite', personnes: (x.personnes ?? []).filter(id => d.personnes.has(id)) });

  /* Un renvoi vers un document absent s'efface, sans bloquer la page. */
  const existe = x => !x.document || d.document.has(x.document);
  for (const p of d.personnes.values()) if (p.ecriture && !existe(p.ecriture)) delete p.ecriture;
  for (const e of d.evenements) {
    if (!existe(e)) delete e.document;
    if (e.extrait && !existe(e.extrait)) delete e.extrait;
  }
  for (const r of recits) for (const c of r?.chapitres ?? []) c.blocs = c.blocs.filter(existe);
  d.defi.questions = d.defi.questions.filter(existe);

  d.recits = new Map([...d.familles, ...d.site.recits ?? []].map((x, i) => [x.id, recits[i]]));
  d.presence = new Presence(d);
  d.familles = prepareFamilles(d);
  if (!d.familles.length) throw new Error(`Aucune famille de familles.json ne se retrouve dans ${d.site.arbre}.`);

  /* Tous les ancêtres, toutes branches réunies : pour savoir qui vivait près de qui, on ne s'arrête pas à une famille. */
  d.ancetres = [...new Set(d.familles.flatMap(f => [...f.sosas.keys()]))];
  return d;
}

export const FICHIERS = ['site', 'familles', 'personnes', 'documents', 'lieux', 'evenements', 'histoire', 'cartes', 'defi', 'vie', 'accueil', 'curiosites'];

export async function charge() {
  const d = Object.fromEntries(await Promise.all(FICHIERS.map(async nom => [nom, await lit(`${nom}.json`)])));
  const [gedcom, ...recits] = await Promise.all([lit(d.site.arbre, 'text'), ...[...d.familles, ...d.site.recits ?? []].map(x => x.recit ? lit(x.recit) : null)]);
  return relie(d, gedcom, recits);
}
