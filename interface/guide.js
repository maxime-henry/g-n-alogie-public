/* Un pas à pas : une carte en bas de la vue raconte, pendant que l'arbre ou la carte se déplace. */
import { $, icone } from './outils.js';
import { ecrit, enrichi } from './texte.js';

let guide = null;
export const guideOuvert = () => guide !== null;

/**
 * @param {object} g  vue, nom, etapes [{ titre, detail, texte, image, lien }], suivant, precedent,
 *                    montre(rang, carte), fin()
 */
export function ouvreGuide(g) {
  fermeGuide();
  const carte = document.createElement('div');
  carte.className = 'guide';
  carte.setAttribute('role', 'region');
  carte.setAttribute('aria-label', g.nom);
  $('.astuce', g.vue)?.remove();
  $('.bas-de-vue', g.vue).hidden = true;
  g.vue.append(carte);
  guide = { ...g, carte };
  carte.onclick = e => {
    const pas = e.target.closest('[data-pas]')?.dataset.pas;
    if (pas === 'fin') fermeGuide();
    else if (pas) va(+pas);
  };
  va(0);
}

function va(rang) {
  const { etapes, carte, suivant, precedent } = guide, e = etapes[rang], dernier = rang === etapes.length - 1;
  carte.innerHTML = `<progress max="${etapes.length}" value="${rang + 1}" aria-label="Étape ${rang + 1} sur ${etapes.length}"></progress>
    <header><h3 tabindex="-1">${ecrit(e.titre)}<small>${ecrit(e.detail)}</small></h3><button class="rond doux" data-pas="fin" aria-label="Arrêter">${icone('ferme')}</button></header>
    ${e.image ?? ''}<p>${enrichi(e.texte)}</p>
    <footer><button class="bouton" data-pas="${rang - 1}" ${rang ? '' : 'disabled'}>${ecrit(precedent)}</button><a class="bouton" href="#${e.lien}">Fiche</a><button class="bouton fort" data-pas="${dernier ? 'fin' : rang + 1}">${dernier ? 'Terminer' : ecrit(suivant)}</button></footer>`;
  guide.montre(rang, carte);
}

export function fermeGuide() {
  if (!guide) return;
  const { carte, vue, fin } = guide;
  guide = null;
  carte.remove();
  $('.bas-de-vue', vue).hidden = false;
  fin();
}
