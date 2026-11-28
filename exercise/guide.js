// The exercise's full script for facilitators, served at /exercise-guide.
// Built from the same content and rules the exercise runs on, so they can't drift apart.
'use strict';

const S = require('./scenario');

const KIND = { good: 'Helps', trap: 'Trap', costly: 'Costly' };
const LABEL = { good: 'Ready', mixed: 'Partly ready', bad: 'Caught out' };
const SOURCES = [
  ['ICO: report a personal data breach', 'https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/'],
  ['NCSC: immediate activities after a disruptive cyber attack', 'https://www.ncsc.gov.uk/collection/what-to-do-when-cyber-attacks-disrupt-your-organisation/recovering/immediate-activities'],
  ['NCSC: “What’s happened to my data?”', 'https://www.ncsc.gov.uk/blog-post/whats-happened-data'],
  ['NCSC: organisations considering payment in ransomware incidents', 'https://www.ncsc.gov.uk/guidance/organisations-considering-payment-in-ransomware-incidents'],
];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const list = items => items.map(t => `<li>${esc(t)}</li>`).join('');
const unique = rows => [...new Set(rows)];
function combos(arr, k, start = 0, acc = [], out = []) {
  if (acc.length === k) { out.push(acc.slice()); return out; }
  for (let i = start; i < arr.length; i++) { acc.push(arr[i]); combos(arr, k, i + 1, acc, out); acc.pop(); }
  return out;
}

const picksFor = st => combos(st.cards.map(c => c.id), st.pick);
const cardsTable = st => `<table><tr><th>Action</th><th>Why</th></tr>${st.cards.map(c =>
  `<tr><td><span class="tag ${c.kind}">${KIND[c.kind]}</span><br><b>${c.icon} ${esc(c.title)}</b><br>${esc(c.detail)}</td><td>${esc(c.why)}</td></tr>`).join('')}</table>`;

function stageSection(st) {
  return `<h2>Stage ${st.n}: ${esc(st.title)}</h2><p class="brief">${esc(st.brief)}</p>${st.note ? `<p><i>${esc(st.note)}</i></p>` : ''}
    <p><b>What teams know:</b> ${st.know.map(esc).join(' · ')}</p><p><b>What they don’t:</b> ${st.unknown.map(esc).join(' · ')}</p>
    <p><b>${esc(st.question)}</b> (choose ${st.pick})</p>${cardsTable(st)}<h3>Talk about it</h3><ol>${list(st.talk)}</ol>`;
}

function stage1Rules() {
  const title = (id) => S.STAGES[0].cards.find(c => c.id === id).title;
  return `<h3>How the stage 1 result is decided</h3><ul>${S.ROUTES.map(r =>
    `<li><b>${esc(r.name)}:</b> covered by ${r.cover.map(id => `“${esc(title(id))}”`).join(' or ')}.</li>`).join('')}</ul>
    <ul><li>All three covered and logs searched: <b>${esc(S.STAGE1_TITLES.good)}</b>.</li><li>All three covered, no search: <b>${esc(S.STAGE1_TITLES.ok)}</b>.</li>
    <li>One route open: <b>${esc(S.STAGE1_TITLES.warn)}</b>.</li><li>Two or three open: <b>${esc(S.STAGE1_TITLES.bad)}</b>.</li></ul>`;
}

function stage2Rules() {
  const tiles = new Map();
  picksFor(S.STAGES[1]).forEach(p2 => [[], ['filter', 'standby']].forEach(p1 => S.stage2(p1, p2).tiles.forEach(t => {
    if (!tiles.has(t.name)) tiles.set(t.name, []);
    tiles.get(t.name).push(`<b>${esc(t.value)}:</b> ${esc(t.text)}`);
  })));
  return `<h3>What the stage 2 results can show</h3>${[...tiles].map(([name, rows]) => `<p><b><u>${esc(name)}</u></b></p><ul>${unique(rows).map(r => `<li>${r}</li>`).join('')}</ul>`).join('')}
    <p>Then, for every team: <i>${esc(S.BRIDGE)}</i></p>`;
}

function stage3Rules() {
  const sets = picksFor(S.STAGES[2]);
  const rows = S.EVENTS.map((e, k) => {
    const found = [];
    sets.forEach(p3 => [[], S.STAGES[1].strong].forEach(p2 => {
      const x = S.eventsFor([], p2, p3)[k];
      found.push(`<b>${LABEL[x.tone]}:</b> ${esc(x.text)}`);
    }));
    return `<tr><td>${esc(e.when)}<br><b>${e.icon} ${esc(e.what)}</b></td><td>${esc(e.rule)}</td><td>${unique(found).join('<br><br>')}</td></tr>`;
  });
  return `<h3>Stage 3 results: what happens with the data out there</h3><table><tr><th>When and what</th><th>Rule</th><th>Possible results</th></tr>${rows.join('')}</table>`;
}

let cache = null;
module.exports = function renderExerciseGuide({ timerSecs }) {
  if (cache && cache.timerSecs === timerSecs) return cache.html;
  const minutes = Math.round(timerSecs / 60 * 10) / 10;
  const html = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Day Zero — Exercise script</title>
<style>
  body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;max-width:900px;margin:0 auto;padding:24px 18px 60px;color:#0f172a;line-height:1.5}
  h1{font-size:26px;line-height:1.2}h2{font-size:21px;margin:30px 0 6px;border-bottom:3px solid #7c3aed;padding-bottom:4px}h3{font-size:15px;margin:18px 0 6px}
  p,li{font-size:14.5px;margin:4px 0}.warn{background:#fef3c7;border:1px solid #f59e0b;border-radius:10px;padding:10px 14px;margin:14px 0}
  .brief{font-size:16px}table{width:100%;border-collapse:collapse;font-size:13px;margin-top:6px}td,th{border:1px solid #cbd5e1;padding:7px 9px;text-align:left;vertical-align:top}th{background:#f1f5f9}
  .tag{display:inline-block;font-size:10.5px;font-weight:800;text-transform:uppercase;border-radius:5px;padding:1px 7px;color:#fff}.tag.good{background:#047857}.tag.trap{background:#b91c1c}.tag.costly{background:#c2410c}
  a{color:#6d28d9}button{font:inherit;font-weight:700;padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;cursor:pointer}
  @media print{button,.noprint{display:none}body{padding:0}h2{break-before:auto}tr{break-inside:avoid}.tag{border:1px solid #000;color:#000;background:none}}
</style>
</head>
<body>
<p class="noprint"><button onclick="print()">Print</button></p>
<h1>The Job Application: exercise script</h1>
<p class="warn"><b>This page has the answers.</b> Don’t show it on the big screen during the exercise. The scenario, results and consequences are made up for training: check them with your team before using them.</p>

<h2>Running it</h2>
<ul>
  <li>On the home page, choose <b>Host exercise</b> (the purple card).</li>
  <li>Teams scan the QR code. <b>One phone per table</b> works well, and the name typed is the team name. Teams can join until the stage 1 results.</li>
  <li>At each stage, read the situation aloud and give teams time to talk. The timer starts at ${minutes} minutes, with −30s, +30s and pause on screen. It is only a guide: nothing locks until you press <b>Reveal results</b>.</li>
  <li>Teams can unlock and change their choices until you reveal.</li>
  <li>Each reveal ends with questions for the room. Stage 3 then shows eight consequences one at a time, a summary, and the debrief.</li>
  <li><b>Controls:</b> → , Space or a clicker for the next step, <b>P</b> pause, <b>M</b> mute, <b>F</b> full screen. Remove a team by clicking its name twice.</li>
  <li>There are no scores or winners. Allow about 45 minutes, depending on discussion.</li>
  <li>The server keeps only numbered teams’ choices and results, never team names.</li>
</ul>

${stageSection(S.STAGES[0])}${stage1Rules()}
${stageSection(S.STAGES[1])}${stage2Rules()}
${stageSection(S.STAGES[2])}${stage3Rules()}

<h2>Debrief</h2>
<p>The big screen shows how ready the room was for each consequence. With two or more teams, it also shows what was most often left out (in stage 1, two actions that cover the same route count as one). Then it gives <b>three things to take back</b>. These are the highest in this list among the gaps at least a third of teams had, topped up with the most common others. Each team’s phone shows its own three.</p>
<ol>${list(S.TAKEAWAYS.map(t => t[1]))}</ol>
<p>If fewer than three apply, these fill the gap:</p><ul>${list(S.SPARE)}</ul>
<p><b>Closing question:</b> What’s the first thing you’ll change when you’re back at work?</p>

<h2>Guidance to check against</h2>
<ul>${SOURCES.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul>
<p>The ICO says its breach guidance is under review following the Data (Use and Access) Act, so check it before a session.</p>
</body>
</html>`;
  cache = { timerSecs, html };
  return html;
};
