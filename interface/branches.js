/* Les branches : une par arrière-grand-parent, avec ce qu'on en sait. Tout se calcule à partir de l'arbre et des documents.
   site.json peut ajouter une ligne à chacune, dans « branches ». */
import { etat } from './outils.js';
import { ecrit } from './texte.js';
import { personnel, teinte } from './morceaux.js';

const PAS = 50;
const descend = (n, racine) => { while (n > racine) n >>= 1; return n === racine; };

/** Tous les ancêtres d'une case, elle comprise, chacun une fois. */
function dossier(racine) {
  const { famille, donnees } = etat, gens = [...new Set([...famille.cases].filter(([n]) => descend(n, racine)).map(([, p]) => p))], ids = new Set(gens.map(p => p.id));
  const annees = gens.flatMap(p => p.naissance?.annee ?? []), b = famille.branche(racine);
  return {
    b, gens: gens.length, annees, debut: Math.min(...annees),
    actes: donnees.documents.filter(d => d.genre === 'acte' && personnel(d) && d.personnes.some(id => ids.has(id))).length,
    lus: gens.filter(p => p.preuve === 'acte').length,
    recit: donnees.recits.get(b.id),
  };
}

const etatDe = d => d.recit ? 'Racontée' : d.lus > 3 ? 'En partie lue' : 'À fouiller';

export const branches = {
  prepare(section) {
    const { famille, donnees: { site } } = etat, rang = famille.parties.length ? 8 : 4;
    const tous = Array.from({ length: rang }, (_, i) => rang + i).filter(n => famille.cases.has(n)).map(dossier).sort((a, b) => (b.b.id === site.focus) - (a.b.id === site.focus) || Boolean(b.recit) - Boolean(a.recit) || b.lus - a.lus || b.gens - a.gens);
    const de = Math.floor(Math.min(...tous.map(d => d.debut)) / PAS) * PAS, a = Math.max(...tous.flatMap(d => d.annees)), pas = Array.from({ length: Math.floor((a - de) / PAS) + 1 }, (_, i) => de + i * PAS);
    const haut = Math.max(...tous.flatMap(d => pas.map(x => d.annees.filter(y => y >= x && y < x + PAS).length)));
    section.innerHTML = `<div class="page"><h2 class="enseigne">Branches</h2><ul class="dossiers">${tous.map(d => `<li ${teinte(d.b.teinte)}>
        <a class="nom-dossier" href="#b-${d.b.id}">${ecrit(d.b.nom)}</a><span class="etat-dossier">${etatDe(d)}</span>
        <div class="pouls-dossier" role="img" aria-label="Naissances par demi-siècle, de ${de} à ${a}">${pas.map(x => { const n = d.annees.filter(y => y >= x && y < x + PAS).length; return `<i style="--n:${(n / haut).toFixed(3)}" title="${x}-${x + PAS - 1} : ${n}"></i>`; }).join('')}</div>
        <dl><div><dt>Ancêtres</dt><dd>${d.gens}</dd></div><div><dt>Lus dans un acte</dt><dd>${d.lus}</dd></div><div><dt>Remontée</dt><dd>${d.debut}</dd></div></dl>
        ${site.branches?.[d.b.id] ? `<p>${ecrit(site.branches[d.b.id])}</p>` : ''}
        ${d.recit ? `<a class="petit" href="#recit-${d.b.id}">${ecrit(d.recit.court ?? d.recit.titre)}</a>` : ''}</li>`).join('')}</ul></div>`;
    /* Toute la case mène à la branche, pas seulement son nom. */
    section.onclick = e => { if (!e.target.closest('a')) e.target.closest('.dossiers > li')?.querySelector('.nom-dossier').click(); };
  },
};
