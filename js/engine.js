// Moteur de jeu de Foulées Folles : fonctions pures sur l'état de la partie.
// Utilisé par le navigateur (js/app.js) et par les tests (tests/simulate.mjs).

export const TRACK = 30;
export const BOOST = [6, 14, 22];
export const TRAP = [10, 18, 26];
export const COLORS = ["#e4572e", "#2e86de", "#e0a800", "#1fa463", "#9b5de5", "#ff5fa2"];
export const BOTN = ["Robotine", "Bip-Bop", "Turbo", "Gigawatt", "Pixel", "Boulon"];
export const MAX_PLAYERS = 6;

export const ATH = {
  fusee: { n: "Fusée", e: "🚀", d: "Sur un 6, rejoue aussitôt." },
  tortue: { n: "Tortue Zen", e: "🐢", d: "Ne lance pas le dé : avance toujours de 3." },
  kangourou: { n: "Kangourou", e: "🦘", d: "Sur un 1 ou un 2, bondit de 6." },
  escargot: { n: "Escargot Malin", e: "🐌", d: "Part de la case 4, mais avance toujours de 1 de moins que le dé." },
  aimant: { n: "Aimant", e: "🧲", d: "Après son déplacement, attire l’athlète juste devant lui : il recule de 2." },
  pieuvre: { n: "Pieuvre", e: "🐙", d: "Si elle s’arrête sur une case occupée, les occupants reculent de 2." },
  phenix: { n: "Phénix", e: "🔥", d: "S’il est dernier au début de son tour, avance de 3 en plus." },
  paresseux: { n: "Paresseux", e: "🦥", d: "Avance du double du dé… mais dort un tour sur deux." },
  magicien: { n: "Magicien", e: "🎩", d: "Une fois par course, au lieu de lancer : échange sa place avec le meneur.", act: 1 },
  chat: { n: "Chat Agile", e: "🐈", d: "Retombe toujours sur ses pattes : ne trébuche jamais." },
  fantome: { n: "Fantôme", e: "👻", d: "Avance de 1 en plus et ignore les pouvoirs des autres." },
  champignon: { n: "Champignon", e: "🍄", d: "Sème des spores sur la case qu’il quitte (3 max) : qui s’y arrête trébuche." },
  chef: { n: "Chef Cuistot", e: "🍳", d: "S’il s’arrête sur une case occupée, tout le monde y avance de 1, lui compris." },
  meteorite: { n: "Météorite", e: "☄️", d: "Une fois par course, au lieu de lancer : tous les autres reculent de 3.", act: 1 },
  clone: { n: "Clone", e: "🪞", d: "Ne lance pas : rejoue le dernier résultat de dé de la course." },
  dragon: { n: "Dragon", e: "🐉", d: "S’il dépasse au moins 2 athlètes d’un coup, avance de 2 en plus." },
  lapin: { n: "Lapin Pressé", e: "🐇", d: "+3 à ses deux premiers déplacements, puis −1 à chaque fois." },
  robot: { n: "Robot", e: "🤖", d: "Lance 2 dés et garde le meilleur, mais un 6 ne compte que pour 3." },
  licorne: { n: "Licorne", e: "🦄", d: "Si elle franchit l’arrivée, son équipe gagne 2 points bonus." },
  parieur: { n: "Parieur", e: "🎲", d: "Une fois par course, peut parier : sur 4 ou plus, avance du double ; sinon, reste sur place.", act: 1 },
  ver: { n: "Ver de Terre", e: "🪱", d: "S’il s’arrête sur une case occupée, les occupants reculent de 3." },
  pingouin: { n: "Pingouin", e: "🐧", d: "Glisse : avance encore d’une case tant que la sienne est occupée." },
  abeille: { n: "Abeille", e: "🐝", d: "Sur un 5 ou un 6, pique l’athlète le plus proche devant elle (3 cases max) : il trébuche." },
  herisson: { n: "Hérisson", e: "🦔", d: "Qui s’arrête sur sa case se pique et recule de 2." },
};
export const POWER = {
  meteorite: "☄️ S’écraser (tous reculent de 3)",
  magicien: "🎩 Échanger avec le meneur",
  parieur: "🎲 Parier : double ou rien",
};

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const rand = (a) => a[Math.floor(Math.random() * a.length)];
const d6 = () => 1 + Math.floor(Math.random() * 6);
export const cleanName = (s) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 16);

export const pl = (G, id) => G.players.find((p) => p.id === id);
const N = (G, a) => { const p = pl(G, a.owner); return ATH[a.k].e + " " + ATH[a.k].n + " (" + (p ? p.name : "?") + ")"; };
export const L = (G, s) => { G.log = G.log || []; G.log.unshift(s); if (G.log.length > 40) G.log.length = 40; };
export const live = (r) => r.ath.filter((a) => !a.done);
export const avail = (G, pid) => (G.teams[pid] || []).filter((k) => !(G.used[pid] || []).includes(k));
export const curA = (G) => G.race.ath[G.race.order[G.race.turn]];
export const freeColor = (G) => COLORS.find((c) => !G.players.some((p) => p.color === c)) || "#777777";
export const fresh = (code, host) => ({ code, phase: "lobby", hostId: host.id, players: [host], draftMode: "snake", log: [], v: 0 });

export function startGame(G) {
  const keys = shuffle(Object.keys(ATH));
  G.teams = {}; G.used = {}; G.scores = {}; G.history = []; G.log = [];
  G.players.forEach((p) => { G.teams[p.id] = []; G.used[p.id] = []; G.scores[p.id] = 0; });
  if (G.draftMode === "random") {
    G.players.forEach((p, i) => (G.teams[p.id] = keys.slice(i * 4, i * 4 + 4)));
    L(G, "Équipes tirées au sort !");
    toPick(G, 0);
    return;
  }
  G.pool = keys.slice(0, Math.min(24, G.players.length * 4 + 2));
  G.draftOrder = [];
  for (let r = 0; r < 4; r++) { const o = G.players.map((p, i) => i); if (r % 2) o.reverse(); G.draftOrder.push(...o); }
  G.draftPos = 0; G.phase = "draft";
  L(G, "Le recrutement commence (draft en serpent).");
}
function draftPick(G, k) {
  const p = G.players[G.draftOrder[G.draftPos]];
  G.pool = G.pool.filter((x) => x !== k);
  G.teams[p.id].push(k);
  L(G, p.name + " recrute " + ATH[k].e + " " + ATH[k].n + ".");
  G.draftPos++;
  if (G.draftPos >= G.draftOrder.length) toPick(G, 0);
}
function toPick(G, n) { G.phase = "pick"; G.race = { n, track: n % 2 ? "piege" : "calme", picks: {} }; }
function pickAth(G, pid, k) { G.race.picks[pid] = k; if (G.players.every((p) => G.race.picks[p.id])) startRace(G); }
function startRace(G) {
  const r = G.race, np = G.players.length;
  r.ath = G.players.map((p) => { const k = r.picks[p.id]; G.used[p.id].push(k); return { k, owner: p.id, pos: k === "escargot" ? 4 : 0, tripped: false, done: false, used: false, moves: 0, nap: false }; });
  r.order = [...Array(np).keys()].map((i) => (i + r.n) % np);
  r.turn = 0; r.spores = []; r.lastRoll = null; r.finish = []; r.anim = null; G.phase = "race";
  L(G, "Course " + (r.n + 1) + " sur la " + (r.track === "piege" ? "piste piégée" : "piste tranquille") + " : " + r.ath.map((a) => ATH[a.k].e).join(" ") + " à vos marques !");
}
function trip(G, o, why) {
  if (o.k === "chat") { L(G, "🐈 Le Chat retombe sur ses pattes."); return; }
  if (!o.tripped) { o.tripped = true; L(G, N(G, o) + " trébuche" + why + " !"); }
}
function land(G, a, roll) {
  const r = G.race;
  if (a.pos >= TRACK) return;
  if (r.track === "piege") {
    if (BOOST.includes(a.pos)) { a.pos += 2; L(G, "Tremplin ! " + N(G, a) + " avance de 2."); }
    else if (TRAP.includes(a.pos)) trip(G, a, " dans une flaque");
  }
  const si = r.spores.indexOf(a.pos);
  if (si >= 0 && a.k !== "champignon") { r.spores.splice(si, 1); trip(G, a, " sur des spores"); }
  const occ = live(r).filter((o) => o !== a && o.pos === a.pos), hit = occ.filter((o) => o.k !== "fantome");
  if (occ.length) {
    if (a.k === "pieuvre" && hit.length) { hit.forEach((o) => (o.pos = Math.max(0, o.pos - 2))); L(G, "🐙 La Pieuvre repousse ses voisins de 2."); }
    else if (a.k === "ver" && hit.length) { hit.forEach((o) => (o.pos = Math.max(0, o.pos - 3))); L(G, "🪱 Le Ver de Terre fait reculer ses voisins de 3."); }
    else if (a.k === "chef") { [a, ...occ].forEach((o) => (o.pos = Math.min(TRACK, o.pos + 1))); L(G, "🍳 Le Chef régale : tout le monde avance de 1."); }
    if (a.k !== "fantome" && a.pos < TRACK && occ.some((o) => o.k === "herisson" && o.pos === a.pos)) { a.pos = Math.max(0, a.pos - 2); L(G, "🦔 Aïe ! " + N(G, a) + " se pique et recule de 2."); }
  }
  if (a.k === "aimant") {
    const t = live(r).filter((o) => o !== a && o.k !== "fantome" && o.pos > a.pos).sort((x, y) => x.pos - y.pos)[0];
    if (t) { t.pos = Math.max(a.pos, t.pos - 2); L(G, "🧲 L’Aimant attire " + N(G, t) + " en arrière."); }
  }
  if (a.k === "abeille" && roll >= 5) {
    const t = live(r).filter((o) => o !== a && o.k !== "fantome" && o.pos > a.pos && o.pos <= a.pos + 3).sort((x, y) => x.pos - y.pos)[0];
    if (t) trip(G, t, " (piqûre d’abeille)");
  }
}
function move(G, a, n, roll) {
  const r = G.race, from = a.pos;
  if (n <= 0) return;
  let to = from + n;
  if (a.k === "fantome") to++;
  if (a.k === "dragon") {
    const c = live(r).filter((o) => o !== a && o.pos > from && o.pos < to).length;
    if (c >= 2) { to += 2; L(G, "🐉 Le Dragon double " + c + " athlètes : +2 !"); }
  }
  a.pos = Math.min(to, TRACK); a.moves++;
  if (a.k === "champignon" && from > 0) { r.spores.push(from); if (r.spores.length > 3) r.spores.shift(); }
  if (a.k === "pingouin") {
    let g = 0;
    while (a.pos < TRACK && live(r).some((o) => o !== a && o.pos === a.pos)) { a.pos++; g++; }
    if (g) L(G, "🐧 Le Pingouin glisse de " + g + " case" + (g > 1 ? "s" : "") + ".");
  }
  land(G, a, roll);
}
function next(G, a, extra) {
  const r = G.race;
  live(r).filter((o) => o.pos >= TRACK).sort((x, y) => (x === a ? -1 : y === a ? 1 : 0)).forEach((o) => {
    o.done = true; o.pos = TRACK; r.finish.push(r.ath.indexOf(o));
    const rank = r.finish.length;
    const pts = (rank === 1 ? 4 : rank === 2 ? 2 : 0) + (o.k === "licorne" ? 2 : 0);
    o.pts = pts; G.scores[o.owner] = (G.scores[o.owner] || 0) + pts;
    L(G, "🏁 " + N(G, o) + " franchit l’arrivée " + (rank === 1 ? "en tête" : "en " + rank + "e position") + " (+" + pts + " pts)" + (o.k === "licorne" ? " dont 2 de paillettes" : "") + " !");
  });
  if (r.finish.length >= 2 || !live(r).length) {
    G.phase = "raceEnd";
    G.history.push({ n: r.n, res: r.finish.map((i) => ({ k: r.ath[i].k, owner: r.ath[i].owner, pts: r.ath[i].pts })) });
    return G;
  }
  if (extra && !a.done) { L(G, "🚀 Un 6 ! La Fusée rejoue."); return G; }
  do { r.turn = (r.turn + 1) % r.order.length; } while (r.ath[r.order[r.turn]].done);
  return G;
}
function turn(G, power) {
  const r = G.race, a = curA(G), others = live(r).filter((o) => o !== a);
  let roll = null, n, txt = "", extra = false;
  r.anim = { i: r.ath.indexOf(a), txt: "" };
  if (a.tripped) { a.tripped = false; L(G, N(G, a) + " se relève."); r.anim.txt = "Hop"; return next(G, a, false); }
  if (a.k === "paresseux" && a.nap) { a.nap = false; L(G, N(G, a) + " fait la sieste. Zzz."); r.anim.txt = "Zzz"; return next(G, a, false); }
  if (power && ATH[a.k].act && !a.used) {
    a.used = true;
    if (a.k === "meteorite") {
      others.forEach((o) => { if (o.k !== "fantome") o.pos = Math.max(0, o.pos - 3); });
      L(G, N(G, a) + " s’écrase : tous les autres reculent de 3 !"); r.anim.txt = "Boum";
      return next(G, a, false);
    }
    if (a.k === "magicien") {
      const t = others.filter((o) => o.k !== "fantome" && o.pos > a.pos).sort((x, y) => y.pos - x.pos)[0];
      if (t) { [a.pos, t.pos] = [t.pos, a.pos]; L(G, N(G, a) + " échange sa place avec " + N(G, t) + " !"); }
      else L(G, N(G, a) + " agite sa baguette… pour rien.");
      r.anim.txt = "Pouf";
      return next(G, a, false);
    }
    if (a.k === "parieur") {
      roll = d6(); n = roll >= 4 ? roll * 2 : 0; txt = String(roll);
      L(G, N(G, a) + " parie et fait " + roll + (roll >= 4 ? " : jackpot, il avance de " + n + " !" : " : perdu, il reste sur place."));
    }
  }
  if (n === undefined) {
    if (a.k === "tortue") { n = 3; txt = "3"; }
    else if (a.k === "clone" && r.lastRoll) { roll = r.lastRoll; n = roll; txt = String(roll); }
    else if (a.k === "robot") { const x = d6(), y = d6(); roll = Math.max(x, y); n = roll === 6 ? 3 : roll; txt = x + "·" + y; }
    else {
      roll = d6(); n = roll; txt = String(roll);
      if (a.k === "kangourou" && roll <= 2) n = 6;
      if (a.k === "escargot") n = Math.max(0, roll - 1);
      if (a.k === "paresseux") { n = roll * 2; a.nap = true; }
      if (a.k === "lapin") n = a.moves < 2 ? roll + 3 : Math.max(1, roll - 1);
      if (a.k === "phenix" && others.length && others.every((o) => o.pos >= a.pos)) n += 3;
      if (a.k === "fusee" && roll === 6) extra = true;
    }
    L(G, N(G, a) + (a.k === "tortue" ? " avance tranquillement" : a.k === "clone" && r.lastRoll ? " copie le " + roll : " fait " + txt) + " → " + n + " case" + (n > 1 ? "s" : "") + ".");
  }
  if (roll != null) r.lastRoll = roll;
  r.anim.txt = txt;
  move(G, a, n, roll);
  return next(G, a, extra);
}
function nextRace(G) {
  if (G.race.n < 3) toPick(G, G.race.n + 1);
  else { G.phase = "end"; L(G, "Fin de la compétition !"); }
}
function botPower(G, a) {
  const o = live(G.race).filter((x) => x !== a);
  if (a.used || !ATH[a.k].act || a.tripped) return false;
  if (a.k === "meteorite") return o.some((x) => x.pos >= a.pos + 3);
  if (a.k === "magicien") return o.some((x) => x.pos >= a.pos + 6);
  return Math.random() < 0.35;
}

// Le prochain coup d'un bot, s'il y en a un à jouer. `sig` identifie ce coup précis.
export function botNeed(G) {
  if (!G) return null;
  if (G.phase === "draft") {
    const p = G.players[G.draftOrder[G.draftPos]];
    if (p && p.bot) return { sig: "d" + G.draftPos, run: (g) => draftPick(g, rand(g.pool)) };
  }
  if (G.phase === "pick") {
    const b = G.players.find((p) => p.bot && !G.race.picks[p.id]);
    if (b) return { sig: "p" + G.race.n + b.id, run: (g) => pickAth(g, b.id, rand(avail(g, b.id))) };
  }
  if (G.phase === "race") {
    const a = curA(G), p = pl(G, a.owner);
    if (p && p.bot) return { sig: "r" + G.v, run: (g) => turn(g, botPower(g, curA(g))) };
  }
  return null;
}
export function botStep(g, sig) {
  const n = botNeed(g);
  if (!n || n.sig !== sig) return null;
  n.run(g);
  return g;
}

// Applique l'action d'un joueur à une copie de l'état et la renvoie, ou null si l'action est refusée.
// `actor` : id du joueur qui agit. `local` : partie sur un seul écran (tous les humains jouent ici).
export function applyAction(g, actor, a, local = false) {
  if (!g || !a || typeof a !== "object") return null;
  const isHost = local || actor === g.hostId;
  const can = (pid) => { const p = pl(g, pid); return !!p && !p.bot && (local || pid === actor); };
  const fresh = a.w == null || String(g.v) === String(a.w);
  const v = a.v;
  switch (a.type) {
    case "join": {
      if (local) return null;
      const name = cleanName(a.name);
      if (!name) return null;
      const p = pl(g, actor);
      if (p) { if (p.name === name) return null; p.name = name; return g; }
      if (g.phase !== "lobby" || g.players.length >= MAX_PLAYERS) return null;
      g.players.push({ id: actor, name, color: freeColor(g) });
      L(g, name + " entre dans le stade.");
      return g;
    }
    case "rename": {
      const p = pl(g, v), name = cleanName(a.name);
      if (!p || !name || p.bot || !(local || v === actor)) return null;
      p.name = name;
      return g;
    }
    case "addHuman":
      if (!local || g.phase !== "lobby" || g.players.length >= MAX_PLAYERS) return null;
      g.players.push({ id: "h" + Math.random().toString(36).slice(2, 9), name: "Joueur " + (g.players.length + 1), color: freeColor(g) });
      return g;
    case "addBot": {
      if (!isHost || g.phase !== "lobby" || g.players.length >= MAX_PLAYERS) return null;
      const name = rand(BOTN.filter((n) => !g.players.some((p) => p.name === n)));
      g.players.push({ id: "bot" + Math.random().toString(36).slice(2, 8), name, color: freeColor(g), bot: true });
      return g;
    }
    case "kick":
      if (!isHost || g.phase !== "lobby" || v === g.hostId || !pl(g, v)) return null;
      g.players = g.players.filter((p) => p.id !== v);
      return g;
    case "botify": {
      const p = pl(g, v);
      if (!isHost || !p || p.bot || p.id === g.hostId) return null;
      p.bot = true;
      L(g, p.name + " est remplacé par un bot.");
      return g;
    }
    case "dmode":
      if (!isHost || g.phase !== "lobby") return null;
      g.draftMode = v === "random" ? "random" : "snake";
      return g;
    case "start":
      if (!isHost || g.phase !== "lobby" || g.players.length < 2) return null;
      startGame(g);
      return g;
    case "draft": {
      if (g.phase !== "draft" || !fresh) return null;
      const p = g.players[g.draftOrder[g.draftPos]];
      if (!can(p.id) || !g.pool.includes(v)) return null;
      draftPick(g, v);
      return g;
    }
    case "pick": {
      const pid = local ? g.players.find((p) => !p.bot && !g.race.picks[p.id])?.id : actor;
      if (g.phase !== "pick" || !pid || !can(pid) || g.race.picks[pid] || !avail(g, pid).includes(v)) return null;
      pickAth(g, pid, v);
      return g;
    }
    case "roll":
    case "power":
      if (g.phase !== "race" || !fresh || !can(curA(g).owner)) return null;
      return turn(g, a.type === "power");
    case "nextRace":
      if (g.phase !== "raceEnd" || !fresh || !(local || pl(g, actor))) return null;
      nextRace(g);
      return g;
    case "again":
      if (!isHost || g.phase !== "end") return null;
      ["race", "teams", "used", "pool", "history", "scores", "draftOrder", "draftPos"].forEach((k) => delete g[k]);
      g.phase = "lobby"; g.log = [];
      L(g, "Nouvelle compétition !");
      return g;
  }
  return null;
}
