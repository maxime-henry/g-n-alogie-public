/* Le défi du curé : des mots d'autrefois à déchiffrer. Les questions sont dans donnees/defi.json. */
import { calme, etat } from './outils.js';
import { ecrit } from './texte.js';
import { extrait } from './morceaux.js';

export function ouvreDefi(zone) {
  const { titre, chapeau, image, resultats } = etat.donnees.defi, questions = etat.famille.questions;
  let rang = -1, justes = 0, ordre = [], reponse = null;
  zone.hidden = !questions.length;
  if (zone.hidden) return;

  const melange = l => l.map((_, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

  function dessine() {
    zone.classList.toggle('deux-colonnes', rang < questions.length);
    if (rang < 0) {
      zone.innerHTML = `${extrait(image.document, image.cadre, '')}<div><h2>${ecrit(titre)}</h2><p>${ecrit(chapeau)}</p><div class="suite"><button class="bouton fort" data-defi="debut">Commencer</button></div></div>`;
      return;
    }
    if (rang >= questions.length) {
      const seuil = r => (r.des >= 10 ? questions.length : r.des), mot = resultats.find(r => justes >= seuil(r));
      zone.innerHTML = `<div><h2>${justes} sur ${questions.length}</h2><p>${ecrit(mot.texte)}</p><div class="suite"><button class="bouton fort" data-defi="debut">Rejouer</button></div></div>`;
      return;
    }
    const q = questions[rang], fini = reponse !== null;
    const classe = r => !fini ? '' : r === 0 ? 'juste' : r === reponse ? 'faux' : '';
    zone.innerHTML = `<div class="defi-image">${extrait(q.document, q.cadre, 'Un mot à déchiffrer')}</div>
      <div class="defi-question"><p class="legende">Question ${rang + 1} sur ${questions.length}</p><h2>${ecrit(q.question)}</h2>
        <div class="reponses">${ordre.map(r => `<button data-reponse="${r}" class="${classe(r)}" ${fini ? 'disabled' : ''}>${ecrit(q.reponses[r])}</button>`).join('')}</div></div>
      ${fini ? `<div class="defi-suite"><p class="explication" role="status">${reponse === 0 ? 'Oui. ' : ''}${ecrit(q.explication)}</p>
        <div class="suite"><a class="bouton" href="#d-${q.document}">Voir l’acte</a><button class="bouton fort" data-defi="suite">${rang < questions.length - 1 ? 'Suivant' : 'Résultat'}</button></div></div>` : ''}`;
  }

  function question(n) {
    rang = n;
    reponse = null;
    if (questions[rang]) ordre = melange(questions[rang].reponses);
    dessine();
    /* La carte change de hauteur : on la garde sous les yeux. */
    if (zone.getBoundingClientRect().top < 0) zone.scrollIntoView({ block: 'start' });
  }

  zone.onclick = e => {
    const action = e.target.closest('[data-defi]')?.dataset.defi, choix = e.target.closest('[data-reponse]')?.dataset.reponse;
    if (action === 'debut') { justes = 0; question(0); }
    if (action === 'suite') question(rang + 1);
    if (choix !== undefined && reponse === null) {
      reponse = +choix;
      if (reponse === 0) justes++;
      dessine();
      zone.querySelector('[data-defi]').focus({ preventScroll: true });
      zone.querySelector('.defi-suite').scrollIntoView({ block: 'nearest', behavior: calme.matches ? 'auto' : 'smooth' });
    }
  };
  dessine();
}
