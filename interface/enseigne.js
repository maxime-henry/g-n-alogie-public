/* La fiche ouverte prend la couleur de la branche qu'elle montre. */
import { $ } from './outils.js';

/** La branche de la fiche qui s'ouvre, ou rien quand elle se ferme. */
export function explore(branche) {
  for (const suite of ['', '-texte']) branche ? $('#fiche').style.setProperty(`--teinte${suite}`, `var(--${branche.teinte}${suite})`) : $('#fiche').style.removeProperty(`--teinte${suite}`);
}
