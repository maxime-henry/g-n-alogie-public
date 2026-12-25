/* La recherche : personnes, lieux et documents, sans tenir compte des accents. */
import { $, etat, icone } from './outils.js';
import { ecrit, brut, nu } from './texte.js';
import { generation } from './famille.js';
import { rangDocument, rangLieu, rangPersonne, rangs } from './morceaux.js';

const zone = $('#recherche');
let index = [], retourFocus = null;
export const rechercheOuverte = () => !zone.hidden;

/** Tout ce qu'on peut trouver, avec les mots qui y mènent. */
function indexe() {
  const { personnes, lieux, documents, curiosites } = etat.donnees, annee = d => d?.annee ?? '';
  const rangFamille = p => etat.famille.sosa(p.id) ?? Infinity;
  return [
    ...[...personnes.values()].sort((a, b) => rangFamille(a) - rangFamille(b))
      .map(p => ({ groupe: 'Personnes', x: p, mots: `${p.nomComplet} ${p.prenom} ${p.nom} ${annee(p.naissance)} ${annee(p.deces)}` })),
    ...Object.values(lieux).map(l => ({ groupe: 'Lieux', x: l, mots: `${l.nom} ${l.commune}` })),
    ...curiosites.curiosites.map(d => ({ groupe: 'Curiosités', x: d, mots: `${d.titre} ${d.date} ${brut(d.texte)} ${brut(d.note)} ${d.autour?.titre ?? ''}` })),
    ...documents.filter(d => d.genre !== 'carte').map(d => ({
      groupe: 'Documents', x: d,
      mots: `${d.titre} ${d.date} ${d.annee} ${brut(d.texte)} ${brut(d.note)} ${d.personnes.map(id => personnes.get(id).nomComplet).join(' ')} ${lieux[d.lieu]?.nom ?? ''}`,
    })),
  ].map(e => ({ ...e, mots: nu(e.mots) }));
}

const RANGS = { Personnes: x => rangPersonne(x), Lieux: rangLieu, Documents: rangDocument, 'Curiosités': rangDocument };

function cherche(texte) {
  const mots = nu(texte.trim()).split(/\s+/).filter(Boolean), sortie = $('.resultats', zone);
  if (!mots.length) {
    sortie.innerHTML = `<h3>La lignée</h3>${rangs(etat.famille.lignee.filter(p => p.sexe !== 'F' || generation(etat.famille.sosa(p.id)) < 1).map(p => rangPersonne(p)))}`;
    return;
  }
  const trouves = index.filter(e => mots.every(m => e.mots.includes(m)));
  sortie.innerHTML = trouves.length
    ? Object.entries(RANGS).map(([groupe, ligne]) => {
      const l = trouves.filter(e => e.groupe === groupe).slice(0, 40);
      return l.length ? `<h3>${groupe}</h3>${rangs(l.map(e => ligne(e.x)))}` : '';
    }).join('')
    : `<p>${ecrit(`Rien pour « ${texte.trim()} ». Essayez un prénom, un village ou une année.`)}</p>`;
  sortie.scrollTop = 0;
}

export function ouvreRecherche() {
  retourFocus = document.activeElement;
  index = indexe();
  zone.innerHTML = `<form role="search"><label class="champ-recherche">${icone('loupe')}<input type="search" placeholder="Un nom, un lieu, une année" aria-label="Chercher" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label><button type="button" class="rond" aria-label="Fermer la recherche">${icone('ferme')}</button></form><div class="resultats"></div>`;
  zone.hidden = false;
  const champ = $('input', zone);
  champ.addEventListener('input', () => cherche(champ.value));
  $('form', zone).addEventListener('submit', e => { e.preventDefault(); champ.blur(); });
  $('form button', zone).addEventListener('click', () => fermeRecherche());
  cherche('');
  champ.focus();
}

export function fermeRecherche() {
  if (zone.hidden) return;
  zone.hidden = true;
  zone.innerHTML = '';
  if (retourFocus?.isConnected) retourFocus.focus({ preventScroll: true });
}

/* Sur un grand écran, toucher à côté du panneau le ferme. */
document.addEventListener('pointerdown', e => {
  if (!zone.hidden && !zone.contains(e.target) && !e.target.closest('#ouvre-recherche')) fermeRecherche();
});
