/* La visionneuse : l'acte en grand, ses mots à toucher, le texte d'époque et sa traduction. */
import { $, $$, etat, icone, image } from './outils.js';
import { ecrit, enrichi, majuscule } from './texte.js';
import { autour } from './curiosites.js';
import { geste } from './geste.js';
import { comparaison, lienDocument, personnel, rangLieu, rangPersonne, rangs, vignette, vueDuCiel } from './morceaux.js';

const zone = $('#visionneuse');
let ouvert = null, retourFocus = null;
export const documentOuvert = () => ouvert !== null;

const date = d => personnel(d) || d.genre === 'curiosite';
const voisin = (d, sens, texte) => !d ? '' : `<a class="bouton ${sens}" href="#${lienDocument(d)}">${sens === 'avant' ? icone('retour') : ''}${ecrit(date(d) ? d.annee : texte)}${sens === 'apres' ? icone('suite') : ''}</a>`;

export function ouvreDocument(d) {
  const { donnees, famille } = etat, mots = d.mots ?? [], 
    /* Actes, photos et lettres se suivent dans l'ordre du temps. Les images du pays restent entre elles. */
    pareil = x => personnel(d) ? personnel(x) : x.genre === d.genre, memes = famille.documents.filter(pareil);
  const freres = (d.genre === 'curiosite' ? [...donnees.curiosites.curiosites] : memes.includes(d) ? memes : donnees.documents.filter(pareil)).sort((a, b) => a.annee - b.annee), i = freres.indexOf(d);
  if (!ouvert) retourFocus = document.activeElement;
  zone.innerHTML = `<div class="champ" ${d.images ? '' : 'tabindex="0" role="application" aria-label="Image. Flèches pour se déplacer, plus et moins pour zoomer."'}>
      ${d.images ? `<div class="plein-ciel">${vueDuCiel(d.lieu)}</div>` : `<div class="toile"><img alt="${ecrit(d.titre)}, ${ecrit(d.date)}"></div><div class="cadres"></div>`}
      <div class="commandes"><div><button class="noir" data-voir="fermer" aria-label="Fermer le document">${icone('ferme')}</button></div>
        <div>${mots.length ? `<button class="noir" data-voir="reperes" aria-pressed="true" aria-label="Montrer ou cacher les repères">${icone('reperes')}</button>` : ''}${d.page ? '<button class="noir mots-longs" data-voir="page">Page entière</button>' : ''}</div></div></div>
    <div class="lecture sur-fiche"><h2 tabindex="-1">${ecrit(d.titre)}<small>${ecrit(majuscule(d.date))}</small></h2>
      ${d.note ? `<p>${enrichi(d.note)}</p>` : ''}
      ${mots.length ? `<div class="mots" role="group" aria-label="Mots à toucher">${mots.map((m, n) => `<button data-mot="${n}" aria-pressed="false"><b>${n + 1}</b>${ecrit(m.mot)}</button>`).join('')}</div><div class="explication-mot" role="status">${ecrit('Touchez un mot : l\'image s\'en approche.')}</div>` : ''}
      ${d.texte ? `<div class="segments" role="group" aria-label="Version du texte"><button data-version="texte" aria-pressed="true">Comme à l’époque</button><button data-version="aujourdhui" aria-pressed="false">En français d’aujourd’hui</button></div><p class="transcription">${enrichi(d.texte)}</p>` : ''}
      ${d.comparaison ? comparaison(d.comparaison) : ''}
      ${d.autour ? autour(d.autour) : ''}
      ${rangs([...d.personnes.map(id => rangPersonne(donnees.personnes.get(id))), ...(d.lieu ? [rangLieu(donnees.lieux[d.lieu])] : [])])}
      ${d.genre === 'acte' && d.lien === 'a-prouver' ? `<p class="source">${ecrit(`Acte lu. Le lien avec ${famille.designationDe(d.personnes[0])} reste à prouver.`)}</p>` : ''}
      <p class="source">${ecrit(d.source.texte)}.${d.source.lien ? ` <a href="${ecrit(d.source.lien)}" target="_blank" rel="noopener">${d.genre === 'acte' || d.genre === 'curiosite' ? 'Voir le registre aux archives' : 'Voir l’original'}</a>` : ''}</p>
      <div class="voisins">${voisin(freres[i - 1], 'avant', 'Précédent')}${voisin(freres[i + 1], 'apres', 'Suivant')}</div>
      <nav class="bande-docs" aria-label="Tous les documents">${freres.map(x => `<a href="#${lienDocument(x)}" ${x === d ? 'aria-current="true"' : ''} aria-label="${ecrit(`${x.annee}, ${x.titre}`)}"><img loading="lazy" src="${vignette(x)}" alt=""><span>${date(x) ? x.annee : ''}</span></a>`).join('')}</nav></div>`;
  zone.hidden = false;
  const bande = $('.bande-docs', zone), ici = $('[aria-current]', bande);
  if (ici) bande.scrollLeft = ici.offsetLeft - bande.offsetLeft - (bande.clientWidth - ici.offsetWidth) / 2;
  document.body.classList.add('document-ouvert');
  for (const x of [$('#tete'), $('#vues'), $('#fiche')]) x.inert = true;
  ouvert = { d, surPage: false, cadres: [], largeur: 0, hauteur: 0, main: null };
  if (!d.images) {
    const champ = $('.champ', zone);
    ouvert.main = geste(champ, {
      max: 7, peint, monde: () => [0, 0, ouvert.largeur, ouvert.hauteur],
      min: () => Math.min(champ.clientWidth / ouvert.largeur, champ.clientHeight / ouvert.hauteur) * 0.8,
      touche(cible) {
        const repere = cible?.closest('.mot'), bouton = cible?.closest('.noir');
        if (repere?.dataset.mot) vaAuMot(+repere.dataset.mot);
        else if (bouton) bouton.click();
        return Boolean(repere || bouton);
      },
    });
    montreImage(false);
  }
  $('h2', zone).focus({ preventScroll: true });
}

/** Passe au document d'avant ou d'après : -1 ou 1. */
export const tourne = sens => { if (ouvert) $(`.voisins .${sens < 0 ? 'avant' : 'apres'}`, zone)?.click(); };

export function fermeDocument() {
  if (!ouvert) return;
  ouvert = null;
  zone.hidden = true;
  zone.innerHTML = '';
  document.body.classList.remove('document-ouvert');
  for (const x of [$('#tete'), $('#vues')]) x.inert = false;
  $('#fiche').inert = !$('#fiche').classList.contains('ouverte');
  if (retourFocus?.isConnected) retourFocus.focus({ preventScroll: true });
}

/** L'acte seul, ou la page entière du registre avec l'acte entouré. */
function montreImage(surPage) {
  const { d } = ouvert, i = surPage ? d.page : d.image, toile = $('.toile', zone);
  Object.assign(ouvert, { surPage, largeur: i.largeur, hauteur: i.hauteur, cadres: surPage ? (d.page.cadre ? [d.page.cadre] : []) : (d.mots ?? []).map(m => m.cadre) });
  Object.assign(toile.style, { width: `${i.largeur}px`, height: `${i.hauteur}px` });
  $('img', toile).src = image(i.fichier);
  $('.cadres', zone).innerHTML = ouvert.cadres.map((_, n) => surPage ? '<div class="mot choisi"></div>' : `<div class="mot" data-mot="${n}"><b>${n + 1}</b></div>`).join('');
  $('.champ', zone).classList.toggle('sur-page', surPage);
  const bouton = $('[data-voir="page"]', zone);
  if (bouton) bouton.textContent = surPage ? 'L’acte seul' : 'Page entière';
  const reperes = $('[data-voir="reperes"]', zone);
  if (reperes) reperes.hidden = surPage;
  cadre(false);
}

/** Cadrage d'ouverture : l'image entière, ou le début de l'acte s'il est trop long pour être lisible. */
function cadre(doux) {
  const { d, main, largeur: w, hauteur: h, surPage } = ouvert, champ = $('.champ', zone), W = champ.clientWidth, H = champ.clientHeight, forme = w / h;
  if (!surPage && forme > W / H * 1.9) {
    const s = Math.max(Math.min(1.1, H * 0.62 / h), W / w);
    if (w * s > W) {
      const m = d.mots?.[d.motDepart ?? 0]?.cadre, x = Math.min(w - W / 2 / s, Math.max(W / 2 / s, m ? m[0] + m[2] / 2 : 0));
      return main.va(x, h / 2, s, W / 2, H / 2 + 14, doux);
    }
  }
  if (!surPage && forme < 0.8 && d.genre === 'acte') {
    const s = (W - 8) / w;
    return main.va(w / 2, (H / 2 - 54) / s, s, W / 2, H / 2, doux);
  }
  main.cadre([0, 0, w, h], { gauche: 0, droite: W, haut: 0, bas: H }, 8, doux);
}

function peint(vue) {
  if (!ouvert) return;
  $('.toile', zone).style.transform = `translate(${vue.x}px, ${vue.y}px) scale(${vue.s})`;
  $$('.mot', zone).forEach((m, i) => {
    const [x, y, l, h] = ouvert.cadres[i];
    m.style.transform = `translate(${vue.x + x * vue.s}px, ${vue.y + y * vue.s}px)`;
    m.style.width = `${l * vue.s}px`;
    m.style.height = `${h * vue.s}px`;
    /* Le numéro se tient juste devant le mot, sans sortir de l'écran. */
    m.style.setProperty('--ecart', `${Math.max(-14, Math.min(4, 6 - vue.x - x * vue.s))}px`);
  });
}

/** L'image s'approche d'un mot, le reste s'assombrit, et l'explication s'affiche. */
function vaAuMot(rang) {
  if (ouvert.surPage) montreImage(false);
  const { mot, explication, cadre: [x, y, l, h] } = ouvert.d.mots[rang], champ = $('.champ', zone), W = champ.clientWidth, H = champ.clientHeight;
  champ.classList.remove('sans-reperes');
  $('[data-voir="reperes"]', zone).setAttribute('aria-pressed', 'true');
  $$('.cadres .mot', zone).forEach((m, i) => m.classList.toggle('choisi', i === rang));
  $$('.mots button', zone).forEach((m, i) => m.setAttribute('aria-pressed', String(i === rang)));
  $('.explication-mot', zone).innerHTML = `<em>${ecrit(mot)}</em>${ecrit(explication ?? '')}`;
  ouvert.main.va(x + l / 2, y + h / 2, Math.min((W - 40) / l, (H - 120) / h, 3.4), W / 2, H / 2 + 20);
}

export const recadre = () => { if (ouvert?.main) cadre(false); };

zone.addEventListener('click', e => {
  if (!ouvert) return;
  const mot = e.target.closest('.mots [data-mot]')?.dataset.mot, version = e.target.closest('[data-version]')?.dataset.version, action = e.target.closest('[data-voir]')?.dataset.voir;
  if (mot) vaAuMot(+mot);
  if (version) {
    const p = $('.lecture .segments + p', zone);
    p.className = version === 'texte' ? 'transcription' : '';
    p.innerHTML = enrichi(ouvert.d[version]);
    $$('[data-version]', zone).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.version === version)));
  }
  if (action === 'fermer') zone.dispatchEvent(new Event('fermer'));
  if (action === 'page') montreImage(!ouvert.surPage);
  if (action === 'reperes') {
    const caches = $('.champ', zone).classList.toggle('sans-reperes');
    e.target.closest('[data-voir]').setAttribute('aria-pressed', String(!caches));
    $$('.cadres .mot', zone).forEach(m => m.classList.remove('choisi'));
  }
});
