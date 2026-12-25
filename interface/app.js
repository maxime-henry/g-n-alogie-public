/* Le point de départ : on lit les données, puis on ouvre la page à l'endroit que dit l'adresse. */
import { $, etat } from './outils.js';
import { ecrit } from './texte.js';
import { charge } from './donnees.js';
import { choisisFamille, ecoute, quitte, route } from './routeur.js';
import { poignee } from './fiches.js';
import { ouvreRecherche } from './recherche.js';

try {
  const donnees = await charge();
  etat.donnees = donnees;
  const choisie = donnees.site.familleDepart;
  $('#titre').textContent = donnees.site.titre;
  document.title = donnees.site.titre;
  choisisFamille(donnees.familles.find(f => f.id === choisie) ?? donnees.familles[0]);

  $('#ouvre-recherche').addEventListener('click', ouvreRecherche);
  $('#fiche-ferme').addEventListener('click', quitte);
  $('#fiche-retour').addEventListener('click', () => history.back());
  $('#visionneuse').addEventListener('fermer', quitte);
  poignee(quitte);
  $('#attente').remove();
  ecoute();
  route();
} catch (erreur) {
  console.error(erreur);
  $('#attente').innerHTML = `La page n’a pas pu s’ouvrir.<br>${ecrit(erreur.message)}`;
}
