/* La règle la plus importante du site : aucune personne vivante n'est montrée ni publiée.
   La page et le script de publication appliquent tous les deux ce fichier. */

/** Sans date de décès, une personne est tenue pour vivante pendant tout ce temps, en années. */
export const PRUDENCE = 110;

/** Année de naissance de chacun : écrite, ou estimée d'après ses proches. */
function naissances(personnes) {
  const annees = new Map();
  for (const p of personnes.values()) {
    const ecrite = p.naissance?.annee ?? (p.deces?.annee ? p.deces.annee - 50 : undefined);
    if (ecrite) annees.set(p.id, ecrite);
  }
  for (let encore = true; encore;) {
    encore = false;
    for (const p of personnes.values()) {
      if (annees.has(p.id)) continue;
      const proches = [
        ...p.enfants.map(id => annees.get(id) - 28),
        ...p.conjoints.map(id => annees.get(id)),
        ...[p.pere, p.mere].map(id => annees.get(id) + 28),
      ].filter(Number.isFinite);
      if (!proches.length) continue;
      annees.set(p.id, Math.max(...proches));
      encore = true;
    }
  }
  return annees;
}

/**
 * Les personnes à ne pas montrer.
 * `vivant: true` ou `vivant: false`, écrit dans personnes.json, l'emporte toujours.
 * Sinon : ni décès connu, ni naissance assez ancienne. Dans le doute, la personne est cachée.
 */
export function vivants(personnes, annee = new Date().getFullYear()) {
  const annees = naissances(personnes);
  return [...personnes.values()].filter(p => {
    if (typeof p.vivant === 'boolean') return p.vivant;
    if (p.deces) return false;
    return !(annees.get(p.id) < annee - PRUDENCE);
  }).map(p => p.id);
}

/** Retire ces personnes, et tous les liens qui mènent à elles. */
export function retire(personnes, ids) {
  const partis = new Set(ids);
  for (const id of partis) personnes.delete(id);
  for (const p of personnes.values()) {
    if (partis.has(p.pere)) delete p.pere;
    if (partis.has(p.mere)) delete p.mere;
    p.enfants = p.enfants.filter(id => !partis.has(id));
    p.conjoints = p.conjoints.filter(id => !partis.has(id));
    p.unions = p.unions.filter(u => !partis.has(u.conjoint));
  }
  return personnes;
}
