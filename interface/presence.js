/* Où vivait chacun, année par année.
   L'arbre donne des dates et des lieux : naissance, mariage, recensement, décès. Entre deux dates, on suppose que la personne
   est au lieu connu le plus proche dans le temps. Un enfant vit chez ses parents, un couple vit ensemble.
   Ce qui est supposé le dit : `sur` est alors faux. La commune peut être sûre quand la maison ne l'est pas : c'est `commune`. Ce fichier ne dessine rien : les outils s'en servent aussi. */
import { nu } from './texte.js';

const VIE = 60;       /* sans date de décès, on suppose cet âge */
const ENFANCE = 25;   /* sans mariage connu, on quitte ses parents à cet âge */
const SUR = 4;        /* un lieu connu à quatre ans près est tenu pour sûr */
const LOIN = 40;      /* au-delà, un lieu ne dit plus rien */
const HOPITAL = 1900;  /* depuis, on meurt souvent loin de chez soi : ce lieu-là ne dit plus où l'on vivait */
const FIANCES = 15;   /* « bientôt mariés » : dans les quinze ans */

/* ------------------------------------------------------------------ distances */

const RADIAN = Math.PI / 180;

/** Distance à vol d'oiseau, en kilomètres. */
export const distance = (a, b) =>
  Math.hypot((b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * RADIAN), b.lat - a.lat) * RADIAN * 6371;

/** « 400 mètres », « 2,5 km », « 14 km ». */
export function longueur(km) {
  if (km < 0.95) return `${Math.max(1, Math.round(km * 10)) * 100} mètres`;
  return `${km < 9.75 ? String(Math.round(km * 2) / 2).replace('.', ',') : Math.round(km)} km`;
}

/** Le temps qu'il faut à pied, à 4,5 km à l'heure : « 35 minutes », « 2 h 15 », sans coupure entre les deux nombres. */
export function marche(km) {
  const minutes = km / 4.5 * 60;
  if (minutes < 57) return `${Math.max(5, Math.round(minutes / 5) * 5)} minutes`;
  const quarts = Math.round(minutes / 15);
  return `${Math.floor(quarts / 4)}\u00a0h${quarts % 4 ? `\u00a0${quarts % 4 * 15}` : ''}`;
}

/** Le plus petit cercle qui contient tous les points : { lat, lon, rayon en km }. */
export function cercle(points) {
  if (!points.length) return null;
  const lat0 = points[0].lat, kx = Math.cos(lat0 * RADIAN) * RADIAN * 6371, ky = RADIAN * 6371;
  const p = points.map(({ lat, lon }) => [lon * kx, lat * ky]);
  const dedans = (c, q) => c && Math.hypot(q[0] - c[0], q[1] - c[1]) <= c[2] + 1e-7;
  const deux = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) / 2];
  const trois = (a, b, c) => {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < 1e-12) return null;
    const [A, B, C] = [a, b, c].map(q => q[0] ** 2 + q[1] ** 2);
    const x = (A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / d, y = (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / d;
    return [x, y, Math.hypot(a[0] - x, a[1] - y)];
  };
  let c = [...p[0], 0];
  for (let i = 1; i < p.length; i++) if (!dedans(c, p[i])) {
    c = [...p[i], 0];
    for (let j = 0; j < i; j++) if (!dedans(c, p[j])) {
      c = deux(p[i], p[j]);
      for (let k = 0; k < j; k++) if (!dedans(c, p[k])) c = trois(p[i], p[j], p[k]) ?? c;
    }
  }
  return { lon: c[0] / kx, lat: c[1] / ky, rayon: c[2] };
}

/* ------------------------------------------------------------------ les lieux de l'arbre */

/**
 * « la Ville Péan, Irodouër, Ille-et-Vilaine, Bretagne, France » : le hameau, s'il est dit, et la commune.
 * On compte depuis la fin : pays, région, département, commune. Les codes postaux ne comptent pas.
 */
export function litLieu(texte) {
  const mots = texte.replace(/^\[(.+?)\]\s*-\s*/, '$1, ').split(',').map(x => x.trim()).filter(x => x && !/^\d+$/.test(x));
  const rang = Math.max(0, mots.length - 4);
  return { hameau: mots.slice(0, rang).join(', '), commune: mots[rang] ?? '' };
}

/** « le Perron » et « Perron » sont un seul hameau : l'article ne compte pas. */
const cle = (nom, commune) => `${nu(nom).replace(/^(?:l|le|la|les) /, '')}|${nu(commune)}`;
const plusProche = (liste, annee) => liste.reduce((m, t) => !m || Math.abs(t.annee - annee) < Math.abs(m.annee - annee) ? t : m, null);
const trie = traces => [...traces].map(([annee, point]) => ({ annee, point })).sort((a, b) => a.annee - b.annee);

export class Presence {
  constructor(donnees) {
    this.donnees = donnees;
    this.points = new Map();
    this.vues = new Map();
    this.vies = new Map();
    this.morts = new Map();
    for (const l of Object.values(donnees.lieux)) {
      this.points.set(cle(l.nom, l.commune), { id: l.id, lieu: l.id, nom: l.nom, commune: l.commune, lat: l.lat, lon: l.lon, maison: l.genre !== 'bourg' });
    }
    /* Un lieu que lieux.json ne connaît pas garde les coordonnées de l'arbre. Un hameau posé sur son bourg n'est pas encore situé. */
    this.bourgs = new Map();
    this.hameaux = new Map();
    const lus = [...donnees.personnes.values()].flatMap(p => [...p.faits, ...p.unions]).filter(f => f.lieu && f.lat !== undefined).map(({ lieu, lat, lon }) => ({ ...litLieu(lieu), ou: { lat, lon } }));
    for (const { hameau, commune, ou } of lus) if (!hameau) this.bourgs.set(nu(commune), ou);
    for (const { hameau, commune, ou } of lus) {
      if (hameau && ![this.bourgs.get(nu(commune)), this.points.get(cle(commune, commune))].some(b => b && distance(b, ou) < 0.05)) this.hameaux.set(cle(hameau, commune), ou);
    }
    this.cites = new Map();
    for (const e of donnees.evenements) if (e.lieu) for (const id of e.personnes ?? []) this.cites.set(id, [...this.cites.get(id) ?? [], e]);
  }

  personne(id) { return this.donnees.personnes.get(id); }

  /** Le point de la carte pour un lieu de l'arbre. `maison` est faux quand on ne sait situer que la commune. Sans coordonnées, pas de `lat`. */
  point({ lieu }) {
    const { hameau, commune } = litLieu(lieu), ici = cle(hameau || commune, commune);
    if (!this.points.has(ici)) {
      const id = nu(hameau ? `${hameau} ${commune}` : commune).replace(/[^a-z0-9]+/g, '-'), ou = this.hameaux.get(ici);
      if (ou) this.points.set(ici, { id, nom: hameau, commune, ...ou, maison: true });
      else if (hameau) this.points.set(ici, this.point({ lieu: commune }));
      else this.points.set(ici, { id, nom: commune, commune, maison: false, ...this.bourgs.get(nu(commune)) });
    }
    return this.points.get(ici);
  }

  /**
   * Les lieux connus d'une personne, dans l'ordre du temps.
   * `fortes` : elle habite là. `faibles` : elle y est passée, pour un mariage par exemple.
   */
  traces(id) {
    if (this.vues.has(id)) return this.vues.get(id);
    const p = this.personne(id), fortes = new Map(), faibles = new Map();
    /* La même année, une maison est plus précise qu'une commune. */
    const note = (ou, annee, point) => { if (!ou.has(annee) || (point.maison && !ou.get(annee).maison)) ou.set(annee, point); };
    for (const f of p.faits) note(fortes, f.annee, this.point(f));
    for (const e of p.enfants.map(e => this.personne(e)).filter(Boolean)) {
      for (const f of e.faits) if (['BIRT', 'BAPM', 'CHR'].includes(f.genre)) note(fortes, f.annee, this.point(f));
      /* On se marie dans la paroisse de la mariée : celle de ses parents. */
      if (e.sexe === 'F') for (const u of e.unions) if (u.annee && u.lieu) note(faibles, u.annee, this.point(u));
    }
    for (const u of p.unions) if (u.annee && u.lieu) note(faibles, u.annee, this.point(u));
    for (const e of this.cites.get(id) ?? []) {
      const l = this.donnees.lieux[e.lieu];
      if (l) note(e.demeure ?? l.genre !== 'bourg' ? fortes : faibles, e.annee, this.points.get(cle(l.nom, l.commune)));
    }
    /* Rien après la mort : une fille peut se marier au pays quand son père n'y est plus. */
    const fin = p.deces?.annee ?? Infinity, t = { fortes: trie(fortes).filter(x => x.annee <= fin), faibles: trie(faibles).filter(x => x.annee <= fin) };
    const [mort, chezSoi] = [t.fortes.at(-1), t.fortes.at(-2)];
    if (fin >= HOPITAL && mort?.annee === fin && chezSoi && mort.point.commune !== chezSoi.point.commune) this.morts.set(id, t.fortes.pop().point);
    this.vues.set(id, t);
    return t;
  }

  /** De quand à quand une personne a vécu. Ce que l'arbre ne dit pas est estimé, et `premiere` et `derniere` bornent ce qui est sûr. */
  vie(id) {
    if (this.vies.has(id)) return this.vies.get(id);
    const p = this.personne(id), { fortes, faibles } = this.traces(id);
    const enfants = p.enfants.map(e => this.personne(e)?.naissance?.annee).filter(Boolean), unions = p.unions.map(u => u.annee).filter(Boolean);
    const vues = [p.naissance?.annee, ...unions, ...enfants, ...[...fortes, ...faibles].map(t => t.annee), p.deces?.annee].filter(Boolean);
    const estime = [...enfants.map(a => a - 28), ...unions.map(a => a - 25), ...(vues.length ? [Math.min(...vues)] : [])];
    const de = p.naissance?.annee ?? (enfants.length || unions.length ? Math.min(...estime) : p.deces ? p.deces.annee - 60 : estime[0]);
    const premiere = Math.min(...vues), derniere = Math.max(...vues);
    const v = de === undefined ? null : { de, a: p.deces?.annee ?? Math.max(derniere, de + VIE), premiere, derniere, foyer: Math.min(...unions, ...enfants, Infinity) };
    this.vies.set(id, v);
    return v;
  }

  vivant(id, annee) {
    const v = this.vie(id);
    return Boolean(v) && annee >= v.de && annee <= v.a;
  }

  /** Le lieu que donnent ses propres dates, chez ses parents (`jeune`) ou une fois à son compte. */
  propre(id, annee, jeune, genre = 'fortes') {
    const v = this.vie(id), depart = v ? Math.min(v.foyer, v.foyer === Infinity ? v.de + ENFANCE : Infinity) : Infinity;
    const siennes = this.traces(id)[genre].filter(t => (t.annee < depart) === jeune);
    const avant = siennes.findLast(t => t.annee <= annee), apres = siennes.find(t => t.annee > annee);
    if (avant && avant.point === apres?.point) return { point: avant.point, sur: true, ecart: 0 };
    const t = plusProche([avant, apres].filter(Boolean), annee), ecart = t && Math.abs(t.annee - annee);
    return t && (ecart <= LOIN || (t === avant && this.morts.has(id))) ? { point: t.point, sur: ecart <= SUR && genre === 'fortes', ecart } : null;
  }

  /** À son compte : ses dates ou celles de son conjoint, les plus proches ; sinon la paroisse d'un mariage ; sinon là où il est né. */
  foyer(id, annee) {
    const p = this.personne(id), eux = [id, ...p.conjoints.filter(c => this.personne(c))];
    const proche = genre => eux.map(x => this.propre(x, annee, false, genre)).filter(Boolean).sort((a, b) => a.ecart - b.ecart)[0];
    return proche('fortes') ?? proche('faibles') ?? this.propre(id, annee, true);
  }

  /**
   * Où vit cette personne, cette année-là ? { point, sur, commune }, ou rien si on ne sait pas.
   * `sur` : ce lieu-là est connu. `commune` : la commune l'est, même si la maison ne l'est pas.
   */
  ou(id, annee) {
    const ici = this.demeure(id, annee);
    if (!ici) return null;
    const commune = ici.sur || this.entoure(id, annee, ici.point.commune);
    return { ...ici, commune, sur: ici.sur || (commune && !ici.point.maison) };
  }

  /** Lui ou son conjoint est-il dans cette commune juste avant et juste après, d'après ses propres dates ? */
  entoure(id, annee, commune) {
    const v = this.vie(id), eux = annee >= v.foyer ? [id, ...this.personne(id).conjoints.filter(c => this.personne(c) && annee >= this.vie(c)?.foyer)] : [id];
    return eux.some(x => {
      const { fortes } = this.traces(x), avant = fortes.findLast(t => t.annee <= annee), apres = fortes.find(t => t.annee >= annee);
      return avant?.point.commune === commune && apres?.point.commune === commune;
    });
  }

  demeure(id, annee) {
    const p = this.personne(id), v = this.vie(id), depart = v.foyer === Infinity ? v.de + ENFANCE : v.foyer;
    const parents = [p.mere, p.pere].filter(x => x && this.personne(x));
    if (annee >= depart) return this.foyer(id, annee) ?? parents.map(x => this.foyer(x, annee)).filter(Boolean).map(x => ({ ...x, sur: false }))[0] ?? null;
    const ici = this.propre(id, annee, true);
    if (ici?.sur) return ici;
    const la = parents.filter(x => this.vivant(x, annee)).map(x => this.foyer(x, annee)).filter(Boolean).sort((a, b) => a.ecart - b.ecart)[0];
    if (la) return { ...la, sur: la.sur && annee - v.de < 15 };
    const bientot = this.propre(id, annee, false);
    return ici ?? (bientot?.ecart <= SUR ? { ...bientot, sur: false } : null);
  }

  /** Toutes les personnes de la liste qui vivent cette année-là : { personne, age, suppose, point, sur }. */
  en(ids, annee) {
    return ids.filter(id => this.vivant(id, annee)).map(id => {
      const p = this.personne(id), v = this.vie(id), ici = this.ou(id, annee);
      return { personne: p, age: p.naissance?.annee ? annee - p.naissance.annee : null, suppose: annee < v.premiere || annee > v.derniere, point: ici?.point ?? null, sur: Boolean(ici?.sur), commune: Boolean(ici?.commune) };
    });
  }

  /** Les couples de la liste qui se marieront dans les quinze ans : { un, autre, annee, km }. */
  fiances(gens, annee) {
    const la = new Map(gens.filter(g => g.point?.lat !== undefined).map(g => [g.personne.id, g]));
    return [...la.values()].filter(g => g.personne.sexe !== 'F').flatMap(un => un.personne.unions
      .filter(u => u.annee > annee && u.annee <= annee + FIANCES && la.has(u.conjoint))
      .map(u => ({ un, autre: la.get(u.conjoint), annee: u.annee, km: distance(un.point, la.get(u.conjoint).point) })))
      .sort((a, b) => a.annee - b.annee);
  }

  /** Sa famille proche : ceux dont il descend et ceux qui descendent de lui, ses frères et sœurs, son conjoint, ses beaux-parents, ses gendres et ses brus. */
  proches(id) {
    const vus = new Set([id]), suit = (x, vers) => vers(this.personne(x)).filter(y => this.personne(y) && !vus.has(y)).forEach(y => { vus.add(y); suit(y, vers); });
    suit(id, q => [q.pere, q.mere]);
    suit(id, q => q.enfants);
    const p = this.personne(id), eux = l => l.map(x => this.personne(x)).filter(Boolean);
    for (const x of [...p.conjoints, ...eux(p.conjoints).flatMap(q => [q.pere, q.mere]), ...eux([p.pere, p.mere]).flatMap(q => q.enfants), ...eux(p.enfants).flatMap(q => q.conjoints)]) vus.add(x);
    return vus;
  }

  /**
   * Qui vivait le plus près de cette personne, sans être de sa famille proche ? Mari et femme ne font qu'un voisin.
   * Pour chacun, les années où ils étaient le plus près : { gens, de, a, km, maison, sur }, du plus proche au plus lointain.
   */
  voisins(id, ids) {
    const v = this.vie(id);
    if (!v) return [];
    const proches = this.proches(id), seuls = ids.filter(x => !proches.has(x)).flatMap(autre => {
      const w = this.vie(autre);
      if (!w || w.a < v.de || w.de > v.a) return [];
      const debut = Math.max(v.de, w.de), fin = Math.min(v.a, w.a);
      const annees = [...new Set([debut, fin, ...[id, autre].flatMap(x => this.traces(x).fortes.map(t => t.annee))].filter(a => a >= debut && a <= fin))].sort((a, b) => a - b);
      /* On ne peut changer de maison qu'à ces dates-là : entre deux d'entre elles, la distance ne bouge pas. */
      const periodes = [];
      for (const annee of annees) {
        const a = this.ou(id, annee), b = this.ou(autre, annee), derniere = periodes.at(-1);
        if (a?.point.lat === undefined || b?.point.lat === undefined) { periodes.push(null); continue; }
        if (derniere?.ici === a.point && derniere.la === b.point) Object.assign(derniere, { a: annee, sur: derniere.sur || (a.sur && b.sur) });
        else periodes.push({ gens: [this.personne(autre)], de: annee, a: annee, km: distance(a.point, b.point), sur: a.sur && b.sur, maison: a.point === b.point && a.point.maison, ici: a.point, la: b.point });
      }
      return periodes.filter(Boolean).sort((a, b) => a.km - b.km || (b.a - b.de) - (a.a - a.de))[0] ?? [];
    });
    const liste = [];
    for (const x of seuls) {
      const autre = liste.find(y => y.gens.length === 1 && y.gens[0].conjoints.includes(x.gens[0].id) && Math.abs(y.km - x.km) < 0.05 && y.de <= x.a && x.de <= y.a);
      if (autre) Object.assign(autre, { gens: [...autre.gens, ...x.gens].sort((a, b) => (a.sexe === 'F') - (b.sexe === 'F')), de: Math.min(autre.de, x.de), a: Math.max(autre.a, x.a), sur: autre.sur || x.sur });
      else liste.push(x);
    }
    return liste.sort((a, b) => Math.round(a.km * 10) - Math.round(b.km * 10) || b.maison - a.maison || b.sur - a.sur || (b.a - b.de) - (a.a - a.de));
  }
}
