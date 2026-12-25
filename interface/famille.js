/* Une famille, c'est un arbre qui part d'un couple et remonte. Les autres vues (documents, frise, lieux)
   ne montrent que ce qui la touche. Un arbre commun réunit deux familles : le couple du milieu reste alors sans nom,
   parce qu'il est peut-être en vie. Rien ici n'est propre aux Henry : tout vient de donnees/familles.json. */
import { de, deCommune, enumere, majuscule } from './texte.js';
import { litLieu } from './presence.js';

const TEINTES = ['corail', 'grenat', 'vert', 'or', 'violet', 'canard', 'orange', 'rose', 'olive', 'indigo', 'brun', 'ardoise', 'bleu'];
/* Au-delà de tant de cases, une branche se partage. */
const GROSSE = 30;

/* Chaque case a un numéro. L'enfant du couple de départ serait le 1 : on ne le dessine jamais. Le couple est 2 et 3.
   Ensuite, le père de n est 2n, et sa mère 2n + 1. */

/** Nombre de générations entre une case et le couple de départ. */
export const generation = n => 30 - Math.clz32(n);

/** Le numéro Sosa compté depuis la première personne du couple, celui des liens (#p-32) et du dossier de recherche. Son conjoint est le 0. */
export const depuisSosa = sosa => sosa ? sosa + 2 ** (31 - Math.clz32(sosa)) : 3;
export const versSosa = n => n === 3 ? 0 : (n >> generation(n)) === 2 ? n - 2 ** generation(n) : null;

const degre = (g, femme) => g === 1
  ? (femme ? 'mère' : 'père')
  : 'arrière-'.repeat(g - 2) + (femme ? 'grand-mère' : 'grand-père');

export class Famille {
  /** `autre(id)` rend une famille déjà prête : un arbre commun en réunit deux. */
  constructor(fiche, donnees, autre) {
    Object.assign(this, fiche, { donnees, cases: new Map(), sosas: new Map(), branches: new Map(), anonymes: new Map() });
    this.parties = (fiche.reunit ?? []).map(autre);
    if (this.parties.length) this.reunis();
    else this.plante(fiche);

    /* Une même personne peut avoir deux cases, quand deux cousins se marient. On garde la plus proche. */
    for (const [n, p] of this.cases) if (!(this.sosas.get(p.id) <= n)) this.sosas.set(p.id, n);
    this.lignees = [...new Set(this.branches.values())].filter(b => !b.famille).sort((a, b) => a.sosa - b.sosa);

    /** Les familles d'un seul couple : elle-même, ou celles qu'elle réunit. */
    this.simples = this.parties.length ? this.parties.flatMap(f => f.simples) : [this];
    const ids = [...new Set([this.id, ...this.simples.map(f => f.id)])], noms = this.parties.map(f => f.nom);
    this.nom ??= noms.join(' et ');
    this.titre ??= `Les ${this.simples.length > 2 ? enumere(this.simples.map(f => f.nom)) : noms.join(' et les ')}`;
    this.teinte ??= this.simples[0].teinte;

    const deLaFamille = liste => liste?.some(id => ids.includes(id)) ?? false;
    const lieuDeLaFamille = id => deLaFamille(donnees.lieux[id]?.familles);
    const touche = x => x.familles
      ? deLaFamille(x.familles)
      : (x.personnes ?? []).some(id => this.sosas.has(id)) || (x.lieu && lieuDeLaFamille(x.lieu));
    const zone = fiche.carte ?? this.parties.map(f => f.carte?.id).find(Boolean);
    this.carte = donnees.cartes.find(c => c.id === zone);
    this.documents = donnees.documents.filter(d => d.genre === 'carte'
      ? this.carte?.fonds.some(f => f.id === d.fond)
      : touche(d));
    this.evenements = donnees.evenements.filter(touche);
    this.regions = fiche.regions ?? (this.parties.every(f => f.regions) && this.parties.length ? [...new Set(this.parties.flatMap(f => f.regions))] : undefined);
    this.histoire = donnees.histoire.filter(h => !this.regions || this.regions.includes(h.region))
      .map(h => ({ ...h, texte: [h.texte, ...ids.map(id => h.familles?.[id])].filter(Boolean).join(' ') }));
    const cites = new Set([...this.documents, ...this.evenements].map(x => x.lieu));
    this.lieux = Object.values(donnees.lieux).filter(l => lieuDeLaFamille(l.id) || cites.has(l.id));
    this.maisons = new Set(this.lieux.filter(l => deLaFamille(l.maison)));
    this.questions = donnees.defi.questions.filter(q => !q.famille || ids.includes(q.famille));
  }

  /* ---------------------------------------------------------------- construire l'arbre */

  /** Un seul couple, et tous ses ancêtres, des deux côtés. */
  plante({ racine, lignees }) {
    const { personnes } = this.donnees;
    const pose = (n, id) => {
      const p = personnes.get(id);
      if (!p || n >= 2 ** 24) return;
      this.cases.set(n, p);
      pose(2 * n, p.pere);
      pose(2 * n + 1, p.mere);
    };
    pose(2, racine[0]);
    pose(3, racine[1]);

    /* Chaque épouse de la lignée ouvre une branche, avec sa couleur. familles.json peut en choisir d'autres. */
    const entrees = [3];
    for (let n = 2; this.cases.has(n); n *= 2) entrees.push(2 * n + 1);
    const choisies = new Map((lignees ?? []).map(l => [l.entree, l]));
    const ouvertes = new Set(entrees.map(n => this.cases.get(n)?.id).filter(Boolean));
    for (const id of choisies.keys()) if (this.trouve(id)) ouvertes.add(id);

    /* Une grosse branche se partage, tant qu'il reste des couleurs : la mère qui a le plus d'ancêtres y prend la sienne. */
    const compte = n => this.cases.has(n) ? 1 + compte(2 * n) + compte(2 * n + 1) : 0;
    const entree = n => { while (n > 3 && !ouvertes.has(this.cases.get(n).id)) n >>= 1; return n; };
    while (ouvertes.size < TEINTES.length - 1) {
      const tailles = new Map();
      for (const n of this.cases.keys()) { const e = entree(n); if (e !== 2) tailles.set(e, (tailles.get(e) ?? 0) + 1); }
      const [[grosse, taille] = [0, 0]] = [...tailles].sort((a, b) => b[1] - a[1]), meres = [];
      for (let n = grosse; this.cases.has(n); n *= 2) if (this.cases.has(2 * n + 1)) meres.push(2 * n + 1);
      const mere = meres.filter(n => !ouvertes.has(this.cases.get(n).id)).sort((a, b) => compte(b) - compte(a))[0];
      if (taille <= GROSSE || !mere) break;
      ouvertes.add(this.cases.get(mere).id);
    }

    const teintes = TEINTES.filter(t => t !== this.teinte && !lignees?.some(l => l.teinte === t)), parPersonne = new Map();
    let suivante = 0;
    this.branches.set(2, { id: this.id, nom: this.nom, titre: this.titre, teinte: this.teinte, sosa: 2, famille: true });
    for (const [n, p] of [...this.cases].sort(([a], [b]) => a - b)) if (n > 2 && ouvertes.has(p.id)) {
      const b = parPersonne.get(p.id) ?? { ...choisies.get(p.id) ?? { id: p.id, nom: p.nom || p.prenom, teinte: teintes[suivante++ % teintes.length] }, sosa: n };
      parPersonne.set(p.id, b);
      this.branches.set(n, b);
    }
  }

  /** Toutes les cases d'une personne. Elle en a plusieurs quand on descend d'elle par plusieurs de ses enfants. */
  casesDe(id) { return [...this.cases].filter(([, p]) => p.id === id).map(([n]) => n).sort((a, b) => a - b); }

  trouve(id) { return this.casesDe(id).length > 0; }

  /** Deux arbres côte à côte. Chacun garde ses cases, un cran plus loin : son enfant, le 1, devient une des deux personnes du milieu. */
  reunis() {
    this.parties.forEach((f, i) => {
      const vers = n => n + (1 + i) * 2 ** (31 - Math.clz32(n)), copies = new Map();
      const copie = b => copies.get(b) ?? copies.set(b, { ...b, sosa: vers(b.sosa) }).get(b);
      for (const [n, p] of f.cases) this.cases.set(vers(n), p);
      for (const [n, b] of f.branches) this.branches.set(vers(n), copie(b));
      for (const [n, g] of f.anonymes) this.anonymes.set(vers(n), g);
      this.branches.set(2 + i, copie(f.branches.get(2)));
      this.anonymes.set(2 + i, f);
    });
  }

  /* ---------------------------------------------------------------- qui est qui */

  sosa(id) { return this.sosas.get(id); }

  /** Ce point tombe-t-il sur la carte de la famille ? */
  couvre({ lat, lon }) {
    const c = this.carte;
    return Boolean(c) && lon > c.ouest && lon < c.est && lat > c.sud && lat < c.nord;
  }

  /** Un lieu de la famille peut être hors de sa carte : il garde sa fiche, sans repère. */
  surLaCarte(l) { return this.lieux.includes(l) && this.couvre(l); }

  get membres() { return [...this.sosas.keys()].map(id => this.donnees.personnes.get(id)); }

  /** Les couples de la lignée principale, du plus proche au plus lointain. */
  get lignee() {
    if (this.parties.length) return this.parties.flatMap(f => f.lignee);
    const ligne = [];
    for (let n = 2; this.cases.has(n); n *= 2) ligne.push(this.cases.get(n), this.cases.get(n + 1));
    return ligne.filter(Boolean);
  }

  /** La branche à laquelle appartient une case de l'arbre : on redescend jusqu'à la personne qui l'a ouverte. */
  branche(n) {
    for (let k = n; k > 1; k >>= 1) if (this.branches.has(k)) return this.branches.get(k);
    return this.branches.get(2);
  }

  /** La branche d'une personne. Un oncle ou une cousine prend celle de ses parents, de ses enfants ou de son conjoint. */
  brancheDe(id) {
    const p = this.donnees.personnes.get(id);
    const n = [id, p?.pere, p?.mere, ...p?.enfants ?? [], ...p?.conjoints ?? []].map(x => this.sosa(x)).find(x => x !== undefined);
    return n === undefined ? null : this.branche(n);
  }

  teinteDe(id) { return this.brancheDe(id)?.teinte ?? 'ardoise'; }

  /** « Les Rosty de Miniac-sous-Bécherel » : le nom de la branche, et la commune où l'on y naît et s'y marie le plus. */
  titreDe(branche) {
    if (branche.titre) return branche.titre;
    const gens = new Set([...this.cases].filter(([n]) => this.branche(n) === branche).map(([, p]) => p));
    const lieux = p => [...p.faits.filter(f => !['DEAT', 'BURI'].includes(f.genre)), ...p.unions], morts = p => p.faits;
    for (const choix of [lieux, morts]) {
      const communes = new Map();
      for (const p of gens) for (const c of new Set(choix(p).filter(f => f.lieu).map(f => litLieu(f.lieu).commune))) communes.set(c, (communes.get(c) ?? 0) + 1);
      const [[commune] = []] = [...communes].sort((a, b) => b[1] - a[1]);
      if (commune) return `Les ${branche.nom} ${deCommune(commune)}`;
    }
    return `Les ${branche.nom}`;
  }

  /** La famille d'un seul couple où cette personne est le plus près du départ. */
  partieDe(id) {
    return this.simples.filter(f => f.sosa(id) !== undefined).sort((a, b) => a.sosa(id) - b.sosa(id))[0];
  }

  /** « la lignée de Landujan » : ce avec quoi le lien d'une personne reste à prouver. */
  designationDe(id) {
    const f = this.partieDe(id) ?? this;
    return f.designation ?? `la famille ${f.nom}`;
  }

  /** Un des liens entre le couple de départ et cette case reste-t-il à prouver ? */
  incertaine(n) {
    for (; n > 3; n >>= 1) if (this.cases.get(n >> 1)?.parentsIncertains) return true;
    return false;
  }
  probable(p) { return this.incertaine(this.sosa(p.id)); }

  /** « Père de François », « Ancêtre probable de François, 6 générations plus haut ». */
  lien(p) {
    if (this.parties.length) return this.partieDe(p.id)?.lien(p) ?? '';
    const n = this.sosa(p.id), femme = p.sexe === 'F';
    if (n === undefined || n === 2) return '';
    if (n === 3) return `${femme ? 'Épouse' : 'Époux'} ${de(this.cases.get(2).court)}`;
    const g = generation(n), probable = this.probable(p) ? ' probable' : '', depart = de(this.cases.get(n >> g).court);
    return g <= 4 ? `${majuscule(degre(g, femme))}${probable} ${depart}` : `Ancêtre${probable} ${depart}, ${g} générations plus haut`;
  }

  /**
   * « Les Henry descendent de lui par Julienne, les Gérard par Simone. » Rien si on ne descend d'elle qu'une fois.
   * On regarde toutes les familles du site, pas seulement celle qu'on explore.
   */
  plusieursFois(p) {
    const lignes = this.donnees.familles.filter(f => !f.parties.length).map(f => ({ nom: f.nom, cases: f.casesDe(p.id).filter(n => n > 3), f })).filter(l => l.cases.length);
    const fois = lignes.reduce((s, l) => s + l.cases.length, 0), lui = p.sexe === 'F' ? 'd\'elle' : 'de lui';
    if (fois < 2) return '';
    /* Un chemin sûr passe avant un chemin probable, qui se dit : « par Charlotte et sans doute par Jean ». */
    const par = ({ f, cases }) => {
      const sures = cases.filter(n => !f.incertaine(n)), enfants = l => l.map(n => f.cases.get(n >> 1)), sur = new Set(enfants(sures));
      return [...new Set([...sur, ...enfants(cases)])].map(e => `${sur.has(e) ? '' : 'sans doute '}par [[personne:${e.id}|${e.court}]]`);
    };
    const voies = lignes.map(par), noms = enumere(lignes.map(l => `les ${l.nom}`)), un = new Set(voies.flat()).size === 1;
    if (lignes.length > 1) return `${majuscule(un ? `${noms} descendent ${lui}, tous ${voies[0]}` : enumere(lignes.map((l, i) => `les ${l.nom} ${i ? '' : `descendent ${lui} `}${enumere(voies[i])}`)))}.`;
    return `${majuscule(noms)} descendent ${lui} ${['deux', 'trois', 'quatre'][fois - 2] ?? fois} fois${un ? '' : ` : ${enumere(voies[0])}`}.`;
  }

  /** Le lien avec la personne qui regarde la page. `moi` : 1 pour un enfant du couple, 2 pour un petit-enfant… */
  lienAvec(p) {
    const f = this.partieDe(p.id);
    if (!f?.moi) return '';
    const g = generation(f.sosa(p.id)) + f.moi, femme = p.sexe === 'F';
    return g <= 4 ? degre(g, femme) : `${femme ? 'une aïeule' : 'un aïeul'}, ${g} générations plus haut`;
  }

  /* ---------------------------------------------------------------- qui vit cette année-là ? */

  /** La lignée seulement, pour la frise. familles.json peut choisir ces personnes et leurs noms. */
  vivantsEn(annee) {
    if (this.parties.length) return this.parties.flatMap(f => f.vivantsEn(annee));
    const { presence } = this.donnees;
    this.suivis ??= (this.presences ?? this.lignee.map(p => ({ personne: p.id, nom: p.court }))).filter(v => this.sosas.has(v.personne));
    return this.suivis.filter(v => presence.vivant(v.personne, annee)).map(v => {
      const { naissance } = this.donnees.personnes.get(v.personne), { premiere, derniere } = presence.vie(v.personne);
      return { ...v, age: naissance?.annee ? annee - naissance.annee : null, suppose: annee < premiere || annee > derniere };
    });
  }
}
