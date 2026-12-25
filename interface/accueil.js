/* L'accueil : le titre, puis une couche par demi-siècle, de plus en plus sombre à mesure qu'on descend. Un fil suit la lignée principale.
   Les textes sont dans donnees/accueil.json. Les nombres se calculent à partir de l'arbre. */
import { $, etat, image } from './outils.js';
import { ecrit, enrichi, majuscule } from './texte.js';
import { nombre, vueDuCiel } from './morceaux.js';

/** L'année de naissance connue, même approchée. */
const naissances = () => etat.donnees.ancetres.map(id => etat.donnees.personnes.get(id).naissance?.annee).filter(Boolean);

function photo({ document: id, fichier, position = '50% 50%', forme = '3/2' }, titre) {
  const src = fichier ?? etat.donnees.document.get(id)?.image?.fichier;
  return src ? `<img loading="lazy" decoding="async" src="${image(src)}" alt="${ecrit(titre)}" style="aspect-ratio:${forme};object-position:${position}">` : '';
}

function couche(c, rang, annees) {
  const p = etat.donnees.personnes.get(c.personne), n = annees.filter(a => a >= c.de && a <= c.a).length;
  const vue = c.ciel ? vueDuCiel(c.ciel) : c.image ? `<a href="#${c.lien}" aria-label="${ecrit(`${c.bouton} : ${c.titre}`)}">${photo(c.image, c.titre)}</a>` : '';
  return `<section class="couche" data-couche="${rang + 1}"><div class="bande">
      <div class="quand"><b>${c.annee}</b><span>${c.de} – ${c.a}<br>${nombre(n, 'naissance')}</span></div>
      <div class="scene-couche"><div class="vue-couche">${vue}</div>
        <div class="mots-couche"><h3>${ecrit(c.titre)}</h3><p>${enrichi(c.texte)}</p><small>${ecrit(c.lieu)}</small><a class="bouton" href="#${c.lien}">${ecrit(c.bouton)}</a></div></div>
      ${p ? `<a class="fil-lignee" href="#p-${p.id}"><b>${ecrit(p.nomComplet)}</b><span>${ecrit(p.dates)}</span></a>` : ''}
    </div></section>`;
}

export const accueil = {
  prepare(section) {
    const { site, accueil: { image: tete, couches } } = etat.donnees, annees = naissances(), debut = Math.min(...couches.map(c => c.de)), avant = annees.filter(a => a < debut);
    section.innerHTML = `<header class="bande titre-accueil"><div><h2>${ecrit(site.titre)}</h2><p>${ecrit(site.sousTitre)}</p>
        <div class="liens-accueil"><a class="bouton noir-plein" href="#arbre">Arbre</a><a class="bouton" href="#curiosites">${ecrit(etat.donnees.curiosites.titre)}</a><a class="bouton" href="#chiffres">En chiffres</a></div></div>
        ${photo({ ...tete, forme: '1/1' }, majuscule(etat.donnees.document.get(tete.document)?.titre ?? ''))}</header>
      ${couches.map((c, i) => couche(c, i, annees)).join('')}
      ${avant.length ? `<section class="couche" data-couche="8"><div class="bande fond-accueil"><div class="quand"><b>${Math.min(...avant)}</b><span>Avant ${debut}, ${nombre(avant.length, 'naissance')}</span></div><a class="bouton" href="#branches">Branches</a></div></section>` : ''}`;
    new IntersectionObserver(([e]) => $('#tete').classList.toggle('efface', e.isIntersecting), { rootMargin: '-52px 0px 0px' }).observe($('.titre-accueil h2', section));
  },
};
