/* Le fond de carte : des cartes anciennes, entières ou en carreaux. Elles sont décrites dans donnees/cartes.json. */
import { image } from './outils.js';

const RADIAN = Math.PI / 180, FONDU = 380;
const mercator = lat => Math.log(Math.tan(Math.PI / 4 + lat * RADIAN / 2));
const images = new Map();
let enPlace = null;

/** Une image du fond. Elle se charge une fois, puis la carte se redessine. */
function charge(fichier) {
  let i = images.get(fichier);
  if (!i) {
    i = new Image();
    i.decoding = 'async';
    i.onload = () => { i.prete = true; enPlace?.redessine(); };
    i.src = image(fichier);
    images.set(fichier, i);
  }
  return i;
}

export class Fond {
  /** `zone` : une carte de cartes.json. `redessine` est appelé quand une image arrive. */
  constructor(zone, redessine) {
    Object.assign(this, { zone, redessine, avant: null, courant: zone.fonds.find(f => f.id === zone.fondDepart) ?? zone.fonds[0] });
    enPlace = this;
  }

  /** La place d'un lieu, en pixels de l'image entière. */
  position({ lat, lon }) {
    const { ouest, est, nord, sud, largeur, hauteur } = this.zone;
    return [(lon - ouest) / (est - ouest) * largeur, (mercator(nord) - mercator(lat)) / (mercator(nord) - mercator(sud)) * hauteur];
  }

  contient({ lat, lon }) {
    const { ouest, est, nord, sud } = this.zone;
    return lon > ouest && lon < est && lat > sud && lat < nord;
  }

  /** Combien de pixels de l'image pour un kilomètre. */
  get kilometre() {
    const { ouest, est, nord, sud, largeur } = this.zone;
    return largeur / ((est - ouest) * RADIAN * 6371 * Math.cos((nord + sud) / 2 * RADIAN));
  }

  /** La carte la plus proche d'une année. */
  deLAnnee(annee) { return this.zone.fonds.find(f => !f.avant || annee < f.avant); }

  /** Change de carte, en fondu. Rend faux si rien ne change. */
  choisis(id) {
    const suivant = this.zone.fonds.find(f => f.id === id);
    if (!suivant || suivant === this.courant) return false;
    this.avant = { fond: this.courant, debut: performance.now() };
    this.courant = suivant;
    this.redessine();
    return true;
  }

  peint(crayon, vue, densite, w, h) {
    const part = this.avant ? Math.min(1, (performance.now() - this.avant.debut) / FONDU) : 1;
    if (this.avant) this.peintUn(this.avant.fond, 1, crayon, vue, densite, w, h);
    this.peintUn(this.courant, part, crayon, vue, densite, w, h);
    if (part < 1) this.redessine();
    else this.avant = null;
  }

  /** De près, les carreaux. De loin, ou tant qu'il en manque un, l'image entière. */
  peintUn(f, opacite, crayon, vue, densite, w, h) {
    const { tuiles: [nx, ny], largeur, hauteur } = this.zone, lx = largeur / nx * vue.s, ly = hauteur / ny * vue.s, tuiles = [];
    let toutes = vue.s * densite > 1.3;
    for (let x = 0; toutes && x < nx; x++) for (let y = 0; y < ny; y++) {
      const gauche = vue.x + x * lx, haut = vue.y + y * ly;
      if (gauche > w || haut > h || gauche + lx < 0 || haut + ly < 0) continue;
      const i = charge(f.tuile.replace('{x}', x).replace('{y}', y));
      if (i.prete) tuiles.push([i, gauche, haut, lx + 0.6, ly + 0.6]);
      else toutes = false;
    }
    crayon.globalAlpha = opacite;
    const entiere = charge(f.image);
    if (!toutes && entiere.prete) crayon.drawImage(entiere, vue.x, vue.y, largeur * vue.s, hauteur * vue.s);
    for (const t of tuiles) crayon.drawImage(...t);
    crayon.globalAlpha = 1;
  }
}
