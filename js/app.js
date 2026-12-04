// Interface et réseau de Foulées Folles.
// En ligne, le navigateur de l'hôte détient la partie : les autres s'y connectent
// directement (WebRTC via PeerJS), envoient leurs actions et reçoivent l'état à jour.
import {
  TRACK, BOOST, TRAP, COLORS, ATH, POWER, MAX_PLAYERS,
  clone, cleanName, pl, avail, curA, fresh, applyAction, botNeed, botStep,
} from "./engine.js";

const NS = "foulees-folles-v1-"; // préfixe des identifiants sur le serveur de mise en relation PeerJS
const CODE_RE = /^[A-Z]{4}$/;
const ID_RE = /^[a-z0-9]{8,24}$/;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const col = (p) => (p && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#999999");
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};

// Identité stable de ce navigateur, pour pouvoir revenir dans une partie après un rechargement.
let myId = ls.get("ff-id");
if (!myId || !ID_RE.test(myId)) { myId = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("") + Date.now().toString(36); ls.set("ff-id", myId); }
let myName = cleanName(ls.get("ff-name") || "");

let mode = null;      // null (accueil) | "local" | "host" | "client"
let G = null;          // état de la partie
let peer = null, hostConn = null, retryTimer = null, connectTimer = null;
const conns = new Map(); // côté hôte : id joueur -> connexion
let online = [];       // ids connectés (diffusé par l'hôte)
let net = "";          // "" | "wait" | "ok" | "lost"
let lastV = null, botTimer = null, botSig = null;

function toast(t) {
  const e = document.createElement("div");
  e.className = "toast"; e.setAttribute("role", "status"); e.textContent = t;
  document.body.appendChild(e);
  setTimeout(() => e.remove(), 3500);
}
const genCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ"; let c = ""; for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)]; return c; };
const shareLink = (code) => location.origin + location.pathname + "#" + code;
const hasPeer = () => typeof window.Peer === "function";

/* ---------- application des actions ---------- */
function setState(g) {
  G = g;
  if (mode === "host") { ls.set("ff-host", JSON.stringify({ G, t: Date.now() })); broadcast(); }
  if (mode === "local") ls.set("ff-local", JSON.stringify({ G, t: Date.now() }));
  render();
}
function doAct(a) {
  if (mode === "local" || mode === "host") {
    const g = applyAction(clone(G), myId, a, mode === "local");
    if (g) { g.v = (G.v || 0) + 1; setState(g); }
  } else if (mode === "client") {
    if (hostConn && hostConn.open) hostConn.send({ t: "act", a });
    else toast("Pas connecté à l’hôte pour l’instant. Reconnexion en cours…");
  }
}
function driveBots() {
  if (!G || (mode !== "local" && mode !== "host")) return;
  const need = botNeed(G);
  if (!need) { botSig = null; return; }
  if (botSig === need.sig) return;
  botSig = need.sig;
  clearTimeout(botTimer);
  botTimer = setTimeout(() => {
    botSig = null;
    if (!G) return;
    const g = botStep(clone(G), need.sig);
    if (g) { g.v = (G.v || 0) + 1; setState(g); }
  }, G.phase === "race" ? 1000 : 650);
}

/* ---------- réseau : hôte ---------- */
function broadcast() {
  online = [myId, ...conns.keys()];
  const msg = { t: "state", G, online };
  conns.forEach((c) => { try { if (c.open) c.send(msg); } catch (e) {} });
}
function onHostData(conn, msg) {
  if (!msg || typeof msg !== "object") return;
  if (msg.t === "hello") {
    const id = String(msg.id || "");
    if (!ID_RE.test(id) || id === myId) { conn.close(); return; }
    const old = conns.get(id);
    if (old && old !== conn) { try { old.close(); } catch (e) {} }
    conn.pid = id; conns.set(id, conn);
    const g = applyAction(clone(G), id, { type: "join", name: msg.name }, false);
    if (g) { g.v = (G.v || 0) + 1; setState(g); } else { broadcast(); render(); }
    return;
  }
  if (msg.t === "act" && conn.pid && msg.a && typeof msg.a === "object") {
    const allowed = ["draft", "pick", "roll", "power", "nextRace", "rename"];
    if (!allowed.includes(msg.a.type)) return;
    const g = applyAction(clone(G), conn.pid, msg.a, false);
    if (g) { g.v = (G.v || 0) + 1; setState(g); }
  }
}
function startHost(existing, attempt = 0) {
  if (!hasPeer()) { toast("Le module réseau n’a pas pu se charger. Recharge la page."); return; }
  const code = existing ? existing.code : genCode();
  mode = "host"; net = "wait"; G = existing || null; render();
  destroyPeer();
  peer = new window.Peer(NS + code, { debug: 0 });
  peer.on("open", () => {
    net = "ok";
    if (!G) G = fresh(code, { id: myId, name: myName, color: COLORS[0] });
    history.replaceState(null, "", "#" + code);
    setState(G);
  });
  peer.on("connection", (conn) => {
    conn.on("data", (m) => onHostData(conn, m));
    conn.on("close", () => { if (conn.pid && conns.get(conn.pid) === conn) { conns.delete(conn.pid); broadcast(); render(); } });
    conn.on("error", () => {});
  });
  peer.on("disconnected", () => { net = "lost"; render(); setTimeout(() => { try { if (peer && !peer.destroyed) peer.reconnect(); } catch (e) {} }, 2000); });
  peer.on("error", (e) => {
    if (e.type === "unavailable-id") {
      destroyPeer();
      if (!existing) return startHost(null);
      // Après un rechargement, l'ancien identifiant met quelques secondes à se libérer.
      if (attempt < 8) { net = "wait"; render(); setTimeout(() => mode === "host" && startHost(existing, attempt + 1), 3000); }
      else { toast("Impossible de rouvrir la partie : est-elle ouverte dans un autre onglet ?"); leave(); }
      return;
    }
    if (e.type === "browser-incompatible") { toast("Ce navigateur ne gère pas le jeu en ligne. Essaie Chrome, Firefox ou Safari récent."); leave(); return; }
    if (["network", "server-error", "socket-error", "socket-closed"].includes(e.type)) { net = "lost"; render(); }
  });
}

/* ---------- réseau : invité ---------- */
function startClient(code) {
  if (!hasPeer()) { toast("Le module réseau n’a pas pu se charger. Recharge la page."); return; }
  mode = "client"; net = "wait"; G = null; online = [];
  ls.set("ff-last", code);
  history.replaceState(null, "", "#" + code);
  render();
  destroyPeer();
  peer = new window.Peer({ debug: 0 });
  peer.on("open", () => connectHost(code));
  peer.on("disconnected", () => { setTimeout(() => { try { if (peer && !peer.destroyed) peer.reconnect(); } catch (e) {} }, 2000); });
  peer.on("error", (e) => {
    if (e.type === "peer-unavailable") {
      if (!G) { toast("Aucune partie ouverte avec le code " + code + ". Vérifie le code, ou demande à l’hôte de garder sa page ouverte."); leave(); }
      else { net = "lost"; render(); scheduleReconnect(code); }
      return;
    }
    if (e.type === "browser-incompatible") { toast("Ce navigateur ne gère pas le jeu en ligne. Essaie Chrome, Firefox ou Safari récent."); leave(); return; }
    net = "lost"; render(); scheduleReconnect(code);
  });
}
function connectHost(code) {
  if (mode !== "client" || !peer || peer.destroyed) return;
  clearTimeout(connectTimer);
  const conn = peer.connect(NS + code, { reliable: true });
  hostConn = conn;
  connectTimer = setTimeout(() => { if (!conn.open && mode === "client") { net = "lost"; render(); scheduleReconnect(code); } }, 15000);
  conn.on("open", () => {
    clearTimeout(connectTimer);
    net = "ok";
    conn.send({ t: "hello", id: myId, name: myName || "Invité" });
    render();
  });
  conn.on("data", (m) => {
    if (!m || m.t !== "state" || !m.G || typeof m.G !== "object") return;
    G = m.G; online = Array.isArray(m.online) ? m.online : [];
    render();
  });
  conn.on("close", () => { if (hostConn === conn && mode === "client") { net = "lost"; render(); scheduleReconnect(code); } });
  conn.on("error", () => {});
}
function scheduleReconnect(code) {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    if (mode !== "client") return;
    if (!peer || peer.destroyed) return startClient(code);
    if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} }
    connectHost(code);
  }, 3000);
}
function destroyPeer() {
  clearTimeout(retryTimer); clearTimeout(connectTimer);
  conns.forEach((c) => { try { c.close(); } catch (e) {} });
  conns.clear();
  if (peer) { try { peer.destroy(); } catch (e) {} }
  peer = null; hostConn = null;
}
function leave() {
  if (mode === "host") ls.del("ff-host");
  if (mode === "local") ls.del("ff-local");
  if (mode === "client") ls.del("ff-last");
  destroyPeer();
  clearTimeout(botTimer); botSig = null;
  mode = null; G = null; net = ""; online = [];
  history.replaceState(null, "", location.pathname);
  render();
}

/* ---------- contrôles ---------- */
const isHost = () => mode === "local" || mode === "host";
const ctrl = (pid) => { const p = G && pl(G, pid); if (!p || p.bot) return false; return mode === "local" || pid === myId; };
const amPlayer = () => mode === "local" || (G && G.players.some((p) => p.id === myId));
const isOnline = (pid) => mode !== "host" && mode !== "client" ? true : online.includes(pid);
function nameOk() {
  const n = cleanName($("#nick") ? $("#nick").value : myName);
  if (!n) { toast("Choisis d’abord un pseudo."); $("#nick") && $("#nick").focus(); return false; }
  myName = n; ls.set("ff-name", n);
  return true;
}
function savedHost() { try { const s = JSON.parse(ls.get("ff-host") || "null"); if (s && s.G && CODE_RE.test(s.G.code) && s.G.phase !== "end" && Date.now() - s.t < 12 * 36e5) return s.G; } catch (e) {} return null; }
function savedLocal() { try { const s = JSON.parse(ls.get("ff-local") || "null"); if (s && s.G && s.G.phase !== "end" && Date.now() - s.t < 72 * 36e5) return s.G; } catch (e) {} return null; }

const UI = {
  create: () => { if (nameOk()) startHost(null); },
  join: (v) => {
    const code = String(v || ($("#code") && $("#code").value) || "").trim().toUpperCase();
    if (!CODE_RE.test(code)) { toast("Le code fait 4 lettres."); return; }
    if (nameOk()) startClient(code);
  },
  resumeHost: () => { const g = savedHost(); if (g && nameOk()) startHost(g); },
  resumeLocal: () => { const g = savedLocal(); if (g) { mode = "local"; G = g; render(); } },
  local: () => {
    const n = cleanName($("#nick") && $("#nick").value) || "Joueur 1";
    mode = "local";
    const g = fresh("LOCAL", { id: myId, name: n, color: COLORS[0] });
    g.players.push({ id: "h" + Math.random().toString(36).slice(2, 9), name: "Joueur 2", color: COLORS[1] });
    setState(g);
  },
  leave: () => {
    if (mode === "host" && G && G.phase !== "end" && conns.size && !confirmLeave()) return;
    leave();
  },
  copy: () => {
    const link = shareLink(G.code);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => toast("Lien copié !"), () => toast("Copie impossible : sélectionne le lien à la main."));
    else toast("Sélectionne le lien et copie-le à la main.");
  },
};
// Pas de fenêtre de confirmation native : un second clic dans les 4 secondes confirme.
let leaveArmed = 0;
function confirmLeave() {
  if (Date.now() - leaveArmed < 4000) return true;
  leaveArmed = Date.now();
  toast("Si tu quittes, la partie s’arrête pour tout le monde. Clique encore sur « Quitter » pour confirmer.");
  return false;
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled) return;
  const a = b.dataset.a;
  if (UI[a]) return UI[a](b.dataset.v, b);
  doAct({ type: a, v: b.dataset.v, w: b.dataset.w });
});
document.addEventListener("input", (e) => {
  if (e.target.id === "nick") { myName = cleanName(e.target.value); ls.set("ff-name", myName); }
  if (e.target.id === "code") e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "code") UI.join(e.target.value);
  if (e.key === "Enter" && e.target.id === "nick" && location.hash.length === 5) UI.join(location.hash.slice(1));
});
document.addEventListener("change", (e) => {
  const id = e.target.dataset.rename;
  if (id) doAct({ type: "rename", v: id, name: e.target.value });
});
document.addEventListener("focusin", (e) => { if (e.target.id === "sharelink") e.target.select(); });

/* ---------- rendu ---------- */
function card(k, o = {}) {
  const A = ATH[k];
  if (!A) return "";
  const t = o.click ? "button" : "div";
  return `<${t} class="card${o.used ? " used" : ""}"${o.click ? ` data-a="${o.click}" data-v="${k}" data-w="${esc(o.w ?? "")}"` : ""}><span class="em">${A.e}</span><b>${A.n}${A.act ? " ⚡" : ""}</b><small>${A.d}</small></${t}>`;
}
function tok(a, players, me) {
  const p = players.find((x) => x.id === a.owner);
  if (!ATH[a.k]) return "";
  return `<span class="tok${a.tripped ? " down" : ""}${me ? " me" : ""}" style="--c:${col(p)}" title="${esc(ATH[a.k].n + " · " + (p ? p.name : ""))}">${ATH[a.k].e}</span>`;
}
function trackHTML(r, players, mover) {
  let h = "";
  for (let i = 0; i <= TRACK; i++) {
    const row = Math.floor(i / 8), c = row % 2 ? 7 - (i % 8) : i % 8, pg = r.track === "piege";
    const cls = i === 0 ? "start" : i === TRACK ? "goal" : pg && BOOST.includes(i) ? "boost" : pg && TRAP.includes(i) ? "trap" : "";
    const here = (r.ath || []).map((a, j) => [a, j]).filter(([a]) => Math.min(a.pos, TRACK) === i);
    h += `<div class="cell ${cls}${here.length > 2 ? " crowd" : ""}" style="grid-row:${row + 1};grid-column:${c + 1}"><span class="num">${i}</span>${cls === "boost" ? "<span class=mk>+2</span>" : cls === "trap" ? "<span class=mk>✕</span>" : ""}${(r.spores || []).includes(i) ? "<span class=spore></span>" : ""}${here.map(([a, j]) => tok(a, players, j === mover)).join("")}</div>`;
  }
  return `<div class="track" role="img" aria-label="Piste de 30 cases">${h}</div><div class="legend"><span><i style="background:#2a2a28"></i>Départ (0) et arrivée (30)</span>${r.track === "piege" ? `<span><i style="background:var(--blue)"></i>Tremplin +2</span><span><i style="background:#4f4038"></i>Flaque : on trébuche</span>` : "<span>Piste tranquille, sans pièges</span>"}${(r.spores || []).length ? "<span>Point vert : spores</span>" : ""}</div>`;
}
const pill = (p, extra = "", on) => `<span class="pill${on ? " on" : ""}${isOnline(p.id) || p.bot ? "" : " off"}" title="${isOnline(p.id) || p.bot ? "" : "Déconnecté"}"><span class="dot" style="--c:${col(p)}"></span>${esc(p.name)}${extra}</span>`;
const place = (i) => (i === 0 ? "1er" : i + 1 + "e");
function netChip() {
  if (mode !== "host" && mode !== "client") return "";
  const bad = net !== "ok";
  const txt = net === "ok" ? (mode === "host" ? "Tu héberges · " + Math.max(0, online.length - 1) + " connecté" + (online.length > 2 ? "s" : "") : "Connecté") : net === "wait" ? "Connexion…" : "Reconnexion…";
  return `<span class="net${bad ? " bad" : ""}"><i></i>${txt}</span>`;
}
function topHTML() {
  const sc = G.scores ? G.players.map((p) => pill(p, " · " + (G.scores[p.id] || 0))).join("") : "";
  return `<div class="top"><h1>Foulées Folles</h1><span class="chip">${mode === "local" ? "Sur cet écran" : "Partie " + esc(G.code)}</span>${G.race && G.phase !== "end" ? `<span class="chip">Course ${G.race.n + 1}/4</span>` : ""}${netChip()}<span class="sp"></span><button class="btn alt sm" data-a="leave">Quitter</button></div>${sc ? `<div class="row" style="margin:-4px 0 16px">${sc}</div>` : ""}${mode === "client" && !amPlayer() ? `<div class="note">La partie avait déjà commencé : tu la regardes en spectateur.</div>` : ""}${mode === "host" ? `<div class="note" style="margin-bottom:16px">Tu es l’hôte : la partie vit dans ce navigateur. Garde cet onglet ouvert jusqu’à la fin.</div>` : ""}`;
}
function logHTML() {
  return `<div class="panel"><h2>Commentaires</h2><ul class="log">${(G.log || []).map((s) => `<li>${esc(s)}</li>`).join("") || "<li>Le stade se remplit…</li>"}</ul></div>`;
}
const botifyLink = (p) => (mode === "host" && p && !p.bot && p.id !== myId ? ` <button class="link" data-a="botify" data-v="${esc(p.id)}">${isOnline(p.id) ? "Le remplacer par un bot" : "Déconnecté : le remplacer par un bot"}</button>` : "");

const VIEW = {
  lobby() {
    const host = isHost(), full = G.players.length >= MAX_PLAYERS;
    const pls = G.players.map((p) => `<li${isOnline(p.id) || p.bot ? "" : ' class="off"'}><span class="dot" style="--c:${col(p)}"></span>${mode === "local" && !p.bot ? `<input aria-label="Nom du joueur" value="${esc(p.name)}" maxlength="16" data-rename="${esc(p.id)}">` : `<span>${esc(p.name)}${p.id === myId && mode !== "local" ? " (toi)" : ""}</span>`}${p.id === G.hostId && mode !== "local" ? '<span class="badge">hôte</span>' : ""}${p.bot ? '<span class="badge">bot</span>' : ""}${mode === "host" && !p.bot && !isOnline(p.id) ? '<span class="badge">déconnecté</span>' : ""}${host && p.id !== G.hostId ? `<button class="link" data-a="kick" data-v="${esc(p.id)}">Retirer</button>` : ""}</li>`).join("");
    const share = mode === "local" ? `<p class="muted">Chacun joue à son tour sur cet appareil. Clique sur un nom pour le changer.</p>`
      : `<p class="muted">Code de la partie</p><p class="code">${esc(G.code)}</p><div class="share"><input id="sharelink" readonly value="${esc(shareLink(G.code))}" aria-label="Lien d’invitation"><button class="btn alt sm" data-a="copy">Copier le lien</button></div><p class="muted">Envoie ce lien à tes amis : ils choisissent un pseudo et arrivent directement ici.</p>`;
    return `<div class="grid"><div class="panel"><h2>Le vestiaire</h2>${share}
      <ul class="plist">${pls}</ul>
      ${host ? `<div class="row">${mode === "local" ? `<button class="btn alt sm" data-a="addHuman"${full ? " disabled" : ""}>+ Joueur</button>` : ""}<button class="btn alt sm" data-a="addBot"${full ? " disabled" : ""}>+ Bot</button><span class="muted">${G.players.length}/${MAX_PLAYERS}</span></div>
      <h3>Recrutement</h3><div class="toggle"><button data-a="dmode" data-v="snake" class="${G.draftMode !== "random" ? "on" : ""}">Draft en serpent</button><button data-a="dmode" data-v="random" class="${G.draftMode === "random" ? "on" : ""}">Au hasard</button></div>
      <div class="sep"></div><button class="btn gold wide" data-a="start"${G.players.length < 2 ? " disabled" : ""}>Lancer la compétition</button>${G.players.length < 2 ? '<p class="muted" style="margin-top:8px">Il faut au moins 2 joueurs (les bots comptent).</p>' : ""}`
      : `<p class="muted">En attente du coup de sifflet de l’hôte… Recrutement : ${G.draftMode === "random" ? "au hasard" : "draft en serpent"}.</p>`}
      </div><div class="panel"><h2>Les 24 athlètes</h2><p class="muted">⚡ = pouvoir à déclencher une fois par course.</p><div class="cards">${Object.keys(ATH).map((k) => card(k)).join("")}</div></div></div>`;
  },
  draft() {
    const p = G.players[G.draftOrder[G.draftPos]], mine = ctrl(p.id), round = Math.floor(G.draftPos / G.players.length) + 1;
    return `<div class="grid"><div class="panel"><h2>Recrutement · tour ${round}/4</h2>
      <p>${mine ? `<b>${esc(p.name)}, à toi de recruter</b> : choisis un athlète.` : `${esc(p.name)} ${p.bot ? "réfléchit…" : "choisit un athlète…"}`}${mine ? "" : botifyLink(p)}</p>
      <div class="cards">${G.pool.map((k) => card(k, { click: mine ? "draft" : null, w: G.v })).join("")}</div></div>
      <div class="stack"><div class="panel"><h2>Équipes</h2>${G.players.map((q) => `<p>${pill(q, "", q === p)}<br><span style="font-size:24px;letter-spacing:4px">${(G.teams[q.id] || []).map((k) => (ATH[k] ? ATH[k].e : "")).join("") || '<span class="muted">—</span>'}</span></p>`).join("")}</div>${logHTML()}</div></div>`;
  },
  pick() {
    const r = G.race;
    const pid = mode === "local" ? (G.players.find((p) => !p.bot && !r.picks[p.id]) || {}).id : amPlayer() ? myId : null;
    const me = pid && pl(G, pid), done = me && r.picks[pid];
    const st = G.players.map((p) => `<li><span class="dot" style="--c:${col(p)}"></span><span>${esc(p.name)}</span><span class="badge">${r.picks[p.id] ? "prêt ✓" : "choisit…"}</span>${r.picks[p.id] ? "" : botifyLink(p)}</li>`).join("");
    return `<div class="grid"><div class="stack"><div class="panel"><h2>Course ${r.n + 1}/4 · ${r.track === "piege" ? "piste piégée" : "piste tranquille"}</h2>
      ${!me ? `<p class="muted">Les joueurs choisissent leur athlète en secret…</p>` : done ? `<p>Ton athlète est sur la ligne. On attend les autres…</p>` : `<p><b>${esc(me.name)}</b>, choisis en secret l’athlète que tu envoies. Chacun ne court qu’une fois.</p><div class="cards">${(G.teams[pid] || []).map((k) => card(k, avail(G, pid).includes(k) ? { click: "pick" } : { used: 1 })).join("")}</div>`}
      </div>${trackHTML({ track: r.track, ath: [], spores: [] }, G.players, -1)}</div>
      <div class="stack"><div class="panel"><h2>Sur la ligne</h2><ul class="plist">${st}</ul></div>${logHTML()}</div></div>`;
  },
  race() {
    const r = G.race, a = curA(G), p = pl(G, a.owner), mine = ctrl(a.owner), an = r.anim, w = esc(G.v);
    const lbl = a.tripped ? "Se relever" : a.k === "paresseux" && a.nap ? "Faire la sieste" : a.k === "tortue" ? "Avancer de 3" : a.k === "clone" && r.lastRoll ? "Copier le " + r.lastRoll : a.k === "robot" ? "Lancer 2 dés" : "Lancer le dé";
    const canP = ATH[a.k].act && !a.used && !a.tripped;
    const runners = r.ath.map((x, j) => [x, j])
      .sort((u, v) => v[0].done - u[0].done || (u[0].done ? r.finish.indexOf(u[1]) - r.finish.indexOf(v[1]) : v[0].pos - u[0].pos))
      .map(([x, j]) => { const q = pl(G, x.owner); return `<li><span class="e">${ATH[x.k].e}</span><span><b>${ATH[x.k].n}</b> ${pill(q)}</span><span>${x.done ? "🏁 " + place(r.finish.indexOf(j)) : x.tripped ? "à terre · " + x.pos : "case " + x.pos}</span></li>`; }).join("");
    return `<div class="grid"><div>${trackHTML(r, G.players, an ? an.i : -1)}</div>
      <div class="stack"><div class="panel"><div class="turn"><div class="die">${esc((an && an.txt) || "?")}</div><div><div class="muted">Au tour de</div><div class="who"><span class="dot" style="--c:${col(p)}"></span>${esc(p ? p.name : "?")}</div></div></div>
      ${card(a.k)}
      ${mine ? `<div class="acts"><button class="btn gold" data-a="roll" data-w="${w}">${lbl}</button>${canP ? `<button class="btn" data-a="power" data-w="${w}">${POWER[a.k]}</button>` : ""}</div>`
        : `<p class="muted" style="margin-top:12px">${p && p.bot ? esc(p.name) + " réfléchit…" : "On attend " + esc(p ? p.name : "") + "…"}${botifyLink(p)}</p>`}
      </div><div class="panel"><h2>Classement de la course</h2><ul class="runners">${runners}</ul></div>${logHTML()}</div></div>`;
  },
  raceEnd() {
    const r = G.race, h = G.history[G.history.length - 1], last = r.n >= 3;
    return `<div class="grid"><div>${trackHTML(r, G.players, -1)}</div><div class="stack"><div class="panel"><h2>Course ${r.n + 1} terminée !</h2>
      <ul class="podium">${h.res.map((x, i) => { const q = pl(G, x.owner); return `<li><span class="medal ${i === 0 ? "" : i === 1 ? "s" : "n"}">${i + 1}</span><span style="font-size:28px">${ATH[x.k] ? ATH[x.k].e : ""}</span><span style="flex:1"><b>${ATH[x.k] ? ATH[x.k].n : ""}</b><br>${q ? pill(q) : ""}</span><b>+${x.pts}</b></li>`; }).join("")}</ul>
      ${amPlayer() ? `<button class="btn gold wide" data-a="nextRace" data-w="${esc(G.v)}">${last ? "Voir le classement final" : "Course suivante"}</button>` : ""}</div>${logHTML()}</div></div>`;
  },
  end() {
    const rk = G.players.slice().sort((a, b) => (G.scores[b.id] || 0) - (G.scores[a.id] || 0));
    const top = G.scores[rk[0].id] || 0, win = rk.filter((p) => (G.scores[p.id] || 0) === top);
    const per = (pid, n) => { const h = G.history.find((x) => x.n === n); return h ? h.res.filter((x) => x.owner === pid).reduce((s, x) => s + x.pts, 0) : 0; };
    return `<div class="grid"><div class="panel"><h2>${win.length > 1 ? "Égalité au sommet !" : "Victoire de " + esc(win[0].name) + " !"}</h2>
      <ul class="podium">${rk.map((p, i) => `<li><span class="medal ${["", "s", "b"][i] ?? "n"}">${i + 1}</span>${pill(p)}<span style="flex:1"></span><b>${G.scores[p.id] || 0} pts</b></li>`).join("")}</ul>
      <div class="scroll"><table><thead><tr><th>Joueur</th>${[0, 1, 2, 3].map((n) => `<th class="n">C${n + 1}</th>`).join("")}<th class="n">Total</th></tr></thead><tbody>${rk.map((p) => `<tr><td>${esc(p.name)}</td>${[0, 1, 2, 3].map((n) => `<td class="n">${per(p.id, n)}</td>`).join("")}<td class="n"><b>${G.scores[p.id] || 0}</b></td></tr>`).join("")}</tbody></table></div>
      <div class="row" style="margin-top:16px">${isHost() ? `<button class="btn gold" data-a="again">Revanche (mêmes joueurs)</button>` : `<span class="muted">L’hôte peut relancer une revanche.</span>`}<button class="btn alt" data-a="leave">Quitter</button></div></div>${logHTML()}</div>`;
  },
};

const DEMOP = [{ id: "a", name: "Ana", color: COLORS[0], bot: 1 }, { id: "b", name: "Bilal", color: COLORS[1], bot: 1 }, { id: "c", name: "Chloé", color: COLORS[3], bot: 1 }, { id: "d", name: "Turbo", color: COLORS[4], bot: 1 }];
const DEMO = { track: "piege", spores: [12, 15], ath: [{ k: "dragon", owner: "a", pos: 21 }, { k: "herisson", owner: "b", pos: 17 }, { k: "pingouin", owner: "c", pos: 17 }, { k: "champignon", owner: "d", pos: 16 }, { k: "escargot", owner: "a", pos: 10, tripped: true }] };

function homeHTML() {
  const hashCode = CODE_RE.test(location.hash.slice(1)) ? location.hash.slice(1) : "";
  const sh = savedHost(), sl = savedLocal(), last = ls.get("ff-last");
  const resume = [
    sh ? `<button class="btn alt wide" data-a="resumeHost">Reprendre ta partie ${esc(sh.code)} (tu es l’hôte)</button>` : "",
    last && CODE_RE.test(last) && last !== hashCode && !sh ? `<button class="btn alt wide" data-a="join" data-v="${esc(last)}">Revenir dans la partie ${esc(last)}</button>` : "",
    sl ? `<button class="btn alt wide" data-a="resumeLocal">Reprendre la partie sur cet écran</button>` : "",
  ].filter(Boolean).join("");
  const onlineBlock = !hasPeer()
    ? `<div class="note">Le module réseau ne s’est pas chargé : le jeu en ligne est indisponible. Tu peux jouer sur cet écran.</div>`
    : hashCode
      ? `<div class="note">Tu es invité dans la partie <b>${esc(hashCode)}</b>. Choisis ton pseudo et entre.</div><button class="btn gold wide" data-a="join" data-v="${esc(hashCode)}">Rejoindre la partie ${esc(hashCode)}</button>
         <p class="muted" style="margin-top:10px">Ou <button class="link" data-a="create">crée ta propre partie</button>.</p>`
      : `<button class="btn gold wide" data-a="create">Créer une partie en ligne</button>
         <label for="code" style="margin-top:14px">Rejoindre avec un code</label><div class="row"><input id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="KZPR"><button class="btn alt" data-a="join">Rejoindre</button></div>`;
  return `<div class="wrap"><header class="hero"><h1>Foulées Folles</h1><p class="tag">La course de dés où personne ne court droit. 2 à 6 joueurs, 4 courses, 24 athlètes aux pouvoirs farfelus.</p></header>
  <div class="grid"><div>${trackHTML(DEMO, DEMOP, 0)}<p class="cap">Scène d’exemple : le Dragon vient de doubler tout le peloton, l’Escargot a glissé dans une flaque.</p></div>
  <div class="panel"><h2>Entrer dans le stade</h2>
    <label for="nick">Ton pseudo</label><input id="nick" maxlength="16" autocomplete="nickname" value="${esc(myName)}" placeholder="Ex. Flèche">
    <div class="sep"></div>${onlineBlock}
    ${resume ? `<div class="sep"></div><div class="stack" style="gap:8px">${resume}</div>` : ""}
    <div class="sep"></div><button class="btn alt wide" data-a="local">Jouer sur cet écran</button><p class="muted" style="margin-top:8px">Chacun son tour sur le même appareil, avec ou sans bots.</p>
  </div></div>
  <section class="panel" style="margin-top:16px"><div class="grid rules"><div><h2>Comment on joue</h2><ol>
    <li><b>Recrutement.</b> Chaque joueur monte une équipe de 4 athlètes, en draft en serpent ou au hasard.</li>
    <li><b>Avant chaque course</b>, tout le monde choisit en secret l’athlète qu’il envoie. Chacun ne court qu’une fois.</li>
    <li><b>À ton tour</b>, lance le dé et avance. Les pouvoirs se déclenchent tout seuls ; ceux marqués ⚡ s’utilisent une fois par course, quand tu veux.</li>
    <li><b>La course s’arrête</b> dès que 2 athlètes franchissent l’arrivée (case 30) : 4 points au premier, 2 au deuxième. Après 4 courses, le plus gros total gagne.</li></ol></div>
    <div><h2>Les pistes</h2><p>Courses 1 et 3 : piste tranquille. Courses 2 et 4 : piste piégée, avec des tremplins bleus (+2) et des flaques où l’on trébuche.</p><p>Un athlète à terre passe son prochain tour à se relever.</p>
    <h2 style="margin-top:18px">Jouer en ligne</h2><p>L’hôte crée la partie et envoie le lien. Les joueurs se connectent directement à son navigateur : il doit garder sa page ouverte jusqu’à la fin.</p></div></div></section></div>`;
}

function render() {
  const app = $("#app");
  if (!mode) { app.innerHTML = homeHTML(); return; }
  if (!G) {
    app.innerHTML = `<div class="wrap"><div class="top"><h1>Foulées Folles</h1><span class="sp"></span><button class="btn alt sm" data-a="leave">Annuler</button></div><div class="panel"><h2>${mode === "host" ? "Ouverture du stade…" : "Connexion à la partie…"}</h2><p class="muted">${net === "lost" ? "La connexion est difficile, nouvel essai dans quelques secondes." : "Ça prend quelques secondes."}</p></div></div>`;
    return;
  }
  const v = VIEW[G.phase];
  if (!v) { app.innerHTML = `<div class="wrap"><div class="panel">Partie illisible. <button class="link" data-a="leave">Retour à l’accueil</button></div></div>`; return; }
  // Garder la saisie en cours si un nom est en train d'être modifié.
  const focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.rename;
  app.innerHTML = `<div class="wrap">${topHTML()}${v()}</div>`;
  if (focused) { const el = app.querySelector(`[data-rename="${CSS.escape(focused)}"]`); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  const fresh = lastV !== null && lastV !== G.v;
  const d = app.querySelector(".die");
  if (d && G.race && G.race.anim && fresh) d.classList.add("roll");
  if (!fresh) app.querySelectorAll(".tok.me").forEach((t) => (t.style.animation = "none"));
  lastV = G.v;
  driveBots();
}

window.addEventListener("hashchange", () => { if (!mode) render(); });
window.addEventListener("beforeunload", (e) => { if (mode === "host" && G && G.phase !== "end" && conns.size) { e.preventDefault(); e.returnValue = ""; } });
render();
