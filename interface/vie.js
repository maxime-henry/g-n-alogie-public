/* La vie de tous les jours : comment les ancêtres naissaient, se mariaient, travaillaient. Les textes et les trouvailles sont dans donnees/vie.json.
   Les chiffres se calculent ici, à partir de l'arbre : ils suivent chaque ajout. */
import { $, calme, etat, image } from './outils.js';
import { ecrit, enrichi, enumere, majuscule } from './texte.js';
import { distance, longueur } from './presence.js';
import { groupe, medaillon, nombre, rangPersonne, rangs } from './morceaux.js';
import { chapitre, sommaire } from './recit.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const TERRE = /laboureur|cultivat|agricult/i;   /* ceux-là sont trop nombreux pour être nommés un par un */

const ancetres = () => etat.donnees.ancetres.map(id => etat.donnees.personnes.get(id));
const exacte = d => d?.annee && d.precision === 'exacte';
const milieu = liste => [...liste].sort((a, b) => a - b)[liste.length >> 1];
const constat = (phrase, suite = '') => `<div class="constat"><p>${ecrit(phrase)}</p>${suite}</div>`;
const barres = lignes => {
  const haut = Math.max(...lignes.map(l => l.n));
  return `<ul class="barres">${lignes.map(({ nom, n }) => `<li><span>${ecrit(nom)}</span><i style="--n:${(n / haut).toFixed(3)}"></i><b>${n}</b></li>`).join('')}</ul>`;
};
const compte = mots => {
  const n = new Map();
  for (const m of mots) n.set(m, (n.get(m) ?? 0) + 1);
  return [...n].map(([nom, n]) => ({ nom, n })).sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, 'fr'));
};

/** Les couples d'ancêtres, chacun une fois : [mari, femme, union]. */
function couples() {
  const { ancetres: ids, personnes } = etat.donnees, tous = new Set(ids);
  return ancetres().filter(p => p.sexe !== 'F').flatMap(p => p.unions.filter(u => tous.has(u.conjoint)).map(u => [p, personnes.get(u.conjoint), u]));
}

const naissance = p => p.faits.find(f => ['BIRT', 'BAPM', 'CHR'].includes(f.genre));

const CALCULS = {
  communes() {
    const { presence } = etat.donnees, gens = ancetres();
    const lignes = compte(gens.flatMap(p => [...new Set(p.faits.map(f => presence.point(f).commune).filter(Boolean))])).slice(0, 8);
    return constat('Où les trouve-t-on ? Le nombre d\'ancêtres qui sont nés, ont vécu ou sont morts dans chaque commune.', barres(lignes));
  },

  /** Les ancêtres communs à deux familles du site. */
  partages() {
    const familles = etat.donnees.familles.filter(f => !f.parties.length);
    const gens = ancetres().filter(p => familles.filter(f => f.sosa(p.id) !== undefined).length > 1).sort((a, b) => (b.naissance?.annee ?? b.deces?.annee ?? 0) - (a.naissance?.annee ?? a.deces?.annee ?? 0));
    if (!gens.length) return '';
    const noms = enumere(familles.map(f => `les ${f.nom}`));
    return constat(`${majuscule(noms)} ont ${nombre(gens.length, 'ancêtre')} en commun, d'après l'arbre.`,
      `<details class="repli"><summary>Voir qui</summary>${rangs(gens.map(p => rangPersonne(p)))}</details>`);
  },

  prenoms() {
    const liste = sexe => compte(ancetres().filter(p => p.sexe === sexe && p.prenom).map(p => p.prenom.split(/[ -]/)[0].replace(/^Jan$/, 'Jean'))).slice(0, 5);
    const dit = l => enumere(l.map(x => `${x.nom} (${x.n})`));
    return constat(`Les prénoms reviennent sans cesse, car on prend celui du parrain ou de la marraine. Chez les hommes : ${dit(liste('M'))}. Chez les femmes : ${dit(liste('F'))}.`);
  },

  noces() {
    const tous = couples(), dates = tous.filter(([, , u]) => u.mois), ages = sexe => tous.flatMap(([h, f, u]) => (sexe === 'M' ? [h] : [f]).filter(p => exacte(p.naissance) && u.annee && u.precision === 'exacte').map(p => u.annee - p.naissance.annee));
    const [eux, elles] = [ages('M'), ages('F')], parMois = MOIS.map((nom, i) => ({ nom, n: dates.filter(([, , u]) => u.mois === i + 1).length }));
    if (!dates.length || !eux.length || !elles.length) return '';
    return constat(`La moitié des hommes ont ${milieu(eux)} ans ou plus à leurs noces, la moitié des femmes ${milieu(elles)} ans ou plus. Voici le mois de ${dates.length} mariages de l'arbre.`, barres(parMois));
  },

  distance() {
    const { presence } = etat.donnees, km = couples().flatMap(([h, f]) => {
      const [a, b] = [naissance(h), naissance(f)].map(x => x && presence.point(x));
      return a?.lat !== undefined && b?.lat !== undefined ? [a.commune === b.commune ? 0 : distance(a, b)] : [];
    });
    if (!km.length) return '';
    const memes = km.filter(x => !x).length;
    return constat(`Pour ${km.length} couples, on sait où chacun est né. ${memes} se sont trouvés dans leur propre commune. Le conjoint venu du plus loin est né à ${longueur(Math.max(...km))}, à vol d'oiseau.`);
  },

  metiers() {
    const gens = ancetres().filter(p => p.metiers.length), terre = gens.filter(p => p.metiers.some(m => TERRE.test(m)));
    const autres = gens.filter(p => p.metiers.some(m => !TERRE.test(m) || /,| et /.test(m))).sort((a, b) => (a.naissance?.annee ?? a.deces?.annee ?? 0) - (b.naissance?.annee ?? b.deces?.annee ?? 0));
    return constat(`On connaît le métier de ${gens.length} ancêtres. ${terre.length} sont laboureurs ou cultivateurs. Voici les autres.`,
      `<div class="metiers">${autres.map(p => `<a href="#p-${p.id}">${medaillon(p)}<span><b>${ecrit(majuscule(p.metier))}</b><small>${ecrit(`${p.nomComplet}, ${p.dates}`)}</small></span></a>`).join('')}</div>`);
  },

  anciens() {
    const age = p => p.deces.annee - p.naissance.annee - ((p.deces.mois ?? 12) < (p.naissance.mois ?? 0) ? 1 : 0);
    const gens = ancetres().filter(p => exacte(p.naissance) && exacte(p.deces)).sort((a, b) => age(b) - age(a)).slice(0, 6);
    return groupe('Les plus âgés, d\'après l\'arbre', gens.map(p => rangPersonne(p, `${age(p)} ans, ${p.dates}`)));
  },
};

/** Une trouvaille des registres : son image, son histoire, sa source. */
const trouvaille = b => `<article class="trouvaille">${b.image ? `<img loading="lazy" decoding="async" src="${image(b.image.fichier)}" width="${b.image.largeur}" height="${b.image.hauteur}" alt="${ecrit(b.image.legende)}">` : ''}
  <div><small>${ecrit(majuscule(b.date))}</small><h3>${ecrit(b.titre)}</h3><p>${enrichi(b.texte)}</p><p class="source">${ecrit(b.source)}</p></div></article>`;

const BLOCS = { trouvaille, calcul: b => CALCULS[b.quoi]?.() ?? '' };

export const vie = {
  prepare(section) {
    const { titre, chapeau, chapitres } = etat.donnees.vie;
    section.innerHTML = `<article class="page recit vie">${sommaire('vie')}<h2 class="enseigne">${ecrit(titre)}</h2><p class="chapeau">${ecrit(chapeau)}</p>
      <div class="puces" role="group" aria-label="Aller à un chapitre">${chapitres.map(c => `<button class="puce" data-vers="${c.id}">${ecrit(c.court ?? c.titre)}</button>`).join('')}</div>
      ${chapitres.map(c => `<div id="vie-${c.id}">${chapitre(c, BLOCS)}</div>`).join('')}</article>`;
    section.onclick = e => {
      const vers = e.target.closest('[data-vers]')?.dataset.vers;
      if (vers) this.va(vers);
    };
  },
  /** #vie-croire : un chapitre précis. */
  va(id) { $(`#vie-${CSS.escape(id)}`)?.scrollIntoView({ behavior: calme.matches ? 'auto' : 'smooth' }); },
};
