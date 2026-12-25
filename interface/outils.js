/* L'état de la page, et les petits outils dont toutes les vues se servent. */

export const $ = (selecteur, racine = document) => racine.querySelector(selecteur);
export const $$ = (selecteur, racine = document) => [...racine.querySelectorAll(selecteur)];

/** Ce qui est à l'écran. */
export const etat = { donnees: null, famille: null, onglet: '' };

export const calme = matchMedia('(prefers-reduced-motion: reduce)');
export const grand = matchMedia('(min-width: 960px)');

/** Mémoire de l'appareil. En navigation privée, elle peut manquer : la page marche quand même. */
export const memoire = {
  lit(cle) { try { return localStorage.getItem(cle); } catch { return null; } },
  note(cle, valeur) { try { localStorage.setItem(cle, valeur); } catch { /* tant pis */ } },
};

export const icone = nom => `<svg class="icone" aria-hidden="true"><use href="#i-${nom}"/></svg>`;
export const image = fichier => `images/${fichier}`;

/** Largeur d'un texte, mesurée une fois pour une police de 100 px. */
const regle = document.createElement('canvas').getContext('2d');
const largeurs = new Map();
export function largeur(texte, police) {
  const cle = police + texte;
  if (!largeurs.has(cle)) {
    regle.font = police;
    largeurs.set(cle, regle.measureText(texte).width / 100);
  }
  return largeurs.get(cle);
}
export const oublieLargeurs = () => largeurs.clear();

/** La place vraiment visible d'une vue plein écran, sans la barre du haut, les onglets ni la fiche ouverte. */
export function placeLibre(el) {
  const { width, height } = el.getBoundingClientRect();
  const place = { gauche: 0, droite: width, haut: $('#tete').offsetHeight, bas: height };
  const fiche = $('#fiche'), ouverte = fiche.classList.contains('ouverte');
  if (grand.matches) {
    if (ouverte) place.droite -= 434;
  } else {
    place.bas -= ouverte ? Math.min(fiche.offsetHeight, height * 0.6) : $('#onglets').offsetHeight + 12;
  }
  return place;
}
