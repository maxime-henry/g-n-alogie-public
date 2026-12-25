/* Outils de texte, partagés par la page et par les scripts du dossier outils/. */

/** Protège un texte avant de le placer dans du HTML. */
export const protege = t => String(t ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * Typographie française. Dans les fichiers de données, on tape des espaces et des apostrophes ordinaires.
 * Ici, l'apostrophe devient courbe, et les espaces qui ne doivent pas se couper deviennent insécables.
 */
export const typo = t => String(t ?? '')
  .replace(/'/g, '’')
  .replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»').replace(/ ([;:!?])/g, '\u00a0$1')
  .replace(/\b(\d{1,3}) (?=[\p{L}\d])/gu, '$1\u00a0');

/** Un texte simple, prêt pour le HTML. */
export const ecrit = t => protege(typo(t));

const GENRES = { personne: 'p', lieu: 'l', document: 'd', lignee: 'b', vie: 'vie', recit: 'recit' };

/**
 * Un texte des fichiers de données, avec sa mise en forme.
 *   [[personne:jean-hery-1721|Jean Héry]]  lien vers une fiche (personne, lieu, document, lignee, vie pour un chapitre de la vie quotidienne, ou recit)
 *   [[recit:aubriais/blanchet|son histoire]] lien vers un récit, et s'il le faut vers un de ses chapitres
 *   ~~Néant~~                              mot barré
 *   \n                                     retour à la ligne
 *   \t                                     grand espace, entre les colonnes d'un recensement
 */
export const enrichi = t => ecrit(t)
  .replace(/\[\[(personne|lieu|document|lignee|vie|recit):([\w/-]+)\|([^\]]+)\]\]/g,
    (_, genre, id, mots) => `<a class="lien" href="#${GENRES[genre]}-${id}">${mots}</a>`)
  .replace(/~~([^~]+)~~/g, '<s>$1</s>')
  .replace(/\n/g, '<br>').replace(/\t/g, '<span class="colonne"></span>');

/** Le même texte sans mise en forme : pour la recherche et les descriptions d'images. */
export const brut = t => String(t ?? '')
  .replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1').replace(/~~/g, '').replace(/[\n\t]/g, ' ');

/** Sans accents, sans majuscules, sans apostrophes : pour comparer deux textes. */
export const nu = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’'‘]/g, ' ').toLowerCase();

export const majuscule = t => t ? t[0].toUpperCase() + t.slice(1) : '';

/** « de Jean », « d'Anne ». */
export const de = nom => (/^[aeiouy]/.test(nu(nom)) ? 'd\'' : 'de ') + nom;

/** « de Landujan », « d'Irodouër », « du Lou-du-Lac », « des Iffs ». */
export const deCommune = nom => /^Les? /.test(nom) ? nom.replace(/^Le /, 'du ').replace(/^Les /, 'des ') : de(nom);

/** « Henry », « Henry et Gérard », « Henry, Gérard et Dubois ». */
export const enumere = mots => mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}` : mots[0] ?? '';

/**
 * Identifiant stable d'une personne : prénom, nom, année de naissance (ou « d » et année de décès).
 * Il ne dépend pas du numéro Sosa, qui change quand on part d'une autre personne.
 */
export function identifiant(prenom, nom, naissance, deces) {
  const mot = t => nu(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const base = `${mot(prenom) || 'inconnu'}-${mot(nom) || 'inconnu'}`;
  if (naissance) return `${base}-${naissance}`;
  return deces ? `${base}-d${deces}` : base;
}
