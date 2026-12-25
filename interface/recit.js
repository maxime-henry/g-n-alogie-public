/* Les récits, écrits par blocs dans donnees/recits/. */
import { $, etat, image } from './outils.js';
import { ecrit, enrichi } from './texte.js';
import { comparaison, ouvreExtrait, vueDuCiel } from './morceaux.js';

const legende = t => t ? `<p class="legende">${ecrit(t)}</p>` : '';

const BLOCS = {
  texte: b => `<p class="prose">${enrichi(b.texte)}</p>`,
  extrait: b => `<div class="bloc-image">${ouvreExtrait(b.document, b.cadre, b.legende ?? 'Extrait de l\'acte')}</div>`,
  image(b) {
    const { fichier, largeur, hauteur } = etat.donnees.document.get(b.document).image;
    return `<figure><a class="ouvre" href="#d-${b.document}"><img ${hauteur > largeur * 0.8 ? 'class="haute"' : ''} loading="lazy" src="${image(fichier)}" width="${largeur}" height="${hauteur}" alt="${ecrit(b.legende)}"></a><figcaption class="legende">${ecrit(b.legende)}</figcaption></figure>`;
  },
  'vue-du-ciel': b => `<div class="bloc-ciel">${vueDuCiel(b.lieu)}${legende(b.legende)}</div>`,
  liste: b => `<ul class="points">${b.points.map(p => `<li><h3>${ecrit(p.titre)}</h3><p>${enrichi(p.texte)}</p>${p.comparaison ? comparaison({ morceaux: p.comparaison }) : ''}</li>`).join('')}</ul>`,
  encadre: b => `<div class="encadre"><h3>${ecrit(b.titre)}</h3>${b.textes.map(t => `<p>${enrichi(t)}</p>`).join('')}</div>`,
  renvoi: b => `<p class="renvoi"><a class="bouton" href="#recit-${b.recit}">${ecrit(b.texte)}</a></p>`,
  source: b => `<p class="source">${enrichi(b.texte)}</p>`,
};

/* Les pièces d'un dossier : le texte d'origine, ce qu'il vaut et d'où il vient. */
const NATURES = { epoque: 'Pièce d\'époque', temoignage: 'Témoignage', recit: 'Récit plus tardif' };
const dehors = (lien, mots) => lien ? ` <a href="${ecrit(lien)}" target="_blank" rel="noopener">${mots}</a>` : '';

Object.assign(BLOCS, {
  piece: b => `<section class="piece" data-nature="${b.nature}"><p class="nature"><b>${ecrit(NATURES[b.nature])}</b> ${ecrit(b.date)}</p><h3>${ecrit(b.titre)}</h3>${b.textes.map(t => `<p class="texte">${enrichi(t)}</p>`).join('')}${b.dialogue ? `<dl>${b.dialogue.map(d => `<dt>${ecrit(d.question)}</dt><dd>${ecrit(d.reponse)}</dd>`).join('')}</dl>` : ''}<p class="source">${ecrit(b.source)}.${dehors(b.lien, 'Ouvrir la source')}</p></section>`,
  carte(b) {
    const { image: { fichier, largeur, hauteur }, ouest, est, nord, sud, points, chemin = [] } = b, { lieux } = etat.donnees;
    const y = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
    const place = id => [(lieux[id].lon - ouest) / (est - ouest) * 100, (y(nord) - y(lieux[id].lat)) / (y(nord) - y(sud)) * 100];
    const trace = chemin.map(id => place(id).map(v => v.toFixed(2)).join(',')).join(' ');
    return `<figure class="bloc-carte"><div style="aspect-ratio:${largeur}/${hauteur}"><img loading="lazy" src="${image(fichier)}" width="${largeur}" height="${hauteur}" alt="">${trace ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${trace}" vector-effect="non-scaling-stroke"/></svg>` : ''}${points.map(p => { const [x, t] = place(p.lieu); return `<a href="#l-${p.lieu}" class="${p.cote}" style="left:${x.toFixed(2)}%;top:${t.toFixed(2)}%"><span>${ecrit(p.nom)}</span></a>`; }).join('')}</div><figcaption class="legende">${ecrit(b.legende)}</figcaption></figure>`;
  },
  sources: b => b.groupes.map(g => `<div class="groupe-sources"><h3>${ecrit(g.titre)}</h3>${g.textes.map(t => `<p>${enrichi(t)}</p>`).join('')}</div>`).join(''),
});

/** Un chapitre. `autres` ajoute des sortes de blocs : la page « Vie » a les siennes. */
export const chapitre = (c, autres = {}) => `<section class="chapitre"${c.id ? ` id="chapitre-${c.id}"` : ''}><header><h2>${ecrit(c.titre)}</h2>${c.date ? `<p>${ecrit(c.date)}</p>` : ''}</header>${c.blocs.map(b => (BLOCS[b.type] ?? autres[b.type])?.(b) ?? '').join('')}</section>`;

/** Les récits à montrer : ceux des familles, puis ceux de site.json, sur un lieu par exemple. */
const histoires = () => [...etat.famille.simples, ...etat.donnees.site.recits ?? []].filter(x => etat.donnees.recits.get(x.id));

/** Les boutons en tête des récits : un par histoire, la vie quotidienne, les curiosités. */
export const sommaire = actif => `<div class="puces" role="group" aria-label="Choisir un récit">${[...histoires().map(f => [`recit-${f.id}`, etat.donnees.recits.get(f.id).court ?? f.titre]), ['vie', etat.donnees.vie.titre], ['curiosites', etat.donnees.curiosites.titre], ['chiffres', 'En chiffres']]
  .map(([lien, nom]) => `<a class="puce" href="#${lien}" ${lien === actif ? 'aria-current="true"' : ''}>${ecrit(nom)}</a>`).join('')}</div>`;

let montre = null;

function dessine(section) {
  const tous = histoires(), f = tous.find(x => x.id === montre) ?? tous[0], r = f && etat.donnees.recits.get(f.id);
  section.innerHTML = r
    ? `<article class="page recit">${sommaire(`recit-${f.id}`)}<h2 class="enseigne">${ecrit(r.court ?? f.titre)}</h2><p class="chapeau">${ecrit(r.chapeau)}</p>${r.chapitres.map((c, i) => chapitre({ id: i + 1, ...c })).join('')}</article>`
    : `<article class="page recit">${sommaire('')}</article>`;
  /* Avant de passer à un autre récit, l'adresse retient le chapitre quitté : le bouton Retour y ramène. */
  section.onclick = e => {
    const quitte = e.target.closest('a[href^="#recit-"]')?.closest('.chapitre');
    if (f && quitte) history.replaceState(null, '', `#recit-${f.id}/${quitte.id.replace('chapitre-', '')}`);
  };
}

export const recit = {
  prepare: dessine,
  /** #recit-gerard : un récit précis. #recit-aubriais/blanchet : un de ses chapitres. */
  va(lien) {
    const [id, chapitre] = lien.split('/'), section = $('#v-recit');
    if (id !== montre) {
      montre = id;
      dessine(section);
      section.scrollTop = 0;
    }
    if (chapitre) $(`#chapitre-${CSS.escape(chapitre)}`)?.scrollIntoView();
  },
};
