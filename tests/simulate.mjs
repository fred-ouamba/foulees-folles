// Simule des centaines de parties complètes (bots et actions de joueurs) pour vérifier
// que le moteur ne se bloque jamais et que les actions interdites sont refusées.
// Lancer : node tests/simulate.mjs
import assert from "node:assert/strict";
import { fresh, applyAction, botNeed, botStep, clone, curA, avail, pl, COLORS, ATH } from "../js/engine.js";

const act = (G, actor, a, local = false) => {
  const g = applyAction(clone(G), actor, a, local);
  if (g) g.v = (G.v || 0) + 1;
  return g;
};

// 1. Parties entièrement jouées par des bots, 2 à 6 joueurs, deux modes de recrutement.
let games = 0;
for (let t = 0; t < 600; t++) {
  const np = 2 + (t % 5);
  let G = fresh("TEST", { id: "p0", name: "P0", color: COLORS[0], bot: true });
  for (let i = 1; i < np; i++) G.players.push({ id: "p" + i, name: "P" + i, color: COLORS[i], bot: true });
  G = act(G, "p0", { type: "dmode", v: t % 2 ? "random" : "snake" });
  G = act(G, "p0", { type: "start" });
  assert.ok(G, "la partie démarre");
  let steps = 0;
  while (G.phase !== "end") {
    assert.ok(steps++ < 5000, "pas de boucle infinie");
    const need = botNeed(G);
    if (need) { const g = botStep(clone(G), need.sig); g.v = G.v + 1; G = g; continue; }
    assert.equal(G.phase, "raceEnd", "seule une fin de course attend une action humaine");
    G = act(G, "p0", { type: "nextRace", w: G.v });
  }
  assert.equal(G.history.length, 4, "4 courses jouées");
  const total = Object.values(G.scores).reduce((a, b) => a + b, 0);
  assert.ok(total >= 4 * 6, "au moins 6 points distribués par course");
  for (const p of G.players) assert.equal(new Set(G.used[p.id]).size, 4, "chaque athlète ne court qu'une fois");
  games++;
}

// 2. Partie en ligne entre deux humains : les règles d'accès sont respectées.
let G = fresh("ABCD", { id: "hosthost1", name: "Hôte", color: COLORS[0] });
assert.equal(act(G, "intrus123", { type: "start" }), null, "un invité ne lance pas la partie");
G = act(G, "invite1234", { type: "join", name: "  <b>Léa</b>  " });
assert.equal(pl(G, "invite1234").name, "<b>Léa</b>", "le nom est nettoyé mais gardé tel quel (échappé à l'affichage)");
assert.equal(act(G, "invite1234", { type: "addBot" }), null, "un invité n'ajoute pas de bot");
G = act(G, "hosthost1", { type: "start" });
assert.equal(act(G, "nouveau123", { type: "join", name: "Retard" }), null, "pas d'arrivée après le début");
// Recrutement : seul le joueur dont c'est le tour peut choisir, et avec la bonne version.
while (G.phase === "draft") {
  const pid = G.players[G.draftOrder[G.draftPos]].id, other = G.players.find((p) => p.id !== pid).id;
  assert.equal(act(G, other, { type: "draft", v: G.pool[0], w: G.v }), null, "pas de vol de tour");
  assert.equal(act(G, pid, { type: "draft", v: G.pool[0], w: G.v - 1 }), null, "double clic ignoré");
  G = act(G, pid, { type: "draft", v: G.pool[0], w: G.v });
}
for (let race = 0; race < 4; race++) {
  for (const p of G.players) G = act(G, p.id, { type: "pick", v: avail(G, p.id)[0] });
  assert.equal(G.phase, "race");
  let n = 0;
  while (G.phase === "race") {
    assert.ok(n++ < 500);
    const owner = curA(G).owner, other = G.players.find((p) => p.id !== owner).id;
    assert.equal(act(G, other, { type: "roll", w: G.v }), null, "on ne lance pas pour un autre");
    G = act(G, owner, { type: Math.random() < 0.2 ? "power" : "roll", w: G.v }) || act(G, owner, { type: "roll", w: G.v });
  }
  G = act(G, "hosthost1", { type: "nextRace", w: G.v });
}
assert.equal(G.phase, "end");
G = act(G, "hosthost1", { type: "again" });
assert.equal(G.phase, "lobby", "la revanche ramène au vestiaire");

console.log(`OK : ${games} parties de bots et une partie en ligne simulée, ${Object.keys(ATH).length} athlètes.`);
