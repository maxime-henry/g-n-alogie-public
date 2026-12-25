/* La frise, de deux façons. « Vies » : une ligne par ancêtre, dans vies.js. « Faits » : ce qui leur arrive et l'histoire autour d'eux, année par année, en une seule colonne. */
import { $, $$, etat, icone } from './outils.js';
import { ecrit, enrichi } from './texte.js';
import { litLieu } from './presence.js';
import { vies } from './vies.js';
import { medaillon, nombre, ouvreExtrait } from './morceaux.js';

const PAS = 5;   /* le pouls se compte de cinq en cinq ans */
let vue = 'vies', faitsPrets = false, filtre = 'tout', lignes = [], enReglage = 0, derniere = null;

/** La lignée principale, celle dont la page porte le nom. */
const focus = () => etat.famille.simples.find(f => f.id === etat.donnees.site.focus);
const deLaLignee = id => etat.famille.brancheDe(id)?.id === etat.donnees.site.focus;
const filtres = () => [['tout', 'Tout'], ['famille', 'Famille'], ['histoire', 'Histoire'], ...(focus() ? [['lignee', focus().nom]] : [])];

/** Où mène un événement : son document, sinon son lieu, sinon la première personne citée. */
const lienDe = e => e.document ? `d-${e.document}` : e.lieu ? `l-${e.lieu}` : e.personnes?.length ? `p-${e.personnes[0]}` : '';

/** Ce que l'arbre seul connaît : naissances, mariages et décès des ancêtres. Ce qu'evenements.json raconte déjà ne se répète pas. */
function faitsDeLArbre(famille) {
  const { personnes, evenements } = etat.donnees, dits = new Set(evenements.flatMap(e => e.personnes.map(id => `${id} ${e.annee}`)));
  const faits = [], vus = new Set();
  const note = (d, mot, ...gens) => {
    if (d?.annee && !['avant', 'apres', 'entre'].includes(d.precision) && !gens.some(p => dits.has(`${p.id} ${d.annee}`))) faits.push({ annee: d.annee, mois: d.mois ?? 0, mot, gens, vers: d.precision !== 'exacte', commune: d.lieu ? litLieu(d.lieu).commune : '' });
  };
  for (const id of famille.sosas.keys()) {
    const p = personnes.get(id);
    note(p.naissance, 'Naissance', p);
    note(p.deces, 'Mort', p);
    for (const u of p.unions) {
      const cle = [id, u.conjoint].sort().join(' '), autre = personnes.get(u.conjoint);
      if (vus.has(cle) || !autre) continue;
      vus.add(cle);
      note(u, 'Mariage', p, autre);
    }
  }
  return faits.sort((a, b) => a.annee - b.annee || a.mois - b.mois);
}

const genre = { Naissance: 'nait', Mariage: 'epouse', Mort: 'meurt' };
const petit = (f, famille) => `<li class="menu ${genre[f.mot]}" style="--c:var(--${famille.teinteDe(f.gens[0].id)})"><i></i><span>${f.mot} ${f.gens.map(p => {
  const nom = ecrit(p.nomComplet), de = f.mot === 'Mariage' ? '' : /^[aeiouyéèêâîôû]/i.test(p.nomComplet) ? 'd’' : 'de ';
  return `${de}<a href="#p-${p.id}">${nom}</a>`;
}).join(' et ').replace(/^(?=<a)/, 'de ')}${f.commune ? `, ${ecrit(f.commune)}` : ''}${f.vers ? ' (date approchée)' : ''}</span></li>`;

function grand(e, famille) {
  const p = etat.donnees.personnes.get(e.personnes[0]), lien = lienDe(e);
  const point = p ? medaillon(p, { classe: 'point', famille, preuve: e.preuve ?? (p.preuve === 'arbre-en-ligne' ? p.preuve : 'acte') }) : '<span class="medaillon point vide"></span>';
  const date = e.date && !/^\d+$/.test(e.date) ? `<span class="date">${ecrit(e.date)}</span>` : '';
  return `<li class="fait">${point}<div><h3>${lien ? `<a href="#${lien}">${ecrit(e.titre)}</a>` : ecrit(e.titre)}</h3>${date}${e.texte ? `<p>${enrichi(e.texte)}</p>` : ''}${e.extrait ? ouvreExtrait(e.extrait.document, e.extrait.cadre, 'Extrait de l\'acte') : ''}</div></li>`;
}

const histoire = h => `<li class="fait histoire"><i class="rond-vide"></i><div><h3>${ecrit(h.titre)}</h3>${h.texte ? `<p>${enrichi(h.texte)}</p>` : ''}</div></li>`;

function dessineFil() {
  const { famille } = etat, annees = new Map(), garde = gens => filtre !== 'lignee' || gens.some(deLaLignee);
  const range = (annee, html) => annees.set(annee, (annees.get(annee) ?? '') + html);
  if (['tout', 'histoire'].includes(filtre)) for (const h of famille.histoire) range(h.annee, histoire(h));
  if (filtre !== 'histoire') {
    for (const e of famille.evenements) if (garde(e.personnes)) range(e.annee, grand(e, famille));
    for (const f of faitsDeLArbre(famille)) if (garde(f.gens.map(p => p.id))) range(f.annee, petit(f, famille));
  }
  $('#v-frise .faits').innerHTML = [...annees].sort(([a], [b]) => a - b).map(([annee, faits]) => `<li class="an" data-annee="${annee}"><time>${annee}</time><ul>${faits}</ul></li>`).join('');
  lignes = $$('#v-frise .an');
}

/** Combien d'ancêtres vivent, d'un bout à l'autre du temps : la forme derrière le curseur. */
function pouls(de, a) {
  const { famille, donnees: { presence } } = etat, ids = [...famille.sosas.keys()], n = [];
  for (let x = de; x <= a; x += PAS) n.push(ids.filter(id => presence.vivant(id, x)).length);
  const haut = Math.max(...n);
  return `<svg viewBox="0 0 ${n.length} 1" preserveAspectRatio="none" aria-hidden="true"><path d="${n.map((v, i) => `M${i + 0.12} 1V${(1 - v / haut).toFixed(3)}H${i + 0.88}V1Z`).join('')}"/></svg>`;
}

/** Règle l'année, et montre qui vit cette année-là, et où. */
function regle(annee) {
  const curseur = $('#curseur'), { famille, donnees: { personnes, presence } } = etat;
  derniere = annee;
  curseur.value = annee;
  curseur.style.setProperty('--part', `${(annee - curseur.min) / (curseur.max - curseur.min) * 100}%`);
  $('#v-frise output').textContent = annee;
  const tous = presence.en([...famille.sosas.keys()], annee), suivis = famille.vivantsEn(annee).filter((v, i, l) => l.findIndex(x => x.personne === v.personne) === i);
  const age = v => v.age === null ? '' : v.age === 0 ? 'naît' : `${v.age} an${v.age > 1 ? 's' : ''}${v.suppose ? ' ?' : ''}`;
  const parCommune = new Map();
  for (const { point } of tous) if (point) parCommune.set(point.commune, (parCommune.get(point.commune) ?? 0) + 1);
  const communes = [...parCommune].sort((a, b) => b[1] - a[1]).slice(0, 5), haut = communes[0]?.[1];
  $('#v-frise .combien-vivent').textContent = tous.length ? `${nombre(tous.length, 'ancêtre')} en vie` : 'Personne de connu cette année-là';
  $('#v-frise .communes').innerHTML = communes.map(([nom, n]) => `<li><span>${ecrit(nom)}</span><i style="--n:${(n / haut).toFixed(3)}"></i><b>${n}</b></li>`).join('');
  const autres = tous.length - suivis.length;
  $('#v-frise .presents').innerHTML = suivis.map(v => {
    const p = personnes.get(v.personne);
    return `<a class="present" href="#p-${p.id}">${medaillon(p, { famille, preuve: v.suppose ? 'arbre-en-ligne' : p.preuve })}${ecrit(v.nom)}<small>${ecrit(age(v))}</small></a>`;
  }).join('') + (autres > 0 ? `<a class="present autres" href="#en-${annee}"><span class="signe">${icone('lieux')}</span>${suivis.length ? `Et ${nombre(autres, 'autre')}` : 'Voir lesquels'}</a>` : '');
}

const vaVers = annee => {
  const fil = $('#v-frise .fil'), ligne = lignes.find(l => +l.dataset.annee >= annee) ?? lignes.at(-1);
  if (ligne) fil.scrollTop += ligne.getBoundingClientRect().top - fil.getBoundingClientRect().top - 1;
};

/** D'une année racontée à la suivante, ou à la précédente. */
function pas(sens) {
  const annees = lignes.map(l => +l.dataset.annee), ici = +$('#curseur').value;
  const vers = sens > 0 ? annees.find(a => a > ici) : annees.findLast(a => a < ici);
  if (vers) { regle(vers); vaVers(vers); }
}

/** La liste des faits. Elle ne se prépare que si on l'ouvre. */
function prepareFaits(section) {
  section.innerHTML = `<div class="frise"><div class="annee"><div class="reglage"><div class="millesime"><button class="rond doux" data-pas="-1" aria-label="Année précédente">${icone('retour')}</button><output for="curseur"></output><button class="rond doux" data-pas="1" aria-label="Année suivante">${icone('suite')}</button></div>
        <div class="piste"><input class="curseur" type="range" id="curseur" aria-label="Année"></div></div>
      <p class="combien-vivent"></p><ul class="barres communes"></ul><div class="presents" aria-live="off"></div></div>
    <div class="cours"><div class="filtres"><div class="puces" role="group" aria-label="Choisir ce que montre la frise">${filtres().map(([cle, nom]) => `<button class="puce" data-filtre="${cle}" aria-pressed="${cle === filtre}">${ecrit(nom)}</button>`).join('')}</div></div>
      <div class="fil defile"><div class="page"><ol class="faits"></ol></div></div></div></div>`;
  dessineFil();
  /* Le curseur garde ses bornes quand on filtre : l'année ne saute pas. */
  const curseur = $('#curseur'), bouts = [...etat.famille.evenements, ...etat.famille.histoire, ...faitsDeLArbre(etat.famille)].map(x => x.annee);
  [curseur.min, curseur.max] = [Math.min(...bouts), Math.max(...bouts)];
  curseur.insertAdjacentHTML('beforebegin', pouls(+curseur.min, +curseur.max));
  /* On reprend où l'on en était. La première fois, la frise s'ouvre sur le premier événement raconté. */
  const depart = derniere ?? etat.famille.simples.map(f => f.frise?.depart).find(Boolean) ?? etat.famille.evenements[0]?.annee ?? +curseur.min;
  regle(depart);
  const fil = $('.fil', section);
  const tient = () => { clearTimeout(enReglage); enReglage = setTimeout(() => { enReglage = 0; }, 400); };
  tient();
  requestAnimationFrame(() => vaVers(depart));

  fil.addEventListener('scroll', () => {
    if (enReglage) return;
    requestAnimationFrame(() => {
      const seuil = fil.getBoundingClientRect().top + 40;
      let annee = lignes[0]?.dataset.annee;
      for (const l of lignes) {
        if (l.getBoundingClientRect().top > seuil) break;
        annee = l.dataset.annee;
      }
      if (annee && annee !== curseur.value) regle(+annee);
    });
  }, { passive: true });
  curseur.addEventListener('input', () => {
    regle(+curseur.value);
    tient();
    vaVers(+curseur.value);
  });
  section.onclick = e => {
    const sens = e.target.closest('[data-pas]')?.dataset.pas, bouton = e.target.closest('[data-filtre]');
    if (sens) { tient(); pas(+sens); }
    if (!bouton) return;
    filtre = bouton.dataset.filtre;
    $$('[data-filtre]', section).forEach(b => b.setAttribute('aria-pressed', String(b === bouton)));
    tient();
    dessineFil();
    vaVers(+curseur.value);
  };
}

/** Passe des vies aux faits, et retour. */
function passe(vers) {
  const section = $('#v-frise');
  vue = vers;
  $$('[data-vue]', section).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vue === vue)));
  $('.vies', section).hidden = vue !== 'vies';
  $('.les-faits', section).hidden = vue !== 'faits';
  $('[data-lignee]', section)?.toggleAttribute('hidden', vue !== 'vies');
  if (vue === 'vies') vies.montre();
  else if (!faitsPrets) { faitsPrets = true; prepareFaits($('.les-faits', section)); }
}

export const frise = {
  prepare(section) {
    faitsPrets = false;
    const f = focus();
    section.innerHTML = `<div class="vies"></div><div class="les-faits" hidden></div>
      <div class="haut-de-vue"><div class="segments verre modes" role="group" aria-label="Façon de montrer la frise">${[['vies', 'Vies'], ['faits', 'Faits']].map(([cle, nom]) => `<button data-vue="${cle}" aria-pressed="${cle === 'vies'}">${nom}</button>`).join('')}</div>${f ? `<button class="bouton" data-lignee aria-pressed="false">${ecrit(f.nom)}</button>` : ''}</div>`;
    vies.prepare($('.vies', section));
    if (vue === 'faits') passe('faits');
    $('.haut-de-vue', section).onclick = e => {
      const vers = e.target.closest('[data-vue]')?.dataset.vue, bouton = e.target.closest('[data-lignee]');
      if (vers && vers !== vue) passe(vers);
      if (!bouton) return;
      const oui = bouton.getAttribute('aria-pressed') !== 'true';
      bouton.setAttribute('aria-pressed', String(oui));
      vies.lignee(oui ? new Set([...etat.famille.sosas.keys()].filter(deLaLignee)) : null);
    };
  },
  /** Vrai quand la fiche doit laisser voir les lignes derrière elle. */
  get enVies() { return vue === 'vies'; },
  montre() { if (vue === 'vies') vies.montre(); },
  fiche(genre, objet) { if (vue === 'vies' || !genre) vies.fiche(genre, objet); },
  redimensionne() { if (vue === 'vies') vies.redimensionne(); },
};
