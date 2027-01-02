import * as THREE from 'three';
import { creerGendarme, creerHabitant, creerPetiteCarte, creerEquipement, creerCouteau } from './modeles.js';
import * as Blender from './blender.js';
import { CYCLE, FOULEE } from './marche.js';
import { creerVehicule, creerDepart } from './vehicule.js';
import { creerTrajet } from './trajet.js';
import { creerMission } from './mission.js';
import { creerVolant, geneDe } from './volant.js';
import { creerMonde, creerVoitureControlee, VOITURE, obstacles, libre, repousser, HABITANTS, PORTES, LIMITE } from './monde.js';

const $ = id => document.getElementById(id);
const MARCHE = 1.7, PAS_COLLEGUE = 1.9, RATTRAPAGE = 2.5, PORTEE = 6; // mètres par seconde (personne ne court) ; PORTEE : distance où le contrôle est proposé
const FACE = 1.9; // distance entre le joueur et la personne pendant le contrôle
const ECART = 1.45, AVANCE = 2.7;              // position des collègues : côté, avance
// Dispositif de contrôle : les collègues se postent derrière la personne, à ANGLE de l'axe joueur -> personne.
const ANGLE = Math.PI / 3, RAYON = 1.7, AVANCEE = 2 /* mètres de plus vers l'extérieur pour celui de droite */, APPROCHE = 6.8, DEPART = 8;
const tactile = matchMedia('(pointer:coarse)').matches;
const amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

let rendu;
try { rendu = new THREE.WebGLRenderer({ canvas: $('vue'), antialias: true }); }
catch (e) { $('charge').textContent = 'La 3D (WebGL) est désactivée dans ce navigateur'; throw e; }
rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap;
rendu.toneMapping = THREE.NeutralToneMapping;

await Promise.race([document.fonts?.load('800 40px "Barlow Condensed"').catch(() => {}), new Promise(r => setTimeout(r, 2500))]);

await Blender.charger(k => { $('charge').textContent = `Chargement du quartier : ${Math.round(k * 100)} %`; });

/* ---------- Scène ---------- */
const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#bfe2f3', 55, 190);
const camera = new THREE.PerspectiveCamera(62, 1, .1, 420);
const SOLEIL = new THREE.Vector3(30, 62, 30).normalize(), SOLEIL_MENU = new THREE.Vector3(26, 50, -48).normalize() /* visages éclairés */, temps = { value: 0 };
const ciel = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { soleil: { value: SOLEIL }, temps },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 soleil;uniform float temps;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float f(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.78,.89,.95),vec3(.20,.47,.80),pow(smoothstep(0.,.75,y),.62));
      float s=max(dot(v,soleil),0.);c+=vec3(1.,.86,.6)*(pow(s,900.)*1.5+pow(s,24.)*.18);
      if(y>.02){vec2 p=v.xz/(y+.12)*1.5+temps*.004;float q=f(p),o=smoothstep(.48,.78,q)*smoothstep(.02,.22,y);float l=smoothstep(.0,.35,f(p+soleil.xz*.18)-q+.2);c=mix(c,mix(vec3(1.),vec3(.76,.82,.89),l),o*.92);}
      gl_FragColor=vec4(c,1.);}` })); scene.add(ciel);
/** Le ciel éclaire toute la scène (reflets sur les vitres, la carrosserie, les tissus). */
const environnement = (() => {
  const s = new THREE.Scene(), g = new THREE.PMREMGenerator(rendu), sol = new THREE.Mesh(new THREE.CircleGeometry(300, 24), new THREE.MeshBasicMaterial({ color: '#7d7f68' }));
  sol.rotation.x = -Math.PI / 2; sol.position.y = -8; s.add(ciel.clone(), sol); const t = g.fromScene(s, .02, .1, 900).texture; g.dispose(); return t;
})();
const lumieres = s => { s.environment = environnement; s.environmentIntensity = .95; const d = new THREE.DirectionalLight('#fff1d8', 3.1); s.add(d, d.target); return d; };
const soleil = lumieres(scene); soleil.castShadow = true; soleil.shadow.mapSize.setScalar(tactile ? 1536 : 2560);
Object.assign(soleil.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); soleil.shadow.normalBias = .05;
creerMonde(scene);
const voiture = creerVoitureControlee(scene), patrouille = creerVehicule(scene), depart = creerDepart(voiture, VOITURE);
const fumee = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#e6e8ea', transparent: true, depthWrite: false })); scene.add(m); return m; });
/** Point du repère de la voiture (x vers le conducteur, z vers l'avant) -> monde. */
const surVoiture = (x, z) => { const s = Math.sin(VOITURE.angle), c = Math.cos(VOITURE.angle); return [VOITURE.x + x * c + z * s, VOITURE.z - x * s + z * c]; };

/* Place du joueur pendant le contrôle de la voiture : le long de la portière, un peu en arrière de l'occupant,
   pour que son regard fasse ANGLE (60 degrés) avec l'axe de la voiture. cote : +1 conducteur, -1 passager. */
const LE_LONG = 1.5;
function placeJoueur(cote) {
  const [x, z] = surVoiture(cote * LE_LONG, -(LE_LONG - .4) / Math.tan(ANGLE));
  return { x, z, cap: angle(VOITURE.angle + Math.PI - cote * ANGLE) };
}
const marques = [1, -1].map(cote => {
  const m = new THREE.Mesh(new THREE.RingGeometry(.36, .48, 36), new THREE.MeshBasicMaterial({ color: '#2f6fd6', transparent: true, opacity: .85 })), p = placeJoueur(cote);
  m.rotation.x = -Math.PI / 2; m.position.set(p.x, .075, p.z); m.userData.siege = cote; scene.add(m); return m;
});

/** Cadre peint au sol, là où la voiture à contrôler va se garer. */
const cadreArrivee = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.strokeStyle = g.fillStyle = '#ffd21f'; g.lineWidth = 26; g.setLineDash([92, 44]); g.strokeRect(20, 20, 984, 472);
  g.font = '800 104px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('POINT DE', 512, 200); g.fillText('CONTRÔLE', 512, 318);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.9), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); m.position.set(VOITURE.x, .08, VOITURE.z); m.visible = false; scene.add(m);
  const d = document.createElement('canvas'); d.width = 4; d.height = 64; const h = d.getContext('2d'), l = h.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, 'rgba(255,210,31,0)'); l.addColorStop(1, 'rgba(255,210,31,.85)'); h.fillStyle = l; h.fillRect(0, 0, 4, 64); // halo le long du cadre, pour le voir de loin
  const halo = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(d), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  for (const [x, y, w, a] of [[0, 1.4, 5.7, 0], [0, -1.4, 5.7, 0], [2.85, 0, 2.8, 1], [-2.85, 0, 2.8, 1]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.1), halo); p.rotation.set(Math.PI / 2, a * Math.PI / 2, 0); p.position.set(x, y, .55); m.add(p); }
  return m; // lisible depuis la place
})();

/* ---------- Personnages ---------- */
const joueur = { m: creerGendarme({ chef: true, modele: 'chef' }), p: new THREE.Vector3(0, 0, -2 + FACE + MARCHE * 6) /* la première personne est à 6 secondes de marche */, vy: 0, vitesse: 0, cap: 0 }; // cap : direction du corps, indépendante de la caméra
const collegues = [ // cote : +1 = droite du joueur, -1 = gauche
  { cote: 1, m: creerGendarme({ peau: '#8f5d40', cheveux: '#17120f', modele: 'collegue_d' }), lat: ECART, av: AVANCE },
  { cote: -1, m: creerGendarme({ peau: '#efc3a2', cheveux: '#b67a3c', chignon: true, modele: 'collegue_g' }), lat: -ECART, av: AVANCE },
].map(c => ({ ...c, avant: new THREE.Vector3(), vitesse: 0 }));
scene.add(joueur.m, ...collegues.map(c => c.m));
for (const g of collegues) g.p = g.avant;
/* Personnage joué. Le chef (joueur) mène toujours la patrouille ; si le joueur a choisi un autre rôle, le chef avance et parle tout seul.
   moi : gendarme dirigé par les touches et suivi par la caméra (le chef lui-même, ou une fiche liée au collègue g). */
const ROLES = { chef: null, appui: -1, couverture: 1 }; // côté du collègue
let role = 'chef', moi = joueur;
/* Apparence : chaque place (chef, couverture, appui) a son gendarme habituel ; le personnage choisi prend la place du rôle joué, et celui qu'il remplace prend la sienne. */
const PERSOS = ['chef', 'collegue_d', 'collegue_g'], places = [joueur, ...collegues], corps = places.map(q => q.m); let perso = 'chef';
const seconde = () => moi !== joueur, equipe = () => [joueur.p, ...collegues.map(g => g.avant)];
/** Les deux autres gendarmes (seulement s'ils sont assez près, quand on ne joue pas le chef). */
const compagnons = () => equipe().filter(p => p !== moi.p && (!seconde() || Math.hypot(p.x - moi.p.x, p.z - moi.p.z) < 9));
const gens = HABITANTS.map(h => {
  const m = creerHabitant(h.look), photo = portrait(m);
  if (h.siege) { // assis dans la voiture (modèles simples : jambes cachées sous la carrosserie)
    const { os: o, hanche } = m.userData; voiture.m.add(m);
    if (hanche) { m.userData.assis = true; m.position.set(h.siege * .4, .63 - hanche, -.1); } else { m.position.set(h.siege * .4, -.3, 0); o.jambeG.visible = o.jambeD.visible = false; }
  } else { m.position.set(h.x, .05, h.z); m.rotation.y = h.angle; scene.add(m); h.o = { x: h.x, z: h.z, r: .35, h: 0 }; obstacles.push(h.o); }
  const repere = document.createElement('div'); repere.append(document.createElement('span')); $('reperes').append(repere);
  const li = document.createElement('li'); li.textContent = h.lieu;
  return { role: 'Habitant', ...h, m, repere, li, fait: false, geste: 0, photo };
});
/** La photo de la carte est une vraie photo du modèle 3D : elle suivra les modèles Blender. */
function portrait(m, champ = 16) {
  const s = new THREE.Scene(), y = m.userData.taille ? m.userData.taille + .055 : 1.7; s.background = new THREE.Color('#dfe6ea'); lumieres(s).position.set(1, 1.5, 3); s.environmentIntensity = 1;
  s.add(m); m.updateMatrixWorld(true);
  const c = new THREE.PerspectiveCamera(m.userData.taille ? champ : 22, .75, .1, 10); c.position.set(0, y + .02, 1.75); c.lookAt(0, y, 0);
  rendu.setPixelRatio(1); rendu.setSize(360, 480, false); rendu.render(s, c); s.remove(m); return $('vue').toDataURL('image/png');
}

/** Angle du cycle de marche enregistré (voir marche.js) ; p : phase en radians. */
const cycle = (nom, p) => { const c = CYCLE[nom]; let v = c[0]; for (let k = 1; k < 8; k++) v += c[2 * k - 1] * Math.cos(k * p) + c[2 * k] * Math.sin(k * p); return v; };
/** Marche issue d'une capture de mouvement. La cadence suit la vitesse et la longueur du pas : les pieds ne glissent pas. */
function animer(m, v, dt, t, enLair = false) {
  const u = m.userData, o = u.os; u.enLair = enLair; u.style ??= .92 + (m.id * 37 % 17) / 100; // chacun a sa façon de balancer les bras
  const n = u.marche = amorti(u.marche ?? 0, enLair ? 0 : Math.min(1, v / .8), 9, dt), a = u.pas = amorti(u.pas ?? .8, Math.min(1.28, .85 + .2 * v), 5, dt);
  u.phase += dt * 2 * Math.PI * v / (FOULEE * (u.jambe ?? .82) * a); const p = u.phase, k = n * a, souffle = Math.sin(t * 1.8 + m.id);
  const by = cycle('bassinY', p) * k, bz = cycle('bassinZ', p) * k * .4, ty = cycle('busteY', p) * k * .8, tz = cycle('busteZ', p) * k * .4;
  o.bassin?.rotation.set(0, by, bz);
  o.corps.rotation.set((cycle('busteX', p) + .05) * k + souffle * .006, ty - by, tz - bz); o.tete.rotation.z = -tz * .7;
  o.corps.position.y = .92 + (u.jambe ? 0 : Math.abs(Math.cos(p)) * .035 * n) + souffle * .004;
  for (const [c, s, q] of [['G', 1, p], ['D', -1, p + Math.PI]]) {
    const j = o['jambe' + c].rotation, cuisse = cycle('cuisse', q), tibia = cycle('tibia', q), bras = cycle('bras', q), avant = cycle('avant', q), w = k * u.style;
    j.set(enLair ? (s > 0 ? -.7 : .25) : cuisse * k, -by, -s * .085 * n - bz) /* les pieds se posent presque sur la même ligne */; o['genou' + c].rotation.x = enLair ? (s > 0 ? 1 : .7) : Math.max(0, tibia - cuisse) * k;
    u['cheville' + c] = (Math.min(1.15, cycle('pied', q)) - tibia) * a;
    o['bras' + c].rotation.x = (bras - .04) * w * .62; o['bras' + c].rotation.z = s * .02; o['coude' + c].rotation.x = -.02 + (Math.min(0, avant - bras) + .3) * w * .7;
  }
}

/* ---------- Entrées ---------- */
// e.code désigne la position physique : KeyW/A/S/D = ZQSD sur un clavier AZERTY.
let etat = 'menu', lacet = 0, tangage = .1;
let premiere = false, derriere = null, regardLibre = 0; // vue à la première personne ; cap que la caméra doit rejoindre ; instant du dernier regard à la souris
let vueAuto = null; // angle de caméra choisi au début d'un contrôle ; la souris peut le faire tourner, pas l'annuler
const touches = new Set(), stick = { x: 0, y: 0 };
let enPause = false, reprises = []; // menu, réglages ou bilan ouvert pendant la partie : tout s'arrête ; suites de dialogue à relancer
const enPartie = () => etat !== 'menu', jouable = () => enPartie() && !enPause;
/** Réglages conservés d'une visite à l'autre. */
const reglages = { texte: 1, sens: 1, gaucher: false, tuto: false };
try { Object.assign(reglages, JSON.parse(localStorage.getItem('reglages') ?? '{}')); } catch { /* réglages par défaut */ }
addEventListener('keydown', e => {
  if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape' && etat !== 'carte') && enPartie()) { if (ecran) fermerEcran(); else ouvrirMenu(); e.preventDefault(); return; }
  if (ecran === 'reglages' && e.code === 'Escape') { fermerEcran(); return; }
  if (!jouable()) return;
  if (etat === 'trajet') { if (e.code === 'Enter' && !e.repeat && !e.target.closest?.('button')) trajet.finir(); else if (e.code === 'KeyV') changerVue(); else if (e.code === 'KeyM') basculerSon(); return; }
  if (mission.actif && document.body.classList.contains('cine')) { if (e.code === 'Enter' && !e.repeat && !e.target.closest?.('button')) mission.passerScene(); else if (e.code === 'KeyE') passer?.(); else if (e.code === 'KeyV') changerVue(); else if (e.code === 'KeyM') basculerSon(); return; }
  if (e.code === 'Enter' && tuto !== null && !e.target.closest?.('button')) { finirTuto(); return; }
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (etat === 'placement' && clavierPlacement(e)) { e.preventDefault(); return; }
  if (e.repeat) return;
  touches.add(e.code);
  if (mission.actif && ['KeyF', 'KeyT', 'KeyR'].includes(e.code)) return;
  if (e.code === 'KeyF') { ouvrirArmement(); return; }
  if (e.code === 'KeyT') { tirer(); return; }
  const chiffre = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (chiffre) { if (!$('armes').hidden) prendre(ARMES[chiffre[1] - 1]); else if (repondre) repondre(chiffre[1] - 1); else if (etat === 'jeu') allerA(parOrdre[chiffre[1] - 1]); }
  if (e.code === 'KeyM') basculerSon();
  if (e.code === 'KeyV') changerVue();
  if (e.code === 'KeyR' && etat === 'jeu' && dispositif && !tenue) ouvrirPlacement(dispositif.groupe);
  if (e.code === 'KeyC') { volant.actif ? quitterVolant() : prendreVolant(); }
  if (e.code === 'KeyE') { e.preventDefault(); agir(); }
  if (e.code === 'Escape' && etat === 'carte') rendreCarte();
});
addEventListener('keyup', e => touches.delete(e.code)); addEventListener('blur', () => touches.clear());
/** Vue par les yeux du chef. Un contrôle commence toujours par la vue générale prise d'en haut. */
let yeuxPour = null; // pendant un contrôle : la personne pour laquelle le joueur a redemandé la vue FPV
const parLesYeux = () => enCours ? yeuxPour === enCours : premiere;
const tourner = (dx, dy, k) => {
  if (!jouable()) return; k *= reglages.sens; regarde += Math.abs(dx) + Math.abs(dy);
  if (enCours && !parLesYeux()) { if (vueAuto) vueAuto.lacet = angle(vueAuto.lacet - dx * k); return; } // on peut tourner autour de la scène, jamais quitter la vue d'en haut
  vueAuto = derriere = null; regardLibre = performance.now(); lacet = angle(lacet - dx * k); refCap = angle(refCap - dx * k); tangage = Math.min(.95, Math.max(-.35, tangage + dy * k));
};
const verrouiller = () => { try { $('vue').requestPointerLock?.()?.catch?.(() => {}); } catch { /* glisser la souris reste possible */ } };
document.addEventListener('mousemove', e => { if (document.pointerLockElement) tourner(e.movementX, e.movementY, .0024); });
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement && plan) { plan.verrou = true; document.exitPointerLock(); } // la capture arrive parfois après l'ouverture de la carte
  $('aide').hidden = !!document.pointerLockElement || etat !== 'jeu';
});
const doigts = new Map();
$('vue').addEventListener('pointerdown', e => {
  if (!jouable()) return;
  if (document.pointerLockElement) { if (etat === 'trajet' || document.body.classList.contains('cine')) passerScene(); else if (mission.actif) { if (!enCours) agir(); } /* souris capturée : le bouton Passer n'est pas accessible autrement */ else if (etat === 'carte') rendreCarte(); else if (peutConfirmer()) confirmer(); else tirer(); return; }
  if (e.pointerType === 'mouse' && !mission.enquete()) verrouiller(); // pendant l'enquête, la souris reste libre pour montrer un indice
  try { $('vue').setPointerCapture(e.pointerId); } catch { /* sans gravité */ }
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, marche: e.pointerType !== 'mouse' && (reglages.gaucher ? e.clientX > innerWidth * .55 : e.clientX < innerWidth * .45) });
});
$('vue').addEventListener('pointermove', e => {
  const d = doigts.get(e.pointerId); if (!d || document.pointerLockElement) return;
  if (d.marche) { const x = (e.clientX - d.x0) / 50, y = (e.clientY - d.y0) / 50, n = Math.max(1, Math.hypot(x, y)); stick.x = x / n; stick.y = y / n; }
  else tourner(e.clientX - d.x, e.clientY - d.y, .005);
  d.x = e.clientX; d.y = e.clientY;
});
$('vue').addEventListener('pointerup', e => { const d = doigts.get(e.pointerId); if (d && jouable() && mission.enquete() && e.timeStamp - d.t0 < 450 && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 12) mission.toucher(e.clientX, e.clientY); });
for (const n of ['pointerup', 'pointercancel']) $('vue').addEventListener(n, e => { if (doigts.get(e.pointerId)?.marche) stick.x = stick.y = 0; doigts.delete(e.pointerId); });
$('action').onclick = () => agir();
$('fond-carte').onclick = () => rendreCarte();
let mode = 'facile';
function choisirMode(m) {
  mode = m === 'difficile' ? m : 'facile'; for (const n of ['facile', 'difficile']) $(n).setAttribute('aria-pressed', n === mode);
  try { localStorage.setItem('mode', mode); } catch { /* choix non conservé */ }
}
for (const m of ['facile', 'difficile']) $(m).onclick = () => choisirMode(m);
$('jouer').onclick = () => { commencer(mode); if (!tactile) verrouiller(); };
/** Scène jouée en premier : 'controles' (place de la Cité Soleil), 'vif' (15 rue de la Paix) ou 'cambriolage' (8 rue des Lilas). */
const SCENES = ['controles', 'vif', 'cambriolage']; let scenario = 'controles';
function choisirScene(s) { scenario = SCENES.includes(s) ? s : 'controles'; for (const n of SCENES) $('scene-' + n).setAttribute('aria-pressed', n === scenario); try { localStorage.setItem('scene', scenario); } catch { /* choix non conservé */ } }
/* Accueil : 1 = le personnage, 2 = le rôle, 3 = la scène, 4 = le mode (pour les contrôles) et Démarrer.
   Ce qui est choisi reste affiché en haut ; on touche une vignette pour changer, puis on revient où l'on en était. */
const ETAPES = ['perso', 'role', 'scene'], faits = new Set(), ROLE_COURT = { chef: 'Chef de patrouille', appui: 'Appui', couverture: 'Couverture' };
function etapeMenu(n) {
  for (const k of [1, 2, 3, 4]) $('etape-' + k).hidden = n !== k; $('menu').scrollTop = 0; $('recap').hidden = !faits.size;
  const textes = { perso: $('perso-' + perso).textContent.trim(), role: ROLE_COURT[role], scene: $('scene-' + scenario).firstElementChild.textContent };
  ETAPES.forEach((e, i) => { const b = $('change-' + e); b.hidden = !faits.has(e); b.querySelector('b').textContent = textes[e]; b.setAttribute('aria-label', `${textes[e]} : changer`); if (n === i + 1) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  $('change-perso').firstElementChild.src = $('perso-' + perso).firstElementChild.src; const avecMode = scenario === 'controles'; $('choix-mode').hidden = !avecMode; $('mode-titre').textContent = avecMode ? '4. Le mode' : 'Tout est prêt';
  (n === 4 ? $('jouer') : $(ETAPES[n - 1] + '-' + [perso, role, scenario][n - 1])).focus();
}
/** Un choix est fait : on passe au premier qui manque encore, ou au bouton Démarrer. */
function choixFait(e) { faits.add(e); const i = ETAPES.findIndex(k => !faits.has(k)); etapeMenu(i < 0 ? 4 : i + 1); }
ETAPES.forEach((e, i) => { $('change-' + e).onclick = () => etapeMenu(i + 1); });
for (const n of SCENES) $('scene-' + n).onclick = () => { choisirScene(n); choixFait('scene'); };
const NOM_ROLE = { chef: 'Chef de patrouille', appui: 'Gendarme en appui', couverture: 'Gendarme en couverture' };
function choisirPerso(n) {
  perso = PERSOS.includes(n) ? n : 'chef'; for (const k of PERSOS) $('perso-' + k).setAttribute('aria-pressed', k === perso);
  try { localStorage.setItem('perso', perso); } catch { /* choix non conservé */ }
  choisirRole(role);
}
PERSOS.forEach((n, k) => { $('perso-' + n).firstElementChild.src = portrait(corps[k], 22); scene.add(corps[k]); $('perso-' + n).onclick = () => { choisirPerso(n); choixFait('perso'); }; });
function choisirRole(r) {
  const ordre = [...corps], a = PERSOS.indexOf(perso), b = places.indexOf(collegues.find(c => c.cote === ROLES[r]) ?? joueur); [ordre[a], ordre[b]] = [ordre[b], ordre[a]]; places.forEach((q, k) => { q.m = ordre[k]; });
  prendreRole(r);
}
/** Donne ce rôle à l'utilisateur, sans changer qui est à quelle place. */
function prendreRole(r) {
  role = r in ROLES ? r : 'chef'; const g = collegues.find(c => c.cote === ROLES[role]);
  moi = g ? { g, m: g.m, p: g.avant, vy: 0, vitesse: 0, cap: 0 } : joueur; for (const n in enMain) moi.m.userData.os.mainD.add(enMain[n]);
  for (const n in ROLES) $('role-' + n).setAttribute('aria-pressed', n === role);
  $('facile').lastElementChild.textContent = g ? 'Un anneau jaune te montre où te placer. Arrête-toi, puis confirme que tu es en place.' : 'Les autres gendarmes se placent automatiquement.';
  $('difficile').lastElementChild.textContent = g ? 'Tu choisis ta place sans aide. Arrête-toi, puis confirme que tu es en place.' : 'Avant chaque contrôle, tu places les trois gendarmes sur une carte, chef de patrouille compris.';
  try { localStorage.setItem('role', role); } catch { /* choix non conservé */ }
}
for (const n in ROLES) $('role-' + n).onclick = () => { choisirRole(n); choixFait('role'); };
const placeDe = r => collegues.find(c => c.cote === ROLES[r]) ?? joueur;
/** En pleine patrouille : l'utilisateur incarne un autre gendarme, là où il se trouve. Rien d'autre ne change, la scène continue. */
function incarner(r) {
  if (!enPartie() || r === role || !(r in ROLES)) return; fermerArmes(); prendre(null); moi.arme = 0; moi.vx = moi.vz = moi.vy = moi.p.y = 0; if (role === 'chef') joueur.vitesse = 0;
  prendreRole(r); perso = PERSOS[corps.indexOf(moi.m)]; for (const n of PERSOS) $('perso-' + n).setAttribute('aria-pressed', n === perso); try { localStorage.setItem('perso', perso); } catch { /* choix non conservé */ }
  if (moi.g) { moi.cap = angle((moi.g.cap ?? 0) - Math.PI); moi.vitesse = moi.g.vitesse; } for (const q of places) q.m.visible = true;
  if (plan) { clearTimeout(plan.retour); clearTimeout(plan.minuteur); plan = null; $('placement').hidden = true; etat = 'jeu'; }
  conduite = { ...REPOS, attente: .8 }; dispositif = null; $('replacer').hidden = true; riposte.h = null; riposte.t = 0; gene = degagement = 0; touches.clear(); stick.x = stick.y = 0; refTouche = ''; approche = capVoulu = derriere = null; biais = 0; foyer.p = null;
  if (seconde()) autoReponse?.(); // le chef répond désormais lui-même
  if (etat === 'volant') volant.incarner(moi.m); else if (mission.actif) mission.incarner();
  else if (etat === 'jeu') { dire(); controle = marcheAuto = vueAuto = null; lacet = refCap = moi.cap; tangage = premiere ? 0 : .1; }
  else if (enCours && parLesYeux()) lacet = role === 'couverture' ? moi.cap : versPersonne(enCours);
}
const trajet = creerTrajet({ patrouille, scene, camera, animer, voile: $('voile'), places: () => places, moi: () => moi.m, premiere: () => premiere, regard: () => ({ lacet, tangage }) });
let raccord = null; // dernière image du trajet : la caméra du jeu la rejoint en douceur
/** La patrouille est à pied sur la place : le jeu commence. */
function arriver(naturel, retour = false) {
  $('passer-trajet').hidden = true; passer?.(); dire(); raccord = premiere || !naturel ? null : { p: camera.position.clone(), q: camera.quaternion.clone(), t: 0 }; lacet = refCap = 0; tangage = premiere ? 0 : .1; touches.clear(); stick.x = stick.y = 0; if (!retour) duree = 0;
  etat = 'jeu'; $('aide').hidden = !!document.pointerLockElement; if (!reglages.tuto && !retour) lancerTuto();
}
/* ---------- Conduite de la voiture de gendarmerie ---------- */
const volant = creerVolant({ patrouille, scene, camera, animer, premiere: () => premiere, regard: () => ({ lacet, tangage }), choc: k => { bruit(.18, 110, 1.6 * k + .4); bruit(.08, 900, .7 * k); } });
/** Commandes au volant ; la caméra revient derrière la voiture quand on ne tourne plus le regard. */
function commandes(dt, cap) {
  const k = (...c) => c.some(i => touches.has(i)) ? 1 : 0; const but = angle(cap - Math.PI); if (premiere || performance.now() - regardLibre > 900) { lacet = refCap = angle(lacet + angle(but - lacet) * (1 - Math.exp(-(premiere ? 14 : 3.2) * dt))); tangage += ((premiere ? 0 : .1) - tangage) * (1 - Math.exp(-3 * dt)); }
  return { x: Math.max(-1, Math.min(1, k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x)), y: Math.max(-1, Math.min(1, k('KeyS', 'ArrowDown', 'Space') - k('KeyW', 'ArrowUp') + stick.y)) };
}
const passagerAssis = () => gens.find(h => h.statut === 'assis');
/** Sur la place : on prend le volant entre deux contrôles, quand personne n'est à conduire à la voiture. */
const tranquille = () => etat === 'jeu' && !tenue && moi.p.y === 0 && !enCours && !marcheAuto && !collegues.some(g => g.tient || g.mission || g.route) && !gens.some(h => h.menace && !h.statut || ['sol', 'leve', 'tenu', 'monte'].includes(h.statut)) && patrouille.etat !== 'roule';
const peutPrendreVolant = () => mission.actif ? mission.peutConduire() : tranquille() && volant.pres(moi.p);
const LIBRE_PLACE = (x, z) => x > LIMITE.x0 + .5 && x < LIMITE.x1 - .5 && z > LIMITE.z0 + .5 && z < LIMITE.z1 - .5 && libre(x, z, .4);
function prendreVolant() {
  if (!peutPrendreVolant()) return; if (mission.actif) { mission.conduire(); return; }
  fermerArmes(); prendre(null); if (tuto !== null) finirTuto(); dire(); voulu = vueAuto = derriere = dispositif = null; conduite = { ...REPOS }; $('replacer').hidden = true; etat = 'volant';
  const fixes = obstacles.filter(o => !patrouille.ronds.includes(o)); volant.monter(places.map(q => ({ m: q.m, joue: q.m === moi.m })), passagerAssis()?.siegeArriere ?? 0, { gene: geneDe(LIMITE, fixes), libre: LIBRE_PLACE, pietons: () => gens.filter(h => !h.siege && h.statut !== 'parti' && h.statut !== 'assis'), max: 9 });
  lacet = refCap = angle(patrouille.cap - Math.PI); bruit(.16, 170, 1);
}
/** La voiture s'arrête, puis tout le monde descend. */
function quitterVolant() {
  if (!volant.actif) return; volant.arret = true;
}
function descendreVolant() {
  if (!volant.arret || Math.abs(patrouille.vitesse) > .01) return;
  if (mission.actif) { if (!mission.surLeVolant()) return; if (!mission.quitterVolant()) pasLaPlace(); return; }
  const P = volant.descendre(); if (!P) { pasLaPlace(); return; }
  places.forEach((q, i) => { const p = P[i]; q.p.set(p.x, 0, p.z); q.vitesse = 0; q.m.position.set(p.x, .05, p.z); q.m.rotation.set(0, p.cap, 0); }); const j = places.findIndex(q => q.m === moi.m); moi.p.set(P[j].x, 0, P[j].z); moi.vx = moi.vz = moi.vy = moi.vitesse = 0; moi.cap = P[j].cap; joueur.cap = P[0].cap; lacet = formation = refCap = premiere ? angle(P[j].cap + Math.PI) : lacet;
  recul = 1; touches.clear(); stick.x = stick.y = 0; refTouche = ''; etat = 'jeu'; bruit(.16, 170, 1);
}
function pasLaPlace() { volant.arret = false; dire('Vous', 'Pas la place de descendre ici : avance un peu.'); const j = jeton; setTimeout(() => { if (j === jeton && !passer) dire(); }, 2600); }
$('conduire').onclick = () => { $('conduire').blur(); volant.actif ? quitterVolant() : prendreVolant(); };
const mission = creerMission({
  volant, commandes, tactile, seconde: () => seconde(),
  scene, camera, patrouille, animer, voile: $('voile'), passer: $('passer-trajet'), MARCHE, sonRadio,
  replique: (...a) => replique(...a), dire: (...a) => dire(...a), get CORG() { return CORG; }, menottes: () => { for (const d of [0, .07, .14, .4, .47]) bruit(.03, 4200, .7, d); return creerEquipement('menottes'); }, pause: s => pause(s), choisir: (...a) => choisir(...a), erreur: (...a) => erreur(...a),
  places: () => places, moi: () => moi.m, premiere: () => premiere, regard: () => ({ lacet, tangage }), etat: e => { etat = e; }, taire: () => { passer?.(); dire(); },
  prise: () => gens.find(h => h.statut === 'assis'), libererPrise: () => { for (const h of gens) if (h.statut === 'assis') { h.statut = 'parti'; h.m.visible = false; if (h.fers) h.fers.visible = false; } },
  portrait: m => { const p = portrait(m); taille(); return p; }, petite: () => petites.identite, montrerCarte: (carte, photo) => suite(new Promise(r => { if (document.pointerLockElement) document.exitPointerLock(); dire(); carteRendue = r; afficherCarte('identite', carte, photo); })),
  sonSonnette, sonPorte: () => { bruit(.05, 1500, .5); bruit(.3, 320, .35, .08); },
  riverains: () => gens.filter(h => !h.siege && !emmene(h)).map(h => ({ x: h.x, z: h.z, r: 1 })),
  /** Commandes du joueur, et cap qui sert de repère. */
  entree: dt => {
    const k = (...c) => c.some(i => touches.has(i)) ? 1 : 0; let x = k('KeyD') - k('KeyA') + stick.x, y = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + stick.y; const f = (k('ArrowLeft') - k('ArrowRight')) * 2.2 * dt; if (f) { lacet = angle(lacet + f); refCap = angle(refCap + f); derriere = null; regardLibre = performance.now(); }
    const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } let repere = premiere ? lacet : reference(x, y, n); if (!x && y < 0 && !stick.y) repere = refCap = lacet; // tout droit : on va où l'on regarde
    if (derriere !== null && !premiere && performance.now() - regardLibre > 1200) { const m = ((stick.x || stick.y) && !demiTour ? .9 : 9) * dt; lacet = angle(lacet + Math.max(-m, Math.min(m, angle(derriere - lacet) * (1 - Math.exp(-2.6 * dt))))); tangage += (.08 - tangage) * (1 - Math.exp(-2.4 * dt)); }
    return { x, y, n, repere };
  },
  derriere: c => { derriere = c; }, orienter: (c, baisse = 0) => { if (c !== null) lacet = refCap = c; else lacet = refCap = -Math.PI / 2; refTouche = ''; derriere = null; tangage = premiere ? baisse : .08; stick.x = stick.y = 0; touches.clear(); },
  enchaine: () => scenario === 'controles', // patrouille complète : les contrôles, la VIF, puis le cambriolage
  bilan: () => { faireBilan(); montrer('bilan'); },
});
/** Un appel radio : souffle court puis bip. */
function sonRadio() { bruit(.16, 2400, .35); bruit(.05, 1200, .6, .18); bruit(.1, 2600, .22, .24); }
/** Message du centre opérationnel, écouté pendant le trajet. */
async function appelControles() {
  const ici = () => etat === 'trajet'; await pause(.6); if (!ici()) return; sonRadio(); await replique(CORG, 'CORG à patrouille : rendez-vous place de la Cité Soleil pour réaliser des contrôles.');
  if (!ici()) return; await replique('Vous', 'Reçu CORG, on se rend place de la Cité Soleil.'); if (ici()) dire();
}
/** La cité est vide pendant l'intervention pour VIF jouée seule. */
function viderQuartier() { for (const g of gens) { g.fait = true; g.statut = 'parti'; g.m.visible = false; if (g.o) g.o.x = g.o.z = 1e4; } depart.disparaitre(); majObjectifs(); bilanVu = true; }
/** Les contrôles sont finis : la patrouille repart en voiture. debut : 'appel' (appel du CORG), 'place' (devant l'immeuble), sinon la brigade. */
function lancerMission(debut, retour) {
  fermerArmes(); prendre(null); cible = enCours = controle = dispositif = tenue = voulu = vueAuto = derriere = marcheAuto = null; conduite = { ...REPOS }; touches.clear(); stick.x = stick.y = 0; $('replacer').hidden = true; if (tuto !== null) finirTuto(); dire();
  etat = 'mission'; $('aide').hidden = true; lacet = 0; tangage = 0; if (debut === 'appel') mission.appeler(scenario); else if (debut) mission.reprendre(retour || scenario); else mission.lancer(retour);
}
const libellePasser = $('passer-trajet').lastElementChild; $('passer-trajet').onclick = () => { $('passer-trajet').blur(); passerScene(); };
const passerScene = () => mission.actif ? mission.passerScene() : trajet.finir();
function commencer(m, enVoiture = true) {
  choisirMode(m); etat = 'jeu'; $('menu').hidden = true; $('hud').hidden = $('coin').hidden = false; $('aide').hidden = !!document.pointerLockElement; document.activeElement?.blur(); ouvrirSon();
  if (enVoiture && scenario !== 'controles') { viderQuartier(); lancerMission('appel'); }
  else if (enVoiture) { etat = 'trajet'; lacet = tangage = 0; raccord = null; $('aide').hidden = true; $('passer-trajet').hidden = false; trajet.lancer(arriver); appelControles(); }
  else if (!reglages.tuto) lancerTuto();
}

/* ---------- Son ---------- */
let audio = null, sonActif = true;
function ouvrirSon() {
  if (audio) { audio.resume?.().catch(() => {}); return; }
  const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return;
  try {
    audio = new AC();
  } catch { audio = null; }
}
function sonErreur() {
  if (!audio || !sonActif) return;
  [[210, 0, .22], [140, .26, .5]].forEach(([f, debut, duree]) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + debut; o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(.16, t); g.gain.setValueAtTime(.16, t + duree - .04); g.gain.linearRampToValueAtTime(0, t + duree); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + duree);
  });
}
/** Le CORG parle avec la voix française de l'appareil, s'il en a une ; le texte reste affiché. */
const voix = window.speechSynthesis, seTaire = () => { try { voix?.cancel(); } catch { /* pas de voix */ } };
try { voix?.getVoices(); } catch { /* pas de voix */ }
function parler(texte) {
  if (!sonActif || !voix) return;
  try { const v = voix.getVoices().find(x => /^fr/i.test(x.lang)); if (!v) return; const u = new SpeechSynthesisUtterance(texte.replace('CORG', 'Corgue')); u.voice = v; u.lang = v.lang; u.rate = 1.1; seTaire(); voix.speak(u); } catch { /* pas de voix */ }
}
function basculerSon() { sonActif = !sonActif; if (!sonActif) seTaire(); $('son').textContent = sonActif ? 'Son activé' : 'Son coupé'; $('son').setAttribute('aria-pressed', sonActif); if (enPartie()) ouvrirSon(); }
/** Première ou troisième personne : au menu, avec le bouton du jeu ou la touche V. */
function changerVue(v = !parLesYeux()) {
  premiere = v; derriere = null; refTouche = '';
  if (enCours) { // en plein contrôle : par ses yeux, ou retour à la vue générale
    if (v !== parLesYeux()) { yeuxPour = v ? enCours : null; if (v) { vueAuto = null; lacet = role === 'couverture' ? moi.cap : versPersonne(enCours); tangage = .16; } else vueAuto = choisirVue(etat === 'interpellation' && enCours.statut === 'monte' ? { x: patrouille.x, z: patrouille.z, statut: 'voiture' } : enCours); }
  } else if (volant.actif) { lacet = angle(patrouille.cap - Math.PI); tangage = premiere ? 0 : .1; }
  else if (mission.actif || etat === 'trajet') { if (etat === 'trajet' || mission.phase !== 'libre') lacet = 0; tangage = premiere ? 0 : .08; }
  else { lacet = enPartie() ? moi.cap : lacet; tangage = premiere ? 0 : .1; vueAuto = null; }
  $('vue-1').setAttribute('aria-pressed', premiere); $('vue-3').setAttribute('aria-pressed', !premiere);
  try { localStorage.setItem('vue', premiere ? '1' : '3'); } catch { /* réglage non conservé */ }
}
$('changer-vue').onclick = () => { $('changer-vue').blur(); changerVue(); };
$('vue-1').onclick = () => changerVue(true); $('vue-3').onclick = () => changerVue(false);
$('son').onclick = basculerSon;
for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { if (jouable()) ouvrirSon(); });

/* ---------- Dialogues ---------- */
let voulu = null; // personne choisie avec les boutons de la liste
let cible = null, enCours = null, vol = null, passer = null, repondre = null, fautes = 0, journal = []; // journal : erreurs commises, pour le bilan
let jeton = 0; // change quand un contrôle est interrompu : la suite du dialogue en cours est alors abandonnée
const suite = p => { const j = jeton; return p.then(async v => { while (enPause && j === jeton) await new Promise(r => reprises.push(r)); return j === jeton ? v : new Promise(() => {}); }); };
const pause = s => suite(new Promise(r => setTimeout(r, s * 1000)));
const insecable = t => t.replace(/ ([:;?!])/g, '\u00a0$1');
const CORG = 'CORG (appel radio)';
function dire(qui, texte) { $('dialogue').classList.toggle('radio', qui === CORG); if (qui === 'Vous' && seconde()) qui = 'Chef de patrouille'; else if (qui === 'Moi') qui = 'Vous'; $('dialogue').hidden = !texte; if (texte) { $('dialogue').children[0].textContent = qui; $('dialogue').children[1].textContent = insecable(texte); } }
/** Affiche une réplique le temps de la lire ; E passe à la suite. */
function replique(qui, texte) {
  dire(qui, texte); const radio = qui === CORG; if (radio) parler(texte);
  return suite(new Promise(r => { const fin = () => { clearTimeout(m); if (radio) seTaire(); if (passer === fin) passer = null; r(); }, m = setTimeout(fin, 900 + texte.length * (radio ? 68 : 42)); passer = fin; }));
}
/** Pose une question au joueur. options : [[valeur, texte affiché], …] ; clic ou touches 1, 2, 3. */
let autoReponse = null;
function choisir(qui, question, options, pourTous = false) {
  const v = options.map(o => o[0]), bon = v.includes('non') ? 'non' : v.includes(false) ? false : v.includes('entrer') ? 'entrer' : v.includes('signalement') ? 'signalement' : v[0];
  if (seconde() && !pourTous) { return replique(qui, question).then(() => bon); } // le chef répond lui-même, correctement
  dire(qui, question);
  const verrou = !!document.pointerLockElement;
  return suite(new Promise(r => {
    autoReponse = pourTous ? null : () => repondre?.(v.indexOf(bon));
    repondre = i => { if (!options[i]) return; repondre = autoReponse = null; $('choix').replaceChildren(); if (verrou) verrouiller(); r(options[i][0]); };
    if (verrou) document.exitPointerLock();
    $('aide').hidden = true;
    $('choix').replaceChildren(...options.map(([, texte], i) => {
      const b = document.createElement('button'), k = document.createElement('kbd'), t = document.createElement('span');
      k.textContent = i + 1; t.textContent = texte; b.append(k, t); b.onclick = () => repondre?.(i); return b;
    }));
  }));
}
function agir() {
  if (etat === 'carte') rendreCarte(); else if (etat === 'erreur') fermerErreur?.();
  else if (passer) passer(); else if (mission.actif) mission.agir(); else if (etat === 'jeu' && auSol()) interpeller(); else if (etat === 'jeu' && aEmbarquer()) faireMonter(); else if (peutConfirmer()) confirmer(); else if (!cible && peutEmmener()) emmener(); else if (etat === 'jeu' && cible && !(cible.menace && role === 'couverture')) { if (!cible.menace) demander(cible); else if (arme === 'taser') tirer(); else if (seconde()) prendre('taser'); else ordonnerTir(cible); }
}
let fermerErreur = null;
function erreur(texte, lieu) {
  etat = 'erreur'; fautes++; journal.push({ h: enCours ?? { lieu }, texte }); $('fautes').hidden = false; $('fautes').textContent = `Erreurs : ${fautes}`;
  $('e-texte').textContent = insecable(texte); $('erreur').hidden = false; dire(); sonErreur(); if (document.pointerLockElement) document.exitPointerLock(); $('compris').focus();
  return new Promise(r => fermerErreur = () => { fermerErreur = null; $('erreur').hidden = true; etat = 'dialogue'; r(); });
}
$('compris').onclick = () => fermerErreur?.();

/* ---------- Motifs ---------- */
const MOTIFS = { // bouton, puis phrase du gendarme
  procureur: ['Réquisitions du procureur', "C'est un contrôle d'identité, sur réquisitions du procureur de la République."],
  ordre: ["Prévention d'une atteinte à l'ordre public", "C'est un contrôle d'identité, pour prévenir une atteinte à l'ordre public dans le quartier."],
  infraction: ["Soupçon d'une infraction", "C'est un contrôle d'identité : nous avons des raisons de penser qu'une infraction a été commise."],
};
const ROUTE = ['Contrôle routier', "C'est un contrôle routier."];
async function donnerMotif(h, question, route) {
  const m = await choisir(h.role, question, [...(route ? [['route', ROUTE[0]]] : []), ...Object.entries(MOTIFS).map(([k, v]) => [k, v[0]])]);
  if (h.siege) voiture.motif = m;
  await replique('Vous', m === 'route' ? ROUTE[1] : MOTIFS[m][1]); return m;
}

/* ---------- Documents ---------- */
/** Faux code-barres : des barres tirées au hasard à partir du numéro, sans aucune donnée ni norme réelle. */
function codeBarres(num) {
  let r = 7, x = 6, barres = ''; for (const c of num) r = (r * 31 + c.charCodeAt(0)) % 2147483647;
  const alea = n => (r = r * 16807 % 2147483647) % n + 1;
  while (x < 290) { const l = alea(3); barres += `<rect x="${x}" y="3" width="${l}" height="24"/>`; x += l + alea(3); }
  $('c-barres').setAttribute('viewBox', `0 0 ${x + 4} 30`); $('c-barres').innerHTML = barres;
}
const DOCS = {
  identite: { titre: "Carte d'identité", champs: c => [['Nom', c.nom, 1], ['Prénoms', c.prenoms, 1], ['Sexe', c.sexe], ['Nationalité', c.nat], ['Naissance', c.date], ['Lieu', c.lieu], ['N° du document', c.num], ['Expiration', c.exp]] },
  permis: { titre: 'Permis de conduire', champs: c => [['Nom', c.nom, 1], ['Prénoms', c.prenoms, 1], ['Naissance', c.date], ['Lieu', c.lieu], ['Catégorie', 'B'], ['N° du permis', 'P-' + c.num], ['Expiration', c.exp]] },
  vitale: { titre: 'Carte vitale', champs: c => [['Nom', c.nom, 1], ['Prénoms', c.prenoms, 1], ['N° fictif', 'V-' + c.num, 1]] },
};
const petites = { identite: creerPetiteCarte("CARTE D'IDENTITÉ", '#dcecf6'), permis: creerPetiteCarte('PERMIS', '#f3cfd8'), vitale: creerPetiteCarte('CARTE VITALE', '#cfe8b8') };
for (const k in petites) { petites[k].visible = false; scene.add(petites[k]); }
let petite = petites.identite;
async function remettre(h, type) {
  h.bilan = { identite: "Carte d'identité présentée", permis: 'Permis de conduire présenté', vitale: 'Carte vitale acceptée' }[type];
  petite = petites[type]; h.tend = true; await pause(.5); petite.visible = true; await pause(.9);
  vol = { t: 0, de: petite.position.clone() }; await pause(.5);
  if (seconde()) await pause(1.6); // le chef lit le document qu'il a en main
  petite.visible = false; vol = null; h.tend = false; dire(); if (seconde()) return terminer(h, 'Merci, tout est en ordre. Bonne journée !');
  afficherCarte(type, h.carte, h.photo);
}
let carteRendue = null; // suite à donner quand le document est montré pendant une intervention
function afficherCarte(type, carte, photo) {
  $('carte').className = type; $('c-titre').textContent = DOCS[type].titre;
  $('c-champs').replaceChildren(...DOCS[type].champs(carte).map(([l, v, large]) => {
    const d = document.createElement('div'), t = document.createElement('dt'), x = document.createElement('dd'); if (large) d.className = 'large'; t.textContent = l; x.textContent = v; d.append(t, x); return d;
  }));
  codeBarres(carte.num); $('c-photo').src = photo; $('fond-carte').hidden = false; etat = 'carte';
}

/* ---------- Déroulé d'un contrôle ---------- */
let marcheAuto = null;
/** Le joueur marche jusqu'à sa place le long de la voiture, puis se tourne à 60 degrés vers l'occupant. */
const allerEnPlace = h => suite(new Promise(r => { const fin = () => { clearTimeout(m); if (marcheAuto?.fin === fin) marcheAuto = null; r(); }, m = setTimeout(fin, 10000); marcheAuto = { ...(placeChef(h) ?? (h.siege ? placeJoueur(h.siege) : devant(h))), fin }; }));
/** À pied : le joueur s'approche à FACE mètres de la personne, en ligne droite s'il le peut. */
function devant(h) {
  const a = Math.atan2(joueur.p.x - h.x, joueur.p.z - h.z);
  for (const e of [0, .3, -.3, .6, -.6, 1, -1, 1.5, -1.5]) { const x = h.x + Math.sin(a + e) * FACE, z = h.z + Math.cos(a + e) * FACE; if (libre(x, z, .4)) return { x, z, cap: a + e }; }
  return { x: joueur.p.x, z: joueur.p.z, cap: a };
}
async function demander(h) {
  fermerArmes(); etat = 'dialogue'; enCours = h; dire(); vueAuto = choisirVue(h);
  if (h.siege || placeChef(h) || Math.hypot(joueur.p.x - h.x, joueur.p.z - h.z) > FACE + .4) await allerEnPlace(h);
  if (h.siege === -1) return controlerPassager(h);
  if (h.siege === 1) {
    await replique('Vous', 'Bonjour, gendarmerie nationale. Je vais procéder à un contrôle.');
    if (await donnerMotif(h, "Bonjour. C'est pour quel motif ?", true) === 'route') {
      await replique('Vous', 'Votre permis de conduire, s\'il vous plaît.'); dire(h.role, 'Oui, tenez.'); return remettre(h, 'permis');
    }
  } else {
    await replique('Vous', "Bonjour, gendarmerie nationale. Votre carte d'identité, s'il vous plaît.");
    await donnerMotif(h, "Bonjour. Quel est le motif de ce contrôle d'identité ?", false);
    if (h.couteau) return sortirCouteau(h);
  }
  return demanderIdentite(h);
}
/** La personne propose sa carte vitale : le joueur accepte ou refuse. */
async function demanderIdentite(h) {
  if (h.siege) await replique('Vous', "Votre carte d'identité, s'il vous plaît.");
  const oui = await choisir(h.role, "D'accord. Est-ce que je peux vous montrer ma carte vitale ?", [[true, 'Oui'], [false, 'Non']]);
  await replique('Vous', oui ? 'Oui, montrez-moi votre carte vitale.' : "Non, je souhaite voir votre carte d'identité.");
  dire(h.role, 'Très bien, la voici.'); return remettre(h, oui ? 'vitale' : 'identite');
}
async function controlerPassager(h) {
  await replique('Vous', 'Bonjour, gendarmerie nationale.');
  let motif = voiture.motif, question = "Vous parlez d'un contrôle routier. Ça me concerne aussi ?";
  if (motif !== 'route') motif = await donnerMotif(h, "Bonjour. C'est pour quel motif ?", true);
  while (motif === 'route') {
    const r = await choisir(h.role, question, [['demande', "Oui, votre carte d'identité, s'il vous plaît"], ['non', 'Non, seul le conducteur est concerné'], ['autre', "Pour vous, c'est un contrôle d'identité"]]);
    if (r === 'demande') {
      await erreur("Tu as annoncé un contrôle routier : il vise le conducteur. Il ne permet pas, à lui seul, de demander sa carte d'identité au passager. Pour la demander, il faut un motif de contrôle d'identité.");
      question = 'Alors, ça me concerne ou pas ?';
    } else if (r === 'non') { h.bilan = 'Non concerné par le contrôle routier'; await replique('Vous', 'Non, seul le conducteur est concerné.'); return terminer(h, 'Merci de votre patience. Bonne journée !'); }
    else motif = await donnerMotif(h, "D'accord. Et pour quel motif ?", false);
  }
  return demanderIdentite(h);
}
function rendreCarte() { if (etat !== 'carte') return; $('fond-carte').hidden = true; if (carteRendue) { const f = carteRendue; carteRendue = null; etat = 'mission'; f(); return; } return terminer(enCours, 'Merci, tout est en ordre. Bonne journée !'); }
/** Fin du contrôle : retour derrière le chef, ou à ses yeux (incl : inclinaison du regard). */
function quitterVueGenerale(incl) { if (premiere) { lacet = moi.cap; tangage = incl; vueAuto = null; } else vueAuto = { lacet, tangage: .1 }; }
async function terminer(h, texte) {
  h.fait = true; majObjectifs();
  if (h.siege) { // la voiture repart quand le conducteur et le passager ont tous les deux été contrôlés
    if (membres('voiture').every(g => g.fait)) { tenue = null; depart.partir(joueur.p.x < depart.x ? 1 : -1); }
    else { tenirPlaces(); texte = h.siege > 0 ? 'Merci, tout est en ordre. On voit votre passager, puis vous pourrez repartir.' : 'Merci. On voit le conducteur, puis vous pourrez repartir.'; }
  } else if (!h.statut) { h.statut = 'part'; h.avant = { x: h.x, z: h.z }; h.vitesse = 0; h.o.x = h.o.z = 1e4; }
  quitterVueGenerale(0); etat = 'jeu'; enCours = null; dire('Vous', texte); await pause(2.2);
  if (etat === 'jeu') dire();
}

/** La personne contrôlée à pied rentre chez elle : elle marche jusqu'à la porte de l'immeuble et disparaît à l'intérieur. */
function rentrer(h, dt, t) {
  const p = PORTES[h.sortie ?? 0], A = h.avant, x = A.x, z = A.z;
  if (!h.entre) h.entre = marcherVers(h, p.x + p.nx * 1.2, p.z + p.nz * 1.2, 1.35, dt) < .15; else { A.x -= p.nx * 1.1 * dt; A.z -= p.nz * 1.1 * dt; }
  if (h.entre && (A.x - p.x) * p.nx + (A.z - p.z) * p.nz < -1.2) { h.statut = 'parti'; h.m.visible = false; return; }
  h.x = A.x; h.z = A.z; const v = Math.hypot(A.x - x, A.z - z) / dt; h.vitesse = amorti(h.vitesse, v < 4 ? v : 0, 8, dt);
  if (v > .2) h.m.rotation.y += angle(Math.atan2(A.x - x, A.z - z) - h.m.rotation.y) * (1 - Math.exp(-4 * dt));
  h.m.position.set(h.x, .05, h.z); animer(h.m, h.vitesse, dt, t); h.m.userData.os.tete.rotation.set(0, 0, h.m.userData.os.tete.rotation.z);
}

/* ---------- Couteau ---------- */
let zoom = null; // gros plan : { h, t, k }
const FONDU = .35, GROS_PLAN = 2;
/** Au lieu de sa carte, la personne sort un couteau : deux secondes de gros plan sur sa main, puis retour au chef de patrouille. */
async function sortirCouteau(h) {
  dire(h.role, "Ma carte d'identité ? Attendez, je la sors."); h.poche = 1; await pause(1.3);
  h.lame ??= creerCouteau(); const c = h.lame, u = h.m.userData; c.visible = true;
  if (u.tenir) u.tenir(c); else { u.os.mainD.add(c); c.position.set(0, -.04, .02); c.rotation.set(.45, 0, 0); } // manche serré dans le poing, lame du côté du pouce
  h.menace = true; h.poche = 0; zoom = { h, t: 0 }; dire(); bruit(.18, 5200, .35, .1); bruit(.1, 3400, .5, .16);
  await pause(FONDU + GROS_PLAN); if (seconde()) moi.cap = versPersonne(h); quitterVueGenerale(0); // il se retourne vers la menace
  etat = 'jeu'; enCours = null; dire('Gendarme', 'Couteau ! Lâchez ça !'); await pause(3.2); if (etat === 'jeu') dire();
}
/** Lâche le couteau, qui tombe au sol. */
function lacher(h) { if (!h.lame || h.lame.userData.tombe !== undefined) return; scene.attach(h.lame); h.lame.userData.tombe = 0; }
function tomber(h, dt) {
  const c = h.lame, u = c?.userData; if (!u || u.tombe === undefined || c.position.y <= .062) return;
  u.tombe += 9.8 * dt; c.position.y = Math.max(.062, c.position.y - u.tombe * dt); c.rotation.set(amorti(c.rotation.x, 0, 9, dt), c.rotation.y, amorti(c.rotation.z, Math.PI / 2, 9, dt));
}
const POINT = new THREE.Vector3(), ROT = new THREE.Quaternion(), REGARD = new THREE.Matrix4();
/** Se superpose à la caméra normale, placée juste avant. */
function grosPlan(dt) {
  if (!zoom) return; const { h } = zoom; zoom.t += dt; const fin = FONDU + GROS_PLAN, a = zoom.t < fin ? Math.min(1, zoom.t / FONDU) : 1 - (zoom.t - fin) / (FONDU * 1.5); if (a <= 0) { zoom = null; return; }
  const k = a * a * (3 - 2 * a), y = h.m.rotation.y, e = camera.aspect < 1 ? 1.05 : 1; h.m.updateMatrixWorld(true); h.m.userData.os.mainD.getWorldPosition(POINT); POINT.y += .05;
  const g = (f, l, v) => W.set(POINT.x + (Math.sin(y) * f - Math.cos(y) * l) * e, POINT.y + v, POINT.z + (Math.cos(y) * f + Math.sin(y) * l) * e); // f : devant lui ; l : vers sa droite
  g(.34, .33, .12); ROT.setFromRotationMatrix(REGARD.lookAt(W, POINT, HAUT)); camera.position.lerp(W, k); camera.quaternion.slerp(ROT, k); if (k > .5) mainsVue.visible = false;
}

/* ---------- Armement : PA SIG PRO 2022 ou Taser, à la ceinture tant qu'on ne les sort pas ---------- */
const ARMES = ['pistolet', 'taser', null], PORTEE_TASER = 7.5;
let arme = null, mire = 0, recharge = 0; // arme en main ; mire : 0 = arme basse, 1 = en joue ; temps avant le prochain tir
const enMain = {}, enVue = {}, mainsVue = new THREE.Group(); // la vue à la première personne a ses propres mains, fixées à la caméra
for (const nom of ['pistolet', 'taser']) {
  const a = enMain[nom] = creerEquipement(nom); a.rotation.x = Math.PI / 2; a.position.set(.028, -.005, .012); a.visible = false; joueur.m.userData.os.mainD.add(a);
  const v = enVue[nom] = creerEquipement(nom); mainsVue.add(v);
}
mainsVue.add(creerEquipement('mains')); mainsVue.rotation.y = Math.PI; mainsVue.traverse(o => o.castShadow = false); mainsVue.visible = false; camera.add(mainsVue); scene.add(camera);
function ouvrirArmement() {
  if (etat !== 'jeu' && etat !== 'dialogue') return;
  if (!$('armes').hidden) return fermerArmes();
  $('armes').hidden = false; $('armement').setAttribute('aria-expanded', true); if (document.pointerLockElement) { armesVerrou = true; document.exitPointerLock(); }
}
let armesVerrou = false;
function fermerArmes() { if ($('armes').hidden) return; $('armes').hidden = true; $('armement').setAttribute('aria-expanded', false); if (armesVerrou && !repondre) verrouiller(); armesVerrou = false; }
function prendre(a) {
  if (a === undefined) return;
  arme = a; for (const n in enMain) { enMain[n].visible = n === a; enVue[n].visible = n === a; }
  ARMES.forEach((n, i) => $('armes').children[i].setAttribute('aria-pressed', n === a));
  fermerArmes(); document.activeElement?.blur(); bruit(.05, 2600, .12);
}
$('armement').onclick = () => { ouvrirArmement(); $('armement').blur(); };
ARMES.forEach((n, i) => $('armes').children[i].onclick = () => prendre(n));
$('tirer').onclick = () => { $('tirer').blur(); tirer(); }; $('interpeller').onclick = () => { $('interpeller').blur(); if (auSol()) interpeller(); else faireMonter(); };
const emmene = h => h.statut === 'part' || h.statut === 'parti' || h.statut === 'tenu' || h.statut === 'monte' || h.statut === 'assis';
const auSol = () => gens.find(h => h.statut === 'sol' && h.sol > .95 && Math.hypot(h.x - moi.p.x, h.z - moi.p.z) < (role === 'couverture' ? 99 : 9));
/** Personne à pied en face du moi, à portée du Taser. */
function enFace() {
  if (arme !== 'taser' || recharge > 0 || (etat !== 'jeu' && etat !== 'dialogue')) return null;
  const cap = parLesYeux() ? lacet : moi.cap; let mieux = PORTEE_TASER, qui = null;
  for (const h of gens) {
    const dx = h.x - moi.p.x, dz = h.z - moi.p.z, d = Math.hypot(dx, dz); if (h.siege || h.statut || d > mieux) continue;
    if (Math.abs(angle(Math.atan2(-dx, -dz) - cap)) < .4 && !obstacles.some(o => o.mur && coupe(o, moi.p.x, moi.p.z, h.x, h.z))) { mieux = d; qui = h; }
  }
  return qui;
}
const matFil = new THREE.MeshBasicMaterial({ color: '#dfe9ff' }), fils = [-1, 1].map(cote => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .0035, 1, 5), matFil); m.visible = false; m.userData.cote = cote; scene.add(m); return m; });
const eclair = new THREE.PointLight('#9fc4ff', 0, 1.2); scene.add(eclair);
let decharge = null; // { h, t } : les fils sont tendus entre le Taser et la personne
function tirer() {
  const h = enFace(); if (!h) return;
  if (enCours) { // le contrôle est interrompu
    jeton++; if (zoom) zoom.t = Math.max(zoom.t, FONDU + GROS_PLAN); passer = null; repondre = null; $('choix').replaceChildren(); petite.visible = false; vol = null; h.tend = false; marcheAuto = null; enCours = null; etat = 'jeu'; quitterVueGenerale(.25);
  }
  fermerArmes(); dire(); recharge = 2.5; toucher(h, moi.p, null);
}
/** La personne h est touchée par le Taser tenu par le gendarme placé en p ; taser : celui d'un collègue, ou null pour le joueur. */
function toucher(h, p, taser) {
  decharge = { h, t: 0, taser };
  // La personne tombe en travers, du côté où il y a la place, sans toucher les collègues.
  const a = Math.atan2(p.x - h.x, p.z - h.z); let place = -Infinity;
  for (const e of [1.4, -1.4, 1, -1, 2, -2, 2.6, -2.6, .3]) {
    const u = Math.sin(a + e), v = Math.cos(a + e); let note = -Math.abs(Math.abs(e) - 1.4);
    for (const l of [.6, 1.1, 1.7]) { const x = h.x + u * l, z = h.z + v * l; h.o.r = 0; if (!libre(x, z, .25)) note -= 5; h.o.r = .35; for (const g of [...collegues.map(c => c.avant), joueur.p]) if (Math.hypot(g.x - x, g.z - z) < .7) note -= 2; }
    if (note > place) { place = note; h.chute = a + e; }
  }
  Object.assign(h, { statut: 'sol', sol: 0, tChute: 0, menotte: 0 }); h.m.rotation.order = 'YXZ'; sonTaser();
}
/** Ding, dong. */
function sonSonnette(debut = 0) {
  if (!audio || !sonActif) return;
  [[659, 0], [523, .45]].forEach(([f, d]) => { for (const [h, v] of [[1, .22], [2.01, .07], [3, .03]]) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + debut + d; o.frequency.value = f * h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + 1.1); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 1.15); } });
}
function bruit(duree, freq, volume, debut = 0) {
  if (!audio || !sonActif) return; const n = Math.ceil(audio.sampleRate * duree), b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = volume; s.connect(f).connect(g).connect(audio.destination); s.start(audio.currentTime + debut);
}
function sonTaser() { bruit(.12, 900, .9); for (let i = 0; i < 26; i++) bruit(.03, 3200, .5, .08 + i * .055); }
/** Point visé au Taser : le ventre. Il suit le corps pendant la chute. */
const VENTRE = 1.04;
function ventre(h, v, ecart = 0) { h.m.updateWorldMatrix(true, false); return h.m.localToWorld(v.set(ecart, VENTRE + ecart * .6, .12)); }
function suivreTir(dt, t) {
  recharge = Math.max(0, recharge - dt); const vise = enFace();
  $('tirer').hidden = !vise; $('viseur').hidden = !(parLesYeux() && arme && jouable() && !recharge); $('viseur').classList.toggle('pret', !!vise);
  if (vise) { camera.updateMatrixWorld(); ventre(vise, V).project(camera); $('viseur').style.transform = `translate(${V.x / 2 * innerWidth}px,${-V.y / 2 * innerHeight}px)`; } else $('viseur').style.transform = '';
  $('armement').lastElementChild.textContent = arme === 'taser' ? 'Taser en main' : arme ? 'PA en main' : 'Armement'; $('armement').hidden = etat !== 'jeu' && etat !== 'dialogue';
  if ($('armement').hidden) $('armes').hidden = true;
  if (decharge && (decharge.t += dt) > 1.6) decharge = null;
  eclair.intensity = decharge ? .1 + .25 * Math.random() : 0;
  for (const f of fils) {
    f.visible = !!decharge; if (!decharge) continue;
    const a = decharge.taser ?? (parLesYeux() ? enVue.taser : enMain.taser); a.updateWorldMatrix(true, false); a.localToWorld(V.set(f.userData.cote * .01, .05, .115));
    ventre(decharge.h, W, f.userData.cote * .05); eclair.position.copy(W);
    const L = V.distanceTo(W); f.position.copy(V).add(W).multiplyScalar(.5); f.scale.set(1, L, 1); f.quaternion.setFromUnitVectors(HAUT, W.sub(V).normalize());
  }
}
const HAUT = new THREE.Vector3(0, 1, 0);
const versLeVentre = (h, p) => Math.atan2(1.42 - (h.statut ? .3 : VENTRE), Math.hypot(h.x - p.x, h.z - p.z));
/** Bras tenant une arme. k : 1 = arme sortie ; m : 1 = en joue ; bas : inclinaison vers le ventre. */
function poserArme(o, k, m, bas) {
  if (k <= .01) { o.coudeD.rotation.z = o.coudeG.rotation.z = 0; return; }
  const mix = (n, x, z = 0) => { const q = o[n].rotation; q.x += (x - q.x) * k; q.z += (z - q.z) * k; };
  mix('brasD', -.41 - .71 * m + bas * m, .28 - .09 * m); mix('coudeD', -.47 - .03 * m, .09 + .16 * m); mix('brasG', -.6 - .68 * m + bas * m, -.33 + .14 * m); mix('coudeG', -.13 - .06 * m, -.12 - .25 * m);
}
/* L'appui dirigé par l'ordinateur sort le Taser face au couteau, vise, puis tire : de lui-même si le joueur est en couverture, sur ordre s'il est chef. */
const riposte = { t: 0, h: null }; // h : personne visée ; t : secondes depuis qu'il s'en occupe
function ordonnerTir(h) {
  if (riposte.h === h) return; const g = collegues.find(c => c.cote === ROLES.appui); riposte.h = h; riposte.t = -.7; dire('Moi', 'Appui, Taser !');
  const p = dispositif?.postes[g.cote]; if (!p) return; // mode difficile : placé trop loin, ou derrière un mur, il se rapproche d'abord
  if (Math.hypot(p.x - h.x, p.z - h.z) < 5 && !obstacles.some(o => o.mur && coupe(o, p.x, p.z, h.x, h.z))) return;
  const a0 = Math.atan2(p.x - h.x, p.z - h.z);
  for (let i = 0; i < 24; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .26, x = h.x + Math.sin(a) * 3, z = h.z + Math.cos(a) * 3; if (libre(x, z, .35) && equipe().every(q => q === g.avant || Math.hypot(q.x - x, q.z - z) > .9)) { dispositif.postes[g.cote] = { x, z, cap: a + Math.PI }; return; } }
}
function riposter(g, dt) {
  if (g === moi.g || g.cote !== ROLES.appui) { if (g.taser) { g.taser.visible = false; g.arme = 0; } return; }
  const R = riposte, h = !seconde() ? R.h && (!R.h.statut || R.h.statut === 'sol') && R.h : gens.find(q => q.menace && (!q.statut || q.statut === 'sol') && Math.hypot(q.x - g.avant.x, q.z - g.avant.z) < 12);
  if (h && !h.statut && etat === 'jeu') {
    if (R.h !== h) { R.h = h; R.t = 0; } const avant = R.t; R.t += dt;
    if (avant < .5 && R.t >= .5) { if (!g.taser) { const a = g.taser = creerEquipement('taser'); a.rotation.x = Math.PI / 2; a.position.set(.028, -.005, .012); g.m.userData.os.mainD.add(a); } bruit(.05, 2600, .12); dire('Gendarme', 'Taser ! Lâchez ce couteau !'); }
    const d = Math.hypot(h.x - g.avant.x, h.z - g.avant.z), droit = Math.abs(angle(Math.atan2(h.x - g.avant.x, h.z - g.avant.z) - g.cap)) < .15;
    if (R.t > 2.6 && droit && g.vitesse < .4 && d < PORTEE_TASER && !obstacles.some(o => o.mur && coupe(o, g.avant.x, g.avant.z, h.x, h.z))) { dire(); toucher(h, g.avant, g.taser); }
  }
  const sorti = !!h && !!g.taser && (h.statut === 'sol' || R.t > .5) && !(g.mission || g.tient || g.aGenoux);
  if (g.taser) g.taser.visible = sorti; g.arme = amorti(g.arme ?? 0, sorti ? 1 : 0, 9, dt); if (h) g.bas = versLeVentre(h, g.avant);
  if (g.arme > .01) poserArme(g.m.userData.os, g.arme, g.arme, g.bas ?? 0); else g.m.userData.os.coudeG.rotation.z = 0;
}
/** Bras du joueur : arme basse en marchant, en joue face à quelqu'un. */
function tenirArme(dt, marche) {
  const o = moi.m.userData.os, face = arme && !marche && (enCours ?? cible ?? enFace() ?? auSol()); mire = amorti(mire, face && !face.siege ? 1 : 0, 7, dt);
  const pris = moi.g && (moi.g.mission || moi.g.tient || moi.g.aGenoux); if (arme) enMain[arme].visible = !pris; // mains occupées : arme rangée
  moi.arme = amorti(moi.arme ?? 0, arme && !pris ? 1 : 0, 9, dt); const k = moi.arme, m = mire;
  const vise = face && !face.siege ? versLeVentre(face, moi.p) : 0, bas = moi.vise = amorti(moi.vise ?? 0, vise, 7, dt); // canon incliné vers le ventre
  poserArme(o, k, m, bas);
  const b = Math.sin(moi.m.userData.phase) * Math.min(1, moi.vitesse / 2); mainsVue.position.set(.13 - .03 * m + b * .006, -.235 + .04 * m - Math.abs(b) * .008 - (1 - k) * .3, -.5); mainsVue.rotation.x = .14 * (1 - m) + m * Math.max(-.35, Math.min(.35, tangage - bas));
}
/** Gestes d'un collègue : à genoux pour menotter, ou main sur les menottes de la personne qu'il tient. */
function gestes(g, dt) {
  const o = g.m.userData.os, a = g.genoux = amorti(g.genoux ?? 0, g.aGenoux ? 1 : 0, 5, dt), b = g.prise = amorti(g.prise ?? 0, g.tient ? 1 : 0, 6, dt); if (a < .01 && b < .01) { o.coudeD.rotation.z = 0; return; }
  const mix = (n, k, x, z) => { const q = o[n].rotation; q.x += (x - q.x) * k; if (z !== undefined) q.z += (z - q.z) * k; };
  mix('jambeG', a, -1.4); mix('genouG', a, 1.9); mix('jambeD', a, -.3); mix('genouD', a, 1.9); mix('corps', a, .55); mix('brasG', a, -.75, -.12); mix('brasD', a, -.75, .12); mix('coudeG', a, -.35); mix('coudeD', a, -.35);
  mix('brasD', b, -.58, .22); mix('coudeD', b, -.37, -.1);
}
const devantCollegue = (g, d = .56) => [g.avant.x + Math.sin(g.cap) * d - Math.cos(g.cap) * .12, g.avant.z + Math.cos(g.cap) * d + Math.sin(g.cap) * .12];
/** Personne touchée par le Taser : tremblement, chute à plat ventre, menottage dans le dos, relevage, puis marche tenue par un collègue. */
function maitriser(h, dt, t) {
  const o = h.m.userData.os, u = h.m.userData, g = h.gardien; let tremble = 0, plie = 0;
  if (h.statut === 'sol') {
    h.tChute += dt; const c = Math.min(1, Math.max(0, (h.tChute - .45) / .75)); h.sol = c * c; tremble = h.tChute < 1.7 ? 1 : 0; if (h.tChute > .3) lacher(h); u.serrer?.(Math.max(0, 1 - h.tChute * 2) * (h.poing ?? 0)); plie = Math.sin(Math.PI * c) * .9;
    if (h.tChute > .45) h.m.rotation.y += angle(h.chute - h.m.rotation.y) * (1 - Math.exp(-6 * dt)); animer(h.m, 0, dt, t);
  } else if (h.statut === 'leve') {
    h.tLeve += dt; const c = Math.min(1, h.tLeve / 1.7), s = c * c * (3 - 2 * c); h.sol = 1 - s; plie = Math.sin(Math.PI * c) * 1.25;
    const [x, z] = devantCollegue(g); h.x = h.pied.x + (x - h.pied.x) * s; h.z = h.pied.z + (z - h.pied.z) * s; animer(h.m, 0, dt, t);
  } else if (h.statut === 'assis') {
    h.x = patrouille.x; h.z = patrouille.z; animer(h.m, 0, dt, t); u.assis = true; u.couche = 0; o.corps.rotation.x = -.05; o.jambeG.rotation.x = o.jambeD.rotation.x = -1.42; o.genouG.rotation.x = o.genouD.rotation.x = 1.2;
    for (const [n, c] of [['G', 1], ['D', -1]]) { o['bras' + n].rotation.set(.45, 0, c * .3); o['coude' + n].rotation.set(-.4, 0, -c * 1.2); } return;
  } else if (h.statut === 'monte') { // se baisse et se glisse sur la banquette
    h.tLeve += dt; const c = Math.min(1, h.tLeve / 1.1), s = c * c * (3 - 2 * c), k = Math.cos(patrouille.cap), l = Math.sin(patrouille.cap), X = h.siegeArriere * .45;
    h.x = h.pied.x + (patrouille.x + k * X - l * .75 - h.pied.x) * s; h.z = h.pied.z + (patrouille.z - l * X - k * .75 - h.pied.z) * s; h.m.rotation.y = h.pied.cap + angle(patrouille.cap - h.pied.cap) * s; plie = s * 1.1; animer(h.m, 0, dt, t);
  } else {
    const [x, z] = devantCollegue(g); h.x = x; h.z = z; h.m.rotation.y = g.cap; animer(h.m, g.vitesse < .15 ? 0 : g.vitesse, dt, t);
  }
  u.couche = h.sol; h.m.rotation.x = h.sol * Math.PI / 2; h.m.position.set(h.x, .05 + h.sol * .13, h.z);
  h.menotte = amorti(h.menotte, h.passe ? 1 : 0, 5, dt); const k = h.menotte, s = h.sol, v = tremble * Math.sin(t * 70) * .05;
  plie *= 1 - .6 * s; o.jambeG.rotation.x -= plie * .9; o.jambeD.rotation.x -= plie * .55; o.genouG.rotation.x += plie * 1.6; o.genouD.rotation.x += plie * 1.4;
  o.corps.rotation.x += plie * .25 + v; o.corps.rotation.z = v; o.tete.rotation.x = .12 * (1 - s) - .1 * s; o.tete.rotation.y = s * .9; // au sol, la tête est tournée sur le côté
  for (const [n, c] of [['G', 1], ['D', -1]]) {
    const b = o['bras' + n].rotation, e = o['coude' + n].rotation, bx = -.35 * s + v, bz = c * (.1 + .75 * s), ex = -.25 - .5 * s, ez = c * .5 * s;
    b.x = bx + (.64 - bx) * k; b.z = bz + (c * .53 - bz) * k; e.x = ex + (-.45 - ex) * k; e.z = ez + (-c * 1.38 - ez) * k; // mains jointes dans le bas du dos
  }
  const chevilles = h.chevilles ??= ['foot_l', 'foot_r'].map(n => h.m.getObjectByName(n)).filter(Boolean);
  if (chevilles.length && s > 0 && s < 1) { // pendant la chute et le relevage, les pieds restent au sol
    h.m.updateMatrixWorld(true); h.m.position.y += (.14 - Math.min(...chevilles.map(c => c.getWorldPosition(V).y))) * (1 - s * s);
  }
  if (h.fers) { // les menottes relient les deux poignets
    h.fers.visible = k > .8; h.m.updateMatrixWorld(true); o.mainG.getWorldPosition(V); o.mainD.getWorldPosition(W); h.fers.position.copy(V).add(W).multiplyScalar(.5); h.fers.quaternion.copy(h.m.quaternion);
  }
}
/** L'appui, ou à défaut le collègue disponible le plus proche, menotte la personne au sol, la relève et la tient par les menottes. */
async function interpeller() {
  const h = auSol(); if (!h || etat !== 'jeu') return;
  const appui = c => c.cote !== ROLES.appui ? 100 : 0, g = collegues.filter(c => !c.tient).sort((a, b) => appui(a) - appui(b) || Math.hypot(a.avant.x - h.x, a.avant.z - h.z) - Math.hypot(b.avant.x - h.x, b.avant.z - h.z))[0]; if (!g) return;
  fermerArmes(); etat = 'interpellation'; enCours = h; vueAuto = choisirVue(h); touches.clear(); stick.x = stick.y = 0; role === 'chef' ? dire('Vous', 'Appui, interpelle cette personne !') : dire(role === 'appui' ? 'Moi' : 'Gendarme', 'Gendarmerie nationale ! Ne bougez plus, je vais vous passer les menottes.');
  // La voiture part tout de suite, pour être garée à 3 secondes de marche quand la personne sera relevée.
  patrouille.venir(joueur.p, MARCHE * 3, [joueur.p, ...collegues.map(c => c.avant), ...gens.filter(x => !x.siege && !emmene(x)), { x: h.x + Math.sin(h.chute), z: h.z + Math.cos(h.chute) }].map(q => ({ x: q.x, z: q.z, r: 1 })));
  const u = Math.sin(h.chute), v = Math.cos(h.chute), cote = Math.sign((g.avant.x - h.x) * v - (g.avant.z - h.z) * u) || 1, place = c => ({ x: h.x + u * .9 + v * c * .62, z: h.z + v * .9 - u * c * .62 });
  let c = cote; if (!libre(place(c).x, place(c).z, .3)) c = -c;
  g.mission = { ...place(c), cap: Math.atan2(-v * c, u * c) }; g.reste = 9;
  for (let i = 0; i < 100 && g.reste > .15; i++) await pause(.1);
  g.aGenoux = true; await pause(.9); h.passe = true; await pause(.7); h.fers = creerEquipement('menottes'); scene.add(h.fers); for (const d of [0, .07, .14, .4, .47]) bruit(.03, 4200, .7, d); await pause(.9);
  dire(g === moi.g ? 'Moi' : 'Gendarme', h.lame ? 'Menottes passées, couteau récupéré. On relève la personne.' : 'Menottes passées. On relève la personne.'); if (h.lame) h.lame.visible = false; g.aGenoux = false; await pause(.5);
  g.mission = { x: h.x + u * .35, z: h.z + v * .35, cap: h.chute }; await pause(.7); // il passe derrière elle pour la relever
  h.bilan = h.lame ? 'Couteau : personne interpellée' : 'Personne interpellée après un tir de Taser'; h.pied = { x: h.x, z: h.z }; h.gardien = g; h.tLeve = 0; h.statut = 'leve'; g.tient = h; await pause(1.8);
  h.statut = 'tenu'; h.sol = 0; h.o.x = h.o.z = 1e4; g.mission = null; if (dispositif?.groupe === groupeDe(h)) dispositif = null;
  const fin = terminer(h, role === 'chef' ? 'Interpellation terminée. La voiture arrive.' : 'Interpellation terminée. On conduit la personne à la voiture.');
  const vers = Math.atan2(moi.p.x - patrouille.x, moi.p.z - patrouille.z); if (premiere) lacet = moi.cap = vers; else vueAuto = { lacet: vers, tangage: .1 }; // la caméra montre où est la voiture
  return fin;
}
/** Collègue qui tient une personne, quand le joueur peut la faire monter : en appui, arrivé à la portière ; chef, dès que la voiture est garée. En couverture, l'appui s'en charge seul. */
const aEmbarquer = () => {
  if (patrouille.etat !== 'arrivee' || role === 'couverture') return null; if (role === 'chef') return collegues.find(g => g.tient && !g.route) ?? null;
  const [x, z] = patrouille.portiere(moi.p); return Math.hypot(x - moi.p.x, z - moi.p.z) < 2.6 && (moi.g?.tient ? moi.g : null) || null;
};
function faireMonter() { const g = aEmbarquer(); if (!g) return; if (role === 'chef') { dire('Vous', 'Appui, fais monter la personne dans la voiture.'); conduireEnVoiture(g); } else embarquer(g); }
/** Le collègue g mène seul la personne qu'il tient jusqu'à la voiture et la fait monter ; le joueur reste libre de ses mouvements. */
async function conduireEnVoiture(g) {
  g.route = true; for (let i = 0; i < 150 && patrouille.etat !== 'arrivee'; i++) await pause(.2);
  const c = patrouille.cap, [x, z, cote] = patrouille.portiere(g.avant, 1.95); g.mission = { x, z, cap: Math.atan2(-Math.cos(c) * cote, Math.sin(c) * cote) }; g.reste = 9; await pause(.1);
  for (let i = 0; i < 200 && (g.reste > .3 || etat !== 'jeu'); i++) await pause(.1);
  await embarquer(g); g.route = false;
}
/** En couverture : dès que l'appui a tiré, il interpelle puis fait monter la personne, sans intervention du joueur. */
function appuiAutonome() {
  if (role !== 'couverture' || etat !== 'jeu') return; const h = auSol(); if (h && h.tChute > 2.2) { interpeller(); return; }
  const g = collegues.find(c => c.tient && !c.route && !c.mission); if (g) conduireEnVoiture(g);
}
async function embarquer(g = aEmbarquer()) {
  if (!g || etat !== 'jeu') return; const h = g.tient;
  fermerArmes(); etat = 'interpellation'; enCours = h; vueAuto = choisirVue({ x: patrouille.x, z: patrouille.z, statut: 'voiture' }); touches.clear(); stick.x = stick.y = 0; dire(g === moi.g ? 'Moi' : 'Gendarme', 'Attention à la tête. Montez.');
  const [x, z, cote] = patrouille.portiere(g.avant, 1.95), c = patrouille.cap; g.mission = { x, z, cap: Math.atan2(-Math.cos(c) * cote, Math.sin(c) * cote) }; g.reste = 9;
  for (let i = 0; i < 80 && g.reste > .15; i++) await pause(.1); await pause(.5);
  bruit(.12, 300, .8); h.pied = { x: h.x, z: h.z, cap: h.m.rotation.y }; h.tLeve = 0; h.siegeArriere = patrouille.passagers.length ? -patrouille.passagers[0].siegeArriere : cote; h.statut = 'monte'; g.tient = null; await pause(1.2);
  patrouille.passagers.push(h); h.statut = 'assis'; h.fers.visible = false; patrouille.m.add(h.m); h.m.rotation.set(0, 0, 0); h.m.position.set(h.siegeArriere * .4, .6 - (h.m.userData.hanche ?? .9), -.8); h.m.visible = !!h.m.userData.hanche; bruit(.16, 170, 1);
  await pause(.5); g.mission = null; quitterVueGenerale(0); etat = 'jeu'; enCours = null; await proposerBrigade();
}
/** Une personne interpellée est dans la voiture : on propose de l'emmener tout de suite à la brigade, quel que soit le rôle joué. */
async function proposerBrigade() {
  etat = 'dialogue'; const reste = gens.some(g => !g.fait), v = await choisir('Gendarme', "La personne est installée dans la voiture. On l'emmène à la brigade ?", [['oui', "L'emmener à la brigade"], ['non', reste ? "Finir d'abord les contrôles" : 'Pas tout de suite']], true);
  dire(); etat = 'jeu'; if (v === 'oui') emmener();
}
/** Le bouton revient ensuite près de la voiture, ou partout quand les contrôles sont finis. */
const peutEmmener = () => !mission.actif && !!passagerAssis() && tranquille() && (!prochain() || Math.hypot(patrouille.x - moi.p.x, patrouille.z - moi.p.z) < 5);
/** La voiture roule jusqu'à la brigade ; s'il reste des contrôles, la patrouille revient ensuite sur la place. */
function emmener() {
  for (const h of gens) if (h.statut === 'assis') h.bilan += ', conduite à la brigade'; const reste = gens.some(g => !g.fait); if (!reste) bilanVu = true;
  lancerMission(undefined, reste ? retourPlace : null);
}
function retourPlace() {
  const ordre = places.map(q => q.m); mission.ranger(); for (const remettre of DEPART_PARTIE.slice(gens.length)) remettre(); patrouille.remettre(); passer = repondre = null; $('choix').replaceChildren(); dire(); prendre(null); reposer(); places.forEach((q, k) => { q.m = ordre[k]; }); prendreRole(role); bouger(1 / 60, performance.now() / 1000);
  etat = 'trajet'; lacet = tangage = 0; $('aide').hidden = true; $('passer-trajet').hidden = false; trajet.lancer(naturel => arriver(naturel, true));
}
function majObjectifs() { gens.forEach(g => g.li.classList.toggle('fait', g.fait)); $('compte').textContent = `${gens.filter(g => g.fait).length}/${gens.length}`; }

/* ---------- Mode difficile : le joueur place les trois gendarmes sur une carte vue du haut ---------- */
const DEMANDE = 10, FIN = 12, TAILLE = 26;    // mètres : distance où l'on demande, où l'on libère, côté de la carte
const CHEF = 2, PIONS = [CHEF, -1, 1], PORTEE_CHEF = 5; // clés des pions : le chef, puis les collègues par côté ; le chef reste à portée de voix
const NOMS = { [CHEF]: ['Chef de patrouille', '#c96a00', 'CH', 'le chef de patrouille'], [-1]: ['Appui', '#2f6fd6', 'AP', "l'appui"], 1: ['Couverture', '#7a3fc4', 'CO', 'la couverture'] };
const CHAMP = 15, OUVERTURE = Math.PI / 3; // champ de surveillance de la couverture : 15 m, 60 degrés de chaque côté ; à 10 m devant la voiture, il contient la voiture et la porte de l'immeuble
/* Entre le conducteur et le passager, personne ne change de place : { chef, postes (par collègue), cote : côté de la voiture où est le chef }. */
let tenue = null;
const ECART_TENUE = .9, CHANGE = "Pour contrôler le deuxième occupant de la voiture, personne ne change de place : le chef lui parle par la même portière, l'appui et la couverture restent où ils sont.";
/** Le premier occupant est contrôlé : chacun garde la place qu'il occupe. */
function tenirPlaces() {
  const fige = p => ({ x: p.x, z: p.z, cap: p.cap });
  tenue = { chef: { x: joueur.p.x, z: joueur.p.z }, cote: coteVoiture(), postes: new Map(collegues.map(g => [g, g === moi.g || !g.but ? { x: g.avant.x, z: g.avant.z, cap: g.cap ?? 0 } : fige(g.but)])) };
}
const maTenue = () => seconde() ? tenue.postes.get(moi.g) : tenue.chef;
/** L'utilisateur a quitté sa place : c'est une erreur, et il la reprend. */
async function surveillerPlaces() {
  if (!tenue || etat !== 'jeu' || enAlerte()) return; const p = maTenue(); if (Math.hypot(moi.p.x - p.x, moi.p.z - p.z) < ECART_TENUE) return;
  touches.clear(); stick.x = stick.y = 0; marcheAuto = null; await erreur(CHANGE, 'Voiture contrôlée'); if (!tenue) return;
  moi.p.set(p.x, 0, p.z); moi.vx = moi.vz = moi.vy = 0; conduite.attente = Math.max(conduite.attente, 1.2); etat = 'jeu'; dire();
}
let dispositif = null;                        // { groupe, postes: { 2: {x,z,cap}, -1: …, 1: … } }
let plan = null;                              // placement en cours : { groupe, cx, cz, postes, actif, image, geste }
const groupeDe = h => h.siege ? 'voiture' : h.id, membres = g => gens.filter(h => groupeDe(h) === g), fini = g => membres(g).every(h => h.fait);
function suivreDispositif(dist) {
  const d = g => Math.min(...membres(g).map(dist));
  if (dispositif && etat === 'jeu' && d(dispositif.groupe) > (fini(dispositif.groupe) ? 0 : FIN)) dispositif = null;
  if (!dispositif && etat === 'jeu') { const g = [...new Set(gens.map(groupeDe))].find(g => !fini(g) && !membres(g).some(pasEncoreLa) && d(g) < DEMANDE); if (g) ouvrirPlacement(g); }
  $('replacer').hidden = !dispositif || !!tenue || etat !== 'jeu';
}
/** Place du chef choisie sur la carte pour contrôler h. À la voiture, elle ne sert que pour l'occupant assis de ce côté. */
function placeChef(h) {
  if (tenue && h.siege) return { ...tenue.chef, cap: Math.atan2(tenue.chef.x - h.x, tenue.chef.z - h.z) }; // par la même portière, sans bouger
  const p = !seconde() && dispositif?.groupe === groupeDe(h) && dispositif.postes[CHEF]; if (!p) return null;
  if (h.siege && ((p.x - VOITURE.x) * Math.cos(VOITURE.angle) - (p.z - VOITURE.z) * Math.sin(VOITURE.angle)) * h.siege < .9) return null;
  return { x: p.x, z: p.z, cap: angle(p.cap - Math.PI) };
}
/** Photographie le quartier du dessus. Tout ce qui dépasse 2,6 m est coupé, pour voir sous les arbres et les auvents. */
function vueDuHaut(cx, cz, cote = TAILLE) {
  const c = new THREE.OrthographicCamera(-cote / 2, cote / 2, cote / 2, -cote / 2, .01, 10);
  c.position.set(cx, 2.6, cz); c.up.set(0, 0, -1); c.lookAt(cx, 0, cz);
  const caches = [mainsVue, joueur.m, ...collegues.map(g => g.m)], vus = caches.map(o => o.visible); caches.forEach(o => o.visible = false);
  soleil.target.position.set(cx, 0, cz); soleil.position.set(cx + 34, 62, cz + 38);
  rendu.setPixelRatio(1); rendu.setSize(900, 900, false); rendu.render(scene, c); const url = $('vue').toDataURL('image/png');
  caches.forEach((o, i) => o.visible = vus[i]); taille(); return url;
}
function ouvrirPlacement(groupe) {
  const m = membres(groupe), cx = m.reduce((a, h) => a + h.x, 0) / m.length, cz = m.reduce((a, h) => a + h.z, 0) / m.length;
  etat = 'placement'; touches.clear(); stick.x = stick.y = 0; doigts.clear(); dire();
  const anciens = dispositif?.groupe === groupe ? dispositif.postes : {};
  plan = { groupe, cx, cz, postes: Object.fromEntries(PIONS.map(k => [k, anciens[k] && { ...anciens[k] }])), actif: null /* gendarme sélectionné */, conseils: null /* placement conseillé, s'il est affiché */, image: vueDuHaut(cx, cz), vue: { x: 0, y: 0, t: TAILLE } /* partie visible, en mètres */, zoom: null, geste: null, verrou: !!document.pointerLockElement };
  plan.actif = suivantAPlacer(); if (plan.verrou) document.exitPointerLock();
  $('replacer').hidden = true; $('placement').hidden = false; conseil(); dessinerPlan();
}
/** Le chef d'abord, puis l'appui, puis la couverture : chacun est sélectionné à son tour. */
const suivantAPlacer = () => PIONS.find(k => !plan.postes[k]) ?? null;
/** Placement conseillé : celui du mode facile. À pied, deux dispositions en miroir se valent : on garde la plus proche de celle du joueur. */
function conseiller3() {
  const voulus = c => PIONS.reduce((n, k) => n + (plan.postes[k] ? Math.hypot(plan.postes[k].x - c[k].x, plan.postes[k].z - c[k].z) : 0), 0), rendre = (...q) => Object.fromEntries(PIONS.map((k, i) => [k, { x: q[i][0], z: q[i][1], cap: regardDoffice(k, ...q[i]) }]));
  let choix;
  if (plan.groupe === 'voiture') {
    const m = membres('voiture'), reste = m.filter(h => !h.fait).sort((a, b) => a.ordre - b.ordre), s = (reste[0] ?? m[0]).siege, p = placeJoueur(s);
    const cotes = reste.length === 1 ? [s] : [1, -1]; choix = cotes.map(c => { const q = placeJoueur(c); return rendre([q.x, q.z], surVoiture(c * LE_LONG, -(LE_LONG - .4) / Math.tan(ANGLE) - DERRIERE), surVoiture(0, PARE_CHOCS + DISTANCE_AVANT)); }); if (!plan.postes[CHEF]) return choix.find(c => c[CHEF].x === p.x) ?? choix[0];
  } else {
    const h = membres(plan.groupe)[0], c = devant(h), d = Math.hypot(h.x - c.x, h.z - c.z) || 1, fx = (h.x - c.x) / d, fz = (h.z - c.z) / d;
    const en = (k, l) => { const a = Math.cos(ANGLE), b = Math.sin(ANGLE) * k; let q; for (; l > .9; l -= .1) { q = [h.x + (fx * a - fz * b) * l, h.z + (fz * a + fx * b) * l]; if (libre(...q, .38)) break; } return q; };
    choix = [-1, 1].map(k => rendre([c.x, c.z], en(k, RAYON), en(-k, RAYON + AVANCEE)));
  }
  return choix.sort((a, b) => voulus(a) - voulus(b))[0];
}
/** Écart entre chaque gendarme et sa place conseillée. */
const ecarts = () => PIONS.map(k => `${NOMS[k][0].toLowerCase()} ${Math.hypot(plan.postes[k].x - plan.conseils[k].x, plan.postes[k].z - plan.conseils[k].z).toFixed(1).replace('.', ',')}\u00a0m`).join(', ');
function conseil(refus) {
  const geste = tactile ? 'Touche' : 'Clique sur',  c = plan.actif, pres = plan.zoom && !plan.zoom.fin, reste = PIONS.filter(k => !plan.postes[k]);
  $('p-aide').classList.toggle('non', !!refus);
  $('p-aide').textContent = refus ?? (!c && !reste.length && plan.conseils ? `Écart avec le placement conseillé : ${ecarts()}.` : c && pres && plan.postes[c] ? `C'est posé. ${geste} un autre endroit si tu veux déplacer ${NOMS[c][3]}.`
    : c && pres ? `${geste} l'endroit précis où poser ${NOMS[c][3]}.`
    : c ? `${geste} la carte à l'endroit où poser ${NOMS[c][3]}.`
    : reste.length ? `${geste} le bouton ${reste.map(k => NOMS[k][2]).join(', ').replace(/, (?=\S+$)/, ' ou ')} au-dessus de la carte pour sélectionner un gendarme.`
      : `${geste} un pion pour le déplacer. Fais glisser le champ de la couverture pour le tourner.`);
}
/* Un seul clic pose le gendarme. Près de la personne, la carte s'agrandit aussitôt autour de lui : on peut l'ajuster d'un autre clic, ou ne rien faire, et elle revient seule à sa taille. */
const PRES = 6, LOUPE = 8, REGARDER = 2000; // REGARDER : millisecondes sans rien toucher avant de réduire la carte
function retourPrevu() {
  const p = plan; clearTimeout(p.retour); p.retour = setTimeout(() => { p.retour = null; if (plan === p && p.zoom && !p.zoom.fin) selectionner(suivantAPlacer()); }, REGARDER);
}
function annulerRetour() { clearTimeout(plan.retour); plan.retour = null; }
function agrandir(x, z) {
  const h = membres(plan.groupe).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0], borne = v => Math.max(0, Math.min(TAILLE - LOUPE, v));
  const X = borne((x + h.x) / 2 - plan.cx + TAILLE / 2 - LOUPE / 2), Y = borne((z + h.z) / 2 - plan.cz + TAILLE / 2 - LOUPE / 2); // l'endroit visé et la personne restent visibles
  plan.zoom = { X, Y, x, z, image: vueDuHaut(plan.cx - TAILLE / 2 + X + LOUPE / 2, plan.cz - TAILLE / 2 + Y + LOUPE / 2, LOUPE) }; glisserVue({ x: X, y: Y, t: LOUPE });
}
function reduire() { if (!plan.zoom) return; annulerRetour(); plan.zoom.fin = true; glisserVue({ x: 0, y: 0, t: TAILLE }); }
function glisserVue(but) {
  const de = { ...plan.vue }, debut = performance.now(), p = plan; clearTimeout(p.minuteur);
  const pas = () => {
    if (plan !== p) return; const k = Math.min(1, (performance.now() - debut) / 320), e = k * k * (3 - 2 * k); for (const n of ['x', 'y', 't']) p.vue[n] = de[n] + (but[n] - de[n]) * e;
    if (k < 1) { cadrerPlan(); p.minuteur = setTimeout(pas, 16); } else { p.minuteur = null; if (p.zoom?.fin) p.zoom = null; dessinerPlan(); }
  };
  dessinerPlan(); pas();
}
const cadrerPlan = () => $('p-carte').setAttribute('viewBox', `${plan.vue.x} ${plan.vue.y} ${plan.vue.t} ${plan.vue.t}`);
/** Silhouette du pion à poser, à sa taille réelle ; rouge si la place est prise. */
function viser(x, z) {
  const f = document.getElementById('p-vise'); if (!f || !plan.zoom || !plan.actif) return; const ok = placeLibre(x, z, plan.actif) && !tropLoin(x, z, plan.actif);
  const q = plan.postes[plan.actif]; f.setAttribute('visibility', q && Math.hypot(q.x - x, q.z - z) < .45 ? 'hidden' : 'visible'); // inutile sur le pion lui-même
  f.setAttribute('transform', `translate(${x - plan.cx + TAILLE / 2} ${z - plan.cz + TAILLE / 2})`); f.setAttribute('stroke', ok ? '#fff' : '#ff4d58');
}
const placeLibre = (x, z, cote) => Math.abs(x - plan.cx) < TAILLE / 2 - .4 && Math.abs(z - plan.cz) < TAILLE / 2 - .4 && x > LIMITE.x0 && x < LIMITE.x1 && z > LIMITE.z0 && z < LIMITE.z1
  && libre(x, z, .38) && !(cote !== CHEF && plan.groupe === 'voiture' && [1, -1].some(c => { const p = placeJoueur(c); return Math.hypot(x - p.x, z - p.z) < .7; })) && !PIONS.some(k => k !== cote && plan.postes[k] && Math.hypot(x - plan.postes[k].x, z - plan.postes[k].z) < (plan.groupe === 'voiture' ? .65 : .8));
const tropLoin = (x, z, cote) => cote === CHEF && Math.min(...membres(plan.groupe).map(h => Math.hypot(h.x - x, h.z - z))) > PORTEE_CHEF;
const versCible = (x, z) => { const h = membres(plan.groupe).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; return Math.atan2(h.x - x, h.z - z); };
/** Direction donnée d'office. Le chef et l'appui font face à la personne ; la couverture surveille la voiture, la porte à portée ou l'extérieur. */
function regardDoffice(cote, x, z) {
  if (cote !== ROLES.couverture) return versCible(x, z);
  if (plan.groupe === 'voiture') { // entre la voiture et la porte la plus proche, pour surveiller les deux
    const v = Math.atan2(VOITURE.x - x, VOITURE.z - z), q = PORTES.filter(p => Math.hypot(p.x - x, p.z - z) < CHAMP).map(p => angle(Math.atan2(p.x - x, p.z - z) - v)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    return q !== undefined && Math.abs(q) < OUVERTURE * 1.6 ? angle(v + q / 2) : v;
  }
  const h = membres(plan.groupe)[0], p = PORTES.find(q => Math.hypot(q.x - x, q.z - z) < CHAMP); return p ? Math.atan2(p.x - x, p.z - z) : Math.atan2(x - h.x, z - h.z);
}
function poser(cote, x, z) {
  if (tropLoin(x, z, cote)) { conseil(`Le chef parle à la personne : place-le à moins de ${PORTEE_CHEF} mètres d'elle.`); return false; }
  if (!placeLibre(x, z, cote)) { conseil('Cette place est occupée ou hors de portée. Choisis un autre endroit.'); return false; }
  plan.postes[cote] = { x, z, cap: plan.postes[cote]?.tourne ? plan.postes[cote].cap : regardDoffice(cote, x, z), tourne: plan.postes[cote]?.tourne }; conseil(); return true;
}
const BOUTONS = [['p-chef', CHEF], ['p-gauche', -1], ['p-droite', 1]];
function dessinerPlan() {
  const X = x => x - plan.cx + TAILLE / 2, Z = z => z - plan.cz + TAILLE / 2, u = plan.vue.t / ($('p-carte').clientWidth || 400); cadrerPlan(); // u = un pixel, en mètres
  const texte = (x, y, t, px = 15) => `<text x="${x}" y="${y}" font-size="${px * u}" fill="#fff" stroke="#0f1d45" stroke-width="${4 * u}">${t}</text>`;
  let h = `<image href="${plan.image}" width="${TAILLE}" height="${TAILLE}"/>`; if (plan.zoom) h += `<image href="${plan.zoom.image}" x="${plan.zoom.X}" y="${plan.zoom.Y}" width="${LOUPE}" height="${LOUPE}"/>`;
  const poses = PIONS.filter(c => plan.postes[c]), lieu = c => [X(plan.postes[c].x), Z(plan.postes[c].z)];
  for (const c of [...poses].reverse()) { // les champs d'abord, sous les pions ; seul celui de la couverture se fait tourner
    const p = plan.postes[c], [x, y] = lieu(c), large = c === ROLES.couverture, F = large ? CHAMP : Math.max(2, ...membres(plan.groupe).map(q => Math.hypot(q.x - p.x, q.z - p.z) + 1)), o = large ? OUVERTURE : .45;
    const [a, b] = [-o, o].map(e => `${x + Math.sin(p.cap + e) * F} ${y + Math.cos(p.cap + e) * F}`);
    h += `<path d="M${x} ${y}L${a}A${F} ${F} 0 0 0 ${b}Z" fill="${NOMS[c][1]}" fill-opacity="${large ? .24 : .3}" ${large ? `class="champ" data-tourne="${c}" stroke="${NOMS[c][1]}" stroke-width="${2 * u}"` : 'pointer-events="none"'}/>`;
  }
  h += '<g pointer-events="none">'; // les bâtiments par-dessus : un mur arrête le regard
  for (const o of obstacles) if (o.mur) h += `<rect x="${X(o.x0)}" y="${Z(o.z0)}" width="${o.x1 - o.x0}" height="${o.z1 - o.z0}" fill="#0f1d45"/>`;
  for (const p of PORTES) if (Math.abs(p.x - plan.cx) < 13 && Math.abs(p.z - plan.cz) < 13) h += `<rect x="${X(p.x) - (p.nx ? .18 : 1.7)}" y="${Z(p.z) - (p.nx ? 1.7 : .18)}" width="${p.nx ? .36 : 3.4}" height="${p.nx ? 3.4 : .36}" fill="#f2c230"/>` + texte(X(p.x) - p.nx * 34 * u, Z(p.z) - p.nz * 14 * u + 5 * u, 'Porte');
  if (plan.groupe === 'voiture') { const [ax, az] = surVoiture(0, 2.3); h += texte(X(ax), Z(az) - 8 * u, 'Avant'); for (const c of [1, -1]) { const p = placeJoueur(c); h += `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r=".45" fill="none" stroke="#fff" stroke-width="${2 * u}" stroke-dasharray="${4 * u}"/>`; } }
  for (const p of membres(plan.groupe)) h += `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="${p.siege ? .34 : .55}" fill="none" stroke="#e3323f" stroke-width="${3 * u}"/>` + texte(X(p.x) + (p.siege ? -p.siege * 46 * u : 0), Z(p.z) + (p.siege ? 5 * u : .55 + 17 * u), p.role);
  h += '</g>'; const P = joueur.p; h += `<g pointer-events="none" transform="translate(${X(P.x)} ${Z(P.z)}) rotate(${-joueur.cap * 57.2958})"><path d="M0-.75.55.6 0 .3-.55.6Z" fill="#e3323f" stroke="#fff" stroke-width="${2 * u}"/></g>` + texte(X(P.x), Z(P.z) + .6 + 17 * u, 'Toi');
  const R = Math.max(.42, 13 * u);
  for (const c of poses) {
    const [x, y] = lieu(c);
    h += `${plan.actif === c ? `<circle cx="${x}" cy="${y}" r="${R + 5 * u}" fill="none" stroke="#f2c418" stroke-width="${4 * u}" pointer-events="none"/>` : ''}
      <g class="pion" data-pion="${c}"><circle cx="${x}" cy="${y}" r="${R + 5 * u}" fill="#0000"/><circle cx="${x}" cy="${y}" r="${R}" fill="${NOMS[c][1]}" stroke="#fff" stroke-width="${2 * u}"/><text x="${x}" y="${y + 5 * u}" font-size="${14 * u}" fill="#fff">${NOMS[c][2]}</text></g>`;
  }
  if (plan.conseils) for (const c of PIONS) { // silhouettes en pointillés, à taille réelle : les places conseillées, leur nom à côté
    const q = plan.conseils[c], x = X(q.x), y = Z(q.z), l = Math.max(.5, 9 * u), cote = x < TAILLE / 2 - .1 ? -1 : 1, dy = c === CHEF ? -5 * u : 11 * u;
    h += `<g pointer-events="none"><circle cx="${x}" cy="${y}" r="${l}" fill="${NOMS[c][1]}" fill-opacity=".45" stroke="#0f1d45" stroke-width="${5 * u}"/><circle cx="${x}" cy="${y}" r="${l}" fill="none" stroke="#fff" stroke-width="${3 * u}" stroke-dasharray="${5 * u} ${3 * u}"/>${texte(x + cote * (l + 13 * u), y + dy, NOMS[c][2], 14)}</g>`;
  }
  const e = 5; h += `<path d="M.8 ${TAILLE - .8}h${e}" stroke="#fff" stroke-width="${4 * u}"/>` + texte(.8 + e / 2, TAILLE - 1 - 5 * u, '5 m');
  if (plan.zoom && plan.actif) h += `<g id="p-vise" fill="${NOMS[plan.actif][1]}" fill-opacity=".55" stroke="#fff" stroke-width="${3 * u}" pointer-events="none"><circle r="${R}"/><path d="M${-R * 1.5} 0H${R * 1.5}M0 ${-R * 1.5}V${R * 1.5}" stroke-width="${1.5 * u}"/></g>`;
  $('p-carte').innerHTML = h; if (plan.zoom) viser(plan.zoom.x, plan.zoom.z);
  for (const [id, c] of BOUTONS) { $(id).setAttribute('aria-pressed', plan.actif === c); $(id).lastElementChild.textContent = NOMS[c][0] + (plan.postes[c] ? '' : '\u00a0: à\u00a0placer'); }
  $('p-conseil').textContent = plan.conseils ? 'Masquer le conseil' : 'Placement conseillé'; $('p-conseil').setAttribute('aria-pressed', !!plan.conseils);
  $('p-valider').disabled = !PIONS.every(k => plan.postes[k]);
}
const surPlan = e => { const r = $('p-carte').getBoundingClientRect(), b = $('p-carte').clientLeft, l = $('p-carte').clientWidth; return [plan.cx - TAILLE / 2 + plan.vue.x + (e.clientX - r.left - b) / l * plan.vue.t, plan.cz - TAILLE / 2 + plan.vue.y + (e.clientY - r.top - b) / l * plan.vue.t]; };
$('p-carte').addEventListener('pointerdown', e => {
  if (!plan) return; e.preventDefault(); if (plan.minuteur && !plan.zoom?.fin) return; // la carte s'agrandit : un double-clic ne déplace pas le pion
  const [x, z] = surPlan(e), pion = e.target.closest?.('[data-pion]')?.dataset.pion, tourne = e.target.dataset?.tourne;
  // On choisit un gendarme, puis un clic sur la carte le pose : il ne se fait pas glisser. Seul le champ de la couverture se fait glisser, pour le tourner.
  plan.geste = { pion: +pion || 0, x, z, X: e.clientX, Y: e.clientY };
  if (tourne) { const p = plan.postes[tourne]; Object.assign(plan.geste, { cote: +tourne, cap: p.cap, a: Math.atan2(x - p.x, z - p.z) }); }
  else if (+pion === ROLES.couverture) { const { cap } = plan.postes[pion]; Object.assign(plan.geste, { cote: +pion, cap, a: cap }); } // tirer le pion lui-même : son champ suit le doigt, même quand il sort de la carte
  try { $('p-carte').setPointerCapture(e.pointerId); } catch { /* sans gravité */ }
});
$('p-carte').addEventListener('pointermove', e => {
  if (plan?.zoom && !plan.minuteur && !plan.geste?.tire) { [plan.zoom.x, plan.zoom.z] = surPlan(e); viser(plan.zoom.x, plan.zoom.z); if (plan.retour) retourPrevu(); }
  const g = plan?.geste; if (!g?.cote || !g.tire && Math.hypot(e.clientX - g.X, e.clientY - g.Y) < 8) return; // simple clic : on pose ou on choisit un pion
  const [x, z] = surPlan(e), p = plan.postes[g.cote]; g.tire = true; $('p-carte').classList.add('tire');
  if (Math.hypot(x - p.x, z - p.z) > .3) { p.cap = angle(g.cap + Math.atan2(x - p.x, z - p.z) - g.a); p.tourne = true; if (plan.retour) retourPrevu(); dessinerPlan(); }
});
$('p-carte').addEventListener('pointercancel', () => { $('p-carte').classList.remove('tire'); if (plan) plan.geste = null; });
$('p-carte').addEventListener('pointerup', e => {
  const g = plan?.geste; $('p-carte').classList.remove('tire'); if (!g) return; plan.geste = null;
  if (g.tire || Math.hypot(e.clientX - g.X, e.clientY - g.Y) > 24) return; // orientation, ou doigt qui a glissé
  if (plan.zoom && !plan.zoom.fin && plan.actif) { // déjà agrandie : on ajuste, ou on passe à un autre pion
    if (g.pion && g.pion !== plan.actif) { selectionner(g.pion); return; }
    if (g.pion || poser(plan.actif, g.x, g.z)) { conseil(); retourPrevu(); dessinerPlan(); } else annulerRetour(); return;
  }
  if (g.pion) selectionner(plan.actif === g.pion ? null : g.pion);
  else if (!plan.actif) conseil();
  else if (Math.min(...membres(plan.groupe).map(h => Math.hypot(h.x - g.x, h.z - g.z))) < PRES) { const ok = poser(plan.actif, g.x, g.z); agrandir(g.x, g.z); if (ok) { conseil(); retourPrevu(); } }
  else if (poser(plan.actif, g.x, g.z)) selectionner(suivantAPlacer());
});
function selectionner(c) { plan.actif = c; if (plan.conseils) plan.conseils = conseiller3(); if (plan.zoom) reduire(); conseil(); dessinerPlan(); }
for (const [id, c] of BOUTONS) $(id).onclick = () => selectionner(c);
$('p-conseil').onclick = () => { plan.conseils = plan.conseils ? null : conseiller3(); conseil(); dessinerPlan(); };
/** Au clavier : flèches pour déplacer, Maj + flèches pour tourner la couverture, E pour valider. */
function clavierPlacement(e) {
  if (e.code === 'KeyE') { if (!e.repeat) validerPlacement(); return true; }
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]; if (!d) return false;
  if (!plan.actif) plan.actif = PIONS.find(k => !plan.postes[k]) ?? CHEF;
  const p = plan.postes[plan.actif];
  if (!p) { const h = membres(plan.groupe)[0]; for (let i = 0; i < 48; i++) { const a = i * .4, l = 2 + Math.floor(i / 16) * .8, x = h.x + Math.cos(a) * l, z = h.z + Math.sin(a) * l; if (placeLibre(x, z, plan.actif)) { poser(plan.actif, x, z); break; } } }
  else if (e.shiftKey) { if (plan.actif === ROLES.couverture) p.cap -= (d[0] || d[1]) * .26, p.tourne = true; } else poser(plan.actif, p.x + d[0] * .4, p.z + d[1] * .4);
  if (plan.zoom && !plan.zoom.fin) retourPrevu();
  dessinerPlan(); return true;
}
function validerPlacement() {
  if (!plan || !PIONS.every(k => plan.postes[k])) return;
  dispositif = { groupe: plan.groupe, postes: plan.postes }; const v = plan.verrou; plan = null;
  $('placement').hidden = true; etat = 'jeu'; document.activeElement?.blur(); if (v) verrouiller(); else $('aide').hidden = false;
  const c = dispositif.postes[CHEF], auto = marcheAuto = { x: c.x, z: c.z, cap: angle(c.cap - Math.PI), fin() { if (marcheAuto === auto) marcheAuto = null; if (premiere) lacet = joueur.cap; } }; // le chef rejoint sa place ; une touche de déplacement l'arrête
}
$('p-valider').onclick = validerPlacement; $('replacer').onclick = () => { if (dispositif && etat === 'jeu') ouvrirPlacement(dispositif.groupe); };
addEventListener('resize', () => { if (plan) dessinerPlan(); });

/* ---------- Boucle ---------- */
const V = new THREE.Vector3(), W = new THREE.Vector3();
let formation = 0; // direction de l'escorte, suit le corps du joueur
const TOURNE = .8; // vitesse maximale de rotation de l'escorte (rad/s), pour que les collègues marchent
/* Direction de référence des touches. La caméra revient derrière le gendarme pendant qu'il marche : si les touches suivaient
   la caméra en continu, « à droite » le ferait tourner en rond. La référence est donc fixée quand on change de touche. */
let tete = 0; // à la première personne, de combien la tête est tournée par rapport à la marche
let capVoulu = null; // à la première personne, direction demandée par le joueur ; null à l'arrêt
let refCap = 0, refTouche = '', demiTour = false;
function reference(x, y, n) {
  if (n < .05) { refTouche = ''; demiTour = false; return refCap = lacet; }
  if ((stick.x || stick.y) && premiere) { if (refTouche !== 'manette') { refTouche = 'manette'; refCap = lacet; } return refCap; } // direction donnée par rapport au regard du départ
  if (stick.x || stick.y) { // manette : on dirige en continu, sauf pour un demi-tour
    const a = Math.abs(Math.atan2(x, -y)), avant = demiTour; demiTour = a > (demiTour ? 1.9 : 2.4); if (!demiTour || !avant) refCap = angle(lacet - biais); return refCap; // le décalage de la caméra ne dévie pas la marche
  }
  const t = `${Math.sign(x)},${Math.sign(y)}`; if (t !== refTouche) { refTouche = t; refCap = lacet; }
  return refCap;
}
/** Hors du rôle de chef, le joueur ouvre la marche : les deux autres le suivent, un de chaque côté, un peu en arrière. */
const SUITE = -.9, COTE = 1.75, ouvreLaMarche = () => seconde() && etat !== 'menu';
function placeSuite(cote, sx, cx) {
  const p = moi.p; for (const e of [1, .7, .4]) for (const av of [SUITE, SUITE - .6, SUITE - 1.2]) { const l = cote * COTE * e; if (libre(p.x + cx * l - sx * av, p.z - sx * l - cx * av, .33)) return [l, av]; }
  return [cote * .4, SUITE];
}
/** Meilleure place libre devant le joueur : on réduit l'avance, puis l'écart. */
function placeCollegue(cote, sx, cx) {
  const mesYeux = premiere && !seconde(), serre = mesYeux && camera.aspect < 1, E = serre ? 1.15 : ECART; // téléphone, première personne : plus loin et plus serrés pour rester dans l'image
  for (const e of [1, .75, .5]) for (let av = serre ? 3.6 : mesYeux ? 3 : AVANCE; av >= .3; av -= .3) {
    const l = cote * E * e; let ok = true;
    for (let t = 1; t > .3 && ok; t -= .2) ok = libre(joueur.p.x + (cx * l - sx * av) * t, joueur.p.z + (-sx * l - cx * av) * t, .33);
    if (ok) return [l, av];
  }
  return [cote * .6, .35];
}
/** Le segment a-b traverse-t-il l'obstacle rectangulaire o ? */
function coupe(o, ax, az, bx, bz) {
  const m = .3; let t0 = 0, t1 = 1;
  for (const [a, b, lo, hi] of [[ax, bx, o.x0 - m, o.x1 + m], [az, bz, o.z0 - m, o.z1 + m]]) {
    const d = b - a; if (Math.abs(d) < 1e-6) { if (a <= lo || a >= hi) return false; continue; }
    const u = (lo - a) / d, v = (hi - a) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}
/** Prochain point à viser pour contourner le premier obstacle rencontré, par le chemin le plus court. */
function etape(ax, az, bx, bz) {
  const genants = obstacles.filter(o => o.r === undefined && coupe(o, ax, az, bx, bz)), loin = o => Math.hypot(Math.max(o.x0 - ax, 0, ax - o.x1), Math.max(o.z0 - az, 0, az - o.z1));
  if (!genants.length) return [bx, bz];
  const o = genants.sort((a, b) => loin(a) - loin(b))[0], m = .7, coins = [[o.x0 - m, o.z0 - m], [o.x1 + m, o.z0 - m], [o.x1 + m, o.z1 + m], [o.x0 - m, o.z1 + m]];
  const L = (p, q) => coupe(o, ...p, ...q) ? Infinity : Math.hypot(p[0] - q[0], p[1] - q[1]), A = [ax, az], B = [bx, bz];
  let mieux = Infinity, but = B;
  for (const c of coins) { const cout = L(A, c) + Math.min(L(c, B), ...coins.filter(d => d !== c).map(d => L(c, d) + L(d, B))); if (cout < mieux) { mieux = cout; but = c; } }
  return but;
}
/** Fait marcher un collègue vers (tx,tz) en contournant la personne et le joueur. Renvoie la distance restante. */
function marcherVers(g, tx, tz, vmax, dt) {
  const A = g.avant, reste = Math.hypot(tx - A.x, tz - A.z), [ex, ez] = etape(A.x, A.z, tx, tz);
  let dx = ex - A.x, dz = ez - A.z; const troncon = Math.hypot(dx, dz) || 1e-6;
  if (reste < .02) return reste;
  dx /= troncon; dz /= troncon; let ux = dx, uz = dz;
  for (const o of new Set([...gens.filter(h => !h.siege && !h.statut), joueur.p, moi.p])) {
    if (o === A || g.passe > 0 && o === moi.p) continue;
    const ox = o.x - A.x, oz = o.z - A.z, long = ox * dx + oz * dz, ecart = ox * dz - oz * dx; // ecart : de quel côté est l'obstacle
    if (long > 0 && long < Math.min(troncon, 2.2) && Math.abs(ecart) < .85) { const k = (ecart > 0 ? -1 : 1) * (1 - Math.abs(ecart) / .85) * 1.6; ux += dz * k; uz -= dx * k; }
  }
  const n = Math.hypot(ux, uz) || 1, pas = Math.min(reste, Math.min(vmax, .5 + reste * 4) * dt);
  A.x += ux / n * pas; A.z += uz / n * pas; repousser(A, .33, .33);
  return reste;
}
let controle = null; // personne actuellement encadrée
let guetteur = 1;    // côté du collègue tourné vers l'extérieur ou vers la porte (+1 droite, -1 gauche)
const porteProche = h => PORTES.find(p => Math.hypot(p.x - h.x, p.z - h.z) < 6);
let cotePlayer = 1; // côté de la voiture où se trouve le joueur : +1 conducteur, -1 passager
const coteVoiture = () => Math.sign((joueur.p.x - VOITURE.x) * Math.cos(VOITURE.angle)) || 1;
/** Autour de la voiture : l'un se tient derrière le joueur, le long de la voiture ; l'autre à 10 m devant le pare-chocs, face à la voiture. */
const DISTANCE_AVANT = 10, DERRIERE = .72 /* juste devant la roue arrière */, EN_MARCHE = 1.5, PARE_CHOCS = 2.15;
function posteVoiture(avant) {
  if (avant) { const [x, z] = surVoiture(0, PARE_CHOCS + DISTANCE_AVANT); return [x, z, VOITURE.angle + Math.PI]; }
  const place = placeJoueur(cotePlayer), sinA = Math.sin(VOITURE.angle), cosA = Math.cos(VOITURE.angle);
  const long = p => (p.x - VOITURE.x) * sinA + (p.z - VOITURE.z) * cosA; // position le long de la voiture, vers l'avant
  const [x, z] = surVoiture(cotePlayer * LE_LONG, Math.max(-4, Math.min(long(place), long(joueur.p)) - (Math.hypot(joueur.p.x - place.x, joueur.p.z - place.z) < .4 ? DERRIERE : EN_MARCHE)));
  const [vx, vz] = surVoiture(cotePlayer * .4, 0); return [x, z, Math.atan2(vx - x, vz - z)];
}
/** Poste face à la porte : entre elle et la personne, ou devant elle si le joueur occupe déjà la place. */
function posteDePorte(p, h) {
  const d = Math.hypot(p.x - h.x, p.z - h.z), devant = (l, a) => [p.x + p.nx * a - p.nz * l, p.z + p.nz * a + p.nx * l];
  const choix = [[h.x + (p.x - h.x) / d * 2, h.z + (p.z - h.z) / d * 2], devant(0, 1.8), devant(-1.6, 1.6), devant(1.6, 1.6)];
  return choix.find(([x, z]) => libre(x, z, .35) && equipe().every((p, i) => i && p !== moi.p || seconde() && !conduite.poste || Math.hypot(x - p.x, z - p.z) > 1.2)) ?? choix[1];
}
/** Le joueur dirige-t-il ce collègue ? Sinon (contrôle, menottage) il rejoint sa place tout seul. */
const dirige = g => g === moi.g && !g.mission && etat !== 'menu' && (etat === 'jeu' || !controle);
const enAlerte = () => gens.find(h => (h.menace && !h.statut || h.statut === 'sol' || h.statut === 'leve') && Math.hypot(h.x - joueur.p.x, h.z - joueur.p.z) < 12);
/** Le joueur gêne la voiture contrôlée qui repart : il s'écarte à côté du chef, au bout de deux secondes, ou trois s'il pousse contre elle. */
let gene = 0, degagement = 0; // degagement : secondes pendant lesquelles il s'écarte quoi qu'il arrive
function ecarter(dt) {
  const p = moi.p; degagement = Math.max(0, degagement - dt); if (depart.etat !== 'roule' || !conduite.ecart) { gene = degagement = 0; return null; }
  if (!degagement) {
    gene = Math.hypot(depart.x - p.x, depart.z - p.z) > 4.6 || depart.vitesse > .6 ? 0 : gene + dt; if (gene > 3) { degagement = 3.5; gene = 0; }
    if (!degagement && gene < 2) return null;
  }
  const [x, z] = conduite.ecart, d = Math.hypot(x - depart.x, z - depart.z) || 1;
  return { x: x + (x - depart.x) / d * 1.5, z: z + (z - depart.z) / d * 1.5, cap: moi.cap, fin() {} };
}
/* h : personne à contrôler ; conseil : place conseillée au joueur ; poste : place qu'il a confirmée ; place : celle du chef ;
   cote : côté de l'autre gendarme. Tant que poste est vide, le chef et l'autre gendarme attendent sans se placer. */
const REPOS = { h: null, conseil: null, poste: null, place: null, cote: 0, attente: 1.5, passe: 0, bloque: 0, pres: 0 };
let conduite = { ...REPOS };
/** Affiche une phrase quelques secondes sans bloquer le jeu. */
function annoncer(qui, texte, duree = 4) { dire(qui, texte); const p = $('dialogue').children[1], vu = p.textContent; pause(duree).then(() => { if (etat === 'jeu' && p.textContent === vu) dire(); }); }
/** Où le joueur regarde une fois en place : la personne (appui), la porte, la voiture ou l'extérieur (couverture). */
function regardPoste(h, x, z) {
  if (h.siege) { const [a, b] = role === 'appui' ? surVoiture(h.siege * .4, 0) : [VOITURE.x, VOITURE.z]; return Math.atan2(a - x, b - z); }
  if (role === 'appui') return Math.atan2(h.x - x, h.z - z);
  const p = porteProche(h); return p ? Math.atan2(p.x - x, p.z - z) : Math.atan2(x - h.x, z - h.z);
}
/** Place conseillée, d'après l'endroit où le chef se mettrait. */
function conseiller(h) {
  let p; const porte = !h.siege && role === 'couverture' && porteProche(h);
  if (h.siege) p = role === 'appui' ? surVoiture(h.siege * LE_LONG, -(LE_LONG - .4) / Math.tan(ANGLE) - DERRIERE) : surVoiture(0, PARE_CHOCS + DISTANCE_AVANT);
  else if (porte) p = posteDePorte(porte, h);
  else {
    const c = devant(h), d = Math.hypot(h.x - c.x, h.z - c.z) || 1, fx = (h.x - c.x) / d, fz = (h.z - c.z) / d, r = role === 'appui' ? RAYON : RAYON + AVANCEE;
    const en = (k, l) => { const a = Math.cos(ANGLE), b = Math.sin(ANGLE) * k; return [h.x + (fx * a - fz * b) * l, h.z + (fz * a + fx * b) * l]; }, k = moi.g.cote;
    p = [[k, r], [-k, r], [k, r * .7], [-k, r * .7]].map(q => en(...q)).find(q => libre(...q, .35)) ?? en(k, r);
  }
  return { x: p[0], z: p[1], cap: regardPoste(h, ...p) };
}
/** Le joueur est arrêté, à bonne distance : il peut confirmer sa place. */
function peutConfirmer() {
  const { h, poste } = conduite; if (!seconde() || etat !== 'jeu' || !h || poste || moi.vitesse > .2 || moi.p.y > 0 || enAlerte()) return false;
  const d = Math.hypot(h.x - moi.p.x, h.z - moi.p.z); return d > .8 && d < (role === 'appui' ? 4.5 : h.siege ? 17 : 7.5);
}
function confirmer() {
  const c = conduite, { h } = c, { x, z } = moi.p;
  if (h.siege) { c.place = placeJoueur(h.siege); if (Math.hypot(c.place.x - x, c.place.z - z) < .6) { annoncer('Vous', 'Laisse-moi la place près de la portière : recule un peu.'); return; } }
  else { // les trois gendarmes se répartissent autour de la personne, à partir de la place du joueur
    const b = Math.atan2(x - h.x, z - h.z), P = joueur.p, porte = role === 'appui' && porteProche(h); let mieux = Infinity; c.place = devant(h);
    for (const s of [1, -1]) for (const e of [0, .25, -.25, .5, -.5, .8, -.8]) {
      const a = b + s * (Math.PI - ANGLE) + e, X = h.x + Math.sin(a) * FACE, Z = h.z + Math.cos(a) * FACE; if (!libre(X, Z, .4)) continue;
      const o = a + s * (Math.PI - ANGLE), note = Math.abs(e) * 2 + Math.hypot(X - P.x, Z - P.z) * .3 + (porte || libre(h.x + Math.sin(o) * RAYON, h.z + Math.cos(o) * RAYON, .35) ? 0 : 3); if (note < mieux) { mieux = note; c.place = { x: X, z: Z, cap: a }; }
    }
    c.cote = -Math.sign((h.x - c.place.x) * (z - h.z) - (h.z - c.place.z) * (x - h.x)) || 1; // l'autre va du côté laissé libre
  }
  c.poste = { x, z, cap: regardPoste(h, x, z), siege: h.siege }; controle = h; annoncer('Moi', role === 'appui' ? 'Appui en place.' : 'Couverture en place.', 2); bruit(.05, 2600, .12);
}
const pasEncoreLa = h => !!h.siege && ['attend', 'vient'].includes(depart.etat); // la voiture à contrôler n'est pas encore garée
/** Personne que le joueur approche : le chef vient la contrôler. On la garde tant que le joueur ne s'en éloigne pas. */
function aControler() {
  if (tenue) return membres('voiture').find(g => !g.fait);
  const h = conduite.h, d = g => Math.hypot(g.x - moi.p.x, g.z - moi.p.z); if (h && !h.fait && !emmene(h) && d(h) < (h.siege ? 17 : 10)) return h;
  const q = conduite.poste; if (role === 'couverture' && q?.siege && Math.hypot(q.x - moi.p.x, q.z - moi.p.z) < 1) { const b = membres('voiture').find(g => !g.fait && !emmene(g) && d(g) < 17); if (b) return b; } // l'autre occupant de la voiture suit aussitôt, même si le joueur est posté loin devant
  const v = gens.filter(g => !g.fait && !emmene(g) && !pasEncoreLa(g) && d(g) < PORTEE).sort((a, b) => d(a) - d(b))[0]; return v?.siege ? voulu?.siege && !voulu.fait && !emmene(voulu) ? voulu : membres('voiture').sort((a, b) => a.ordre - b.ordre).find(g => !g.fait) : v ?? null; // le conducteur d'abord
}
/** Chef dirigé par l'ordinateur : il suit le joueur, puis mène le contrôle quand le joueur approche d'une personne. */
function conduire(dt) {
  const c = conduite, P = joueur.p, m = moi.p; c.suit = false; if (etat !== 'jeu' || enAlerte()) { c.h = null; c.attente = 2.3; return null; }
  if ((c.attente -= dt) > 0) return null;
  if (depart.etat === 'roule' && Math.hypot(depart.x - P.x, depart.z - P.z) < 9 && Math.hypot(depart.x - m.x, depart.z - m.z) < 7) { // il s'écarte pour laisser repartir la voiture
    c.h = null; const k = Math.sign((P.x - VOITURE.x) * Math.cos(VOITURE.angle)) || 1; c.ecart ??= surVoiture(k * 3.6, -1.5); const [x, z] = c.ecart; return Math.hypot(x - P.x, z - P.z) > .3 ? { x, z } : null;
  }
  const h = collegues.some(g => g.tient) ? null : aControler();
  if (!h) {
    c.h = c.place = c.poste = null; c.suit = true; const s = Math.sin(formation), k = Math.cos(formation), [l, a] = placeSuite(moi.g.cote, s, k), x = m.x + k * l - s * a, z = m.z - s * l - k * a, d = Math.hypot(x - P.x, z - P.z);
    c.marche = d > (c.marche ? .12 : .4); return c.marche ? { x, z } : null;
  }
  if (c.h !== h) { // la patrouille s'arrête et attend que le joueur confirme sa place
    c.h = h; c.conseil = conseiller(h); const deja = role === 'couverture' && h.siege && c.poste && Math.hypot(c.poste.x - m.x, c.poste.z - m.z) < 1; // même poste pour le conducteur et le passager
    if (tenue) { c.place = tenue.chef; c.poste = { ...tenue.postes.get(moi.g), siege: h.siege }; controle = h; annoncer('Vous', `${h.siege > 0 ? 'Au conducteur' : 'Au passager'} maintenant. Personne ne change de place.`, 3); c.attente = 2.6; return null; }
    if (deja) { c.place = placeJoueur(h.siege); controle = h; annoncer('Vous', 'Au passager maintenant. Reste en couverture, ne bouge pas.', 3); } else { c.poste = c.place = null; annoncer('Vous', role === 'appui' ? 'Place-toi en appui et arrête-toi. On attend ta confirmation.' : 'Place-toi en couverture et arrête-toi. On attend ta confirmation.', 4.5); }
  }
  if (!tenue && c.poste && Math.hypot(c.poste.x - m.x, c.poste.z - m.z) > 1) c.poste = c.place = null; // il a quitté sa place : à confirmer de nouveau
  if (!c.poste) return null;
  if (Math.hypot(P.x - c.place.x, P.z - c.place.z) > .15) return c.place;
  if (controle === h || controle?.siege && h.siege) demander(h); return null;
}
function menerChef(dt, t) {
  const P = joueur.p, ax = P.x, az = P.z, auto = marcheAuto ?? conduire(dt); let reste = 0, vise = joueur.cap; const c = conduite;
  c.passe = Math.max(0, c.passe - dt); const loin = auto && !c.suit ? Math.hypot(auto.x - P.x, auto.z - P.z) : 0;
  if (!loin || loin < c.pres - .2 || loin > c.pres + 1.5) { c.pres = loin; c.bloque = 0; } else if ((c.bloque += dt) > 1.2) { c.passe = 2.5; c.bloque = 0; c.pres = loin; } // le joueur lui barre la route : il passe quand même
  if (auto) { reste = marcherVers({ avant: P, passe: c.passe }, auto.x, auto.z, c.suit || c.h && !marcheAuto ? RATTRAPAGE : MARCHE, dt); repousser(P, .45, 1.15); }
  joueur.vitesse = amorti(joueur.vitesse, Math.hypot(P.x - ax, P.z - az) / dt, 15, dt); joueur.m.position.set(P.x, .05, P.z);
  const qui = enCours ?? enAlerte() ?? conduite.h;
  if (auto && (reste > .35 || c.suit && joueur.vitesse > .5)) vise = Math.atan2(ax - P.x, az - P.z);
  else if (c.suit) vise = moi.cap;
  else if (qui) { vise = Math.atan2(P.x - qui.x, P.z - qui.z); if (qui.siege) { const p = placeJoueur(qui.siege); if (Math.hypot(P.x - p.x, P.z - p.z) < .9) vise = p.cap; } }
  if (marcheAuto && reste < .06 && Math.abs(angle(joueur.cap - marcheAuto.cap)) < .06) marcheAuto.fin();
  joueur.cap = angle(joueur.cap + angle(vise - joueur.cap) * (1 - Math.exp(-9 * dt))); joueur.m.rotation.y = joueur.cap + Math.PI; animer(joueur.m, joueur.vitesse, dt, t);
}
function bouger(dt, t) {
  if (etat === 'trajet') return trajet.avancer(dt, t);
  if (volant.actif && volant.arret) descendreVolant();
  if (etat === 'volant') { volant.avancer(dt, t, commandes(dt, patrouille.cap)); for (const q of [moi, ...places]) q.p.set(patrouille.x, 0, patrouille.z); return; }
  if (mission.actif) { mission.avancer(dt, t); const e = mission.p; moi.p.set(e.x, 0, e.z); return; }
  let x = 0, y = 0;
  if (etat === 'jeu') {
    const k = (...c) => c.some(i => touches.has(i)) ? 1 : 0;
    x = k('KeyD') - k('KeyA') + stick.x; y = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + stick.y;
    const f = (k('ArrowLeft') - k('ArrowRight')) * 2.2 * dt; if (f) { lacet = angle(lacet + f); refCap = angle(refCap + f); regarde += Math.abs(f) * 100; vueAuto = derriere = null; regardLibre = performance.now(); }
  }
  if ((x || y) && etat === 'jeu') marcheAuto = null; // le joueur reprend la main
  const n = Math.hypot(x, y), ecart = seconde() && etat === 'jeu' ? ecarter(dt) : null, auto = seconde() ? n < .05 || degagement ? ecart : null : marcheAuto; let resteAuto = 0; if (n > 1) { x /= n; y /= n; }
  const retard = Math.abs(angle(moi.cap - formation)), v = MARCHE * (retard > .8 && !seconde() ? .55 : 1); // laisse les collègues repasser devant sans courir
  const repere = reference(x, y, n), s = Math.sin(repere), c = Math.cos(repere), P = moi.p, sens = { x: c * x + s * y, z: -s * x + c * y };
  capVoulu = null; if (!premiere || n <= .05 || etat !== 'jeu') tete = 0;
  if (premiere && n > .05 && etat === 'jeu') { // jamais de pas de côté : le regard se tourne vers la direction demandée et l'on marche droit devant soi
    vueAuto = null; capVoulu = Math.atan2(-sens.x, -sens.z); const marche = lacet - tete, e = angle(capVoulu - marche), k = Math.min(1, n) * Math.max(0, Math.cos(e)) ** 2;
    const pas = marche + Math.max(-3.6 * dt, Math.min(3.6 * dt, e * (1 - Math.exp(-9 * dt)))); tete = amorti(tete, performance.now() - regardLibre > 1200 ? tournerVersVoiture(capVoulu) ?? 0 : 0, 2.4, dt); lacet = angle(pas + tete); sens.x = -Math.sin(pas) * k; sens.z = -Math.cos(pas) * k; // la tête suit la voiture qui arrive, sans dévier la marche
  }
  const ax = P.x, az = P.z, aMoi = !seconde() || dirige(moi.g);
  if (aMoi) {
  moi.vx = amorti(moi.vx ?? 0, sens.x * v, 10, dt); moi.vz = amorti(moi.vz ?? 0, sens.z * v, 10, dt); if (auto || etat !== 'jeu') moi.vx = moi.vz = 0; // départ et arrêt progressifs
  P.x += moi.vx * dt; P.z += moi.vz * dt; if (auto) resteAuto = marcherVers({ avant: P }, auto.x, auto.z, MARCHE, dt); repousser(P, .45, 1.15);
  moi.vitesse = amorti(moi.vitesse, Math.hypot(P.x - ax, P.z - az) / dt, 15, dt);
  moi.vy -= 15 * dt; P.y += moi.vy * dt; if (P.y <= 0) { P.y = 0; moi.vy = 0; }
  moi.m.position.set(P.x, P.y + .05, P.z); 
  // Le corps regarde dans le sens de la marche ; à l'arrêt près de quelqu'un, il se tourne vers lui.
  const qui = enCours ?? auSol() ?? cible; let vise = moi.cap;
  if (n > .05) {
    vise = premiere ? lacet : Math.atan2(-(c * x + s * y), s * x - c * y);
    if (!premiere) derriere = vise; // la caméra revient derrière lui
  } else if (auto && resteAuto > .35) { vise = Math.atan2(ax - P.x, az - P.z); if (etat === 'jeu') { if (premiere) lacet = angle(lacet + angle(vise - lacet) * (1 - Math.exp(-4 * dt))); else derriere = vise; } }
  else if (auto) vise = auto.cap;
  else if (premiere && !qui) vise = lacet; // les collègues restent devant le regard
  else if (qui) {
    vise = Math.atan2(P.x - qui.x, P.z - qui.z);
    if (qui.siege) { const p = placeJoueur(qui.siege); if (Math.hypot(P.x - p.x, P.z - p.z) < .9) vise = p.cap; } // arrivé à sa place : 60 degrés
    { const p = placeChef(qui); if (p && Math.hypot(P.x - p.x, P.z - p.z) < .4) vise = p.cap; } // place et direction choisies sur la carte
  }
  const g = moi.g; if (conduite.h && etat === 'jeu' && n <= .05 && !qui && !premiere) { const b = conduite.poste ?? conduite.conseil; vise = Math.hypot(P.x - b.x, P.z - b.z) < .7 ? b.cap - Math.PI : versPersonne(conduite.h); } // à son poste, il se tourne du bon côté
  if (auto) { if (resteAuto < .06 && Math.abs(angle(moi.cap - auto.cap)) < .06) auto.fin(); }
  moi.cap = angle(moi.cap + angle(vise - moi.cap) * (1 - Math.exp(-12 * dt))); moi.m.rotation.y = moi.cap + Math.PI;
  animer(moi.m, moi.vitesse, dt, t, P.y > .05); if (g) { g.vitesse = moi.vitesse; g.cap = moi.cap + Math.PI; gestes(g, dt); g.m.userData.os.tete.rotation.y = amorti(g.m.userData.os.tete.rotation.y, 0, 6, dt); } tenirArme(dt, n > .05 || auto);
  }
  if (seconde()) menerChef(dt, t);
  surveillerPlaces();

  formation = angle(formation + Math.max(-TOURNE * dt, Math.min(TOURNE * dt, angle((ouvreLaMarche() ? moi : joueur).cap - formation) * (1 - Math.exp(-5 * dt)))));
  const sf = Math.sin(formation), cf = Math.cos(formation);
  const C = joueur.p, dist = h => Math.hypot(h.x - C.x, h.z - C.z), facile = mode === 'facile' || seconde();
  if (!facile) suivreDispositif(dist);
  else if (controle && (dist(controle) > DEPART && !conduite.poste || emmene(controle) || controle.fait) && etat === 'jeu') controle = null;
  if (seconde() && etat === 'jeu' && !enAlerte() && (controle !== conduite.h || !conduite.poste)) controle = null; // pas encore confirmé, ou parti
  if (!controle && facile) {
    controle = gens.filter(h => dist(h) < APPROCHE && (!seconde() || h === conduite.h && conduite.poste) && !h.fait && !emmene(h) && !pasEncoreLa(h)).sort((a, b) => dist(a) - dist(b))[0] ?? null;
    if (controle?.siege) { cotePlayer = coteVoiture(); guetteur = -cotePlayer; } // celui qui est déjà du côté du capot part à l'avant
  }
  if (controle?.siege && Math.abs(C.x - VOITURE.x) > .9) cotePlayer = coteVoiture();
  const porte = controle && !controle.siege && porteProche(controle);
  if (!porte) { if (!controle?.siege) guetteur = 1; }
  else { // le collègue du côté de la porte s'en charge ; marge pour éviter les échanges incessants
    const d = dist(controle) || 1, cote = (-(controle.z - C.z) * (porte.x - controle.x) + (controle.x - C.x) * (porte.z - controle.z)) / d;
    if (Math.abs(cote) > .8) guetteur = Math.sign(cote);
  }
  if (seconde()) guetteur = ROLES.couverture; // les rôles ne s'échangent pas
  for (const g of collegues) {
    const libreDe = dirige(g), aller = (x, z, v) => libreDe ? Math.hypot(x - g.avant.x, z - g.avant.z) : marcherVers(g, x, z, v, dt);
    const M = ouvreLaMarche() ? moi.p : C, monde = (l, a) => [M.x + cf * l - sf * a, M.z - sf * l - cf * a], ax = g.avant.x, az = g.avant.z;
    let cap = formation + Math.PI, regard = 0;
    if (g.mission) { // va menotter la personne au sol
      g.mode = 'poste'; const p = g.but = g.mission; g.reste = marcherVers(g, p.x, p.z, PAS_COLLEGUE, dt);
      cap = g.reste > .4 ? Math.atan2(g.avant.x - ax, g.avant.z - az) : p.cap;
    } else if (tenue) { // entre le conducteur et le passager, il ne bouge pas
      g.mode = 'poste'; const p = g.but = tenue.postes.get(g); if (!libreDe && marcherVers(g, p.x, p.z, PAS_COLLEGUE, dt) > .5) cap = Math.atan2(g.avant.x - ax, g.avant.z - az); else { cap = p.cap; regard = g.cote === ROLES.couverture ? Math.sin(t * .5) * .6 : 0; }
    } else if (dispositif) { // mode difficile : place choisie par le joueur
      g.mode = 'poste'; const p = g.but = dispositif.postes[g.cote];
      if (marcherVers(g, p.x, p.z, PAS_COLLEGUE, dt) > .5) cap = Math.atan2(g.avant.x - ax, g.avant.z - az); else { cap = p.cap; regard = g.cote === ROLES.couverture ? Math.sin(t * .5) * .8 : 0; } // la couverture balaie son champ du regard
    } else if (controle) {
      g.mode = 'poste';
      const h = controle, d = dist(h) || 1, fx = (h.x - C.x) / d, fz = (h.z - C.z) / d; // axe joueur -> personne ; sa droite est (-fz, fx)
      const av = Math.cos(ANGLE), la = Math.sin(ANGLE) * (seconde() && conduite.cote || g.cote), vx = fx * av - fz * la, vz = fz * av + fx * la;
      let ray = RAYON; const guette = g.cote === guetteur, max = guette ? RAYON + AVANCEE : RAYON;
      while (ray < max - .01 && libre(h.x + vx * (ray + .1), h.z + vz * (ray + .1), .35)) ray += .1; // s'arrête avant un obstacle
      const auto = g === moi.g && conduite.poste ? [conduite.poste.x, conduite.poste.z, conduite.poste.cap] : h.siege && posteVoiture(guette); // [x, z, regard]
      const but = auto ? auto.slice(0, 2) : guette && porte ? posteDePorte(porte, h) : [h.x + vx * ray, h.z + vz * ray];
      g.but = { x: but[0], z: but[1] };
      const reste = aller(...but, PAS_COLLEGUE);
      const dx = h.x - g.avant.x, dz = h.z - g.avant.z;
      if (auto) { cap = auto[2]; regard = Math.sin(t * .7) * .2; }
      else if (!guette) cap = Math.atan2(dx, dz);                                // surveille la personne
      else if (porte) { cap = Math.atan2(porte.x - g.avant.x, porte.z - g.avant.z); regard = Math.sin(t * .7) * .2; } // surveille la porte
      else { cap = Math.atan2(-dx, -dz); regard = Math.sin(t * .7) * .55; }       // surveille les alentours
      g.but.cap = cap; if (reste > .5) { cap = Math.atan2(g.avant.x - ax, g.avant.z - az); regard = 0; }
    } else if (libreDe) g.mode = 'retour';
    else if (seconde() && etat === 'jeu' && conduite.h && !conduite.poste) { g.mode = 'poste'; cap = Math.atan2(conduite.h.x - g.avant.x, conduite.h.z - g.avant.z); } // attend la confirmation du joueur
    else {
      const [l, a] = (ouvreLaMarche() ? placeSuite : placeCollegue)(g.cote, sf, cf);
      if (g.mode === 'poste') g.mode = 'retour';
      if (g.mode === 'retour') {
        if (marcherVers(g, ...monde(l, a), RATTRAPAGE, dt) < .5) {
          g.mode = 'escorte'; const X = g.avant.x - M.x, Z = g.avant.z - M.z; g.lat = cf * X - sf * Z; g.av = -sf * X - cf * Z;
        } else cap = Math.atan2(g.avant.x - ax, g.avant.z - az);
      } else {
        g.lat = amorti(g.lat, l, 6, dt); g.av = amorti(g.av, a, 6, dt);
        if (!libre(...monde(g.lat, g.av), .25)) { g.lat = amorti(g.lat, l, 30, dt); g.av = amorti(g.av, a, 30, dt); }
        const [X, Z] = monde(g.lat, g.av), D = Math.hypot(X - g.avant.x, Z - g.avant.z), pas = RATTRAPAGE * dt;
        if (D > 14 || etat === 'menu') g.avant.set(X, 0, Z); // mise en place au départ
        else if (D > 1.5) { marcherVers(g, X, Z, RATTRAPAGE, dt); cap = Math.atan2(g.avant.x - ax, g.avant.z - az); }
        else if (D > pas) { g.avant.x += (X - g.avant.x) / D * pas; g.avant.z += (Z - g.avant.z) / D * pas; } else g.avant.set(X, 0, Z);
      }
      { const X = g.avant.x - ax, Z = g.avant.z - az, w = Math.hypot(X, Z) / dt; if (w > .8 && w < 6) cap = Math.atan2(X, Z); } // il regarde où il marche, jamais de pas chassés
      if (g.vitesse < .5) regard = Math.sin(t * .6 + g.cote) * .35;
    }
    if ((role === 'couverture' || riposte.h && !seconde() && g.cote === ROLES.appui) && g !== moi.g && !g.mission && !g.tient && g.vitesse < .4) { const h = enAlerte(); if (h && h.statut !== 'leve') { cap = Math.atan2(h.x - g.avant.x, h.z - g.avant.z); regard = 0; } } // face au couteau, l'appui ne quitte plus la personne des yeux
    if (libreDe) continue; // déjà déplacé et animé par le joueur
    const d = Math.hypot(g.avant.x - ax, g.avant.z - az);
    g.vitesse = amorti(g.vitesse, d < 3 ? d / dt : 0, 10, dt);
    g.m.position.set(g.avant.x, .05, g.avant.z);
    g.cap = (g.cap ?? cap) + angle(cap - (g.cap ?? cap)) * (1 - Math.exp(-(g.mode === 'escorte' ? 8 : 7) * dt)); g.m.rotation.y = g.cap;
    animer(g.m, g.vitesse < .15 ? 0 : g.vitesse, dt, t); gestes(g, dt); riposter(g, dt);
    const T = g.m.userData.os.tete.rotation; T.y = amorti(T.y, regard, 6, dt);
    if (g === moi.g) { moi.cap = angle(g.cap - Math.PI); moi.vitesse = g.vitesse; moi.vx = moi.vz = 0; tenirArme(dt, g.vitesse > .3); }
  }
}
/** Anneau au sol : sous le personnage choisi au menu, puis à l'endroit du poste à rejoindre ; la pointe montre où regarder. */
const anneau = (() => {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#ffd23e', side: THREE.DoubleSide }), a = new THREE.Mesh(new THREE.RingGeometry(.46, .6, 40), m), f = new THREE.Mesh(new THREE.CircleGeometry(.24, 3, -Math.PI / 2), m);
  a.rotation.x = f.rotation.x = -Math.PI / 2; f.position.z = .82; g.add(a, f); g.visible = false; scene.add(g); return g;
})();
/** Mode facile, hors rôle de chef : la place conseillée est montrée. */
const attendu = () => seconde() && mode === 'facile' && etat === 'jeu' && !!conduite.h && !conduite.poste && !enAlerte();
function vivre(dt, t) {
  cible = null; let mieux = PORTEE; suivreTir(dt, t);
  for (const h of gens) {
    const dx = joueur.p.x - h.x, dz = joueur.p.z - h.z, d = Math.hypot(dx, dz), o = h.m.userData.os;
    tomber(h, dt); if (h.statut === 'part') { rentrer(h, dt, t); continue; } if (h.statut === 'parti') continue;
    if (h.statut) { maitriser(h, dt, t); continue; }
    const dm = seconde() ? Math.hypot(moi.p.x - h.x, moi.p.z - h.z) : d; if (dm < mieux && etat === 'jeu' && !h.fait && !pasEncoreLa(h) && (!seconde() || h.menace)) { mieux = dm; cible = h; } // seul le chef demande les papiers
    if (h.siege) { asseoir(h, d, dx, dz, dt, t); continue; }
    const vers = d < 8 ? Math.atan2(dx, dz) : h.angle;
    h.m.rotation.y += angle(vers - h.m.rotation.y) * (1 - Math.exp(-5 * dt));
    animer(h.m, 0, dt, t);
    h.geste = amorti(h.geste, h.tend ? 1 : 0, 9, dt);
    const att = 1 - h.geste, loin = d < 7 ? 0 : 1; h.loin = amorti(h.loin ?? 1, loin, 5, dt);
    o.brasD.rotation.x = -1.25 * h.geste - .5 * h.loin * att; o.coudeD.rotation.x = -.2 - 1.45 * h.loin * att; // regarde l'heure en attendant
    o.tete.rotation.x = .3 * h.loin; o.tete.rotation.y = Math.sin(t * .5 + h.x) * .5 * h.loin;
    o.corps.rotation.z = Math.sin(t * .9 + h.x) * .025;
    const p = h.main = amorti(h.main ?? 0, h.poche ? 1 : 0, 6, dt), m = h.poing = amorti(h.poing ?? 0, h.menace ? 1 : 0, 7, dt); // main dans la poche arrière, puis couteau pointé devant lui
    if (p > .01 || m > .01) {
      const b = o.brasD.rotation, c = o.coudeD.rotation; b.x += (.5 - b.x) * p; c.x += (-.85 - c.x) * p; b.z += (.05 - b.z) * p;
      b.x += (-.2 + Math.sin(t * 2.3) * .03 - b.x) * m; c.x += (-.95 + Math.sin(t * 3.1) * .03 - c.x) * m; b.z += (-.12 - b.z) * m; h.m.userData.serrer?.(m);
      o.jambeG.rotation.x -= .22 * m; o.genouG.rotation.x += .3 * m; o.jambeD.rotation.x += .1 * m; o.genouD.rotation.x += .16 * m; o.corps.rotation.x += .08 * m;
    }
    presenter(h, o.mainD, dt);
  }
  appuiAutonome(); conclure(dt);
  { const sol = etat === 'jeu' && role !== 'couverture' && auSol(), v = sol || etat === 'jeu' && aEmbarquer(); $('interpeller').hidden = !v; if (v) { cible = null; $('interpeller').lastElementChild.textContent = (role === 'chef' ? 'Ordre à l\'appui : ' : '') + (sol ? role === 'chef' ? 'interpeller' : 'Interpeller' : role === 'chef' ? 'faire monter en voiture' : 'Faire monter dans la voiture'); } }
  patrouille.avancer(dt, t, [...(mission.actif ? [] : [joueur.p, ...collegues.map(g => g.avant)]), ...gens.filter(h => !h.siege && h.statut !== 'assis' && h.statut !== 'parti')]);
  { const etait = depart.etat, autres = [...gens.filter(h => !h.siege && h.statut !== 'parti'), { x: patrouille.x, z: patrouille.z }];
    if (etait === 'attend' || etait === 'vient') { if (!mission.actif && etat !== 'trajet' && etat !== 'menu') { depart.venir(dt, (etat === 'jeu' || etat === 'volant') && !!prochain()?.siege, moi.p, [...equipe().filter(p => p !== moi.p), ...autres]); } }
    else depart.avancer(dt, [joueur.p, ...collegues.map(g => g.avant), ...autres]); if (etait !== 'garee') for (const h of membres('voiture')) { h.x = depart.x + Math.cos(depart.cap) * h.siege * .4; h.z = depart.z - Math.sin(depart.cap) * h.siege * .4; } }
  const conf = !cible && peutConfirmer(), brigade = !cible && !conf && peutEmmener(); if (brigade) $('action').lastElementChild.textContent = 'Emmener la personne à la brigade'; $('action').hidden = !conf && !brigade && (!cible || cible.menace && (arme === 'taser' || role === 'couverture' || riposte.h === cible)); if (conf) $('action').lastElementChild.textContent = role === 'appui' ? 'Appui en place' : 'Couverture en place'; $('hud').classList.toggle('controle', !!enCours);
  if (cible) $('action').lastElementChild.textContent = cible.menace ? role === 'chef' ? 'Ordre à l\'appui : Taser' : 'Sortir le Taser' : cible.siege === 1 ? 'Contrôler le conducteur' : cible.siege === -1 ? 'Contrôler le passager' : "Demander la carte d'identité";
  cadreArrivee.visible = enPartie() && !mission.actif && ['attend', 'vient'].includes(depart.etat) && !!prochain()?.siege;
  for (const m of marques) m.visible = enPartie() && !seconde() && depart.etat === 'garee' && !tenue && !gens.find(h => h.siege === m.userData.siege).fait && Math.hypot(joueur.p.x - VOITURE.x, joueur.p.z - VOITURE.z) < 16;
  { const b = conduite.conseil, v = etat === 'menu' ? moi.p : attendu() ? b : null; anneau.visible = !!v; if (v) { anneau.position.set(v.x, .08, v.z); anneau.rotation.y = etat === 'menu' ? Math.PI : b.cap; anneau.scale.setScalar(etat === 'menu' ? 1 : 1 + Math.sin(t * 4) * .06); anneau.children[1].visible = etat !== 'menu'; } }
  // Moteur allumé : vibration et fumée, sans bruit
  voiture.m.position.y = Math.sin(t * 62) * .004; voiture.m.rotation.z = Math.sin(t * 47) * .0015;
  fumee.forEach((f, i) => { const k = (t * .55 + i / fumee.length) % 1, l = -.55 + Math.sin(i * 9) * .12 * k, a = -2.7 - k * 1.1, x = depart.x + l * Math.cos(depart.cap) + a * Math.sin(depart.cap), z = depart.z - l * Math.sin(depart.cap) + a * Math.cos(depart.cap); f.position.set(x, .36 + k * .75, z); f.scale.setScalar(.06 + k * .24); f.material.opacity = .55 * (1 - k); });
}
/** Le petit document passe de la main de la personne au centre de l'écran. */
function presenter(h, main, dt) {
  if (h !== enCours || !petite.visible) return;
  if (!vol) { main.getWorldPosition(petite.position); petite.position.y += .07; }
  else { vol.t = Math.min(1, vol.t + dt / .5); if (seconde()) joueur.m.userData.os.mainD.getWorldPosition(W); else { camera.getWorldDirection(V); W.copy(camera.position).addScaledVector(V, .5); } petite.position.lerpVectors(vol.de, W, vol.t ** 2); }
  petite.quaternion.copy(camera.quaternion);
}
/** Occupant de la voiture : seule la tête suit le joueur ; il tend le document par la fenêtre. */
function asseoir(h, d, dx, dz, dt, t) {
  const o = h.m.userData.os, s = h.siege, travers = !!tenue && tenue.cote !== s, [bras, coude, main] = s > 0 !== travers ? [o.brasG, o.coudeG, o.mainG] : [o.brasD, o.coudeD, o.mainD];
  animer(h.m, 0, dt, t); h.geste = amorti(h.geste, h.tend ? 1 : 0, 9, dt);
  const cote = h.fait && depart.etat === 'roule' ? 0 : d < 8 ? Math.max(-1.3, Math.min(1.3, angle(Math.atan2(dx, dz) - depart.cap))) : Math.sin(t * .5 + s) * .3;
  o.tete.rotation.y = amorti(o.tete.rotation.y, cote, 5, dt);
  if (s > 0) { o.brasG.rotation.x = o.brasD.rotation.x = -.75; o.coudeG.rotation.x = o.coudeD.rotation.x = -.75; } // mains sur le volant
  if (h.m.userData.assis) {
    o.corps.rotation.x = -.1; o.jambeG.rotation.x = o.jambeD.rotation.x = -1.42; o.jambeG.rotation.z = .08; o.jambeD.rotation.z = -.08; o.genouG.rotation.x = o.genouD.rotation.x = .55;
    if (s > 0) { o.brasG.rotation.x = o.brasD.rotation.x = -.98; o.coudeG.rotation.x = o.coudeD.rotation.x = -.62; } else { o.brasG.rotation.x = o.brasD.rotation.x = -.42; o.coudeG.rotation.x = o.coudeD.rotation.x = -.8; }
  }
  if (travers) { bras.rotation.x += (-1.15 - bras.rotation.x) * h.geste; coude.rotation.x *= 1 - h.geste; bras.rotation.z = -s * (.1 + .5 * h.geste); } // il tend le document devant son voisin, vers la portière du chef
  else { bras.rotation.x *= 1 - h.geste; coude.rotation.x *= 1 - h.geste; bras.rotation.z = s * (.1 + 1.45 * h.geste); }
  presenter(h, main, dt);
}
/* ---------- Caméra : elle garde toujours les trois gendarmes dans l'image ---------- */
const dansMur = (X, Z) => obstacles.some(o => o.mur && X > o.x0 - .3 && X < o.x1 + .3 && Z > o.z0 - .3 && Z < o.z1 + .3);
const cadre = { x: .6, y: 0, d: 4.4 }; // décalage à droite, en hauteur, et recul de la caméra par rapport au joueur
let recul = 1;
function axes(yaw, tang) {
  const s = Math.sin(yaw), c = Math.cos(yaw), h = Math.cos(tang), v = Math.sin(tang);
  return { d: [c, 0, -s], a: [-s * h, -v, -c * h], h: [-s * v, h, -c * v] }; // droite, avant, haut
}
const scal = (u, x, y, z) => u[0] * x + u[1] * y + u[2] * z;
/** Plus petit recul (et décalages) pour que tous les points {x,z} tiennent dans l'image. bas : limite inférieure utilisable, de -1 à 1. */
function ajuster(points, o, yaw, tang, bas, prefere) {
  const A = axes(yaw, tang), tv = Math.tan(camera.fov * Math.PI / 360), th = tv * camera.aspect * .9, haut = enCours ? .9 : .8;
  let g = -Infinity, dr = Infinity, hi = -Infinity, lo = Infinity, D = enCours ? 7 : 4.4;
  for (const p of points) for (const y of [.05, 1.98]) {
    const X = p.x - o.x, Y = y - o.y, Z = p.z - o.z, x = scal(A.d, X, Y, Z), v = scal(A.h, X, Y, Z), f = scal(A.a, X, Y, Z);
    g = Math.max(g, x + .4 - th * f); dr = Math.min(dr, x - .4 + th * f); hi = Math.max(hi, v - haut * tv * f); lo = Math.min(lo, v - bas * tv * f); D = Math.max(D, 2.9 - f);
  }
  D = Math.min(17, Math.max(D, (g - dr) / (2 * th), (hi - lo) / (tv * (haut - bas))));
  const borne = (v, a, b) => a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
  return { x: borne(prefere, g - th * D, dr + th * D), y: borne(0, hi - haut * tv * D, lo - bas * tv * D), d: D };
}
const position = (o, A, c, k = 1) => [o.x + (A.d[0] * c.x + A.h[0] * c.y - A.a[0] * c.d) * k, o.y + (A.h[1] * c.y - A.a[1] * c.d) * k, o.z + (A.d[2] * c.x + A.h[2] * c.y - A.a[2] * c.d) * k];
/** Part du trajet joueur -> caméra qui reste hors des murs et du sol (1 = rien ne gêne). */
function degage(o, A, c) { for (let k = .05; k <= 1.001; k += .05) { const [X, Y, Z] = position(o, A, c, k); if (Y < .3 || dansMur(X, Z)) return Math.max(.08, k - .05); } return 1; }
/** Bas de l'image utilisable : au-dessus du panneau de dialogue pendant un contrôle. */
const basUtile = () => Math.min(.3, -.96 + 2 * (innerWidth <= 700 ? 335 : 235) / innerHeight), BAS_JEU = -.9;
/** Pendant un contrôle, la caméra est à HAUTEUR mètres du sol, en trois quarts arrière du joueur (TROIS_QUARTS : écart avec son dos). */
const HAUTEUR = 5, TROIS_QUARTS = 40 * Math.PI / 180;
/** Inclinaison qui place la caméra à HAUTEUR quand tous les points tiennent dans l'image. */
function plongee(points, o, yaw) {
  let a = .08, b = .95;
  for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (position(o, axes(yaw, m), ajuster(points, o, yaw, m, basUtile(), 0))[1] < HAUTEUR) a = m; else b = m; }
  return (a + b) / 2;
}
/** Au début d'un contrôle, cherche le trois quarts arrière d'où l'on voit le mieux les trois gendarmes et la personne, sans que l'un cache l'autre. */
function choisirVue(h) {
  const place = !h.statut && gens.includes(h) && placeChef(h) || (h.siege ? placeJoueur(h.siege) : h.statut ? { x: joueur.p.x, z: joueur.p.z } : devant(h)), o = { x: place.x, y: 1.8, z: place.z };
  let autres = collegues.map(g => g.but ?? g.avant);
  const cote = tenue ? tenue.cote : h.siege; if (h.siege && tenue) autres = [...tenue.postes.values()]; else if (h.siege && !dispositif) autres = [surVoiture(h.siege * LE_LONG, -(LE_LONG - .4) / Math.tan(ANGLE) - DERRIERE), surVoiture(0, PARE_CHOCS + DISTANCE_AVANT)].map(([x, z]) => ({ x, z }));
  const pts = [place, ...autres, { x: h.x, z: h.z }], base = h.siege ? VOITURE.angle + Math.PI : Math.atan2(place.x - h.x, place.z - h.z); let mieux = null;
  for (let i = -14; i <= 14; i++) {
    const ecart = i * 5 * Math.PI / 180; if (Math.abs(ecart) < .43) continue; // jamais juste derrière : de 25 à 70 degrés
    if (h.siege && ecart * cote > 0) continue; // voiture : trois quarts arrière, du côté du joueur
    const yaw = angle(base + ecart), tang = plongee(pts, o, yaw), A = axes(yaw, tang), c = ajuster(pts, o, yaw, tang, basUtile(), 0), [X, Y, Z] = position(o, A, c);
    let cout = Math.max(0, c.d - 7) * 2 + Math.abs(Math.abs(ecart) - TROIS_QUARTS) * 8 + (1 - degage(o, A, c)) * 40;
    for (const b of obstacles) if (b.r !== undefined ? b.h === 3 : b.h === .8) { // arbre autour de la caméra ou devant quelqu'un
      const bx = b.x ?? (b.x0 + b.x1) / 2, bz = b.z ?? (b.z0 + b.z1) / 2; if (Math.hypot(X - bx, Z - bz) < 3.2) cout += 40;
      for (const p of pts) for (let k = .15; k < .8; k += .1) if (Math.hypot(X + (p.x - X) * k - bx, Z + (p.z - Z) * k - bz) < 1.8) { cout += 10; break; }
    }
    if (obstacles.some(b => b.mur && X > b.x0 - 1.8 && X < b.x1 + 1.8 && Z > b.z0 - 1.8 && Z < b.z1 + 1.8)) cout += 30; // dans un balcon
    if (h.siege && (X - VOITURE.x) * Math.cos(VOITURE.angle) * cote < 1.2) cout += 25; // la voiture cacherait tout le monde
    const vus = pts.map(p => { const x = p.x - X, y = 1.7 - Y, z = p.z - Z, f = scal(A.a, x, y, z); return { f, x: scal(A.d, x, y, z) / f, y: scal(A.h, x, y, z) / f }; });
    vus.forEach((p, a) => vus.forEach(q => { // q, plus proche, cache-t-il p ?
      if (q.f > p.f - .1) return; const large = .85 / q.f, e = Math.abs(p.x - q.x); if (e < large && p.y - q.y < 1.3 / q.f) cout += 16 * (1 - e / large);
    }));
    if (!mieux || cout < mieux.cout) mieux = { cout, lacet: yaw, tangage: tang };
  }
  return mieux;
}
/** Première personne : la caméra est à hauteur des yeux. */
function yeux(dt) {
  const P = moi.p, k = 1 - Math.exp(-5 * dt);
  { // le champ s'élargit pour garder les deux collègues dans l'image
    let demi = 0; for (const q of compagnons()) { const X = q.x - P.x, Z = q.z - P.z, f = -X * Math.sin(lacet) - Z * Math.cos(lacet), l = Math.abs(X * Math.cos(lacet) - Z * Math.sin(lacet)); if (f > .8) demi = Math.max(demi, (l + .45) / f); }
    const e = camera.aspect < 1, but = 2 * Math.atan(Math.min(Math.max(demi / camera.aspect, Math.tan((e ? 80 : 68) * Math.PI / 360)), Math.tan((e ? 100 : 80) * Math.PI / 360))) * 180 / Math.PI;
    camera.fov = amorti(camera.fov, but, 3, dt); camera.updateProjectionMatrix();
  }
  if (!vueAuto && etat === 'jeu' && moi.vitesse > .3 && performance.now() - regardLibre > 1200) { // en marchant, le regard ne laisse pas sortir la personne de l'image
    const h = approche = tournerVersVoiture(lacet) === null ? enVueDevant(lacet) : null; if (h && (capVoulu === null || Math.abs(angle(versPersonne(h) - capVoulu)) < .6)) { // on ne ramène pas le regard vers la personne si le joueur s'en va ailleurs
      const e = angle(versPersonne(h) - lacet), m = Math.min(.3, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * .5); if (Math.abs(e) > m) { const d = (e - Math.sign(e) * m) * (1 - Math.exp(-3 * dt)); lacet = angle(lacet + d); refCap = angle(refCap + d); } }
  }
  if (vueAuto) {
    lacet = angle(lacet + angle(vueAuto.lacet - lacet) * k); tangage += (vueAuto.tangage - tangage) * k;
    if (!enCours && Math.abs(vueAuto.tangage - tangage) < .01) vueAuto = null;
  }
  const pas = Math.sin(moi.m.userData.phase * 2) * .018 * Math.min(1, moi.vitesse / 2);
  camera.position.set(P.x - Math.sin(lacet) * .1, P.y + 1.68 + pas, P.z - Math.cos(lacet) * .1); camera.rotation.set(-tangage, lacet, 0, 'YXZ'); moi.m.visible = false;
}
/** Personne pas encore contrôlée vers laquelle le moi s'avance : la caméra la garde en vue. cap : direction de la marche. */
const VUE_APPROCHE = 16;
function enVueDevant(cap) {
  let mieux = Infinity, qui = null;
  for (const h of gens) {
    if (h.fait || h.statut) continue; const d = Math.hypot(h.x - moi.p.x, h.z - moi.p.z), e = Math.abs(angle(versPersonne(h) - cap)); if (d > VUE_APPROCHE || d < .8 || e > (h === approche ? 1.6 : .75)) continue; // celle qu'on suit déjà est gardée plus longtemps
    const note = d * (.3 + e * 2) * (h === approche ? .6 : 1); if (note < mieux) { mieux = note; qui = h; }
  }
  return qui;
}
const versPersonne = h => Math.atan2(moi.p.x - h.x, moi.p.z - h.z);
/** De combien tourner le regard pour garder dans l'image la voiture qui arrive au contrôle ; null s'il n'y a rien à suivre. */
function tournerVersVoiture(cap) {
  if (depart.etat !== 'vient' || !prochain()?.siege) return null;
  const e = angle(versPersonne(depart) - cap), bord = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * .55; return Math.abs(e) > 2.7 ? 0 : Math.sign(e) * Math.min(1.6, Math.max(0, Math.abs(e) - bord));
}
let approche = null, biais = 0, pasImage = 1 / 60; // biais : écart entre la caméra et la direction de la marche
/** Cap de caméra le plus proche de cap qui montre la personne sans qu'un gendarme la cache. */
function capApproche(cap) {
  const auto = tournerVersVoiture(cap); if (auto !== null) { approche = null; biais = amorti(biais, auto, 2.4, pasImage); return cap + biais; }
  const h = approche = enVueDevant(cap); if (!h) { biais = amorti(biais, 0, 2.4, pasImage); return cap; }
  const e = angle(versPersonne(h) - cap), P = moi.p, force = Math.min(1, (VUE_APPROCHE - Math.hypot(h.x - P.x, h.z - P.z)) / 4), max = Math.min(.36, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * .6);
  const o = { x: P.x, y: 1.8, z: P.z }, corps = [P, ...compagnons()], points = [...corps, h]; let mieux = Infinity, but = 0;
  for (let i = -8; i <= 8; i++) {
    const ecart = e - i / 8 * max, yaw = cap + ecart, A = axes(yaw, .1), c = ajuster(points, o, yaw, .1, BAS_JEU, cible ? 1.6 : seconde() ? 0 : .6), [X, , Z] = position(o, A, c), vx = h.x - X, vz = h.z - Z, D = Math.hypot(vx, vz);
    let cout = Math.abs(ecart) + Math.abs(ecart - biais) * .8 + Math.max(0, c.d - 5) * .1;
    for (const p of corps) { const f = ((p.x - X) * vx + (p.z - Z) * vz) / D, l = Math.abs((p.x - X) * vz - (p.z - Z) * vx) / D, large = .32 + .3 * f / D + .12; if (f > .3 && f < D - .3 && l < large) cout += 1 + (1 - l / large) * 1.5; }
    if (cout < mieux) { mieux = cout; but = ecart; }
  }
  biais = amorti(biais, but * force, 2.4, pasImage); return cap + but * force;
}
function cadrer(dt, t) {
  pasImage = dt;
  if (etat === 'trajet') { mainsVue.visible = false; if (camera.view?.enabled) camera.clearViewOffset(); const c = champBase(); if (camera.fov !== c) { camera.fov = c; camera.updateProjectionMatrix(); } trajet.cadrer(dt); return; }
  if (mission.actif) { mainsVue.visible = false; mission.cadrer(dt); return; }
  if (etat === 'volant') { mainsVue.visible = false; volant.cadrer(); return; }
  if (etat === 'jeu' && !vueAuto && moi.vitesse < .3 && depart.etat === 'vient' && prochain()?.siege && performance.now() - regardLibre > 1200) { // à l'arrêt, on regarde la voiture arriver
    const e = angle(versPersonne(depart) - lacet), d = (e - Math.max(-.2, Math.min(.2, e))) * (1 - Math.exp(-2.6 * dt)); lacet = refCap = angle(lacet + d); derriere = null; tangage += ((premiere ? 0 : .1) - tangage) * (1 - Math.exp(-3 * dt));
  }
  placerCamera(dt, t); grosPlan(dt);
  if (raccord) { const r = raccord, k = Math.min(1, (r.t += dt) / 1.1), s = k * k * (3 - 2 * k); if (k >= 1 || premiere || etat !== 'jeu') raccord = null; else { camera.position.lerpVectors(r.p, camera.position, s); r.b ??= camera.quaternion.clone(); r.b.copy(camera.quaternion); camera.quaternion.slerpQuaternions(r.q, r.b, s); } }
}
const foyer = { p: null, x: 0, z: 0 };
function placerCamera(dt, t) {
  mainsVue.visible = parLesYeux() && !!arme && etat !== 'menu';
  if (!parLesYeux() || etat === 'menu') { const c = champBase(); if (camera.fov !== c) { camera.fov = c; camera.updateProjectionMatrix(); } }
  if (etat === 'menu') { joueur.m.visible = collegues[0].m.visible = collegues[1].m.visible = true; // les trois gendarmes de face, à côté du panneau
    const L = innerWidth, H = innerHeight, etroit = L <= 700;
    camera.position.set(joueur.p.x + .5 + Math.sin(t * .25) * .4, 1.75, joueur.p.z - (etroit ? 8.5 : 6.6)); camera.lookAt(joueur.p.x, 1.35, joueur.p.z);
    if (etroit) camera.setViewOffset(L, H, 0, H * .27, L, H); else camera.setViewOffset(L, H, -Math.min(430, L * .44) / 2, 0, L, H);
    return;
  }
  if (camera.view?.enabled) camera.clearViewOffset();
  if (parLesYeux()) return yeux(dt);
  if (derriere !== null && !vueAuto && etat === 'jeu' && performance.now() - regardLibre > 1200) { // la caméra se remet derrière le gendarme
    const k = 1 - Math.exp(-2.4 * dt), max = ((stick.x || stick.y) && !demiTour ? .55 : 9) * dt; // à la manette, virage large plutôt qu'un cercle serré
    const but = capApproche(derriere); lacet = angle(lacet + Math.max(-max, Math.min(max, angle(but - lacet) * k))); tangage += (.1 - tangage) * k;
    if (Math.abs(angle(but - lacet)) < .01) derriere = null;
  }
  const qui = enCours ?? cible, P = enCours ? joueur.p : moi.p; // pendant un contrôle, la vue générale est centrée sur le chef
  if (P !== foyer.p) { if (foyer.p && seconde()) { foyer.x += foyer.p.x - P.x; foyer.z += foyer.p.z - P.z; } foyer.p = P; } foyer.x = amorti(foyer.x, 0, 7, dt); foyer.z = amorti(foyer.z, 0, 7, dt);
  const o = { x: P.x + foyer.x, y: P.y * .7 + 1.8, z: P.z + foyer.z }, points = enCours ? equipe() : [P, ...compagnons()]; if (qui) points.push(qui); else if (approche && !approche.fait && etat === 'jeu' && Math.abs(angle(versPersonne(approche) - lacet)) < .5) points.push(approche);
  if (vueAuto) {
    if (enCours) vueAuto.tangage = plongee(points, o, vueAuto.lacet); // la hauteur reste la même pendant que les collègues se placent
    const k = 1 - Math.exp(-3.5 * dt); lacet = angle(lacet + angle(vueAuto.lacet - lacet) * k); tangage += (vueAuto.tangage - tangage) * k;
    if (!enCours && Math.abs(angle(vueAuto.lacet - lacet)) + Math.abs(vueAuto.tangage - tangage) < .01) vueAuto = null;
  }
  const but = ajuster(points, o, lacet, tangage, enCours ? basUtile() : BAS_JEU, enCours || seconde() && !qui ? 0 : qui ? 1.6 : .6) /* centrée quand les autres suivent, pour qu'ils ne cachent pas le joueur */;
  for (const k of ['x', 'y', 'd']) cadre[k] = amorti(cadre[k], but[k], 4.5, dt);
  const A = axes(lacet, tangage), k = degage(o, A, cadre); recul = k < recul ? k : amorti(recul, k, 5, dt); // la caméra se rapproche si un mur la gêne
  camera.position.set(...position(o, A, cadre, recul)); camera.rotation.set(-tangage, lacet, 0, 'YXZ'); moi.m.visible = !!enCours && seconde() || recul * cadre.d > .9;
}
const repereVoiture = document.createElement('div'); repereVoiture.className = 'bleu'; repereVoiture.append(document.createElement('span')); repereVoiture.hidden = true; $('reperes').append(repereVoiture);
const parOrdre = [...gens].sort((a, b) => a.ordre - b.ordre), prochain = () => voulu && !voulu.fait && !emmene(voulu) ? voulu : parOrdre.find(h => !h.fait);
/* ---------- Aller directement à un contrôle : boutons de la liste, ou touches 1 à 4 ---------- */
const ARRIVEE = { place: [0, 2.8], conducteur: [17.3, -6.4], passager: [25.4, -6.4], immeuble: [-19.6, 9.6] }; // où la patrouille arrive, à moins de 6 m de la personne
const peutAller = h => etat === 'jeu' && !h.fait && (!tenue || !!h.siege && !seconde()) && !emmene(h) && !gens.some(g => g.menace && !g.statut || ['sol', 'leve', 'tenu', 'monte'].includes(g.statut)) && !collegues.some(g => g.tient || g.mission);
function allerA(h) {
  if (!h || !peutAller(h)) return; if (tenue) { demander(h); return; } const arrive = pasEncoreLa(h), [x, z] = arrive ? [11, -3] : ARRIVEE[h.id], cap = arrive ? Math.atan2(x - VOITURE.x, z + 4) : Math.atan2(x - h.x, z - h.z), s = Math.sin(cap), c = Math.cos(cap);
  if (arrive) depart.presque(); // on la voit arriver et se garer
  voulu = h; controle = dispositif = marcheAuto = vueAuto = derriere = null; gene = degagement = 0; $('replacer').hidden = true; dire();
  conduite = { ...REPOS, attente: .5 };
  moi.p.set(x, 0, z); moi.vx = moi.vz = moi.vy = 0; lacet = formation = refCap = joueur.cap = moi.cap = cap; tangage = premiere ? 0 : .1;
  const la = (l, a) => [x + c * l - s * a, z - s * l - c * a];
  if (seconde()) { const [X, Z] = la(...placeSuite(moi.g.cote, s, c)); joueur.p.set(X, 0, Z); moi.g.cap = cap + Math.PI; }
  for (const g of collegues) if (g !== moi.g) { const [l, a] = (seconde() ? placeSuite : placeCollegue)(g.cote, s, c), [X, Z] = la(l, a); g.avant.set(X, 0, Z); g.lat = l; g.av = a; g.mode = 'escorte'; g.cap = cap + Math.PI; }
}
parOrdre.forEach((h, i) => {
  const b = h.bouton = document.createElement('button'), k = document.createElement('kbd'), n = document.createElement('span'); k.textContent = i + 1; n.textContent = h.lieu; b.append(n, k); b.title = 'Aller directement à ce contrôle';
  b.onclick = () => { b.blur(); if (petitEcran()) deplier(false); allerA(h); }; h.li.replaceChildren(b); $('liste').append(h.li);
});
let tourFleche = 0;
/** Flèche vers le prochain contrôle, ou vers la voiture de gendarmerie quand un collègue tient quelqu'un. */
function flecher() {
  if (mission.actif) return flecherMission();
  const h = prochain(), tenu = collegues.some(g => g.tient) && patrouille.etat !== 'garee', P = moi.p; let but = h, nom = h?.lieu;
  if (tenu) { const [x, z] = patrouille.portiere(P); but = { x, z }; nom = 'Voiture de gendarmerie'; } else if (attendu()) { but = conduite.conseil; nom = 'Ton poste'; } else if (h?.siege) { const p = placeJoueur(h.siege); but = { x: p.x, z: p.z }; }
  const d = but && Math.hypot(but.x - P.x, but.z - P.z); $('fleche').hidden = !but || etat !== 'jeu' || !!tenue || !tenu && !!h && pasEncoreLa(h) /* rien à suivre tant qu'elle roule */ || (tenu ? role !== 'appui' || !!aEmbarquer() : (seconde() ? !!conduite.poste || d < (but === conduite.conseil ? .6 : 5) : cible === h) || gens.some(g => (g.menace && !g.statut || g.statut === 'sol' || g.statut === 'leve') && Math.hypot(g.x - P.x, g.z - P.z) < 9)); /* rien ne distrait d'une menace en cours */ if ($('fleche').hidden) return;
  tourFleche += angle(lacet - Math.atan2(P.x - but.x, P.z - but.z) - tourFleche); // 0 = tout droit, positif = à droite
  $('fleche').querySelector('svg').style.transform = `rotate(${tourFleche}rad)`; $('fleche').lastElementChild.textContent = `${nom} : ${Math.round(d)} m`;
}
function flecherMission() {
  const b = mission.etape(), P = mission.p, q = mission.action(); $('fleche').hidden = !b || q || etat !== 'mission'; $('action').hidden = !q || etat !== 'mission'; $('interpeller').hidden = true; if (q) $('action').lastElementChild.textContent = q; if (!b) return;
  tourFleche += angle(lacet - Math.atan2(P.x - b.x, P.z - b.z) - tourFleche); $('fleche').querySelector('svg').style.transform = `rotate(${tourFleche}rad)`; $('fleche').lastElementChild.textContent = `${b.nom} : ${Math.max(1, Math.round(Math.hypot(b.x - P.x, b.z - P.z)))} m`;
}
function afficher() {
  guider(); flecher(); const suivant = prochain(); for (const h of gens) { const non = !peutAller(h); if (h.bouton.disabled !== non) h.bouton.disabled = non; }
  for (const h of gens) {
    V.set(h.x, h.siege ? 2.2 : 2.35, h.z).project(camera); const r = h.repere;
    r.hidden = h !== suivant || pasEncoreLa(h) || V.z > 1 || Math.abs(V.x) > 1 || etat !== 'jeu' || h === cible || !!cible && !!h.siege && !!cible.siege ;
    if (!r.hidden) { r.firstChild.textContent = Math.round(Math.hypot(h.x - moi.p.x, h.z - moi.p.z)) + ' m'; r.style.transform = `translate(${(V.x + 1) / 2 * innerWidth}px,${(1 - V.y) / 2 * innerHeight}px) translate(-50%,-100%)`; }
  }
  { const r = repereVoiture; r.hidden = etat !== 'jeu' || !collegues.some(g => g.tient) || !!aEmbarquer(); if (!r.hidden) { V.set(patrouille.x, 2.2, patrouille.z).project(camera); r.hidden = V.z > 1 || Math.abs(V.x) > 1; }
    if (!r.hidden) { r.firstChild.textContent = 'Voiture : ' + Math.round(Math.hypot(patrouille.x - moi.p.x, patrouille.z - moi.p.z)) + ' m'; r.style.transform = `translate(${(V.x + 1) / 2 * innerWidth}px,${(1 - V.y) / 2 * innerHeight}px) translate(-50%,-100%)`; } }
  const x = $('plan').getContext('2d'), k = 340 / 108, X = a => (a + 54) * k, Z = a => (a + 54) * k;
  x.fillStyle = '#7fb562'; x.fillRect(0, 0, 340, 340); x.fillStyle = '#e3cfae'; x.fillRect(X(-19), Z(-19), 38 * k, 38 * k);
  x.fillStyle = '#d9d2c4'; x.fillRect(X(-3), Z(19), 6 * k, 11 * k); x.fillStyle = '#565b66'; x.fillRect(0, Z(31.5), 340, 9 * k);
  for (const o of obstacles) if (o.mur) { x.fillStyle = '#0f1d45'; x.fillRect(X(o.x0), Z(o.z0), (o.x1 - o.x0) * k, (o.z1 - o.z0) * k); }
  const point = (a, b, r, c) => { x.beginPath(); x.arc(X(a), Z(b), r, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke(); };
  { x.save(); x.translate(X(depart.x), Z(depart.z)); x.rotate(-depart.cap); x.fillStyle = '#4a8f6a'; x.fillRect(-.95 * k, -2.4 * k, 1.9 * k, 4.8 * k); x.restore(); }
  for (const h of [...gens].sort((a, b) => (a === suivant) - (b === suivant))) if ((!emmene(h) || h.statut === 'part') && !pasEncoreLa(h)) point(h.x, h.z, h === suivant ? 13 : 8, h.fait ? '#5b9fce' : h === suivant ? '#e3323f' : '#f0a3a8');
  { const P = patrouille; x.save(); x.translate(X(P.x), Z(P.z)); x.rotate(-P.cap); x.fillStyle = '#1c3c86'; x.fillRect(-1.1 * k, -2.3 * k, 2.2 * k, 4.6 * k); x.lineWidth = 2; x.strokeStyle = '#fff'; x.strokeRect(-1.1 * k, -2.3 * k, 2.2 * k, 4.6 * k); x.restore(); }
  for (const p of equipe()) if (p !== moi.p) point(p.x, p.z, 5, '#2f6fd6');
  x.save(); x.translate(X(moi.p.x), Z(moi.p.z)); x.rotate(-moi.cap); x.beginPath(); x.moveTo(0, -15); x.lineTo(11, 12); x.lineTo(0, 6); x.lineTo(-11, 12); x.closePath(); x.fillStyle = '#16327e'; x.fill(); x.lineWidth = 3; x.stroke(); x.restore();
}
let finesse = 1, lent = 0; // la résolution baisse toute seule sur les appareils modestes
const champBase = () => camera.aspect < 1 ? 74 : 62;
function taille() { rendu.setPixelRatio(Math.min(devicePixelRatio, tactile ? 1.75 : 2) * finesse); rendu.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; if (!premiere) camera.fov = champBase(); camera.updateProjectionMatrix(); }
addEventListener('resize', taille); taille();

let avant = performance.now();
function image(ms) {
  const dt = Math.min(.05, Math.max(.001, (ms - avant) / 1000)), t = ms / 1000; avant = ms;
  lent = dt > .034 ? lent + 1 : Math.max(0, lent - 1); if (lent > 45 && finesse > .55) { finesse *= .85; lent = 0; taille(); }
  if (!enPause) { bouger(dt, t); vivre(dt, t); cadrer(dt, t); }
  eclairer(t); if (jouable()) afficher();
  rendu.render(scene, camera); requestAnimationFrame(image);
}
/** Le soleil et le ciel suivent l'action. */
function eclairer(t) {
  const p = etat === 'trajet' ? patrouille : moi.p; soleil.target.position.set(p.x, 0, p.z); soleil.position.set(p.x, 0, p.z).addScaledVector(enPartie() ? SOLEIL : SOLEIL_MENU, 82); temps.value = t;
  ciel.position.copy(camera.position); camera.updateMatrixWorld();
}
/* ---------- Consigne du moment et tutoriel ---------- */
let regarde = 0, tuto = null, depuis = null; // regarde : de combien le joueur a tourné la caméra ; tuto : étape en cours, null s'il n'y en a pas
const petitEcran = () => innerWidth <= 700 || innerHeight <= 480;
function deplier(oui) { $('objectifs').classList.toggle('ferme', !oui); $('objectifs-b').setAttribute('aria-expanded', oui); }
$('objectifs-b').onclick = () => { deplier($('objectifs').classList.contains('ferme')); $('objectifs-b').blur(); };
deplier(!petitEcran());
const approcheFaite = () => !!(cible || enCours || conduite.h || plan || dispositif);
const TUTO = [ // texte, puis condition pour passer à la suite
  [() => tactile ? `Pose ton pouce ${reglages.gaucher ? 'droit' : 'gauche'} sur l'écran et fais-le glisser pour avancer.` : 'Avance avec les touches Z, Q, S et D.', () => Math.hypot(moi.p.x - depuis.x, moi.p.z - depuis.z) > 1.5],
  [() => tactile ? `Fais glisser ton pouce ${reglages.gaucher ? 'gauche' : 'droit'} pour regarder autour de toi.` : document.pointerLockElement ? 'Bouge la souris pour regarder autour de toi.' : "Clique dans l'image, puis bouge la souris pour regarder autour de toi.", () => regarde > 160],
  [() => "Suis la flèche jusqu'à la personne à contrôler.", approcheFaite],
  [() => seconde() ? `${mode === 'facile' ? "Va sur l'anneau jaune et arrête-toi" : 'Choisis ta place et arrête-toi'}, puis ${tactile ? 'touche' : 'appuie sur E ou clique sur'} « ${role === 'appui' ? 'Appui' : 'Couverture'} en place ».` : `Approche-toi, puis ${tactile ? 'touche le bouton rouge' : 'appuie sur E'} pour commencer le contrôle.`, () => !!enCours || !!conduite.poste],
];
function lancerTuto() { tuto = 0; regarde = 0; depuis = { x: moi.p.x, z: moi.p.z }; }
function finirTuto() { tuto = null; reglages.tuto = true; garderReglages(); }
$('passer-tuto').onclick = () => { finirTuto(); $('passer-tuto').blur(); };
/** Ce que le joueur a à faire maintenant, en une ligne. */
function consigne() {
  const chef = role === 'chef', appui = role === 'appui';
  if (etat === 'trajet') return trajet.phase === 'pied' ? 'Vous descendez de voiture.' : 'Ta patrouille se rend place de la Cité Soleil.';
  if (volant.actif) { const m = mission.actif && mission.consigne(); if (volant.coince > .9) return tactile ? 'Obstacle devant : tire ton pouce vers le bas pour reculer.' : 'Obstacle devant : recule avec S.'; return m || (tactile ? 'Ton pouce fait avancer, tourner, freiner et reculer la voiture.' : 'Z : avancer. S : freiner, reculer. Q et D : tourner.'); }
  if (mission.actif) return repondre ? 'Choisis ta réponse.' : mission.consigne();
  if (etat === 'interpellation') return 'Interpellation en cours.';
  if (enCours) return repondre ? 'Choisis ta réponse.' : seconde() ? 'Le chef mène le contrôle : garde ta place.' : zoom ? 'Attention, un couteau !' : 'Contrôle en cours.';
  if (etat === 'dialogue' && repondre) return 'Choisis ta réponse.';
  if (etat !== 'jeu') return '';
  const m = gens.find(h => h.menace && !h.statut && Math.hypot(h.x - moi.p.x, h.z - moi.p.z) < 16);
  if (m) return chef ? riposte.h === m ? "L'appui s'en charge : reste à distance." : cible === m || arme ? "Donne à l'appui l'ordre de sortir le Taser." : 'Personne au couteau : reviens vers elle.' : appui ? arme !== 'taser' ? 'Sors ton Taser.' : enFace() ? 'Tire au Taser.' : recharge ? '' : 'Tourne-toi vers la personne au couteau et approche-toi.' : "L'appui s'occupe du couteau : reste en couverture.";
  const sol = gens.find(h => h.statut === 'sol'); if (sol) return role === 'couverture' ? "L'appui interpelle la personne : reste en couverture." : !(sol.sol > .95) ? 'La personne tombe.' : !auSol() ? 'Rapproche-toi de la personne au sol.' : chef ? "Donne à l'appui l'ordre d'interpeller." : 'Interpelle la personne au sol.';
  const g = collegues.find(c => c.tient); if (g) return patrouille.etat !== 'arrivee' ? 'La voiture de gendarmerie arrive.' : chef ? g.route ? "L'appui conduit la personne à la voiture." : "Donne à l'appui l'ordre de la faire monter en voiture." : appui ? aEmbarquer() ? 'Fais monter la personne dans la voiture.' : 'Conduis la personne à la voiture en suivant la flèche.' : "L'appui conduit la personne à la voiture.";
  if (seconde() && tenue) return 'Ne change pas de place : le chef contrôle le deuxième occupant.';
  if (seconde() && conduite.h) return conduite.poste ? 'Garde ta place : le chef arrive pour le contrôle.' : peutConfirmer() ? 'Confirme que tu es en place.' : `Place-toi en ${role}${mode === 'facile' ? " sur l'anneau jaune" : ''} et arrête-toi.`;
  if (tenue && chef) return `Contrôle ${membres('voiture').find(g => !g.fait)?.siege > 0 ? 'le conducteur' : 'le passager'} sans changer de place.`;
  if (marcheAuto) return 'Les gendarmes rejoignent leur place.';
  if (cible) return cible.siege === 1 ? 'Contrôle le conducteur.' : cible.siege === -1 ? 'Contrôle le passager.' : "Demande la carte d'identité.";
  const suite = prochain(); if (suite?.siege) return pasEncoreLa(suite) ? depart.gene ? 'Écarte-toi pour laisser la voiture se garer.' : "Une voiture arrive. Attends qu'elle se gare." : suite.siege > 0 ? 'Va contrôler le conducteur.' : 'Va contrôler le passager.';
  return prochain() ? "Suis la flèche jusqu'au prochain contrôle." : passagerAssis() ? 'Emmène la personne à la brigade.' : 'Tous les contrôles sont faits.';
}
function guider() {
  if (tuto !== null) { if (enCours || gens.some(h => h.menace)) tuto = TUTO.length; else while (tuto < TUTO.length && (TUTO[tuto][1]() || tuto < 2 && approcheFaite())) tuto++; if (tuto >= TUTO.length) finirTuto(); }
  { const b = $('conduire'), v = volant.actif ? !volant.arret && (!mission.actif || mission.surLeVolant()) : peutPrendreVolant(); b.hidden = !v; if (v) b.lastElementChild.textContent = volant.actif ? 'Descendre de la voiture' : 'Conduire la voiture'; }
  const texte = tuto !== null ? `${tuto + 1}/${TUTO.length}  ${TUTO[tuto][0]()}` : consigne(), q = $('consigne').firstElementChild;
  if (q.textContent !== texte) q.textContent = texte; $('consigne').hidden = !texte; $('passer-tuto').hidden = tuto === null;
  if (!enCours) yeuxPour = null; { const b = $('changer-vue'), v = parLesYeux(); if (b.getAttribute('aria-pressed') !== String(v)) { b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', v ? 'Vue FPV. Passer en vue TPV' : 'Vue TPV. Passer en vue FPV'); } }
  document.body.classList.toggle('mission', mission.actif); { const q = mission.enquete(); document.body.classList.toggle('enquete', q); if (q && document.pointerLockElement) document.exitPointerLock(); } libellePasser.textContent = mission.actif ? 'Passer la scène' : 'Passer le trajet'; if (document.body.dataset.etat !== etat) document.body.dataset.etat = etat;
}

/* ---------- Écrans : menu de la partie, réglages, bilan ---------- */
let ecran = null, verrouAvant = false, retourReglages = null;
/** Ouvre un écran par son nom, ou les ferme tous avec null. Pendant la partie, tout est suspendu tant qu'un écran est ouvert. */
function montrer(nom) {
  if (nom && !ecran && enPartie()) { verrouAvant = !!document.pointerLockElement; if (verrouAvant) document.exitPointerLock(); touches.clear(); stick.x = stick.y = 0; doigts.clear(); }
  if (nom) seTaire(); ecran = nom; for (const n of ['pause', 'reglages', 'bilan']) $(n).hidden = n !== nom;
  enPause = !!nom && enPartie(); if (nom) $(nom).querySelector('button').focus({ preventScroll: true }); if (!enPause) { const r = reprises; reprises = []; r.forEach(f => f()); }
}
function ouvrirMenu() { if (etat === 'carte' || etat === 'erreur') return; equipes(); montrer('pause'); }
/** Menu : les trois gendarmes de la patrouille, avec leur rôle du moment. */
function equipes() {
  for (const r in ROLES) { const b = $('incarner-' + r), n = corps.indexOf(placeDe(r).m); b.firstElementChild.src = $('perso-' + PERSOS[n]).firstElementChild.src; b.querySelector('b').textContent = `Gendarme ${n + 1}`; b.setAttribute('aria-pressed', r === role); }
}
for (const r in ROLES) $('incarner-' + r).onclick = () => { incarner(r); reprendre(); };
function reprendre() { montrer(null); document.activeElement?.blur(); if (verrouAvant && !tactile && etat !== 'placement') verrouiller(); else if (enPartie()) $('aide').hidden = etat !== 'jeu'; }
function fermerEcran() { if (ecran === 'reglages') { montrer(retourReglages); if (!retourReglages) (enPartie() ? $('vue') : $('ouvrir-reglages')).focus(); } else reprendre(); }
function ouvrirReglages() { retourReglages = ecran; montrer('reglages'); }
$('menu-jeu').onclick = ouvrirMenu; $('reprendre').onclick = $('rester').onclick = reprendre;
$('ouvrir-reglages').onclick = $('pause-reglages').onclick = ouvrirReglages; $('fermer-reglages').onclick = fermerEcran;
for (const n of SCENES) $('aller-' + n).onclick = () => { choisirScene(n); nouvellePartie(true); if (!tactile) verrouiller(); };
$('suivante').onclick = () => { choisirScene('cambriolage'); nouvellePartie(true); if (!tactile) verrouiller(); };
for (const id of ['recommencer', 'rejouer']) $(id).onclick = () => { nouvellePartie(true); if (!tactile) verrouiller(); };
for (const id of ['changer', 'changer-2']) $(id).onclick = () => { nouvellePartie(false); };

function garderReglages() { try { localStorage.setItem('reglages', JSON.stringify(reglages)); } catch { /* réglages non conservés */ } }
function appliquerReglages() {
  document.documentElement.style.setProperty('--texte', reglages.texte); document.body.classList.toggle('gaucher', reglages.gaucher); $('sens').value = reglages.sens;
  for (const b of $('tailles').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.v === reglages.texte);
  $('pouce-g').setAttribute('aria-pressed', !reglages.gaucher); $('pouce-d').setAttribute('aria-pressed', reglages.gaucher);
}
const regler = o => { Object.assign(reglages, o); appliquerReglages(); garderReglages(); };
for (const b of $('tailles').querySelectorAll('button')) b.onclick = () => regler({ texte: +b.dataset.v });
$('pouce-g').onclick = () => regler({ gaucher: false }); $('pouce-d').onclick = () => regler({ gaucher: true });
$('sens').oninput = () => regler({ sens: +$('sens').value });
$('revoir').onclick = () => { reglages.tuto = false; garderReglages(); if (enPartie()) { lancerTuto(); montrer(null); reprendre(); } else fermerEcran(); };
appliquerReglages();

let duree = 0, finie = 0, bilanVu = false; // secondes de jeu ; secondes depuis la fin du dernier contrôle
/** Tous les contrôles sont faits et plus personne n'est à conduire à la voiture : message radio, puis bilan. */
function conclure(dt) {
  if (enPartie()) duree += dt;
  if (bilanVu || etat !== 'jeu' || passagerAssis() || !gens.every(g => g.fait) || gens.some(h => h.statut === 'monte') || collegues.some(g => g.tient || g.mission || g.route)) return;
  const avant = finie; finie += dt; if (avant < 3 && finie >= 3) dire('Vous', 'Tous les contrôles sont faits. On rentre à la brigade.');
  if (finie > 6.5) { bilanVu = true; dire(); lancerMission(); }
}
function faireBilan() {
  const el = (n, t, c) => { const e = document.createElement(n); e.textContent = insecable(t); if (c) e.className = c; return e; }, s = Math.round(duree), n = journal.length, seule = scenario !== 'controles' && mission.actif;
  $('b-titre-controles').textContent = seule ? 'Ton intervention' : 'Ta patrouille';
  $('b-resume').textContent = insecable(`${NOM_ROLE[role]}${seule ? '' : ', mode ' + mode}. Durée : ${s >= 60 ? Math.floor(s / 60) + ' min ' : ''}${s % 60} s.`);
  $('b-controles').replaceChildren(...(seule ? [] : parOrdre).map(h => { const l = document.createElement('li'); l.append(el('strong', h.lieu), el('span', h.bilan ?? 'Contrôle fait')); return l; }));
  for (const b of mission.ligneBilan()) { const l = document.createElement('li'); l.append(el('strong', b.lieu), el('span', b.texte)); $('b-controles').append(l); }
  $('suivante').hidden = scenario !== 'vif';
  $('b-titre-erreurs').textContent = n ? `${n} erreur${n > 1 ? 's' : ''}` : 'Aucune erreur';
  $('b-erreurs').replaceChildren(...[...new Set(journal.map(j => j.h?.lieu + '|' + j.texte))].map(c => { const [lieu, texte] = c.split('|'), l = document.createElement('li'); l.append(el('strong', lieu), el('span', texte)); return l; })); $('b-erreurs').hidden = !n;
}

/* ---------- Nouvelle partie, sans recharger la page ---------- */
/** Pose de départ d'un personnage : tous ses éléments, et ses données d'animation. */
function photographier(m) {
  const u = m.userData, tout = new Set(Object.values(u.os ?? {}).filter(o => o?.rotation)); m.traverse(o => tout.add(o)); const poses = [...tout].map(o => [o, o.position.clone(), o.rotation.clone(), o.visible]), donnees = { ...u }, parent = m.parent;
  return () => { parent.add(m); for (const [o, p, q, v] of poses) { o.position.copy(p); o.rotation.copy(q); o.visible = v; } remettreA(u, donnees); u.serrer?.(0); };
}
const remettreA = (o, etatDepart) => { for (const k in o) if (!(k in etatDepart)) delete o[k]; Object.assign(o, etatDepart); };
const DEPART_PARTIE = [
  ...gens.map(h => { const e = { ...h }, pose = photographier(h.m), o = h.o && { ...h.o }; return () => { h.lame?.removeFromParent(); h.fers?.removeFromParent(); remettreA(h, e); if (o) Object.assign(h.o, o); pose(); }; }),
  ...collegues.map(g => { const e = { ...g }, pose = photographier(g.m); return () => { g.taser?.removeFromParent(); remettreA(g, e); pose(); }; }),
  (() => { const e = { ...joueur }, p = joueur.p.clone(), pose = photographier(joueur.m); return () => { remettreA(joueur, e); joueur.p.copy(p); pose(); }; })(),
];
/** Remet à zéro tout ce qui est en cours : visée, caméra, places conseillées. */
function reposer() {
  etat = 'menu'; mire = recharge = 0; decharge = zoom = null; riposte.t = 0; riposte.h = null; petite.visible = false; vol = voulu = cible = enCours = controle = dispositif = plan = tenue = null; guetteur = cotePlayer = 1;
  conduite = { ...REPOS }; gene = degagement = 0; vueAuto = derriere = capVoulu = approche = foyer.p = null; lacet = formation = refCap = biais = foyer.x = foyer.z = tourFleche = regardLibre = 0; refTouche = ''; demiTour = false; tangage = premiere ? 0 : .1; recul = 1; Object.assign(cadre, { x: .6, y: 0, d: 4.4 });
}
function nouvellePartie(jouer) {
  seTaire(); yeuxPour = null; trajet.ranger(); mission.ranger(); volant.ranger(); $('conduire').hidden = true; $('passer-trajet').hidden = true; raccord = null;
  jeton++; const attente = marcheAuto; marcheAuto = null; attente?.fin?.(); carteRendue = fermerErreur = passer = repondre = null; // les dialogues en cours sont abandonnés
  if (plan) { clearTimeout(plan.retour); clearTimeout(plan.minuteur); }
  prendre(null); fermerArmes(); armesVerrou = false; for (const remettre of DEPART_PARTIE) remettre(); patrouille.remettre(); depart.remettre(); voiture.motif = null;
  reposer();
  fautes = 0; journal = []; duree = finie = 0; bilanVu = false; tuto = null; touches.clear(); stick.x = stick.y = 0; doigts.clear();
  $('choix').replaceChildren(); dire(); for (const id of ['fautes', 'fond-carte', 'placement', 'erreur', 'replacer', 'armes', 'action', 'tirer', 'interpeller', 'viseur']) $(id).hidden = true; $('hud').classList.remove('controle'); majObjectifs();
  montrer(null); choisirRole(role); const t = performance.now() / 1000; bouger(1 / 60, t); deplier(!petitEcran());
  if (jouer) commencer(mode); else { $('hud').hidden = $('coin').hidden = true; $('menu').hidden = false; delete document.body.dataset.etat; for (const e of ETAPES) faits.add(e); etapeMenu(4); }
}

/* ---------- Démarrage (la position est reprise si la page est republiée) ---------- */
const chaud = window.claude?.hot;
chaud?.snapshot?.(() => ({ joue: enPartie(), mission: mission.actif, histoire: mission.actif && mission.histoire(), scenario, mode, role, perso, x: joueur.p.x, z: joueur.p.z, lacet, premiere, faits: gens.map(g => g.fait) }));
function demarrer(d = {}) {
  let qui = d.role; try { qui ??= localStorage.getItem('role'); } catch { /* chef par défaut */ } role = qui in ROLES ? qui : 'chef';
  let quiEst = d.perso; try { quiEst ??= localStorage.getItem('perso'); } catch { /* premier personnage par défaut */ } choisirPerso(quiEst);
  let sc = d.scenario; try { sc ??= localStorage.getItem('scene'); } catch { /* contrôles par défaut */ } choisirScene(sc);
  if (d.joue && d.mission) { viderQuartier(); commencer(d.mode, false); lancerMission('place', d.histoire); }
  else if (d.joue) { joueur.p.set(d.x, 0, d.z); lacet = formation = joueur.cap = d.lacet; gens.forEach((g, i) => { g.fait = !!d.faits?.[i]; if (g.fait && !g.siege) { g.statut = 'parti'; g.m.visible = false; g.o.x = g.o.z = 1e4; } }); if (fini('voiture')) depart.disparaitre(); majObjectifs(); commencer(d.mode, false); }
  let vue = d.premiere; try { vue ??= localStorage.getItem('vue') === '1'; } catch { /* vue par défaut */ } changerVue(!!vue);
  let niveau = d.mode; try { niveau ??= localStorage.getItem('mode'); } catch { /* mode facile */ } if (!enPartie()) choisirMode(niveau);
  $('charge').hidden = true; for (const b of $('menu').querySelectorAll('button')) b.disabled = false; requestAnimationFrame(image);
}
chaud?.ready ? chaud.ready(d => demarrer(d ?? {})) : demarrer(chaud?.data ?? {});
// Accès pour les tests et la console
window.jeu = { eclairer, mission, volant, prendreVolant, quitterVolant, touches, lancerMission, trajet, incarner, nouvellePartie, montrer, conseiller3, consigne, get enPause() { return enPause; }, get tuto() { return tuto; }, get ecran() { return ecran; }, reglages, get moi() { return moi; }, get role() { return role; }, choisirRole, get perso() { return perso; }, choisirPerso, get controle() { return controle; }, get conduite() { return conduite; }, depart, demander, patrouille, get zoom() { return zoom; }, afficher, embarquer, rendu, scene, camera, cadre, voiture, placeJoueur, VOITURE, get mode() { return mode; }, get dispositif() { return dispositif; }, get plan() { return plan; }, get refCap() { return refCap; }, riposte, allerA, libre, get audio() { return audio?.state; }, get fautes() { return fautes; }, joueur, collegues, gens, obstacles, LIMITE, get etat() { return etat; }, get formation() { return formation; }, get premiere() { return premiere; }, get arme() { return arme; }, prendre, tirer, interpeller, get lacet() { return lacet; }, set lacet(v) { lacet = v; }, set tangage(v) { tangage = v; }, libre };
