/* L'adresse de la page dit ce qui est ouvert. Chaque fiche et chaque document a donc son lien.
     #accueil  #arbre  #frise  #lieux  #documents  #recit  #vie  #branches  #curiosites  #chiffres      une page
     #recit-gerard   #recit-aubriais/blanchet         un récit, un de ses chapitres
     #vie-croire                                      un chapitre de la vie quotidienne
     #p-jean-hery-1721   #l-gaufetiere   #b-rosty    la fiche d'une personne, d'un lieu, d'une branche
                                                     une branche s'ouvre dans l'arbre, cadré sur elle
     #d-1747                                         un document
     #c-nihil                                        une curiosité
     #arbre-jean-hery-1721   #lieux-gaufetiere       la personne dans l'arbre, le lieu sur la carte
     #arbre-cercle   #arbre-points   #arbre-arbre   #arbre-liste      une forme de l'arbre
     #lieux-cassini                                  un fond de carte
     #lieux-1782                                     la carte, cette année-là
     #en-1782   #en-1782-gaufetiere                  qui vivait cette année-là, partout ou dans une maison
     #f-henry                                        une famille : elle ressort dans l'arbre
     #moi                                            « qui êtes-vous ? »
   Un nombre à la place d'une personne est lu comme un numéro Sosa, compté depuis François Henry : #p-32 marche aussi. */
import { $, $$, etat, memoire } from './outils.js';
import { depuisSosa } from './famille.js';
import { explore } from './enseigne.js';
import { accueil } from './accueil.js';
import { arbre } from './arbre.js';
import { branches } from './branches.js';
import { chiffres } from './chiffres.js';
import { curiosites } from './curiosites.js';
import { documents } from './documents.js';
import { frise } from './frise.js';
import { lieux } from './lieux.js';
import { recit } from './recit.js';
import { vie } from './vie.js';
import { FICHES, ouvreFiche, fermeFiche, ficheOuverte } from './fiches.js';
import { ouvreDocument, fermeDocument, documentOuvert, recadre, tourne } from './visionneuse.js';
import { fermeRecherche, rechercheOuverte } from './recherche.js';
import { fermeGuide, guideOuvert } from './guide.js';

const VUES = { accueil, arbre, documents, frise, lieux, vie, recit, branches, curiosites, chiffres };
/* La vie quotidienne, les curiosités et les chiffres n'ont pas d'onglet : on y va par les récits. */
const ONGLET = { vie: 'recit', curiosites: 'recit', chiffres: 'recit' };
const pretes = new Set();
let pile = [];

/** Change de famille : toutes les vues se redessineront à leur prochaine ouverture. */
export function choisisFamille(famille) {
  etat.famille = famille;
  for (const f of famille.simples) f.moi = +(memoire.lit(`${f.id}-moi`) ?? 0);
  pretes.clear();
  explore(null);
  document.documentElement.style.setProperty('--teinte', `var(--${famille.teinte})`);
  document.documentElement.style.setProperty('--teinte-texte', `var(--${famille.teinte}-texte)`);
}

function montre(onglet) {
  const vue = VUES[onglet], change = etat.onglet !== onglet;
  if (change) fermeGuide();
  etat.onglet = onglet;
  for (const nom of Object.keys(VUES)) $(`#v-${nom}`).hidden = nom !== onglet;
  for (const a of $$('#onglets a')) a.hash === `#${ONGLET[onglet] ?? onglet}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (!pretes.has(onglet)) {
    pretes.add(onglet);
    vue.prepare($(`#v-${onglet}`));
  } else if (change) vue.montre?.();
}

function ferme() {
  pile = [];
  explore(null);
  fermeDocument();
  if (!ficheOuverte()) return;
  fermeFiche();
  VUES[etat.onglet].fiche?.(null);
}

/** La personne d'un lien : par son identifiant, ou par son numéro Sosa. Change de famille s'il le faut. */
function trouvePersonne(id) {
  const { famille, donnees } = etat, premiere = famille.parties.length ? famille.simples[0] : famille;
  const p = /^\d+$/.test(id) ? premiere.cases.get(depuisSosa(+id)) : donnees.personnes.get(id);
  if (p && famille.sosa(p.id) === undefined) {
    const autre = donnees.familles.find(f => f.sosa(p.id) !== undefined);
    if (autre) choisisFamille(autre);
  }
  return p;
}

/** La branche d'un lien. Une branche d'une autre famille y mène. */
function trouveBranche(id) {
  const dans = f => [...f.branches.values()].find(b => b.id === id), autre = dans(etat.famille) ? null : etat.donnees.familles.find(dans);
  if (autre) choisisFamille(autre);
  return dans(etat.famille);
}

const TROUVE = {
  p: trouvePersonne,
  l: id => etat.donnees.lieux[id],
  b: trouveBranche,
  d: id => etat.donnees.document.get(id),
  c: id => etat.donnees.curiosites.curiosites.find(x => x.id === id),
  en(id) {
    const [, annee, lieu] = id.match(/^(\d{3,4})(?:-(.+))?$/) ?? [];
    return annee ? { annee: +annee, lieu } : null;
  },
};

/** Ce que dit l'adresse. Mal copiée, elle ne dit rien, et l'accueil s'ouvre. */
function adresse() {
  try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; }
}

export function route() {
  const lien = adresse();
  fermeRecherche();

  if (VUES[lien]) { ferme(); montre(lien); return; }

  const [, genre, id] = lien.match(/^(p|l|b|d|c|en|f|arbre|lieux|recit|vie)-(.+)$/) ?? [];
  if (genre === 'f') {
    ferme();
    montre('arbre');
    arbre.famille(id);
    return;
  }
  if (genre === 'recit' || genre === 'vie') {
    ferme();
    montre(genre);
    VUES[genre].va(id);
    return;
  }
  if (genre === 'arbre' || genre === 'lieux') {
    const p = genre === 'arbre' && trouvePersonne(id);
    ferme();
    montre(genre);
    if (genre === 'arbre' && arbre.forme(id)) return;
    if (p) arbre.va(p);
    if (genre === 'lieux') lieux.va(id);
    return;
  }

  const objet = genre ? TROUVE[genre](id) : null, page = !genre && FICHES[lien];
  if (genre === 'd' && objet?.genre === 'carte') { ferme(); montre('lieux'); lieux.va(objet.fond); return; }
  if (!objet && !page) { ferme(); montre(etat.onglet || 'accueil'); return; }

  /* De la page « Branches », on va droit à la branche dans l'arbre, comme en ouvrant son lien. */
  if (genre === 'b' && etat.onglet === 'branches') { ferme(); montre('arbre'); }
  if (!etat.onglet || !pretes.has(etat.onglet)) montre(etat.onglet || { l: 'lieux', en: 'lieux', d: 'documents', c: 'curiosites' }[genre] || 'arbre');
  if (pile.at(-2) === lien) pile.pop();
  else if (pile.at(-1) !== lien) pile.push(lien);

  if (genre === 'd' || genre === 'c') { ouvreDocument(objet); return; }
  fermeDocument();
  fermeGuide();
  explore(genre === 'p' ? etat.famille.brancheDe(objet.id) : genre === 'b' ? objet : null);
  const enVies = etat.onglet === 'frise' && frise.enVies;
  ouvreFiche(page ? page() : FICHES[genre](objet), { haute: !['arbre', 'lieux'].includes(etat.onglet) && !enVies, basse: enVies, retour: pile.length > 1 });
  if (genre === 'p' && etat.onglet === 'arbre') arbre.fiche(objet);
  if (genre === 'b' && etat.onglet === 'arbre') arbre.branche(objet);
  if (genre === 'l' && etat.onglet === 'lieux') lieux.fiche(objet);
  if (genre === 'en' && etat.onglet === 'lieux') lieux.annee(objet);
  if (etat.onglet === 'frise') frise.fiche(genre, objet);
  /* Les autres fiches ne bougent pas la carte, mais les noms s'écartent de ce qu'elles couvrent. */
  if (!['l', 'en'].includes(genre) && etat.onglet === 'lieux') lieux.montre();
}

/** Ferme la fiche ou le document, et revient à ce qu'il y avait dessous. */
export function quitte() {
  if (documentOuvert()) {
    const dessous = pile.slice(0, -1).reverse().find(l => !/^[dc]-/.test(l));
    pile = dessous ? pile.slice(0, pile.indexOf(dessous)) : [];
    va(dessous ?? etat.onglet);
  } else va(etat.onglet);
}

export function va(lien) {
  if (location.hash === `#${lien}`) route();
  else location.hash = lien;
}

export function ecoute() {
  addEventListener('hashchange', route);
  /* Un lien vers l'adresse déjà ouverte ne déclenche rien de lui-même. */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.hash === location.hash) { e.preventDefault(); route(); }
    const reponse = e.target.closest('[data-moi]');
    if (reponse) {
      const f = etat.famille.simples.find(f => f.id === reponse.dataset.de);
      f.moi = +reponse.dataset.moi;
      memoire.note(`${f.id}-moi`, f.moi);
      /* Un arbre commun pose la question deux fois : la fiche reste ouverte. */
      va(etat.famille.parties.length ? 'moi' : 'arbre');
    }
  });
  addEventListener('keydown', e => {
    /* Dans l'image, les flèches la déplacent. Ailleurs, elles changent de document. */
    if (documentOuvert() && /^Arrow(Left|Right)$/.test(e.key) && !e.target.closest('.champ, input')) { e.preventDefault(); tourne(e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (e.key !== 'Escape') return;
    if (rechercheOuverte()) fermeRecherche();
    else if (documentOuvert() || ficheOuverte()) quitte();
    else if (guideOuvert()) fermeGuide();
  });
  let attente = 0;
  addEventListener('resize', () => {
    clearTimeout(attente);
    attente = setTimeout(() => { VUES[etat.onglet]?.redimensionne?.(); recadre(); }, 120);
  });
}
