// Exercise mode: a facilitated, three-stage tabletop exercise in its own lobby.
// It reuses the game lobby's hosting, joining and reconnect rules, and replaces
// everything about how a game is played. Teams only ever receive their own
// results; the room-wide view goes to the facilitator's screen alone.
'use strict';

const crypto = require('crypto');
const S = require('./scenario');

const STAGE_COUNT = S.STAGES.length;
const EVENT_COUNT = S.EVENTS.length;
const SUMMARY = EVENT_COUNT + 1; // the stage 3 reveal ends on a summary of every consequence
const STAGE1_TONES = ['good', 'ok', 'warn', 'bad'];
const EVENT_TONES = ['good', 'mixed', 'bad'];

const cardTitle = (stage, id) => stage.cards.find(c => c.id === id).title;
const cardView = (stage, id) => {
  const c = stage.cards.find(x => x.id === id);
  return { id: c.id, icon: c.icon, title: c.title, kind: c.kind, why: c.why };
};
const eventTally = events => EVENT_TONES.reduce((o, t) => { o[t] = events.filter(e => e.tone === t).length; return o; }, {});
const addTallies = list => list.reduce((sum, t) => { EVENT_TONES.forEach(k => { sum[k] += t[k]; }); return sum; }, { good: 0, mixed: 0, bad: 0 });

// The room's three: the most important gaps that at least a third of teams had,
// topped up with the most common others. (The takeaways are listed by importance.)
function roomTakeaways(teams) {
  const flags = teams.map(p => p.picks.map(S.has));
  const gaps = S.TAKEAWAYS
    .map(([applies, text], order) => ({ text, order, count: flags.filter(f => applies(f[0], f[1], f[2])).length }))
    .filter(x => x.count > 0);
  const shared = gaps.filter(x => x.count * 3 >= teams.length);
  const others = gaps.filter(x => x.count * 3 < teams.length).sort((x, y) => y.count - x.count || x.order - y.order);
  const list = shared.concat(others).slice(0, 3).map(x => x.text);
  for (const spare of S.SPARE) { if (list.length >= 3) break; list.push(spare); }
  return list;
}

// What counts as leaving something out. In stage 1 either of two actions can cover
// the same route, so a team only leaves that pair out if it chose neither.
const MUST_DO = S.STAGES.flatMap((stage, index) => {
  const pairs = index === 0 ? S.ROUTES.map(r => r.cover) : [];
  const inPairs = new Set(pairs.flat());
  return pairs.concat(stage.cards.filter(c => c.kind === 'good' && !inPairs.has(c.id)).map(c => [c.id])).map(ids => {
    const cards = ids.map(id => stage.cards.find(c => c.id === id));
    const title = cards.map((c, i) => (i ? c.title[0].toLowerCase() + c.title.slice(1) : c.title)).join(', or ');
    return { stage: stage.n, index, ids, icon: cards[0].icon, title };
  });
});

function stage1View(picks) {
  const r = S.stage1(picks);
  return {
    out: r.out,
    routes: r.routes.map(x => ({ name: x.name, open: x.open, by: x.by.map(id => cardTitle(S.STAGES[0], id)) })),
    checked: r.checked, notes: r.notes, hits: r.hits,
  };
}
function stage2View(a, b) {
  const r = S.stage2(a, b);
  return { head: r.head, tiles: r.tiles, bridge: S.BRIDGE };
}

module.exports = function makeExerciseRoom({ Room, io, logger, timerSecs }) {
  return class ExerciseRoom extends Room {
    constructor(id) {
      super(id);
      this.name = 'Exercise';
      this.mode = 'exercise';
      this.exerciseLog = null;
      Object.assign(this.game, { timerDuration: timerSecs, timerRemaining: timerSecs, shown: 0, stageStartedAt: null });
    }

    /* ---------- joining ---------- */
    joinOpen() {
      const g = this.game;
      return g.phase === 'lobby' || (g.phase === 'selecting' && g.round === 1);
    }

    lateMessage() { return 'The exercise has moved past stage 1. You can join the next one.'; }

    // Results are listed in the order teams joined, even after a phone reconnects
    setupJoiner(p) { this.joinCount = (this.joinCount || 0) + 1; p.joinOrder = this.joinCount; }

    teamList() { return Object.values(this.players).sort((a, b) => a.joinOrder - b.joinOrder); }

    resetPlayer(p) {
      p.picks = S.STAGES.map(() => []);
      p.locked = false;
      if (p.disconnects == null) p.disconnects = 0;
    }

    /* ---------- screens ---------- */
    status() { return { ...super.status(), mode: 'exercise', maxRounds: STAGE_COUNT }; }

    // Sent to everyone in the lobby, so it never includes answers
    getGameState() {
      const g = this.game;
      const inStage = g.phase === 'selecting' || g.phase === 'reveal';
      return {
        mode: 'exercise',
        title: S.TITLE,
        phase: g.phase,
        round: g.round,
        maxRounds: STAGE_COUNT,
        stage: inStage ? S.publicStage(g.round) : null,
        stageElapsedMs: inStage && g.stageStartedAt ? Date.now() - g.stageStartedAt : 0,
        shown: g.phase === 'reveal' && g.round === STAGE_COUNT ? g.shown : 0,
        eventCount: EVENT_COUNT,
        timerRemaining: g.timerRemaining,
        timerDuration: g.timerDuration,
        paused: g.paused,
        ready: this.readiness(),
        sessionCode: g.sessionCode,
        lobbyId: this.id,
        lobbyName: this.name,
      };
    }

    // What one team sees: its own choices and results only
    teamView(p) {
      const g = this.game;
      const view = { id: p.id, name: p.name, connected: p.connected, locked: !!p.locked };
      const [a, b, c] = p.picks;
      if (g.phase === 'selecting') {
        view.picks = p.picks[g.round - 1];
        view.carry = g.round === 2 ? S.carry2(a) : g.round === 3 ? S.carry3(a, b) : [];
      } else if (g.phase === 'reveal') {
        const stage = S.STAGES[g.round - 1];
        const picks = p.picks[g.round - 1];
        view.picks = picks;
        view.choices = picks.map(id => cardView(stage, id));
        // In stage 3 the missed actions would give away what is coming, so they wait for the summary
        view.missed = g.round === STAGE_COUNT && g.shown < SUMMARY ? [] :
          stage.cards.filter(x => x.kind === 'good' && !picks.includes(x.id)).map(x => x.title);
        if (g.round === 1) view.result = stage1View(a);
        else if (g.round === 2) view.result = stage2View(a, b);
        else view.result = { events: S.eventsFor(a, b, c).slice(0, Math.min(g.shown, EVENT_COUNT)), total: EVENT_COUNT };
      } else if (g.phase === 'gameover') {
        const events = S.eventsFor(a, b, c);
        view.debrief = {
          events,
          tally: eventTally(events),
          takeaways: S.takeaways(a, b, c),
          stages: S.STAGES.map((st, i) => ({ n: st.n, title: st.title, choices: p.picks[i].map(id => cardView(st, id)) })),
        };
      }
      return view;
    }

    // What the facilitator's screen sees during a reveal and the debrief
    board(teams) {
      const g = this.game;
      if (g.phase === 'gameover') return this.debriefBoard(teams);
      if (g.phase !== 'reveal') return null;
      const n = g.round;
      const stage = S.STAGES[n - 1];
      const board = {
        stage: n,
        teams: teams.length,
        talk: stage.talk,
        actions: stage.cards.map(c => ({ ...cardView(stage, c.id), count: teams.filter(p => p.picks[n - 1].includes(c.id)).length })),
      };
      if (n === 1) {
        const results = teams.map(p => ({ name: p.name, r: S.stage1(p.picks[0]) }));
        board.outcomes = STAGE1_TONES.map(tone => ({ tone, title: S.STAGE1_TITLES[tone], names: results.filter(x => x.r.out.tone === tone).map(x => x.name) }));
        board.routes = S.ROUTES.map((route, i) => ({ name: route.name, covered: results.filter(x => !x.r.routes[i].open).length }));
        board.checked = results.filter(x => x.r.checked).length;
        if (teams.length === 1) board.single = stage1View(teams[0].picks[0]);
      } else if (n === 2) {
        board.rows = teams.map(p => ({ name: p.name, ...S.stage2(p.picks[0], p.picks[1]) })).map(r => ({ name: r.name, head: r.head, tiles: r.tiles }));
        board.bridge = S.BRIDGE;
        if (teams.length === 1) board.single = stage2View(teams[0].picks[0], teams[0].picks[1]);
      } else {
        const all = teams.map(p => ({ name: p.name, events: S.eventsFor(...p.picks) }));
        const count = Math.min(g.shown, EVENT_COUNT);
        board.shown = g.shown;
        board.schedule = S.EVENTS.map(e => e.when);
        board.events = S.EVENTS.slice(0, count).map((e, i) => {
          const variants = new Map();
          EVENT_TONES.forEach(tone => all.filter(t => t.events[i].tone === tone).forEach(t => {
            const key = tone + '|' + t.events[i].text;
            if (!variants.has(key)) variants.set(key, { tone, text: t.events[i].text, names: [] });
            variants.get(key).names.push(t.name);
          }));
          return { when: e.when, icon: e.icon, what: e.what, tally: eventTally(all.map(t => t.events[i])), variants: [...variants.values()] };
        });
        board.summary = g.shown >= SUMMARY ? addTallies(all.map(t => eventTally(t.events))) : null;
      }
      return board;
    }

    debriefBoard(teams) {
      const all = teams.map(p => S.eventsFor(...p.picks));
      // What the room most often left out (only meaningful with several teams); ties go to later stages
      const missed = teams.length < 2 ? [] : MUST_DO
        .map(m => ({ stage: m.stage, icon: m.icon, title: m.title, count: teams.filter(p => !m.ids.some(id => p.picks[m.index].includes(id))).length }))
        .filter(x => x.count > 0)
        .sort((x, y) => y.count - x.count || y.stage - x.stage)
        .slice(0, 3);
      return {
        stage: 'debrief',
        teams: teams.length,
        tally: addTallies(all.map(eventTally)),
        missed,
        takeaways: roomTakeaways(teams),
      };
    }

    // The facilitator gets a light list plus the board. Each phone gets only its own record.
    sendPlayers() {
      const teams = this.teamList();
      if (this.host && this.host.connected) {
        const list = teams.map(p => ({
          id: p.id, name: p.name, connected: p.connected, locked: !!p.locked,
          chosen: this.game.phase === 'selecting' ? p.picks[this.game.round - 1].length : 0,
        }));
        io.to(this.host.socketId).emit('players-update', list);
        io.to(this.host.socketId).emit('exercise-board', this.board(teams));
      }
      teams.forEach(p => io.to(p.id).emit('players-update', [this.teamView(p)]));
    }

    /* ---------- running the exercise ---------- */
    checkAutoEnd() {} // the facilitator decides when to reveal

    startTimer() {
      const g = this.game;
      clearInterval(g.timerInterval);
      this.emit('timer-update', g.timerRemaining);
      g.timerInterval = setInterval(() => {
        if (g.paused || g.timerRemaining <= 0) return;
        g.timerRemaining--;
        this.emit('timer-update', g.timerRemaining);
        if (g.timerRemaining === 0) this.broadcast(); // time's up: screens say so, but nothing locks by itself
      }, 1000);
    }

    startGame() {
      Object.values(this.players).forEach(p => this.resetPlayer(p));
      this.exerciseLog = { id: crypto.randomUUID(), startedAt: Date.now(), stageReached: 0 };
      logger.event('exercise-started', this.id, { scenario: S.ID, teams: Object.keys(this.players).length });
      this.openStage(1);
    }

    openStage(n) {
      const g = this.game;
      Object.assign(g, { phase: 'selecting', round: n, shown: 0, paused: false, pausedAt: null, timerRemaining: g.timerDuration, stageStartedAt: Date.now() });
      Object.values(this.players).forEach(p => { p.locked = false; });
      if (this.exerciseLog) this.exerciseLog.stageReached = n;
      this.broadcast();
      this.startTimer();
    }

    // "Reveal results"
    endRound() {
      const g = this.game;
      if (g.phase !== 'selecting') return;
      clearInterval(g.timerInterval);
      Object.assign(g, { paused: false, pausedAt: null, phase: 'reveal', shown: g.round === STAGE_COUNT ? 1 : 0 });
      this.broadcast();
    }

    // The facilitator's "next": the next consequence or summary, then the next stage or the debrief
    startRound() {
      const g = this.game;
      if (g.phase !== 'reveal') return;
      if (g.round === STAGE_COUNT) {
        if (g.shown < SUMMARY) { g.shown++; this.broadcast(); return; }
        g.phase = 'gameover';
        this.finishSession('completed');
        this.broadcast();
        return;
      }
      this.openStage(g.round + 1);
    }

    showSummary() {
      const g = this.game;
      if (g.phase !== 'reveal' || g.round !== STAGE_COUNT || g.shown >= SUMMARY) return;
      g.shown = SUMMARY;
      this.broadcast();
    }

    // Back to the lobby with the same teams
    resetGame() {
      const g = this.game;
      this.finishSession('returned-to-lobby');
      clearInterval(g.timerInterval);
      Object.assign(g, { phase: 'lobby', round: 0, shown: 0, paused: false, pausedAt: null, timerDuration: timerSecs, timerRemaining: timerSecs, stageStartedAt: null });
      Object.values(this.players).forEach(p => this.resetPlayer(p));
      this.broadcast();
    }

    /* ---------- a team's choices ---------- */
    choose(socketId, cardId, add) {
      const g = this.game;
      const p = this.players[socketId];
      if (!p || p.locked || g.phase !== 'selecting' || g.paused) return;
      const stage = S.STAGES[g.round - 1];
      const picks = p.picks[g.round - 1];
      const at = picks.indexOf(cardId);
      if (add) {
        if (at >= 0 || picks.length >= stage.pick || !stage.cards.some(c => c.id === cardId)) return;
        picks.push(cardId);
      } else {
        if (at < 0) return;
        picks.splice(at, 1);
      }
      this.broadcast();
    }

    // Teams can unlock and change their mind until the facilitator reveals
    setLocked(socketId, locked) {
      const g = this.game;
      const p = this.players[socketId];
      if (!p || g.phase !== 'selecting' || g.paused) return;
      if (locked && p.picks[g.round - 1].length !== S.STAGES[g.round - 1].pick) return;
      p.locked = !!locked;
      this.broadcast();
    }

    /* ---------- anonymous record ---------- */
    // Teams are only numbered, never named. Stored with the other events and backed up with them.
    finishSession(outcome) {
      const log = this.exerciseLog;
      if (!log) return;
      this.exerciseLog = null;
      try {
        const teams = this.teamList();
        logger.event(outcome === 'completed' ? 'exercise-completed' : 'exercise-abandoned', this.id, {
          id: log.id, scenario: S.ID, outcome, teams: teams.length, stageReached: log.stageReached,
          durationSec: Math.round((Date.now() - log.startedAt) / 1000),
          picks: teams.map(p => p.picks.slice(0, log.stageReached)),
          stage1: teams.map(p => S.stage1(p.picks[0]).out.tone),
          stage3: outcome === 'completed' ? teams.map(p => eventTally(S.eventsFor(...p.picks))) : null,
        });
      } catch (err) {
        console.error('Could not log exercise:', err.message);
      }
    }
  };
};
