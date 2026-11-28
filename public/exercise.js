// Day Zero Live — the facilitator's screen for exercise mode (exercise.html).
// The server sends this screen alone the room-wide results, and only at each reveal.
'use strict';

const ROOM='EX',HOST_KEY='dz-host-'+ROOM,MUTE_KEY='dz-muted';
const socket=io({query:{room:ROOM}});
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const li=items=>items.map(t=>`<li>${esc(t)}</li>`).join('');
const formatTime=s=>{s=Math.max(0,Math.floor(s||0));return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`};
const plural=(n,word)=>`${n} ${word}${n===1?'':'s'}`;
const visible=id=>!$(id).classList.contains('hidden');
const STEP_NAMES=['1 · Partner hit','2 · Now it’s you','3 · Data gone','Debrief'];
const KIND={good:'Helps',trap:'Trap',costly:'Costly'};
const EVENT_LABEL={good:'Ready',mixed:'Partly ready',bad:'Caught out'};
const EVENT_MARK={good:'✓',mixed:'~',bad:'✕'};
const STATE_MARK={good:'✓',ok:'~',warn:'!',bad:'✕'};
const SHORT_STATE={'Attacker’s way in':'Way in','Other staff':'Staff','Who’s leading':'Leading','Police and data lead':'Told'};

/* ---------- state ---------- */
let G=null;      // latest game state
let board=null;  // room-wide results, during a reveal and the debrief
let teams=[];
const joinOrder=new Map(); // keeps tiles still when someone reconnects
let left=null,stepAt=0,clockFrom=null,allInFor=0;
let facilitatorOk=false,linkShown=false,qrCode='';

$('header-logo').addEventListener('error',e=>{const t=document.createElement('span');t.className='header-title';t.textContent='DAY ZERO LIVE';e.target.replaceWith(t)});

/* ---------- sound ---------- */
const SOUND={chime:$('snd-chime'),ding:$('snd-ding')};
let muted=false;
try{muted=localStorage.getItem(MUTE_KEY)==='1'}catch(e){}
function applyMute(){
  Object.values(SOUND).forEach(a=>{a.muted=muted});
  const b=$('btn-mute');
  b.textContent=muted?'🔇':'🔊';
  b.title=muted?'Sound is off. Click to turn it on (M)':'Mute sounds (M)';
  b.setAttribute('aria-pressed',muted?'true':'false');
}
function toggleMute(){muted=!muted;try{localStorage.setItem(MUTE_KEY,muted?'1':'0')}catch(e){}applyMute()}
function play(a){a.currentTime=0;a.play().catch(()=>{})}
// Browsers only allow sound after a click or key press, so unlock it on the first one
let primed=false;
function primeAudio(){
  if(primed)return;primed=true;
  Object.values(SOUND).forEach(a=>{
    a.muted=true;
    const p=a.play();
    if(!p){a.muted=muted;return}
    p.then(()=>{a.pause();a.currentTime=0;a.muted=muted}).catch(()=>{a.muted=muted});
  });
}
['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev,primeAudio,true));

/* ---------- confirm box (works with a clicker too) ---------- */
let dialog=null;
function ask({title,text,ok,danger,phaseBound}){
  if(dialog)dialog.done(false);
  return new Promise(resolve=>{
    $('cf-title').textContent=title;
    $('cf-text').textContent=text;
    const okBtn=$('cf-ok');
    okBtn.textContent=ok||'OK';
    okBtn.className='ctrl-btn '+(danger?'ok-danger':'primary');
    const me={openedAt:Date.now(),phaseBound:!!phaseBound,done(v){if(dialog!==me)return;dialog=null;$('confirm').classList.add('hidden');resolve(v)}};
    dialog=me;
    if(document.activeElement)document.activeElement.blur();
    $('confirm').classList.remove('hidden');
  });
}
$('cf-ok').addEventListener('click',()=>dialog&&dialog.done(true));
$('cf-cancel').addEventListener('click',()=>dialog&&dialog.done(false));

/* ---------- hosting (the same rules as the game lobbies) ---------- */
let busyPoll=null;
function showBusy(st){
  const doing=st&&st.state==='in-progress'?'an exercise is running':'another host has it open';
  $('busy-msg').textContent=`The exercise lobby is in use: ${doing}${st&&st.players?' with '+plural(st.players,'team'):''}.`;
  const can=!!(st&&st.canTakeOver);
  $('btn-takeover').classList.toggle('hidden',!can);
  $('busy-note').textContent=can?'Its host has been disconnected for a while. You can take over, which ends their session.'
    :(st&&st.hostAway?'Its host has just disconnected and may be reconnecting. Take over becomes available if they stay away.'
    :'Its host is connected, so it cannot be taken over. If this is your exercise, go back to the browser tab you started it in.');
  $('busy-overlay').classList.remove('hidden');
  if(!busyPoll)busyPoll=setInterval(async()=>{
    if(facilitatorOk){clearInterval(busyPoll);busyPoll=null;return}
    try{
      const list=await (await fetch('/api/lobbies',{cache:'no-store'})).json();
      const me=list.find(l=>l.id===ROOM);
      if(me&&me.state==='free'){clearInterval(busyPoll);busyPoll=null;claimLobby()}
      else if(me)showBusy(me);
    }catch(e){}
  },3000);
}
function claimLobby(){
  let token=null;
  try{token=sessionStorage.getItem(HOST_KEY)}catch(e){}
  socket.emit('claim-lobby',token,res=>{
    if(res&&res.noRoom){$('busy-msg').textContent='Exercise mode is switched off on this server.';$('busy-overlay').classList.remove('hidden');return}
    facilitatorOk=!!(res&&res.ok&&!res.busy);
    if(facilitatorOk){
      if(res.hostToken)try{sessionStorage.setItem(HOST_KEY,res.hostToken)}catch(e){}
      $('busy-overlay').classList.add('hidden');
      queueRender();
    }else if(res&&res.busy)showBusy(res.status);
  });
}
const forgetHost=()=>{try{sessionStorage.removeItem(HOST_KEY)}catch(e){}};
$('btn-takeover').addEventListener('click',async()=>{
  if(!await ask({title:'Take over the exercise lobby?',text:'This ends the current session and removes its teams.',ok:'Take over',danger:true}))return;
  socket.emit('take-over-lobby',res=>{
    if(res&&res.ok){try{sessionStorage.setItem(HOST_KEY,res.hostToken)}catch(e){}location.reload()}
    else if(res&&res.reason==='free')claimLobby();
    else if(res&&res.status)showBusy(res.status);
  });
});
async function leaveLobby(){
  if(!facilitatorOk){location.href='/';return}
  if(!await ask({title:'Leave the exercise lobby?',text:'This ends the session and frees the lobby for another host.',ok:'Leave lobby',danger:true}))return;
  socket.emit('release-lobby',()=>{forgetHost();location.href='/'});
  setTimeout(()=>{location.href='/'},1500);
}
async function endSession(){
  if(!await ask({title:'End this session?',text:'Every team is removed, their phones go back to the join screen, and a new join code is created.',ok:'End session',danger:true}))return;
  socket.emit('hard-reset',()=>location.reload());
  setTimeout(()=>location.reload(),1500);
}

/* ---------- from the server ---------- */
socket.on('connect',()=>{$('net-banner').classList.add('hidden');claimLobby()});
socket.on('disconnect',()=>$('net-banner').classList.remove('hidden'));
socket.on('lobby-released',()=>{forgetHost();location.href='/'});
socket.on('game-state',next=>{
  if(next.mode!=='exercise')return;
  const prev=G;
  G=next;
  if(next.phase==='selecting')left=next.timerRemaining;
  clockFrom=Date.now()-(next.stageElapsedMs||0);
  if(!prev||prev.phase!==next.phase||prev.round!==next.round||prev.shown!==next.shown)onStep(prev,next);
  checkAllIn();
  queueRender();
});
socket.on('players-update',list=>{
  if(!list.length)joinOrder.clear();
  list.forEach(p=>{if(!joinOrder.has(p.name))joinOrder.set(p.name,joinOrder.size)});
  teams=list.slice().sort((a,b)=>joinOrder.get(a.name)-joinOrder.get(b.name));
  queueRender();
});
socket.on('exercise-board',b=>{board=b;queueRender()});
socket.on('timer-update',s=>{left=s;paintTimer();paintBanner()});

function onStep(prev,next){
  stepAt=Date.now();
  if(dialog&&dialog.phaseBound)dialog.done(false);
  disarm();
  closeSheets();
  if(next.phase==='reveal'&&prev&&prev.phase!=='reveal')play(SOUND.chime);
  if(next.phase!=='selecting')allInFor=0;
  ['view-reveal','view-debrief','scene'].forEach(id=>{$(id).scrollTop=0});
}
const everyoneLocked=()=>!!(G&&G.phase==='selecting'&&G.ready&&G.ready.total>0&&G.ready.done===G.ready.total);
function checkAllIn(){
  if(everyoneLocked()&&allInFor!==G.round){allInFor=G.round;play(SOUND.ding)}
}

/* ---------- drawing ---------- */
let renderQueued=false;
function queueRender(){if(renderQueued)return;renderQueued=true;setTimeout(()=>{renderQueued=false;render()},0)}
function render(){
  const phase=G?G.phase:'lobby';
  renderHeader(phase);
  $('view-lobby').classList.toggle('hidden',phase!=='lobby');
  $('view-stage').classList.toggle('hidden',phase!=='selecting');
  $('view-reveal').classList.toggle('hidden',phase!=='reveal');
  $('view-debrief').classList.toggle('hidden',phase!=='gameover');
  renderControls(phase);
  if(phase==='lobby')renderLobby();
  else if(phase==='selecting')renderStage();
  else if(phase==='reveal')renderReveal();
  else if(phase==='gameover')renderDebrief();
}

function renderHeader(phase){
  $('cb-code').textContent=(G&&G.sessionCode)||'';
  $('cb-code').classList.toggle('hidden',phase==='lobby'); // the lobby screen shows it large
  $('cb-qr').classList.toggle('hidden',phase==='lobby');
  const label={lobby:'Lobby',selecting:`Stage ${G&&G.round} of 3`,reveal:G&&G.round===3?'What happens next':`Stage ${G&&G.round} results`,gameover:'Debrief'};
  $('phase-label').textContent=label[phase];
  $('phase-dot').className='phase-dot '+({lobby:'',selecting:'green',reveal:'purple',gameover:'red'}[phase]);
  $('team-count').innerHTML=`<b>${teams.length}</b> team${teams.length===1?'':'s'}`;
  $('menu-guide').classList.toggle('hidden',!(phase==='lobby'||phase==='gameover')); // it holds the answers
  $('menu-back').classList.toggle('hidden',phase==='lobby');
}

/* lobby: join card on the left, the teams who have joined on the right */
const codeDigits=code=>String(code||'').split('').map(d=>`<span>${esc(d)}</span>`).join('');
const qrSrc=code=>'/qr/'+encodeURIComponent(code)+'.png?t='+Date.now();
const joinUrl=()=>location.origin+'/team.html?code='+encodeURIComponent((G&&G.sessionCode)||'');
function renderLobby(){
  const code=(G&&G.sessionCode)||'';
  if(code&&code!==qrCode){qrCode=code;$('join-qr').src=qrSrc(code);$('join-digits').innerHTML=codeDigits(code)}
  $('join-host').textContent=location.host;
  $('link-url').textContent=linkShown?joinUrl():'';
  $('link-url').classList.toggle('hidden',!linkShown);
  const any=teams.length>0;
  $('howto').classList.toggle('hidden',any);
  $('wall-wrap').classList.toggle('hidden',!any);
  if(!any)return;
  $('wall-title').textContent=`${plural(teams.length,'team')} joined`;
  const html=teams.map(p=>`<div class="chip${p.connected?'':' off'}${armedClass(p)}" data-player="${esc(p.id)}" title="${p.connected?'':'Disconnected. '}Click twice to remove"><span>${esc(p.name)}</span>${removeButton(p)}${ARM_LABEL}</div>`).join('');
  const wall=$('name-wall');
  if(wall.drawn!==html){wall.drawn=html;wall.innerHTML=html}
}

/* a stage: the situation, the clock and who has locked in (never what anyone chose) */
function sceneHtml(s){
  const stat=s.n===3?`<div class="stat"><div class="pct">60%</div><div><b>of your data copied out</b><div class="chips"><span>Staff records</span><span>HR files</span><span>Some customer records</span></div></div><div class="ico-clock"><small>ICO 72-hour clock</small><strong id="ico-clock">72:00:00</strong></div></div>`:'';
  const carry=s.n>1?'<div class="carry-line">What your team did earlier carries over. Your phone shows what’s already in place.</div>':'';
  return `<div class="kicker"><span>Stage ${s.n} of 3 · ${esc(s.tag)}</span></div><h1 class="title">${esc(s.title)}</h1><p class="brief">${esc(s.brief)}</p>${stat}${carry}
    <div class="two"><div class="box"><div class="label">What you know</div><ul>${li(s.know)}</ul></div><div class="box unknown"><div class="label">What you don’t know</div><ul>${li(s.unknown)}</ul></div></div>
    ${s.note?`<p class="note">${esc(s.note)}</p>`:''}
    <div class="question">${esc(s.question)}<small>Choose ${s.n===3?'':'your first '}${s.pick} actions on your phone, then press Lock in.</small></div>`;
}
function renderStage(){
  const s=G.stage;
  if(!s)return;
  const scene=$('scene');
  const sig=`${s.n}|${G.sessionCode}`;
  if(scene.dataset.sig!==sig){
    scene.dataset.sig=sig;
    scene.innerHTML=`<div class="col">${sceneHtml(s)}</div>`;
    fitView(scene);
  }
  paintIcoClock();
  paintTimer();
  paintBanner();
  const r=G.ready||{done:0,total:0};
  $('count').textContent=`${r.done} of ${r.total}`;
  $('progress').style.width=(r.total?Math.round(r.done/r.total*100):0)+'%';
  const html=teams.length?teams.map(p=>{
    const [cls,text]=p.locked?['done','✓ Locked in']:!p.connected?['off','Offline']:['',p.chosen?`${p.chosen} of ${s.pick} chosen`:'Talking it over…'];
    return `<div class="tile ${cls}${armedClass(p)}" data-player="${esc(p.id)}" title="Click twice to remove"><div class="tile-name">${esc(p.name)}</div><div class="tile-status">${!p.connected&&cls!=='off'?'📵 ':''}${text}</div>${ARM_LABEL}</div>`;
  }).join(''):'<div class="tiles-empty">No teams.</div>';
  const tiles=$('tiles');
  if(tiles.drawn!==html){
    tiles.drawn=html;tiles.innerHTML=html;
    for(const size of ['','t-compact','t-dense']){tiles.className='tiles '+size;if(tiles.scrollHeight<=tiles.clientHeight+1)break}
  }
}
function paintIcoClock(){
  const el=$('ico-clock');
  if(!el||clockFrom==null)return;
  const s=Math.max(0,72*3600-Math.floor((Date.now()-clockFrom)/1000));
  el.textContent=[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
}
setInterval(paintIcoClock,1000);
function paintTimer(){
  if(!G||G.phase!=='selecting'||left==null)return;
  const el=$('timer');
  const up=left<=0;
  el.textContent=up?'Time’s up':formatTime(left);
  el.className='timer'+(up?' up':G.paused?' paused':left<=10?' danger':left<=30?' warning':'');
}
function paintBanner(){
  const b=$('banner');
  let text='',kind='';
  if(G&&G.paused){text='⏸ Paused. The clock is stopped.';kind='pause'}
  else if(everyoneLocked()){text='All teams have locked in. Reveal when you’re ready.';kind='go'}
  else if(G&&G.phase==='selecting'&&left===0){text='Let teams finish, then press Reveal results.';kind='up'}
  b.textContent=text;
  b.className='banner '+kind+(text?'':' hidden');
}

/* ---------- reveals ---------- */
// Uses the projector's space, for the back of the room: enlarges a screen with room to
// spare, and shrinks one that is too tall rather than making it scroll
function fitView(el){
  const inner=el.firstElementChild;
  if(!inner)return;
  const fits=()=>el.scrollHeight<=el.clientHeight+2&&el.scrollWidth<=el.clientWidth+2;
  inner.style.zoom='';
  if(fits()){
    let best='';
    for(const z of [1.08,1.16,1.24]){inner.style.zoom=z;if(!fits())break;best=z}
    inner.style.zoom=best;
  }else{
    for(const z of [.94,.88,.82,.76,.7]){inner.style.zoom=z;if(fits())break}
  }
}
function drawView(id,sig,html){
  const view=$(id);
  if(view.dataset.sig===sig)return;
  view.dataset.sig=sig;
  view.innerHTML=html();
  fitView(view);
}
function renderReveal(){
  if(!board||board.stage!==G.round)return;
  drawView('view-reveal',JSON.stringify(board),()=>[reveal1,reveal2,reveal3][board.stage-1]());
}
const nameList=names=>`<div class="names">${names.map(n=>`<b>${esc(n)}</b>`).join('')}</div>`;
const talkBox=list=>`<div class="talk"><div class="label">Talk about it</div><ol>${li(list)}</ol></div>`;
const verdict=(tone,title,text,extra='')=>`<div class="verdict tone-${tone}"><h2>${esc(title)}</h2>${text?`<p>${esc(text)}</p>`:''}${extra}</div>`;

// Every action for the stage, with how many teams chose it
function actionsPanel(){
  const one=board.teams===1;
  const list=board.actions.map((a,i)=>({...a,i})).sort((x,y)=>y.count-x.count||x.i-y.i);
  return `<div class="panel"><div class="label">${one?'The team’s choices':'What teams chose'}</div>${list.map(a=>`<div class="act k-${a.kind}${a.count?'':' none'}"><div class="act-top"><span class="tag ${a.kind}">${KIND[a.kind]}</span><span class="act-name">${a.icon} ${esc(a.title)}</span><span class="act-n">${one?(a.count?'✓':'—'):`${a.count}/${board.teams}`}</span></div>${one?(a.count?`<div class="why">${esc(a.why)}</div>`:''):`<div class="meter"><i style="width:${board.teams?Math.round(a.count/board.teams*100):0}%"></i></div>`}</div>`).join('')}</div>`;
}
const twoColumns=(main,side)=>`<div class="reveal"><div class="col">${main}</div><div class="col">${side}</div></div>`;
const routeRow=(tone,icon,title,sub,label,pct)=>`<div class="route tone-${tone}"><span>${icon}</span><div><b>${esc(title)}</b>${sub?`<small>${esc(sub)}</small>`:''}${pct==null?'':`<div class="meter"><i style="width:${pct}%"></i></div>`}</div><em>${esc(label)}</em></div>`;

function reveal1(){
  const n=board.teams,s=board.single;
  let main='<div class="kicker"><span>Stage 1 · What happened</span></div>';
  if(s){
    main+=verdict(s.out.tone,s.out.title,s.out.text,s.hits.length?`<ul>${li(s.hits)}</ul>`:'');
    main+=`<div>${s.routes.map(r=>routeRow(r.open?'bad':'good',r.open?'🔓':'🔒',r.name,r.open?'Nothing chosen covers this.':'Covered by: '+r.by.join(' · '),r.open?'Open':'Covered')).join('')}${routeRow(s.checked?'good':'ok','🔎','Has anything already got in?',s.checked?'The team searched emails and logs.':'Nobody has looked.',s.checked?'Checked':'Unknown')}</div>`;
    main+=s.notes.map(t=>`<p class="extra">${esc(t)}</p>`).join('');
  }else{
    main+=`<div class="outcomes">${board.outcomes.map((o,i)=>`<div class="outcome tone-${o.tone}${o.names.length?'':' none'}" style="animation-delay:${i*.15}s"><strong>${o.names.length}</strong><span>${esc(o.title)}</span>${nameList(o.names)}</div>`).join('')}</div>`;
    const tone=k=>k===n?'good':k===0?'bad':'warn';
    const pct=k=>n?Math.round(k/n*100):0;
    main+=`<div><div class="label">Could it reach you?</div>${board.routes.map(r=>routeRow(tone(r.covered),r.covered===n?'🔒':'🔓',r.name,'',`${r.covered} of ${n} covered`,pct(r.covered))).join('')}${routeRow(tone(board.checked),'🔎','Has anything already got in?','',`${board.checked} of ${n} checked`,pct(board.checked))}</div>`;
  }
  return twoColumns(main+talkBox(board.talk),actionsPanel());
}

function reveal2(){
  const s=board.single;
  let main=`<div class="kicker"><span>Stage 2 · Where ${s?'you':'teams'} stand</span></div>`;
  if(s){
    main+=verdict(s.head.tone,s.head.title);
    main+=`<div class="states">${s.tiles.map((t,i)=>`<div class="state tone-${t.tone}" style="animation-delay:${.15+i*.1}s"><div class="label">${esc(t.name)}</div><strong>${esc(t.value)}</strong><p>${esc(t.text)}</p></div>`).join('')}</div>`;
  }else{
    const names=board.rows[0]?board.rows[0].tiles.map(t=>t.name):[];
    main+=`<table class="board-table"><thead><tr><th>Team</th><th>Result</th>${names.map(x=>`<th title="${esc(x)}">${esc(SHORT_STATE[x]||x)}</th>`).join('')}</tr></thead><tbody>${board.rows.map(r=>`<tr><td>${esc(r.name)}</td><td class="head tone-${r.head.tone}">${esc(r.head.title)}</td>${r.tiles.map(t=>`<td><span class="dot tone-${t.tone}" title="${esc(t.name)}: ${esc(t.value)}">${STATE_MARK[t.tone]}</span></td>`).join('')}</tr>`).join('')}</tbody></table>`;
    main+=`<div class="legend">${[['good','Done'],['ok','Done, at a cost'],['warn','A gap'],['bad','In danger']].map(([t,l])=>`<span><span class="dot tone-${t}">${STATE_MARK[t]}</span> ${l}</span>`).join('')}</div>`;
  }
  main+=`<div class="bridge">${esc(board.bridge)}</div>`;
  return twoColumns(main+talkBox(board.talk),actionsPanel());
}

const counts=t=>`<span class="counts">${['good','mixed','bad'].map(k=>t[k]?`<b class="tone-${k}" title="${EVENT_LABEL[k]}">${board.teams===1?EVENT_MARK[k]:t[k]}</b>`:'').join('')}</span>`;
const tallyBoxes=t=>`<div class="tally">${['good','mixed','bad'].map(k=>`<div class="tone-${k}"><strong>${t[k]}</strong><span>${EVENT_LABEL[k]}</span></div>`).join('')}</div>`;

// Stage 3: each consequence in turn, then all eight together
function reveal3(){
  const total=G.eventCount;
  if(board.summary){
    const main=`<div class="kicker"><span>Stage 3 · Six months with your data out there</span>${board.teams>1?`<em>Green, yellow and red show how many teams</em>`:''}</div>
      <div class="sum-grid">${board.events.map(e=>`<div class="sum"><span>${e.icon}</span><div><small>${esc(e.when)}</small><span>${esc(e.what)}</span></div>${counts(e.tally)}</div>`).join('')}</div>
      ${tallyBoxes(board.summary)}${talkBox(board.talk)}`;
    return twoColumns(main,actionsPanel());
  }
  const now=board.events[board.events.length-1];
  const spot=`<div class="kicker"><span>Stage 3 · What happens next</span><em>${board.shown} of ${total}</em></div>
    <div class="spot"><div class="spot-when">${esc(now.when)}</div><div class="spot-what"><i>${now.icon}</i><h2>${esc(now.what)}</h2></div>
    ${now.variants.map((v,i)=>`<div class="variant tone-${v.tone}" style="animation-delay:${.35+i*.2}s"><div class="variant-lab">${EVENT_LABEL[v.tone]}${board.teams>1?` · ${plural(v.names.length,'team')}`:''}</div><p>${esc(v.text)}</p>${board.teams>1?nameList(v.names):''}</div>`).join('')}</div>`;
  const timeline=`<div class="timeline">${board.schedule.map((when,i)=>{
    const e=board.events[i];
    if(!e)return `<div class="tl later"><span class="tl-when">${esc(when)}</span><span></span><span class="tl-what">…</span><span></span></div>`;
    return `<div class="tl${i===board.events.length-1?' now':''}"><span class="tl-when">${esc(when)}</span><span>${e.icon}</span><span class="tl-what">${esc(e.what)}</span>${counts(e.tally)}</div>`;
  }).join('')}</div>`;
  return twoColumns(spot,timeline);
}

/* ---------- debrief ---------- */
function renderDebrief(){
  if(!board||board.stage!=='debrief')return;
  drawView('view-debrief',JSON.stringify(board),()=>{
    const missed=board.missed.length?`<div class="panel"><div class="label">Most often left out</div>${board.missed.map(m=>`<div class="missed"><span><small>Stage ${m.stage}</small><i class="ci">${m.icon}</i>${esc(m.title)}</span><b>${m.count} of ${board.teams}</b></div>`).join('')}</div>`:'';
    return `<div class="debrief"><div class="kicker" style="justify-content:center"><span>Debrief</span></div><h1 class="title">Six months on</h1>
      ${tallyBoxes(board.tally)}<p class="note" style="text-align:center">${board.teams>1?`How ready the ${board.teams} teams were for each of the eight consequences`:'How ready the team was for each of the eight consequences'}</p>
      <div class="debrief-two">${missed}<div class="panel take"><div class="label">Three things to take back</div><ol>${li(board.takeaways)}</ol></div></div>
      <div class="question">What’s the first thing you’ll change when you’re back at work?<small>Nobody can do everything first. Talk about the order you chose.</small></div></div>`;
  });
}

/* ---------- controls ---------- */
const stillWaiting=()=>G&&G.ready?Math.max(0,G.ready.total-G.ready.done):0;
function primaryLabel(phase){
  if(phase==='lobby')return'Start exercise';
  if(phase==='selecting')return'Reveal results';
  if(phase==='gameover')return'Run again, same teams';
  if(G.round===1)return'Next: Now it’s you →';
  if(G.round===2)return'The investigation reports back →';
  if(G.shown<G.eventCount)return board&&board.schedule?`Next: ${board.schedule[G.shown]} →`:'Next →';
  return G.shown===G.eventCount?'Show the summary →':'Debrief →';
}
function renderControls(phase){
  const picking=phase==='selecting';
  $('timer-controls').classList.toggle('hidden',!picking);
  $('btn-pause').textContent=G&&G.paused?'▶ Resume':'⏸ Pause';
  $('btn-remove-all').classList.toggle('hidden',!(phase==='lobby'&&teams.length));
  $('btn-summary').classList.toggle('hidden',!(phase==='reveal'&&G.round===3&&G.shown<G.eventCount));
  $('btn-end').classList.toggle('hidden',phase!=='gameover');
  const btn=$('btn-primary');
  btn.textContent=primaryLabel(phase);
  btn.disabled=!facilitatorOk||(phase==='lobby'&&!teams.length);
  btn.title='Also: presentation clicker, → or Space';
  const at=phase==='lobby'?-1:phase==='gameover'?3:G.round-1;
  $('steps').innerHTML=STEP_NAMES.map((t,i)=>`<span class="step${i===at?' now':i<at?' done':''}">${t}</span>`).join('');
}
function runPrimary(){
  if(!G||!facilitatorOk)return;
  if(G.phase==='lobby'){if(teams.length)socket.emit('start-game')}
  else if(G.phase==='selecting')revealNow();
  else if(G.phase==='reveal')socket.emit('start-next-round');
  else if(G.phase==='gameover')socket.emit('reset-game');
}
async function revealNow(){
  const n=stillWaiting();
  if(n&&!await ask({title:n===1?"1 team hasn't locked in":`${n} teams haven't locked in`,text:'Whatever they have chosen so far will count. Show the results now?',ok:'Reveal results',phaseBound:true}))return;
  if(G&&G.phase==='selecting')socket.emit('force-end');
}
async function backToLobby(){
  if(!G||G.phase==='lobby')return;
  if(G.phase!=='gameover'&&!await ask({title:'Back to the lobby?',text:'This exercise ends, but teams stay joined. Start again when you are ready.',ok:'Back to lobby',danger:true,phaseBound:true}))return;
  socket.emit('reset-game');
}
/* Removing a team: click its name (or its ✕) twice. The first click cancels itself after 4 seconds. */
let armedId=null,armTimer=null;
const ARM_LABEL='<b class="arm-label">Click again to remove</b>';
const armedClass=p=>p.id===armedId?' armed':'';
const removeButton=p=>`<button class="x-btn" aria-label="Remove ${esc(p.name)} (press twice)">✕</button>`;
function disarm(){
  clearTimeout(armTimer);
  armedId=null;
  document.querySelectorAll('.armed').forEach(el=>el.classList.remove('armed'));
}
function tapName(card){
  const id=card.dataset.player;
  if(armedId===id){disarm();socket.emit('remove-player',id);return}
  disarm();
  armedId=id;
  card.classList.add('armed');
  armTimer=setTimeout(disarm,4000);
}
async function removeAll(){
  if(await ask({title:'Remove all teams?',text:'Every phone goes back to the join screen and a new join code is created.',ok:'Remove all',danger:true,phaseBound:true}))socket.emit('flush-players');
}
function togglePause(){if(G&&G.phase==='selecting')socket.emit('toggle-pause')}

/* ---------- pop-ups ---------- */
function closeMenu(){$('menu').classList.add('hidden');$('btn-menu').setAttribute('aria-expanded','false')}
function closeSheets(){$('how-sheet').classList.add('hidden')}
function openQrFull(){
  if(!G||!G.sessionCode)return;
  closeMenu();
  $('qr-full-img').src=qrSrc(G.sessionCode);
  $('qr-full-code').textContent=G.sessionCode;
  $('qr-full-host').textContent=location.host;
  $('qr-full').classList.remove('hidden');
}
function toggleFullscreen(){
  if(!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{});
  else document.exitFullscreen();
}
/* Escape, or a clicker press, closes whatever is on top first */
function closeTop(){
  if(visible('menu')){closeMenu();return true}
  if(visible('qr-full')){$('qr-full').classList.add('hidden');return true}
  if(visible('how-sheet')){closeSheets();return true}
  return false;
}

$('btn-primary').addEventListener('click',()=>{if(Date.now()-stepAt>600||(G&&G.phase==='lobby'))runPrimary()}); // a double click can't skip a step
$('btn-pause').addEventListener('click',togglePause);
$('timer-dec').addEventListener('click',()=>socket.emit('adjust-timer',-30));
$('timer-inc').addEventListener('click',()=>socket.emit('adjust-timer',30));
$('btn-remove-all').addEventListener('click',removeAll);
$('btn-summary').addEventListener('click',()=>socket.emit('ex-summary'));
$('btn-end').addEventListener('click',endSession);
$('btn-how').addEventListener('click',()=>{closeMenu();$('how-sheet').classList.remove('hidden')});
$('how-sheet').addEventListener('click',e=>{if(e.target===$('how-sheet')||e.target.closest('[data-close]'))closeSheets()});
$('btn-mute').addEventListener('click',toggleMute);
$('code-badge').addEventListener('click',openQrFull);
$('qr-btn').addEventListener('click',openQrFull);
$('qr-full').addEventListener('click',()=>$('qr-full').classList.add('hidden'));
$('btn-menu').addEventListener('click',()=>{
  const open=$('menu').classList.toggle('hidden')===false;
  $('btn-menu').setAttribute('aria-expanded',open?'true':'false');
});
$('menu').addEventListener('click',e=>{
  const item=e.target.closest('[data-act],a');
  if(!item)return;
  closeMenu();
  const act=item.dataset.act;
  if(act==='fullscreen')toggleFullscreen();
  else if(act==='qr')openQrFull();
  else if(act==='lobby')backToLobby();
  else if(act==='leave')leaveLobby();
  else if(act==='end')endSession();
});
$('link-btn').addEventListener('click',()=>{
  linkShown=!linkShown;
  if(linkShown&&navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(joinUrl()).then(()=>{$('link-btn').textContent='✓ Link copied'}).catch(()=>{});
  if(!linkShown)$('link-btn').textContent='🔗 Copy team link';
  queueRender();
});
document.addEventListener('click',e=>{
  // After a mouse click, don't leave a button focused: the clicker's keys must go to the exercise
  if(e.detail>0){const b=e.target.closest('button');if(b)b.blur()}
  const card=e.target.closest('[data-player]');
  if(card)tapName(card);else disarm();
  if(!e.target.closest('.menu-wrap'))closeMenu();
});

/* ---------- keys and presentation clickers ---------- */
const NEXT_KEYS=['PageDown','ArrowRight',' ','Enter'];
const BACK_KEYS=['PageUp','ArrowLeft'];
let lastNext=0;
function clickerNext(){
  if(Date.now()-lastNext<600)return;
  lastNext=Date.now();
  if(closeTop()||!G||!facilitatorOk)return;
  if(G.phase==='gameover')return;                       // never leave the debrief by accident
  if(G.phase!=='lobby'&&Date.now()-stepAt<1200)return;  // nor skip a screen with a double press
  runPrimary();
}
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const el=document.activeElement;
  // Someone tabbing round with the keyboard keeps the normal Space/Enter on buttons and links
  const onControl=!!(el&&el!==document.body&&el.matches('button,a,input'))&&(e.key===' '||e.key==='Enter');
  if(dialog){
    if(e.key==='Escape'||BACK_KEYS.includes(e.key)){e.preventDefault();dialog.done(false)}
    else if(NEXT_KEYS.includes(e.key)&&!onControl){e.preventDefault();if(!e.repeat&&Date.now()-dialog.openedAt>700)dialog.done(true)}
    return;
  }
  if(e.key==='Escape'){if(armedId)disarm();else closeTop();return}
  if(visible('busy-overlay'))return;
  if(NEXT_KEYS.includes(e.key)){
    if(onControl)return;
    e.preventDefault();
    if(!e.repeat)clickerNext();
  }else if(BACK_KEYS.includes(e.key)){
    e.preventDefault();
    closeTop();
  }else if(e.key==='f'||e.key==='F')toggleFullscreen();
  else if(e.key==='m'||e.key==='M')toggleMute();
  else if((e.key==='p'||e.key==='P')&&!e.repeat)togglePause();
});

/* Re-fit if the window or projector size changes, without redrawing (which would replay the reveal) */
function refit(){
  ['tiles','name-wall'].forEach(id=>{$(id).drawn=null});
  queueRender();
  setTimeout(()=>{
    ['scene','view-reveal','view-debrief'].forEach(id=>{
      const el=$(id);
      if(el.offsetParent)fitView(el);
    });
  },0);
}
let resizeTimer=null;
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(refit,150)});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(refit);

applyMute();
render();
if(socket.connected)claimLobby();
