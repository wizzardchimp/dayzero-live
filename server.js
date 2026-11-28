const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');
const path = require('path');
const QRCode = require('qrcode');
const logger = require('./logger');
const backup = require('./backup');
const insights = require('./insights');
const makeExerciseRoom = require('./exercise/room');
const renderExerciseGuide = require('./exercise/guide');
const { ATTACKS, DEFENCES, EFFECTIVENESS, PRIORITY_MAP,
  ATTACK_COST, START_BUDGET, MAX_ROUNDS, SPIN_DURATION, DEFAULT_TIMER, RULES_VERSION } = require('./public/shared');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingTimeout: 120000,
  pingInterval: 30000,
});

// Static files: HTML is never cached (so updates show immediately); audio/images are cached for a day.
app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  setHeaders(res, filePath) {
    if (/\.(html|js)$/i.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
    else res.setHeader('Cache-Control', 'public, max-age=86400');
  },
}));

const LOBBY_IDS = (process.env.LOBBIES || 'A,B').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
const HOST_GRACE_MS = Number(process.env.HOST_GRACE_MS) || 5 * 60 * 1000; // host may drop out this long without losing the game
const TAKEOVER_AFTER_MS = Number(process.env.TAKEOVER_AFTER_MS) || 30 * 1000; // host must be gone this long before someone else may take over
const PRIORITY_TIMER = Number(process.env.PRIORITY_TIMER) || 120; // seconds to set priorities before Round 1 starts itself
const AUTO_END_MS = Number(process.env.AUTO_END_MS) || 5000; // countdown once everyone still playing has locked in
const AWAY_GRACE_MS = Number(process.env.AWAY_GRACE_MS) || 30 * 1000; // a dropped phone is waited for this long
const IDLE_RESET_MS = 60 * 60 * 1000; // 1 hour
const EXERCISE_ID = process.env.EXERCISE_LOBBY === 'off' ? null : 'EX'; // the tabletop exercise's own lobby
const EXERCISE_TIMER = Number(process.env.EXERCISE_TIMER) || 240; // seconds per exercise stage (a guide: the host reveals)

/* ---------- helpers ---------- */
function sanitise(name) {
  return String(name || '').trim().slice(0, 20) || 'Anonymous';
}
function newToken() {
  return crypto.randomBytes(16).toString('hex');
}
function defName(id) {
  const d = DEFENCES.find(x => x.id === id);
  return d ? d.name : id;
}

const rooms = new Map();

function genUniqueCode() {
  const taken = new Set([...rooms.values()].map(r => r.game.sessionCode));
  for (let i = 0; i < 200; i++) {
    const c = String(Math.floor(100 + Math.random() * 900));
    if (!taken.has(c)) return c;
  }
  return String(Math.floor(100 + Math.random() * 900));
}

function roomByCode(code) {
  const c = String(code || '').trim();
  return [...rooms.values()].find(r => r.game.sessionCode === c) || null;
}

/* ---------- a single lobby / game session ---------- */
logger.init();

class Room {
  constructor(id) {
    this.id = id;
    this.name = 'Lobby ' + id;
    this.mode = 'game';
    this.channel = 'lobby:' + id;
    this.players = {};
    this.host = null; // { socketId, token, connected, graceTimer }
    this.lastActivity = Date.now();
    this.sessionLog = null; // set while a game is running; written to the log when it ends
    this.game = {
      phase: 'lobby',
      round: 0,
      timerDuration: DEFAULT_TIMER,
      timerRemaining: DEFAULT_TIMER,
      timerInterval: null,
      priorityDuration: PRIORITY_TIMER,
      priorityRemaining: PRIORITY_TIMER,
      priorityInterval: null,
      currentAttack: null,
      usedAttacks: [],
      sessionCode: genUniqueCode(),
      startTime: null,
      priorityStartTime: null,
      roundStartTimes: [],
      plannedAttacks: [],
      queuedNext: false,
      paused: false,
      pausedAt: null,
      roundPausedMs: 0,
      spinId: 0,
      autoEndAt: null,
      autoEndTimer: null,
      results: [], // per-round totals, only filled in once the reel has stopped
    };
  }

  emit(ev, ...args) { io.to(this.channel).emit(ev, ...args); }

  /* --- host management --- */
  claimHost(socket, token) {
    const h = this.host;
    if (!h) {
      this.host = { socketId: socket.id, token: newToken(), connected: true, graceTimer: null };
      return { ok: true, token: this.host.token };
    }
    if (h.socketId === socket.id) return { ok: true, token: h.token };
    if (token && token === h.token) { // same host coming back (reload / wifi drop)
      clearTimeout(h.graceTimer);
      h.graceTimer = null;
      const old = io.sockets.sockets.get(h.socketId);
      if (old) old.data.facilitator = false;
      h.socketId = socket.id;
      h.connected = true;
      h.awaySince = null;
      logger.event('host-back', this.id, null);
      return { ok: true, token: h.token };
    }
    return { ok: false, busy: true, status: this.status() };
  }

  isHost(socket) {
    return !!(this.host && this.host.socketId === socket.id && socket.data.facilitator);
  }

  hostDisconnected(socket) {
    const h = this.host;
    if (!h || h.socketId !== socket.id) return;
    h.connected = false;
    h.awaySince = Date.now();
    logger.event('host-away', this.id, { phase: this.game.phase, players: Object.keys(this.players).length });
    if (this.game.phase === 'lobby' && Object.keys(this.players).length === 0) {
      this.releaseHost(); // nothing to protect
      return;
    }
    console.log(`[${this.id}] host disconnected — holding lobby for ${HOST_GRACE_MS / 1000}s`);
    clearTimeout(h.graceTimer);
    h.graceTimer = setTimeout(() => {
      console.log(`[${this.id}] host did not return — releasing lobby`);
      this.releaseHost(false, 'host-left');
    }, HOST_GRACE_MS);
  }

  // Frees the lobby: ends any session and clears the host. A free lobby is always clean.
  releaseHost(notify = false, reason = 'host-released') {
    if (this.host) {
      clearTimeout(this.host.graceTimer);
      if (notify) {
        const s = io.sockets.sockets.get(this.host.socketId);
        if (s) { s.data.facilitator = false; s.emit('lobby-released'); }
      }
    }
    this.host = null;
    logger.event('lobby-released', this.id, { reason });
    this.hardReset(reason);
  }

  // A lobby can only be taken from a host who has been disconnected for a while.
  canTakeOver() {
    const h = this.host;
    return !!(h && !h.connected && h.awaySince && Date.now() - h.awaySince >= TAKEOVER_AFTER_MS);
  }

  status() {
    const g = this.game;
    let state = 'free';
    if (this.host) state = g.phase === 'lobby' ? 'open' : 'in-progress';
    return {
      id: this.id,
      name: this.name,
      state,
      phase: g.phase,
      round: g.round,
      maxRounds: MAX_ROUNDS,
      players: Object.keys(this.players).length,
      hostAway: !!(this.host && !this.host.connected),
      canTakeOver: this.canTakeOver(),
    };
  }

  /* --- players --- */
  // New players can join up to the moment Round 1's reel starts; they still play all three rounds.
  joinOpen() {
    const g = this.game;
    return g.phase === 'lobby' || g.phase === 'priority' || (g.phase === 'selecting' && g.round === 1);
  }

  lateMessage() { return 'The first attack has already happened. You can join the next game.'; }

  setupJoiner(p) { p.maxSelect = this.game.round === 3 ? 1 : 2; }

  flushPlayers(reason = 'ended') {
    Object.keys(this.players).forEach(key => {
      io.to(key).emit('flushed', { reason });
      const s = io.sockets.sockets.get(key);
      if (s) { s.leave(this.channel); s.data.roomId = null; }
      delete this.players[key];
    });
  }

  hardReset(reason = 'ended-by-host') {
    this.finishSession(reason);
    this.flushPlayers();
    this.game.sessionCode = genUniqueCode();
    this.game.plannedAttacks = [];
    console.log(`[${this.id}] Session cleared. New join code: ${this.game.sessionCode}`);
    this.resetGame();
  }

  resetPlayer(p) {
    p.selected = [];
    p.carriedOver = [];
    p.budget = START_BUDGET;
    p.blocked = 0;
    p.breaches = 0;
    p.eliminated = false;
    p.lastAttack = null;
    p.lastResult = null;
    p.preventInfo = null;
    p.maxSelect = 2;
    p.roundHistory = [];
    p.priority = [];
    p.prioritySubmitTime = null;
    p.roundSelectMs = [null, null, null]; // active (un-paused) time of the final complete selection
    p.fullAtMs = null;
    p.locked = false;
    p.pending = null;
    p.latePriority = false;
    p.disconnects = 0;
  }

  /* --- game logic --- */
  selectAttack() {
    const game = this.game;
    if (game.plannedAttacks && game.plannedAttacks.length >= game.round) {
      const plannedId = game.plannedAttacks[game.round - 1];
      if (!game.usedAttacks.includes(plannedId)) {
        game.usedAttacks.push(plannedId);
        const planned = ATTACKS.find(a => a.id === plannedId);
        if (planned) return planned;
      }
    }
    const available = ATTACKS.filter(a => !game.usedAttacks.includes(a.id));
    if (available.length === 0) return ATTACKS[0];
    const pick = available[Math.floor(Math.random() * available.length)];
    game.usedAttacks.push(pick.id);
    return pick;
  }

  getGameState() {
    const g = this.game;
    return {
      phase: g.phase,
      round: g.round,
      timerRemaining: g.timerRemaining,
      timerDuration: g.timerDuration,
      priorityRemaining: g.priorityRemaining,
      priorityDuration: g.priorityDuration,
      currentAttack: g.currentAttack,
      usedAttacks: g.usedAttacks,
      sessionCode: g.sessionCode,
      lobbyId: this.id,
      lobbyName: this.name,
      paused: g.paused,
      ready: this.readiness(),
      autoEndMs: g.autoEndAt ? Math.max(0, g.autoEndAt - Date.now()) : null,
      results: g.results,
    };
  }

  calculateAward(player) {
    const game = this.game;
    const prio = player.priority || [];
    const hasPriority = prio.length === 3;
    const weights = [3, 2, 1];
    const history = player.roundHistory || [];
    let points = 0, maxPoints = 0;

    prio.forEach((pName, i) => {
      const attacks = PRIORITY_MAP[pName] || [];
      const w = weights[i] || 1;
      history.forEach(r => {
        if (attacks.includes(r.attackId)) {
          maxPoints += w;
          if (r.blocked) points += w;
        }
      });
    });

    // Never setting priorities earns no priority points (it used to score on budget, which could top the table)
    const prioPct = !hasPriority ? 0 : maxPoints > 0 ? Math.round((points / maxPoints) * 100) : 50;

    // Speed: averaged over every round the player took part in. A round without a
    // complete selection counts as the slowest possible time.
    const cap = (game.timerDuration || 120) * 1000;
    const times = history.map((_, idx) => {
      const ms = (player.roundSelectMs || [])[idx];
      return ms != null ? Math.min(cap, Math.max(0, ms)) : cap;
    });
    const avgMs = times.length ? times.reduce((a, b) => a + b, 0) / times.length : cap;
    const speedPct = times.length ? Math.round(Math.max(0, Math.min(1, 1 - avgMs / cap)) * 100) : 0;

    const score = Math.round(prioPct * 0.75 + speedPct * 0.25);

    let award = 'Bronze';
    if (score >= 78) award = 'Gold';
    else if (score >= 58) award = 'Silver';

    return { award, score, priorityPct: prioPct, speedPct, budgetPct: 0, avgMs };
  }

  // Final order: players still standing first, then score, fewest breaches and quickest picks
  rankPlayers() {
    return Object.values(this.players)
      .map(p => ({ p, a: this.calculateAward(p) }))
      .sort((x, y) =>
        (Number(y.p.budget > 0) - Number(x.p.budget > 0)) ||
        (y.a.score - x.a.score) ||
        ((x.p.breaches || 0) - (y.p.breaches || 0)) ||
        (x.a.avgMs - y.a.avgMs) ||
        String(x.p.name).localeCompare(String(y.p.name)));
  }

  compileGameAudit() {
    const game = this.game;
    const pArr = Object.values(this.players);
    const count = pArr.length;
    const picks = [{}, {}, {}];
    pArr.forEach(p => {
      if (p.priority) p.priority.forEach((v, i) => { picks[i][v] = (picks[i][v] || 0) + 1; });
    });
    const defCounts = {};
    DEFENCES.forEach(d => { defCounts[d.id] = 0; });
    pArr.forEach(p => {
      [...(p.carriedOver || []), ...(p.selected || [])].forEach(d => { if (defCounts[d] !== undefined) defCounts[d]++; });
    });
    const rounds = game.usedAttacks.map((aid, i) => {
      const atk = ATTACKS.find(a => a.id === aid);
      const blocked = pArr.filter(p => (p.roundHistory || [])[i]?.blocked).length;
      return { name: atk ? atk.name : aid, blockedPct: count ? Math.round(blocked / count * 100) : 0, breached: count - blocked };
    });
    return {
      SessionCode: game.sessionCode,
      Lobby: this.id,
      Date: new Date().toISOString().slice(0, 19).replace('T', ' '),
      DurationSec: game.startTime ? Math.floor((Date.now() - game.startTime) / 1000) : 0,
      PlayerCount: count,
      RoundsPlayed: game.usedAttacks.length,
      R1_Attack: rounds[0]?.name || '', R1_BlockedPct: rounds[0]?.blockedPct || 0, R1_Breached: rounds[0]?.breached || 0,
      R2_Attack: rounds[1]?.name || '', R2_BlockedPct: rounds[1]?.blockedPct || 0, R2_Breached: rounds[1]?.breached || 0,
      R3_Attack: rounds[2]?.name || '', R3_BlockedPct: rounds[2]?.blockedPct || 0, R3_Breached: rounds[2]?.breached || 0,
      Pick1_Money: picks[0]['Money'] || 0, Pick1_Data: picks[0]['Data'] || 0, Pick1_Services: picks[0]['Maintain Services'] || 0,
      Pick2_Money: picks[1]['Money'] || 0, Pick2_Data: picks[1]['Data'] || 0, Pick2_Services: picks[1]['Maintain Services'] || 0,
      Pick3_Money: picks[2]['Money'] || 0, Pick3_Data: picks[2]['Data'] || 0, Pick3_Services: picks[2]['Maintain Services'] || 0,
      ...Object.fromEntries(DEFENCES.map(d => [`Def_${d.id}`, defCounts[d.id]])),
      AvgBudget: count ? Math.round(pArr.reduce((s, p) => s + p.budget, 0) / count) : 0,
      ZeroBudgetCount: pArr.filter(p => p.budget <= 0).length,
    };
  }

  async logGameToSheet() {
    if (!process.env.WEBHOOK_URL) return;
    try {
      await fetch(process.env.WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.compileGameAudit()),
      });
      console.log(`[${this.id}] Audit sent to webhook`);
    } catch (err) {
      console.error('Audit log failed:', err.message);
    }
  }

  /* --- who we're still waiting for --- */
  waitingOn() {
    const now = Date.now();
    return Object.values(this.players).filter(p => !p.eliminated &&
      (p.connected || (p.disconnectedAt && now - p.disconnectedAt < AWAY_GRACE_MS)));
  }

  readiness() {
    const phase = this.game.phase;
    if (phase !== 'priority' && phase !== 'selecting') return null;
    const list = this.waitingOn();
    const done = phase === 'priority'
      ? list.filter(p => p.priority && p.priority.length === 3).length
      : list.filter(p => p.locked).length;
    return { done, total: list.length };
  }

  everyoneIn() {
    if (this.game.phase !== 'selecting' || this.game.paused) return false;
    const list = this.waitingOn();
    return list.length > 0 && list.every(p => p.locked);
  }

  // Ends the round shortly after the last player still in locks their picks
  checkAutoEnd() {
    const g = this.game;
    if (!this.everyoneIn()) { this.cancelAutoEnd(); return; }
    if (g.autoEndTimer) return;
    g.autoEndAt = Date.now() + AUTO_END_MS;
    g.autoEndTimer = setTimeout(() => {
      this.cancelAutoEnd();
      if (this.everyoneIn()) this.endRound();
      else this.broadcast();
    }, AUTO_END_MS);
  }

  cancelAutoEnd() {
    clearTimeout(this.game.autoEndTimer);
    this.game.autoEndTimer = null;
    this.game.autoEndAt = null;
  }

  // Time spent choosing in this round, not counting any pause by the host
  roundElapsedMs() {
    const g = this.game;
    const start = g.roundStartTimes[g.round - 1];
    if (!start) return 0;
    const now = g.paused && g.pausedAt ? g.pausedAt : Date.now();
    return Math.max(0, now - start - g.roundPausedMs);
  }

  playerView(p, result) {
    const a = result || { award: null, score: 0, priorityPct: 0, speedPct: 0 };
    return {
      id: p.id,
      name: p.name,
      connected: p.connected,
      budget: p.budget,
      eliminated: !!p.eliminated,
      blocked: p.blocked,
      breaches: p.breaches,
      defences: [...p.carriedOver, ...p.selected],
      selected: p.selected,
      carriedOver: p.carriedOver,
      maxSelect: p.maxSelect,
      locked: !!p.locked,
      lastAttack: p.lastAttack,
      lastResult: p.lastResult,
      preventInfo: p.preventInfo,
      priority: p.priority || [],
      roundHistory: p.roundHistory || [],
      award: a.award,
      score: a.score,
      priorityPct: a.priorityPct,
      speedPct: a.speedPct || 0,
      rank: a.rank || null,
      totalPlayers: a.totalPlayers || null,
    };
  }

  // The facilitator's screen gets everyone. Each phone only ever gets its own record.
  sendPlayers() {
    const info = new Map();
    if (this.game.phase === 'gameover') {
      const ranked = this.rankPlayers();
      ranked.forEach((x, i) => info.set(x.p, { ...x.a, rank: i + 1, totalPlayers: ranked.length }));
    }
    const views = Object.values(this.players).map(p => this.playerView(p, info.get(p)));
    if (this.host && this.host.connected) io.to(this.host.socketId).emit('players-update', views);
    views.forEach(v => io.to(v.id).emit('players-update', [v]));
  }

  broadcast() {
    this.lastActivity = Date.now();
    this.checkAutoEnd();
    // Records first, so every screen already has fresh data when the phase changes
    this.sendPlayers();
    this.emit('game-state', this.getGameState());
  }

  // Writes the running session (if any) to the log. Player names are never stored:
  // players are numbered by final rank only.
  finishSession(outcome) {
    const log = this.sessionLog;
    if (!log) return;
    this.sessionLog = null;
    try {
      this.applyResults(); // if the game is ended mid-spin, still count that round
      const g = this.game;
      const players = this.rankPlayers().map(({ p, a }, i) => {
        const hist = p.roundHistory || [];
        return {
          idx: i + 1, score: a.score, award: a.award, budget: p.budget, breaches: p.breaches || 0,
          eliminatedRound: p.eliminated ? Math.max(1, hist.length) : 0,
          priority: p.priority || [], priorityPct: a.priorityPct, speedPct: a.speedPct || 0,
          latePriority: !!p.latePriority, disconnects: p.disconnects || 0,
          defences: [...(p.carriedOver || []), ...(p.selected || [])],
          roundResults: hist.map(h => (h.blocked ? 1 : 0)),
          selectSecs: (p.roundSelectMs || []).map(ms => (ms != null ? Math.round(ms / 1000) : null)),
        };
      });
      const rounds = [];
      for (let r = 0; r < g.usedAttacks.length; r++) {
        const faced = Object.values(this.players).filter(p => (p.roundHistory || [])[r]);
        if (!faced.length) continue;
        rounds.push({
          round: r + 1, attackId: faced[0].roundHistory[r].attackId, faced: faced.length,
          blocked: faced.filter(p => p.roundHistory[r].blocked).length,
        });
      }
      logger.recordSession({
        id: log.id, lobby: this.id, startedAt: log.startedAt, endedAt: Date.now(), outcome,
        playerCount: players.length, roundsPlayed: rounds.length,
        durationSec: Math.round((Date.now() - log.startedAt) / 1000),
        priorityExpired: log.priorityExpired, priorityDurationSec: g.priorityDuration, players, rounds,
        rulesVersion: RULES_VERSION,
      });
      logger.event('session-ended', this.id, { outcome, players: players.length, rounds: rounds.length });
    } catch (err) {
      console.error('Could not log session:', err.message);
    }
  }

  startPriorityTimer() {
    const game = this.game;
    clearInterval(game.priorityInterval);
    game.priorityRemaining = game.priorityDuration;
    this.emit('priority-timer', game.priorityRemaining);
    game.priorityInterval = setInterval(() => {
      if (game.paused) return;
      game.priorityRemaining--;
      this.emit('priority-timer', Math.max(0, game.priorityRemaining));
      if (game.priorityRemaining <= 0) {
        clearInterval(game.priorityInterval);
        if (game.phase === 'priority') {
          if (this.sessionLog) this.sessionLog.priorityExpired = true;
          this.startRound(); // time's up: Round 1 begins
        }
      }
    }, 1000);
  }

  startTimer() {
    const game = this.game;
    clearInterval(game.timerInterval);
    this.emit('timer-update', game.timerRemaining);
    game.timerInterval = setInterval(() => {
      if (game.paused) return;
      game.timerRemaining--;
      this.emit('timer-update', game.timerRemaining);
      if (game.timerRemaining <= 0) this.endRound();
    }, 1000);
  }

  endRound() {
    const game = this.game;
    if (game.phase !== 'selecting') return;
    clearInterval(game.timerInterval);
    this.cancelAutoEnd();
    Object.values(this.players).forEach(p => {
      if (p.eliminated) return;
      const complete = p.selected.length === p.maxSelect;
      if (!p.roundSelectMs) p.roundSelectMs = [null, null, null];
      p.roundSelectMs[game.round - 1] = complete && p.fullAtMs != null ? p.fullAtMs : null;
    });
    game.paused = false;
    game.pausedAt = null;
    game.phase = 'spinning';
    const attack = this.selectAttack();
    game.currentAttack = attack;

    Object.values(this.players).forEach(p => {
      p.lastAttack = null;
      p.lastResult = null;
      p.preventInfo = null;
      if (p.eliminated) { p.pending = null; return; }
      const active = [...p.carriedOver, ...p.selected];
      const blocker = active.find(d => EFFECTIVENESS[d] && EFFECTIVENESS[d].includes(attack.id));
      p.pending = { attackId: attack.id, blocker: blocker || null, active };
    });

    this.broadcast();

    const spinId = ++game.spinId;
    setTimeout(() => {
      // Ignore if the game was reset while the reel was spinning
      if (game.spinId !== spinId || game.phase !== 'spinning') return;
      this.applyResults();
      game.phase = 'reveal';
      this.broadcast();
      if (game.queuedNext) {
        game.queuedNext = false;
        this.startRound();
      }
    }, SPIN_DURATION);
  }

  // Results are worked out when the reel starts but only applied (and sent) when it
  // stops, so no screen can give them away during the spin.
  applyResults() {
    const game = this.game;
    let faced = 0, blockedCount = 0, attackId = null;
    Object.values(this.players).forEach(p => {
      const res = p.pending;
      if (!res) return;
      p.pending = null;
      const attack = ATTACKS.find(a => a.id === res.attackId);
      const info = { id: attack.id, name: attack.name, icon: attack.icon, desc: attack.desc, plain: attack.plain, example: attack.example };
      if (res.blocker) {
        p.blocked++;
        p.lastResult = 'blocked';
        p.lastAttack = { ...info, blockedBy: defName(res.blocker), blockerId: res.blocker };
      } else {
        p.breaches++;
        p.budget = Math.max(0, p.budget - ATTACK_COST);
        if (p.budget <= 0) p.eliminated = true;
        p.lastResult = 'breached';
        p.lastAttack = { ...info, preventers: DEFENCES.filter(d => d.counters.includes(attack.id)).map(d => d.name) };
        p.preventInfo = `ICO fine of £${ATTACK_COST.toLocaleString()} imposed`;
      }
      if (!p.roundHistory) p.roundHistory = [];
      p.roundHistory.push({ attackId: attack.id, blocked: !!res.blocker, active: res.active });
      faced++;
      attackId = attack.id;
      if (res.blocker) blockedCount++;
    });
    if (faced) game.results[game.round - 1] = { round: game.round, attackId, faced, blocked: blockedCount };
  }

  startRound() {
    const game = this.game;
    clearInterval(game.priorityInterval);
    this.cancelAutoEnd();
    game.paused = false;
    game.pausedAt = null;
    game.roundPausedMs = 0;
    game.round++;
    if (game.round > MAX_ROUNDS) {
      game.phase = 'gameover';
      this.broadcast();
      this.finishSession('completed');
      this.logGameToSheet();
      return;
    }
    game.phase = 'selecting';
    game.timerRemaining = game.timerDuration;
    game.roundStartTimes[game.round - 1] = Date.now();
    game.currentAttack = null;

    Object.values(this.players).forEach(p => {
      p.locked = false;
      p.fullAtMs = null;
      if (p.eliminated) return;
      p.carriedOver = [...p.carriedOver, ...p.selected];
      p.selected = [];
      p.maxSelect = game.round === 3 ? 1 : 2;
      p.lastAttack = null;
      p.lastResult = null;
      p.preventInfo = null;
    });

    this.broadcast();
    this.startTimer();
  }

  startGame() {
    const game = this.game;
    game.startTime = Date.now();
    game.priorityStartTime = Date.now();
    game.roundStartTimes = [];
    game.phase = 'priority';
    game.round = 0;
    game.usedAttacks = [];
    game.currentAttack = null;
    game.queuedNext = false;
    game.paused = false;
    game.pausedAt = null;
    game.results = [];
    // Pre-draw 3 attacks: one from each priority bucket, shuffled
    const buckets = [
      ['ransomware', 'insider', 'social_eng'],
      ['phishing', 'sql_injection', 'data_exfil'],
      ['malware', 'ddos', 'zero_day'],
    ];
    game.plannedAttacks = buckets.map(b => b[Math.floor(Math.random() * b.length)]);
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [game.plannedAttacks[i], game.plannedAttacks[j]] = [game.plannedAttacks[j], game.plannedAttacks[i]];
    }
    Object.values(this.players).forEach(p => this.resetPlayer(p));
    this.sessionLog = { id: crypto.randomUUID(), startedAt: Date.now(), priorityExpired: false };
    logger.event('session-started', this.id, { players: Object.keys(this.players).length, priorityTimer: game.priorityDuration });
    this.broadcast();
    this.startPriorityTimer();
  }

  resetGame() {
    const game = this.game;
    this.finishSession('returned-to-lobby'); // no-op if the session already finished
    clearInterval(game.timerInterval);
    clearInterval(game.priorityInterval);
    this.cancelAutoEnd();
    game.spinId++; // cancels any reel still spinning
    game.paused = false;
    game.pausedAt = null;
    game.roundPausedMs = 0;
    game.results = [];
    game.timerDuration = DEFAULT_TIMER;
    game.priorityRemaining = game.priorityDuration;
    game.phase = 'lobby';
    game.round = 0;
    game.timerRemaining = DEFAULT_TIMER;
    game.currentAttack = null;
    game.usedAttacks = [];
    game.queuedNext = false;
    game.startTime = null;
    game.priorityStartTime = null;
    game.roundStartTimes = [];
    Object.values(this.players).forEach(p => this.resetPlayer(p));
    this.broadcast();
  }
}

LOBBY_IDS.forEach(id => rooms.set(id, new Room(id)));
// The exercise lobby shares the game lobbies' hosting and joining, with its own stages (exercise/room.js)
const ExerciseRoom = makeExerciseRoom({ Room, io, logger, timerSecs: EXERCISE_TIMER });
if (EXERCISE_ID) rooms.set(EXERCISE_ID, new ExerciseRoom(EXERCISE_ID));

// Idle housekeeping: a lobby untouched for an hour is wiped and freed.
setInterval(() => {
  rooms.forEach(room => {
    if (Date.now() - room.lastActivity < IDLE_RESET_MS) return;
    const g = room.game;
    const hasSomething = room.host || Object.keys(room.players).length > 0;
    if (!hasSomething) return;
    if (g.phase === 'reveal' || g.phase === 'gameover') {
      if (room.host && room.host.connected) return; // host still looking at results
    }
    console.log(`[${room.id}] Idle timeout (${IDLE_RESET_MS / 60000} min) reached — releasing lobby`);
    room.releaseHost(true, 'idle-timeout');
  });
}, 60000);

/* ---------- HTTP ---------- */
app.get('/api/lobbies', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json([...rooms.values()].map(r => r.status()));
});

app.get('/health', (req, res) => res.json({ ok: true }));

// The exercise's full script for facilitators. It holds the answers, so players aren't linked to it.
app.get('/exercise-guide', (req, res) => {
  res.set({ 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' });
  res.type('html').send(renderExerciseGuide({ timerSecs: EXERCISE_TIMER }));
});

/* ---------- hidden insights page (needs ADMIN_KEY; off if it isn't set) ---------- */
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const adminFails = new Map(); // ip -> { count, until }
function adminIp(req) {
  const xff = req.get('x-forwarded-for');
  return (xff ? String(xff).split(',')[0].trim() : req.ip) || 'unknown';
}
function adminKeyOk(req) {
  const given = Buffer.from(String(req.get('x-admin-key') || ''));
  const want = Buffer.from(ADMIN_KEY);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}
app.get('/insights', (req, res) => {
  if (!ADMIN_KEY) return res.status(404).send('Not found');
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  res.sendFile(path.join(__dirname, 'private', 'insights.html'));
});
app.get('/api/insights', (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  if (!ADMIN_KEY) return res.status(404).json({ error: 'not found' });
  const ip = adminIp(req);
  const f = adminFails.get(ip);
  if (f && f.until > Date.now()) return res.status(429).json({ error: 'too many attempts, wait a minute' });
  if (!adminKeyOk(req)) {
    const n = (f ? f.count : 0) + 1;
    adminFails.set(ip, n >= 5 ? { count: 0, until: Date.now() + 60000 } : { count: n, until: 0 });
    return res.status(401).json({ error: 'wrong key' });
  }
  adminFails.delete(ip);
  const range = Number(req.query.range);
  const data = insights.compute(logger, range > 0 ? range : 0);
  data.backup = backup.status();
  data.log = { enabled: logger.enabled(), dir: logger.DATA_DIR };
  data.uptimeSec = Math.round(process.uptime());
  data.rssMb = Math.round(process.memoryUsage().rss / 1048576);
  res.json(data);
});

app.get('/qr/:file', (req, res) => {
  const code = String(req.params.file || '').replace(/\.png$/i, '');
  if (!/^\d{3}$/.test(code)) return res.status(400).end();
  const proto = req.get('x-forwarded-proto') || req.protocol;
  const room = roomByCode(code);
  const page = room && room.mode === 'exercise' ? 'team.html' : 'play.html';
  const data = `${proto}://${req.get('host')}/${page}?code=${code}`;
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.set('Pragma', 'no-cache');
  res.type('png');
  QRCode.toFileStream(res, data, { width: 420, margin: 1, color: { dark: '#111827', light: '#ffffff' } });
});

/* ---------- sockets ---------- */
io.on('connection', (socket) => {
  // A dashboard connects with ?room=A. Phones connect with no room and are placed in one when they join with a code.
  const wanted = String(socket.handshake.query.room || '').toUpperCase();
  const dashRoom = rooms.get(wanted);
  if (dashRoom) {
    socket.data.roomId = dashRoom.id;
    socket.join(dashRoom.channel);
    socket.emit('game-state', dashRoom.getGameState());
  }

  const roomOf = () => rooms.get(socket.data.roomId);
  const hostRoom = () => {
    const r = roomOf();
    return r && r.isHost(socket) ? r : null;
  };

  // Dashboard claims its lobby. `token` lets the same host reclaim after a reload or dropout.
  socket.on('claim-lobby', (token, ack) => {
    const reply = (o) => { if (typeof ack === 'function') ack(o); };
    const room = roomOf();
    if (!room) return reply({ ok: false, noRoom: true });
    if (room.players[socket.id]) return reply({ ok: false }); // a player's phone can never host
    const claim = room.claimHost(socket, token);
    if (!claim.ok) return reply({ ok: true, busy: true, status: claim.status });
    socket.data.facilitator = true;
    logger.event('host-claimed', room.id, null);
    room.broadcast();
    reply({ ok: true, hostToken: claim.token });
  });

  // Facilitator deliberately takes over a lobby that is in use (ends that session).
  socket.on('take-over-lobby', (ack) => {
    const reply = (o) => { if (typeof ack === 'function') ack(o); };
    const room = roomOf();
    if (!room || room.players[socket.id]) return reply({ ok: false });
    if (!room.host) return reply({ ok: false, reason: 'free' });
    if (!room.canTakeOver()) return reply({ ok: false, reason: 'host-active', status: room.status() });
    console.log(`[${room.id}] Lobby taken over by a new host`);
    logger.event('lobby-taken-over', room.id, null);
    room.releaseHost(true, 'taken-over');
    const claim = room.claimHost(socket, null);
    socket.data.facilitator = true;
    room.broadcast();
    reply({ ok: true, hostToken: claim.token });
  });

  // Host leaves the lobby on purpose, freeing it for someone else.
  socket.on('release-lobby', (ack) => {
    const room = hostRoom();
    if (!room) return;
    socket.data.facilitator = false;
    room.releaseHost();
    if (typeof ack === 'function') ack({ ok: true });
  });

  function reclaim(room, existing) {
    if (existing.id !== socket.id) {
      io.to(existing.id).emit('session-taken');
      delete room.players[existing.id];
    }
    existing.id = socket.id;
    existing.connected = true;
    existing.disconnectedAt = null;
    if (!existing.rejoinToken) existing.rejoinToken = newToken();
    if (!existing.roundSelectMs) existing.roundSelectMs = [null, null, null];
    room.players[socket.id] = existing;
    socket.emit('joined', { id: socket.id, rejoinToken: existing.rejoinToken, name: existing.name });
    room.broadcast();
  }

  // A phone joins a game with 'join' and the exercise with 'ex-join'. A code for the
  // other kind of lobby sends the phone to the right page instead.
  socket.on('join', (code, name, token) => joinLobby('game', code, name, token));
  socket.on('ex-join', (code, name, token) => joinLobby('exercise', code, name, token));
  socket.on('code-info', (code, ack) => {
    const room = roomByCode(code);
    if (typeof ack === 'function') ack({ exercise: !!(room && room.host && room.mode === 'exercise') });
  });

  function joinLobby(kind, code, name, token) {
    const room = roomByCode(code);
    if (!room || !room.host) {
      // A lobby with no host is free, so any code it once had is dead.
      logger.event('join-bad-code', null, null);
      socket.emit('joined', { id: socket.id, error: 'Invalid session code' });
      return;
    }
    if (room.mode !== kind) {
      const page = room.mode === 'exercise' ? '/team.html' : '/play.html';
      socket.emit('joined', { id: socket.id, redirect: `${page}?code=${room.game.sessionCode}` });
      return;
    }
    if (socket.data.roomId && socket.data.roomId !== room.id) {
      const old = rooms.get(socket.data.roomId);
      if (old) {
        socket.leave(old.channel);
        if (old.players[socket.id]) { Object.assign(old.players[socket.id], { connected: false, disconnectedAt: Date.now() }); old.broadcast(); }
      }
    }
    socket.data.roomId = room.id;
    socket.join(room.channel);
    const game = room.game;

    if (token) {
      const byToken = Object.values(room.players).find(p => p.rejoinToken && p.rejoinToken === token);
      if (byToken) { reclaim(room, byToken); return; }
    }
    const cleanName = sanitise(name);
    const existing = Object.values(room.players).find(p => p.name === cleanName);
    if (existing) {
      if (existing.connected && existing.id !== socket.id) {
        socket.emit('joined', { id: socket.id, error: 'That name is already in use. Pick another.' });
        return;
      }
      reclaim(room, existing);
      return;
    }
    // New players can only join early on. (Existing players can reconnect at any time, above.)
    if (!room.joinOpen()) {
      logger.event('join-refused-late', room.id, { phase: game.phase });
      socket.emit('joined', { id: socket.id, error: room.lateMessage() });
      return;
    }
    const rejoinToken = newToken();
    const player = { id: socket.id, name: cleanName, connected: true, disconnectedAt: null, rejoinToken };
    room.resetPlayer(player);
    room.setupJoiner(player);
    room.players[socket.id] = player;
    socket.emit('joined', { id: socket.id, rejoinToken, name: cleanName });
    room.broadcast();
    console.log(`[${room.id}] ${cleanName} joined`);
  }

  socket.on('start-game', () => {
    const room = hostRoom();
    if (!room) return;
    if (room.game.phase !== 'lobby') return;
    if (Object.keys(room.players).length === 0) return;
    room.startGame();
  });

  socket.on('adjust-timer', (amount) => {
    const room = hostRoom();
    if (!room) return;
    const g = room.game;
    const n = Number(amount) || 0;
    if (g.phase === 'selecting') {
      g.timerDuration = Math.max(30, Math.min(600, g.timerDuration + n));
      g.timerRemaining = Math.max(1, Math.min(600, g.timerRemaining + n));
      room.emit('timer-update', g.timerRemaining);
    } else if (g.phase === 'priority') {
      g.priorityRemaining = Math.max(5, Math.min(600, g.priorityRemaining + n));
      room.emit('priority-timer', g.priorityRemaining);
    }
  });

  socket.on('force-end', () => {
    const room = hostRoom();
    if (room && room.game.phase === 'selecting') room.endRound();
  });

  socket.on('start-next-round', () => {
    const room = hostRoom();
    if (!room) return;
    if (room.game.phase === 'reveal') room.startRound();
    else if (room.game.phase === 'spinning') room.game.queuedNext = true;
  });

  socket.on('start-first-round', () => {
    const room = hostRoom();
    if (room && room.game.phase === 'priority') room.startRound();
  });

  socket.on('reset-game', () => {
    const room = hostRoom();
    if (room) room.resetGame();
  });

  // Facilitator pauses or resumes the timers. Pause time never counts against anyone's speed.
  socket.on('toggle-pause', () => {
    const room = hostRoom();
    if (!room) return;
    const g = room.game;
    if (g.phase !== 'selecting' && g.phase !== 'priority') return;
    if (g.paused) {
      if (g.phase === 'selecting') g.roundPausedMs += Date.now() - g.pausedAt;
      g.paused = false;
      g.pausedAt = null;
    } else {
      g.paused = true;
      g.pausedAt = Date.now();
    }
    logger.event(g.paused ? 'paused' : 'resumed', room.id, { phase: g.phase });
    room.broadcast();
  });

  socket.on('flush-players', () => {
    const room = hostRoom();
    if (!room) return;
    room.flushPlayers('ended');
    room.game.sessionCode = genUniqueCode();
    room.broadcast();
  });

  socket.on('hard-reset', (ack) => {
    const room = hostRoom();
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    room.hardReset();
    if (typeof ack === 'function') ack({ ok: true, code: room.game.sessionCode });
  });

  socket.on('remove-player', (playerId) => {
    const room = hostRoom();
    if (!room) return;
    const p = room.players[playerId];
    if (p) {
      io.to(playerId).emit('flushed', { reason: 'removed' });
      const s = io.sockets.sockets.get(playerId);
      if (s) { s.leave(room.channel); s.data.roomId = null; }
      delete room.players[playerId];
      room.broadcast();
    }
  });

  // A player can change their picks until they lock in (or the round ends)
  const canPick = (room, p) => !!(p && !p.eliminated && !p.locked && room.game.phase === 'selecting' && !room.game.paused);
  // Game moves are ignored in the exercise lobby, and exercise moves in the game lobbies
  const roomIn = mode => { const r = roomOf(); return r && r.mode === mode ? r : null; };

  socket.on('ex-select', cardId => { const r = roomIn('exercise'); if (r) r.choose(socket.id, cardId, true); });
  socket.on('ex-deselect', cardId => { const r = roomIn('exercise'); if (r) r.choose(socket.id, cardId, false); });
  socket.on('ex-lock', () => { const r = roomIn('exercise'); if (r) r.setLocked(socket.id, true); });
  socket.on('ex-unlock', () => { const r = roomIn('exercise'); if (r) r.setLocked(socket.id, false); });
  socket.on('ex-summary', () => { const r = hostRoom(); if (r && r.mode === 'exercise') r.showSummary(); });

  socket.on('select-defence', (defenceId) => {
    const room = roomIn('game');
    const p = room && room.players[socket.id];
    if (!canPick(room, p)) return;
    if (!DEFENCES.some(d => d.id === defenceId)) return;
    if (p.selected.includes(defenceId)) return;
    if (p.selected.length >= p.maxSelect) return;
    if (p.carriedOver.includes(defenceId)) return;
    p.selected.push(defenceId);
    if (p.selected.length === p.maxSelect) p.fullAtMs = room.roundElapsedMs();
    room.broadcast();
  });

  socket.on('lock-in', () => {
    const room = roomIn('game');
    const p = room && room.players[socket.id];
    if (!canPick(room, p) || p.selected.length !== p.maxSelect) return;
    if (p.fullAtMs == null) p.fullAtMs = room.roundElapsedMs();
    p.locked = true;
    room.broadcast();
  });

  socket.on('set-priority', (priority) => {
    const room = roomIn('game');
    const p = room && room.players[socket.id];
    if (!p || p.eliminated || (room.game.phase !== 'priority' && room.game.phase !== 'selecting')) return;
    if (!Array.isArray(priority) || priority.length !== 3) return;
    if (new Set(priority).size !== 3) return;
    const validPriorities = Object.keys(PRIORITY_MAP);
    if (!priority.every(v => validPriorities.includes(v))) return;
    if (p.priority && p.priority.length === 3) return; // priorities are final once submitted
    p.priority = priority;
    if (room.game.phase === 'selecting') p.latePriority = true; // set after Round 1 had started
    if (!p.prioritySubmitTime && room.game.priorityStartTime) {
      p.prioritySubmitTime = Date.now();
    }
    room.broadcast();
  });

  socket.on('deselect-defence', (defenceId) => {
    const room = roomIn('game');
    const p = room && room.players[socket.id];
    if (!canPick(room, p)) return;
    const idx = p.selected.indexOf(defenceId);
    if (idx < 0) return;
    p.selected.splice(idx, 1);
    p.fullAtMs = null;
    room.broadcast();
  });

  // Phones use this to check the connection is really alive after waking up
  socket.on('hello', (ack) => { if (typeof ack === 'function') ack({ ok: true }); });

  socket.on('disconnect', () => {
    const room = roomOf();
    if (!room) return;
    if (room.host && room.host.socketId === socket.id) {
      room.hostDisconnected(socket);
      return;
    }
    const p = room.players[socket.id];
    if (p) {
      console.log(`[${room.id}] ${p.name} disconnected`);
      p.connected = false;
      p.disconnectedAt = Date.now();
      p.disconnects = (p.disconnects || 0) + 1;
      room.broadcast();
      // If they don't come back soon, stop holding the round open for them
      setTimeout(() => {
        if ((room.game.phase === 'selecting' || room.game.phase === 'priority') && !p.connected) room.broadcast();
      }, AWAY_GRACE_MS + 200);
    }
  });
});

// Server health sample every 5 minutes, plus one at start-up
function sampleHealth() {
  const rs = [...rooms.values()];
  logger.healthSample({
    uptimeSec: Math.round(process.uptime()),
    rssMb: Math.round(process.memoryUsage().rss / 1048576),
    sockets: io.engine ? io.engine.clientsCount : 0,
    activeLobbies: rs.filter(r => r.host).length,
    players: rs.reduce((n, r) => n + Object.keys(r.players).length, 0),
  });
}
setInterval(sampleHealth, 5 * 60 * 1000);

// A redeploy sends SIGTERM: record any running games as interrupted before exiting.
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received — saving running sessions`);
  rooms.forEach(r => r.finishSession('server-restart'));
  logger.event('server-stop', null, { signal });
  logger.close();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  logger.event('server-start', null, { lobbies: [...rooms.keys()] });
  if (!ADMIN_KEY) console.log('Insights page: off (set ADMIN_KEY to enable /insights)');
  sampleHealth();
  backup.start();
  console.log(`Day Zero Live running on http://localhost:${PORT} — lobbies: ${[...rooms.keys()].join(', ')}`);
  const os = require('os');
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`  Network: http://${iface.address}:${PORT}`);
      }
    }
  }
});
