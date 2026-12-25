/* La galerie des documents, par siècle puis par genre, avec le défi du curé en tête. */
import { $, $$, etat } from './outils.js';
import { ecrit, majuscule } from './texte.js';
import { carteDocument, personnel, vueDuCiel } from './morceaux.js';
import { ouvreDefi } from './defi.js';

const GENRES = [['tout', 'Tout'], ['acte', 'Actes'], ['photo', 'Photos'], ['souvenir', 'Lettres et souvenirs'], ['carte-postale', 'Cartes postales'], ['vue', 'Vues des lieux'], ['vue-du-ciel', 'Avant et après'], ['carte', 'Cartes anciennes']];
let choix = 'tout';

/** Le titre et le détail d'une carte, selon le genre du document. */
function carte(d) {
  if (d.genre === 'acte') return carteDocument(d, d.annee, d.titre);
  return carteDocument(d, d.titre, majuscule(d.date));
}

function galerie() {
  const tous = [...etat.famille.documents].sort((a, b) => a.annee - b.annee);
  const parGenre = genre => tous.filter(d => d.genre === genre);
  const ciel = d => `<figure>${vueDuCiel(d.lieu)}<figcaption><a href="#d-${d.id}">${ecrit(majuscule(etat.donnees.lieux[d.lieu].nom))}</a></figcaption></figure>`;
  const grille = l => l[0]?.genre === 'vue-du-ciel' ? `<div class="grille ciels">${l.map(ciel).join('')}</div>` : `<div class="grille">${l.map(carte).join('')}</div>`;
  const section = (titre, l) => l.length ? `<h2 class="siecle">${titre}</h2>${grille(l)}` : '';
  if (!tous.length) return '<p class="chapeau">Rien pour cette famille pour l’instant.</p>';
  if (choix !== 'tout' && choix !== 'acte') return `<div class="siecle"></div>${grille(parGenre(choix))}`;

  const actes = parGenre('acte'), siecles = [...new Set(actes.map(d => Math.floor(d.annee / 100)))];
  return siecles.map(s => section(`Les années ${s}00`, actes.filter(d => Math.floor(d.annee / 100) === s))).join('')
    + (choix === 'tout' ? GENRES.slice(2).map(([genre, nom]) => section(nom, parGenre(genre))).join('') : '');
}

export const documents = {
  prepare(section) {
    choix = 'tout';
    const suite = etat.famille.documents.filter(personnel).sort((a, b) => a.annee - b.annee), [premier] = suite, dernier = suite.at(-1);
    const nombre = genre => etat.famille.documents.filter(d => genre === 'tout' || d.genre === genre).length;
    section.innerHTML = `<div class="page"><h2 class="enseigne">Archives</h2>
      ${premier ? `<p class="depart"><a class="bouton fort" href="#d-${premier.id}">Parcourir de ${premier.annee} à ${dernier.annee}</a></p>` : ''}
      ${nombre('tout') ? `<div class="puces" role="group" aria-label="Genre de document">${GENRES.filter(([g]) => nombre(g)).map(([g, nom]) => `<button class="puce" data-genre="${g}" aria-pressed="${g === choix}">${ecrit(nom)}<span>${nombre(g)}</span></button>`).join('')}</div>` : ''}
      <div class="defi" hidden></div><div class="galerie">${galerie()}</div></div>`;
    ouvreDefi($('.defi', section));
    section.onclick = e => {
      const puce = e.target.closest('[data-genre]');
      if (!puce) return;
      choix = puce.dataset.genre;
      $$('[data-genre]', section).forEach(b => b.setAttribute('aria-pressed', String(b === puce)));
      $('.defi', section).hidden = !etat.famille.questions.length || (choix !== 'tout' && choix !== 'acte');
      $('.galerie', section).innerHTML = galerie();
    };
  },
};
