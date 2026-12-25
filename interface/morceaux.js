/* Les pièces qui reviennent dans plusieurs vues : médaillon, ligne d'une personne, extrait d'acte, vignette… */
import { etat, icone, image } from './outils.js';
import { ecrit, enrichi, brut, protege, majuscule } from './texte.js';

/** Une couleur de famille, passée à la feuille de style. */
export const teinte = nom => `data-teinte="${nom}" style="--c:var(--${nom});--ct:var(--${nom}-texte)"`;

/** Le médaillon d'une personne : la couleur dit sa branche, la matière dit la preuve. */
export function medaillon(p, { classe = '', preuve = p.preuve, famille = etat.famille } = {}) {
  const lettres = [p.prenom, p.nom].filter(Boolean).map(mot => mot[0].toUpperCase()).join('');
  const texte = classe.includes('point') || classe.includes('muet') ? '' : protege(lettres);
  return `<span class="medaillon ${classe}" data-preuve="${preuve}" ${teinte(famille.teinteDe(p.id))} aria-hidden="true">${texte}</span>`;
}

export const rang = ({ lien, avant, titre, detail }) => `<a class="rang" href="#${lien}">${avant}<span><b>${ecrit(titre)}</b>${detail ? `<small>${ecrit(detail)}</small>` : ''}</span>${icone('suite')}</a>`;

export const rangPersonne = (p, detail = p.dates) => rang({ lien: `p-${p.id}`, avant: medaillon(p), titre: p.nomComplet, detail });
export const rangLieu = l => rang({ lien: `l-${l.id}`, avant: `<span class="signe">${icone('lieux')}</span>`, titre: majuscule(l.nom), detail: precisionLieu(l) });
export const rangDocument = d => rang({ lien: lienDocument(d), avant: `<img loading="lazy" src="${vignette(d)}" alt="">`, titre: d.titre, detail: majuscule(d.date) });
export const rangs = liste => liste.length ? `<div class="rangs">${liste.join('')}</div>` : '';

/* Ce qui compose une fiche. */
export const nombre = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
export const entete = (titre, lignes = '', avant = '') => `<div class="entete">${avant}<div><h2 id="fiche-titre" tabindex="-1">${ecrit(titre)}</h2>${lignes}</div></div>`;
export const section = (titre, contenu) => contenu ? `<h3>${ecrit(titre)}</h3>${contenu}` : '';
export const groupe = (titre, liste) => liste.length ? `<h4>${ecrit(titre)}</h4>${rangs(liste)}` : '';

/** Une suite d'événements : l'année, ce qui s'est passé, et ce qu'on peut ouvrir. `ici` est le lieu de la fiche. Sur la fiche d'une année, `annee` est faux : elle ne se répète pas. */
export function dates(evenements, { ici, annee = true } = {}) {
  if (!evenements.length) return '';
  return `<ul class="dates${annee ? '' : ' sans-annee'}">${evenements.map(e => {
    const lieu = e.lieu && e.lieu !== ici && etat.donnees.lieux[e.lieu];
    const date = e.date && !/^\d+$/.test(e.date) ? `<p>${ecrit(majuscule(e.date))}</p>` : '';
    const liens = [
      e.document && `<a class="petit" href="#d-${e.document}">Voir le document</a>`,
      lieu && `<a class="petit" href="#l-${e.lieu}">${ecrit(majuscule(lieu.nom))}</a>`,
    ].filter(Boolean).join('');
    return `<li>${annee ? `<time>${e.annee}</time>` : ''}<div><b>${ecrit(e.titre)}</b>${date}${e.texte ? `<p>${enrichi(e.texte)}</p>` : ''}${liens ? `<div class="liens">${liens}</div>` : ''}</div></li>`;
  }).join('')}</ul>`;
}

/** « Landujan », « Landujan, le château », « Le bourg », ou ce que dit le lieu lui-même. */
export function precisionLieu(l) {
  if (l.precision) return l.precision;
  if (l.genre === 'bourg') return 'Le bourg';
  return l.genre === 'chateau' ? `${l.commune}, le château` : l.commune;
}

/** La petite image d'un document. Sans vignette, l'image entière la remplace. */
export const vignette = d => image(d.vignette ?? d.image?.fichier ?? d.images?.aujourdhui);

/** Une carte ancienne s'ouvre dans l'onglet Lieux, les autres documents dans la visionneuse. */
export const lienDocument = d => ({ carte: `lieux-${d.fond}`, curiosite: `c-${d.id}` })[d.genre] ?? `d-${d.id}`;

/** Un morceau d'image, découpé par la page : un mot, un nom, une signature.
    Sans width ni height, l'image attendrait hors du cadre, et le navigateur ne la chargerait pas. */
export function decoupe(fichier, w, h, cadre, legende = '') {
  const [x, y, l, t] = cadre ?? [0, 0, w, h], pc = v => `${(v * 100).toFixed(2)}%`;
  return `<span class="extrait" style="aspect-ratio:${l}/${t}"><img loading="lazy" decoding="async" src="${image(fichier)}" width="${w}" height="${h}" alt="${ecrit(brut(legende))}" style="width:${pc(w / l)};left:${pc(-x / l)};top:${pc(-y / t)}"></span>`;
}

export function extrait(idDocument, cadre, legende) {
  const i = etat.donnees.document.get(idDocument)?.image;
  return i ? decoupe(i.fichier, i.largeur, i.hauteur, cadre, legende) : '';
}

export const ouvreExtrait = (idDocument, cadre, legende, sousTitre = '') =>
  `<a class="ouvre" href="#d-${idDocument}">${extrait(idDocument, cadre, legende)}${sousTitre ? `<span class="legende">${ecrit(sousTitre)}</span>` : ''}</a>`;

/** Deux morceaux côte à côte, pour comparer deux écritures. */
export function comparaison({ morceaux, legende }) {
  const un = m => `<div>${m.document ? extrait(m.document, m.cadre, m.legende) : decoupe(m.image, m.largeur, m.hauteur, null, m.legende)}<span class="legende">${ecrit(m.legende)}</span></div>`;
  return `<div class="comparaison">${morceaux.map(un).join('')}</div>${legende ? `<span class="legende">${ecrit(legende)}</span>` : ''}`;
}

const GENRES = { photo: 'Photo', souvenir: 'Souvenir', 'vue-du-ciel': 'Vu du ciel', 'carte-postale': 'Carte postale', vue: 'Vue du lieu' };

/** Les documents qui parlent d'une personne, et pas seulement du pays. */
export const personnel = d => ['acte', 'photo', 'souvenir'].includes(d.genre);

/** La carte d'un document, dans une grille ou dans une fiche. */
export function carteDocument(d, titre = GENRES[d.genre] ?? d.annee, detail = d.titre) {
  return `<a class="carte-doc" href="#${lienDocument(d)}"><span class="cadre"><img loading="lazy" decoding="async" src="${vignette(d)}" width="560" height="420" alt=""></span><b>${ecrit(titre)}</b><small>${ecrit(detail)}</small></a>`;
}

/** La même vue du ciel, hier et aujourd'hui, avec une barre à faire glisser. */
export function vueDuCiel(idLieu) {
  const d = etat.donnees.documents.find(x => x.genre === 'vue-du-ciel' && x.lieu === idLieu);
  if (!d) return '';
  const nom = etat.donnees.lieux[idLieu].nom, [hier, aujourdhui] = d.epoques.map(ecrit);
  return `<div class="ciel" data-ciel><img loading="lazy" src="${image(d.images.aujourdhui)}" alt="${ecrit(`${nom}, vue aérienne d'aujourd'hui`)}"><div class="hier"><img loading="lazy" src="${image(d.images.hier)}" alt="${ecrit(`${nom}, vue aérienne ancienne, ${d.epoques[0]}`)}"></div><i></i><span>${hier}</span><span>${aujourdhui}</span><input type="range" min="0" max="100" value="50" aria-label="Comparer les deux époques"></div>`;
}

/* La barre suit le doigt dès qu'il part de côté ; vers le haut ou le bas, la page défile. */
document.addEventListener('pointerdown', e => {
  const zone = e.target.closest('[data-ciel]');
  if (!zone) return;
  const x0 = e.clientX, y0 = e.clientY;
  let suit = e.pointerType === 'mouse';
  const met = x => {
    const r = zone.getBoundingClientRect(), part = Math.min(100, Math.max(0, (x - r.left) / r.width * 100));
    zone.style.setProperty('--part', `${part}%`);
    zone.querySelector('input').value = part;
  };
  const bouge = v => {
    const dx = Math.abs(v.clientX - x0);
    suit ||= dx > 6 && dx > Math.abs(v.clientY - y0);
    if (suit) met(v.clientX);
  };
  const fin = v => {
    if (v.type === 'pointerup' && Math.hypot(v.clientX - x0, v.clientY - y0) < 8) met(v.clientX);
    removeEventListener('pointermove', bouge);
    removeEventListener('pointerup', fin);
    removeEventListener('pointercancel', fin);
  };
  if (suit) met(x0);
  addEventListener('pointermove', bouge);
  addEventListener('pointerup', fin);
  addEventListener('pointercancel', fin);
});
document.addEventListener('input', e => e.target.closest('[data-ciel]')?.style.setProperty('--part', `${e.target.value}%`));
