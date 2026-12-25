/* La place de chaque vie sur la frise. Le temps va de gauche à droite. De haut en bas, des bandes : une par commune,
   dans un ordre et avec des écarts qui suivent au mieux les distances de la carte. Une vie est une ligne coupée en tronçons :
   un par commune habitée, et un nouveau au mariage, quand le couple se met côte à côte.
   Autour d'une personne, il ne reste que les communes où elle a vécu, serrées l'une contre l'autre, de la première à la dernière.
   Ce fichier ne dessine rien : tout est compté en rangs et en années. */
import { distance } from './presence.js';

const SOUFFLE = 3;    /* années libres entre deux vies sur le même rang */
const BREF = 2;       /* un passage plus court ne fait pas changer de bande */
const COUPLE = 0.2;   /* mari et femme se rapprochent d'autant, en rangs */
const ALENTOUR = 8;   /* années montrées avant et après la vie choisie */
const AIR = 0.5;      /* entre deux communes d'une même vie, en rangs */
const ETAGE = 1.6;    /* la bande la plus mince autour d'une personne */

/** Une vie : ses tronçons { cle, de, a, morceaux: [{ de, a, sur }] }. `cle` est la commune, vide quand on ne la connaît pas. */
function trace(id, presence, noces) {
  const v = presence.vie(id), ans = [];
  for (let x = v.de; x <= v.a; x++) {
    const ici = presence.ou(id, x), situe = ici?.point.lat !== undefined;
    ans.push({ x, cle: situe ? ici.point.commune : null, sur: situe && ici.commune });
  }
  /* Une année sans lieu prend le lieu connu juste avant, sinon juste après. */
  ans.forEach((a, i) => { a.cle ??= ans[i - 1]?.cle ?? null; });
  ans.findLast((a, i) => { a.cle ??= ans[i + 1]?.cle ?? null; return false; });
  const runs = [];
  for (const { x, cle, sur } of ans) {
    const r = runs.at(-1);
    if (r?.cle === (cle ?? '') && x !== noces) r.a = x;
    else { if (r) r.a = x; runs.push({ id, cle: cle ?? '', de: x, a: x, morceaux: [] }); }
    const t = runs.at(-1), m = t.morceaux.at(-1);
    if (m?.sur === sur) m.a = x + 1;
    else t.morceaux.push({ de: x, a: x + 1, sur });
  }
  for (let i = runs.length - 1; i > 0; i--) if (runs[i].a - runs[i].de < BREF && runs[i].de !== noces) {
    runs[i - 1].a = runs[i].a;
    runs[i - 1].morceaux.push(...runs[i].morceaux);
    runs.splice(i, 1);
  }
  for (const r of runs) r.morceaux = r.morceaux.map(m => ({ ...m, a: Math.min(m.a, r.a) })).filter(m => m.a > m.de);
  runs.at(-1).a = v.a;
  return runs;
}

/** Des positions sur une ligne, en kilomètres, dont les écarts ressemblent le plus aux distances de la carte. */
function aplatis(lieux) {
  const n = lieux.length, d = lieux.map(a => lieux.map(b => distance(a, b))), poids = (i, j) => Math.sqrt(lieux[i].n * lieux[j].n);
  const ecart = x => { let s = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) s += poids(i, j) * (Math.abs(x[i] - x[j]) - d[i][j]) ** 2; return s; };
  let mieux = null;
  for (let angle = 0; angle < 180; angle += 15) {
    const t = angle * Math.PI / 180;
    let x = lieux.map(l => 111 * ((l.lat - lieux[0].lat) * Math.sin(t) + (l.lon - lieux[0].lon) * Math.cos(lieux[0].lat * Math.PI / 180) * Math.cos(t)));
    for (let tour = 0; tour < 60; tour++) x = x.map((xi, i) => {
      let s = 0, p = 0;
      for (let j = 0; j < n; j++) if (j !== i) { s += poids(i, j) * (x[j] + Math.sign(xi - x[j] || i - j) * d[i][j]); p += poids(i, j); }
      return p ? s / p : xi;
    });
    const e = ecart(x);
    if (!mieux || e < mieux.e - 1e-6) mieux = { x, e };
  }
  /* Le nord en haut. */
  const pente = lieux.reduce((s, l, i) => s + l.n * mieux.x[i] * (l.lat - lieux[0].lat), 0) - lieux.reduce((s, l, i) => s + l.n * mieux.x[i], 0) * lieux.reduce((s, l) => s + l.n * (l.lat - lieux[0].lat), 0) / lieux.reduce((s, l) => s + l.n, 0);
  return pente > 0 ? mieux.x.map(v => -v) : mieux.x;
}

export class Lignes {
  constructor(ids, donnees) {
    const { presence, personnes } = this.donnees = donnees;
    this.presence = presence;
    this.ids = ids.filter(id => Number.isFinite(presence.vie(id)?.de)).sort((a, b) => presence.vie(a).de - presence.vie(b).de);
    const connus = new Set(this.ids);

    /* Avec qui, et depuis quand : l'année du mariage, sinon celle du premier enfant. */
    this.couple = new Map();
    for (const id of this.ids) {
      const p = personnes.get(id);
      for (const autre of [...p.unions.map(u => u.conjoint), ...p.conjoints]) {
        if (!connus.has(autre) || this.couple.has(id) || this.couple.has(autre)) continue;
        const [v, w] = [id, autre].map(x => presence.vie(x)), dit = p.unions.find(u => u.conjoint === autre)?.annee;
        const enfants = p.enfants.filter(e => connus.has(e) && personnes.get(autre).enfants.includes(e)).map(e => presence.vie(e).de - 1);
        const annee = Math.max(v.de + 1, w.de + 1, dit ?? Math.min(...enfants, Math.max(v.de, w.de) + 25));
        if (annee < Math.min(v.a, w.a)) for (const [x, y] of [[id, autre], [autre, id]]) this.couple.set(x, { avec: y, annee, dit: dit !== undefined });
      }
    }
    this.troncons = new Map(this.ids.map(id => [id, trace(id, presence, this.couple.get(id)?.annee)]));

    this.lieux = new Map();
    for (const id of this.ids) for (const cle of new Set(this.troncons.get(id).map(t => t.cle))) if (cle) {
      if (!this.lieux.has(cle)) this.lieux.set(cle, { n: 0, ...presence.point({ lieu: cle }) });
      this.lieux.get(cle).n++;
    }
    /* Une commune dont on n'a que des hameaux : l'un d'eux la situe. */
    for (const [cle, l] of this.lieux) if (l.lat === undefined) Object.assign(l, [...presence.points.values()].find(p => p.commune === cle && p.lat !== undefined), { n: l.n });
  }

  /** Le tronçon où se trouve une personne, cette année-là. */
  troncon(id, annee) { return this.troncons.get(id)?.findLast(t => t.de <= annee && annee <= t.a) ?? null; }

  /** La commune où une personne a passé le plus d'années. */
  chezLui(id) {
    const ans = new Map();
    for (const t of this.troncons.get(id)) if (t.cle) ans.set(t.cle, (ans.get(t.cle) ?? 0) + t.a - t.de);
    return [...ans].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  }

  /** Parents, conjoints et enfants, s'ils sont sur la frise. */
  directs(id) {
    const p = this.donnees.personnes.get(id);
    return [p.pere, p.mere, ...p.conjoints, ...p.enfants].filter(x => this.troncons.has(x));
  }

  /**
   * Tout le monde, ou la vie de `centre` : ses communes, ses proches, et derrière eux ceux qui vivaient là en même temps.
   * `tete` : rangs laissés libres en haut de chaque bande pour écrire la commune, quand elle ne tient pas à côté.
   * Rend { rangs: tronçon → hauteur, bandes, hauteur, de, a }.
   */
  range(centre = null, tete = 0) {
    if (!centre) return this.tout ??= this.#range(null, 0);
    return this.#range(centre, tete);
  }

  #range(centre, tete) {
    const { presence, donnees: { personnes } } = this, vie = centre && presence.vie(centre);
    const siennes = centre && [...new Set(this.troncons.get(centre).map(t => t.cle))], famille = centre && new Set([centre, ...this.directs(centre)]);
    const de = vie ? vie.de - ALENTOUR : -Infinity, a = vie ? vie.a + ALENTOUR : Infinity;
    const gens = this.ids.filter(id => !vie || (presence.vie(id).de <= vie.a && presence.vie(id).a >= vie.de));
    const visibles = gens.flatMap(id => this.troncons.get(id)).filter(t => t.a > de && t.de < a && (!centre || siennes.includes(t.cle)))
      .sort((x, y) => (y.id === centre) - (x.id === centre) || x.de - y.de);
    const liste = centre ? visibles.filter(t => famille.has(t.id)) : visibles;
    const bandes = new Map(), pose = new Map();
    const libre = (l, t) => !l || l.every(o => o.id === t.id ? o.a <= t.de || o.de >= t.a : o.a + SOUFFLE <= t.de || o.de >= t.a + SOUFFLE);
    const place = t => {
      if (pose.has(t)) return;
      if (!bandes.has(t.cle)) bandes.set(t.cle, []);
      const b = bandes.get(t.cle), p = personnes.get(t.id), c = this.couple.get(t.id);
      const autre = c && t.de >= c.annee ? this.troncons.get(c.avec).find(o => o.cle === t.cle && !pose.has(o) && o.de >= c.annee && o.de < t.a && o.a > t.de && liste.includes(o)) : null;
      /* On reste où l'on était ; sinon près de son conjoint, sinon de ses parents. */
      const la = (id, x) => { const o = this.troncon(id, x); return o?.cle === t.cle ? pose.get(o) : undefined; };
      const voulu = [la(t.id, t.de - 1), c && la(c.avec, t.de), ...[p.mere, p.pere, ...p.enfants].filter(Boolean).map(x => la(x, t.de)), ...p.enfants.map(e => la(e, presence.vie(e)?.de))].find(x => x !== undefined);
      let mieux = null;
      for (let r = 0; r <= b.length; r++) {
        if (!libre(b[r], t) || (autre && !libre(b[r + 1], autre))) continue;
        const veille = Math.max(-Infinity, ...(b[r] ?? []).filter(o => o.a <= t.de).map(o => o.a));
        const cout = t.id === centre ? r : (voulu === undefined ? Math.min(t.de - veille, 200) / 60 : Math.abs(r - voulu)) + (r === b.length ? 12 : 0) + r * 0.04;
        if (!mieux || cout < mieux.cout) mieux = { r, cout };
      }
      for (const [o, r] of [[t, mieux.r], ...(autre ? [[autre, mieux.r + 1]] : [])]) {
        (b[r] ??= []).push(o);
        pose.set(o, r);
      }
    };
    liste.forEach(place);

    /* L'ordre des bandes, et l'air entre elles. */
    const rangs = new Map(), sorties = [];
    let y = 0;
    const sortie = (cle, haut, ts, km = null) => sorties.push({ cle, y0: y, y1: y + haut, de: Math.min(...ts.map(t => t.de)), a: Math.max(...ts.map(t => t.a)), n: new Set(ts.map(t => t.id)).size, km });
    if (centre) {
      const ici = this.lieux.get(this.chezLui(centre));
      siennes.forEach((cle, i) => {
        if (i) y += AIR;
        const b = bandes.get(cle), haut = tete + Math.max(ETAGE, b.length), marge = (haut - tete - b.length) / 2;
        const foule = visibles.filter(t => t.cle === cle && !famille.has(t.id));
        sortie(cle, haut, [...b.flat(), ...foule], ici && cle ? distance(ici, this.lieux.get(cle)) : null);
        b.forEach((ts, r) => ts.forEach(t => rangs.set(t, y + tete + marge + r)));
        /* Les autres se partagent la hauteur de la bande, sans rien écarter. */
        const etages = [];
        const la = foule.map(t => { let r = etages.findIndex(l => libre(l, t)); if (r < 0) r = etages.push([]) - 1; etages[r].push(t); return r; });
        foule.forEach((t, k) => rangs.set(t, y - 0.5 + (la[k] + 0.5) * haut / etages.length));
        y += haut;
      });
    } else {
      const cles = [...bandes.keys()].filter(Boolean), lieux = [...this.lieux.keys()], x = aplatis([...this.lieux.values()]);
      const position = new Map(lieux.map((c, i) => [c, x[i]]));
      cles.sort((x, y) => position.get(x) - position.get(y));
      [...cles, ...(bandes.has('') ? [''] : [])].forEach((cle, i, l) => {
        if (i) y += cle ? 0.8 + Math.min(4, (position.get(cle) - position.get(l[i - 1])) * 0.35) : 5;
        const b = bandes.get(cle);
        sortie(cle, b.length, b.flat());
        b.forEach((ts, r) => ts.forEach(t => rangs.set(t, y + r + 0.5)));
        y += b.length;
      });
    }
    /* Mari et femme sur deux rangs voisins : ils se rapprochent. */
    const serres = [...rangs].map(([t, h]) => {
      const c = (!centre || famille.has(t.id)) && this.couple.get(t.id), autre = c && t.de >= c.annee && this.troncon(c.avec, t.de), k = autre ? rangs.get(autre) : undefined;
      return [t, k !== undefined && Math.abs(k - h) === 1 ? h + (k - h) * COUPLE : h];
    });
    serres.forEach(([t, h]) => rangs.set(t, h));
    const vies = gens.map(id => presence.vie(id));
    return { centre, rangs, bandes: sorties, hauteur: y, de: Math.min(...vies.map(v => v.de)), a: Math.max(...vies.map(v => v.a)) };
  }
}
