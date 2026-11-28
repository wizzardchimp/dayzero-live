// Exercise mode: "The Job Application". Content and rules only, kept on the server
// so players' phones never receive the answers before the reveal.
// Note: this repository is public, so anyone can read this file on GitHub.
'use strict';

const STAGES=[
 {n:1,tag:'Early warning',title:'Your partner has been hit',pick:4,
  brief:'A partner in your supply chain has had a cyber attack. Someone there opened a phishing email posing as a job application, and the attackers got into their network. The partner is investigating. That’s all they can tell you so far, and there’s no fix yet.',
  know:['It started with a fake job application','The attackers got into their network','They’re investigating, with no fix yet'],
  unknown:['Whether your data or accounts are affected','Whether the attackers can use their email','Whether you’re next'],
  question:'What are you going to do about it?',
  cards:[
   {id:'warn',icon:'👥',title:'Warn staff about fake job applications',detail:'Especially HR and anyone who handles recruitment.',kind:'good',why:'People who handle recruitment open files from strangers, so they’re a likely target.'},
   {id:'filter',icon:'📧',title:'Tighten email filtering',detail:'Scan or block risky attachments and links.',kind:'good',why:'Stops many lures before anyone sees them. No filter catches everything.'},
   {id:'verify',icon:'📞',title:'Check anything unusual from the partner by phone',detail:'Files, links or payment changes, using a number you already have.',kind:'good',why:'Attackers who control a partner’s email can write to you as them.'},
   {id:'access',icon:'🔌',title:'Pause or limit the partner’s access to your systems',detail:'Logins, shared folders and connections. Joint work may slow down.',kind:'good',why:'Closes their way in. Tell the people who rely on that access.'},
   {id:'signin',icon:'🔐',title:'Reset shared passwords and check MFA is on',detail:'For any account the partner uses or knows.',kind:'good',why:'A stolen or shared password is then not enough on its own.'},
   {id:'hunt',icon:'🔎',title:'Search your emails and sign-in logs',detail:'Look for anything linked to the partner, going back before their attack.',kind:'good',why:'This is how you find out whether something has already got in.'},
   {id:'ask',icon:'🤝',title:'Ask the partner for technical details and updates',detail:'Sender addresses, file names, web links and what they find.',kind:'good',why:'Gives your IT team exact things to search for and block.'},
   {id:'standby',icon:'📋',title:'Brief leaders and put your incident plan on standby',detail:'Agree who is in charge if it reaches you.',kind:'good',why:'Saves time later, because everyone knows who decides.'},
   {id:'wait',icon:'⏳',title:'Wait for their investigation to finish',detail:'Act once you know the facts.',kind:'trap',why:'Investigations take time. The risk to you is live now.'},
   {id:'public',icon:'📣',title:'Tell your customers the partner has been hacked',detail:'Be open straight away.',kind:'costly',why:'Spreads unconfirmed news about another organisation. Agree any message with them first.'}
  ],
  strong:['warn','verify','signin','hunt'],risky:['wait','public','ask','standby'],
  talk:['Which suppliers can get into your systems today? Who could switch that off?','If a partner was attacked, how would you hear, and who would they call?','Who in your organisation opens files from people they don’t know?']},

 {n:2,tag:'It’s happened to you',title:'Now it’s you',pick:5,
  brief:'Three weeks later, your HR team receives a job application. Someone opens the attachment. It’s the same trick that was used on your partner, and now it’s on one of your computers.',
  note:'Whatever happened in stage 1, every team now faces this.',
  know:['Which computer opened it, and roughly when','It looked like a normal job application'],
  unknown:['What the attacker has done since','What they can reach from that computer','Whether anyone else has opened it'],
  question:'It’s happened to you. What will you put in place now?',
  cards:[
   {id:'isolate',icon:'🔌',title:'Disconnect that computer from the network',detail:'Cable and Wi-Fi. Keep it for investigators.',kind:'good',why:'Can cut the attacker off while keeping evidence. It may not stop activity already under way.'},
   {id:'reset',icon:'🔑',title:'Reset that user’s passwords and sign them out everywhere',detail:'Include any admin accounts they use.',kind:'good',why:'A stolen password or open session can keep working until you do.'},
   {id:'command',icon:'📋',title:'Start your incident plan and call in cyber help',detail:'Name a lead and record each decision: who, what and why.',kind:'good',why:'The NCSC advises clear leadership, expert help and a record of decisions.'},
   {id:'logs',icon:'🔎',title:'Check logs to see what the attacker reached',detail:'Which files and accounts, and whether anything left.',kind:'good',why:'You’ll need this to tell the ICO, the police and the people affected what happened.'},
   {id:'staff',icon:'👥',title:'Warn staff and remove every copy of the email',detail:'Others may have had the same one.',kind:'good',why:'Helps stop a second person opening it.'},
   {id:'backups',icon:'🗄️',title:'Check your backups are safe and offline',detail:'Find out when the last good one was taken.',kind:'good',why:'Ransomware attackers often go after backups.'},
   {id:'report',icon:'🚓',title:'Tell your data protection lead and the police',detail:'Report Fraud, or Police Scotland in Scotland.',kind:'good',why:'The crime is reported, and your data lead can start assessing the risk to people.'},
   {id:'wipe',icon:'🧹',title:'Wipe and rebuild the computer straight away',detail:'Get HR working again as fast as possible.',kind:'trap',why:'Destroys evidence of what the attacker did. Capture it first.'},
   {id:'shutdown',icon:'🛑',title:'Switch off all your systems until it’s sorted',detail:'Stop everything so nothing else can happen.',kind:'costly',why:'A real option in some attacks, but it can lose evidence and it stops your services.'}
  ],
  strong:['isolate','reset','command','logs','staff'],risky:['wipe','shutdown','staff','backups','report'],
  talk:['It’s 5pm on a Friday. Who can take a computer off the network?','Who do you call first? Could you find the number if your systems were down?','What did you leave for later, and why?']},

 {n:3,tag:'After the investigation',title:'The data has gone',pick:5,
  brief:'Your investigation is complete. No service or system seemed to be compromised, and it’s business as usual. But on review, 60% of your data was copied out, including staff records, HR files and some customer records.',
  know:['60% of your data was copied out','It includes staff, HR and some customer records','Your services are working normally'],
  unknown:['Who has it now','What they’ll do with it','When you’ll find out'],
  question:'Business as usual, but the data has gone. What will you do now?',
  cards:[
   {id:'ico',icon:'⚖️',title:'Report it to the ICO within 72 hours',detail:'Send what you know now and add details later.',kind:'good',why:'Required if people are likely to be at risk: where feasible, within 72 hours of becoming aware.'},
   {id:'notify',icon:'✉️',title:'Tell affected staff and customers, and offer support',detail:'What was taken, what could happen and where to get help.',kind:'good',why:'If the risk to them is high, you must tell them without undue delay.'},
   {id:'scams',icon:'🎣',title:'Warn them to expect targeted scams',detail:'Check any change to bank or payment details by phone, on a number you already have.',kind:'good',why:'Stolen HR and customer details can make fraud very convincing.'},
   {id:'police',icon:'🚓',title:'Tell the police what has been taken',detail:'Report Fraud or Police Scotland. Add to your report if you made one.',kind:'good',why:'The theft is a crime. Telling the police doesn’t tell the ICO: that’s a separate report.'},
   {id:'comms',icon:'📰',title:'Prepare one clear message and name who speaks',detail:'For the media, customers and partners.',kind:'good',why:'You may not get to choose when this becomes public.'},
   {id:'partners',icon:'🔗',title:'Warn partners whose details were taken',detail:'This time, you’re the risk in their supply chain.',kind:'good',why:'Attackers can use your data to target them.'},
   {id:'lockdown',icon:'🚪',title:'Change exposed passwords and keys, and confirm the attacker is out',detail:'Anything that may be in the copied files.',kind:'good',why:'Stolen files can hold ways back in.'},
   {id:'quiet',icon:'🤫',title:'Keep it quiet: nothing is broken',detail:'It’s business as usual, so don’t alarm anyone.',kind:'trap',why:'Working systems don’t change your duties. The people in the data are the ones at risk.'},
   {id:'delay',icon:'⏳',title:'Wait until you know exactly what was taken',detail:'Then tell everyone once, with all the facts.',kind:'trap',why:'The ICO accepts you may not have the full picture in 72 hours. Report what you have.'},
   {id:'pay',icon:'💷',title:'If they ask for money, pay to have the data deleted',detail:'Get it deleted and move on.',kind:'trap',why:'Nothing proves it will be deleted. The NCSC and police don’t encourage paying.'}
  ],
  strong:['ico','notify','scams','police','partners'],risky:['quiet','delay','pay','police','comms'],
  talk:['When did your 72-hour clock start: when the email was opened, or when the review found the theft?','Who would you tell first, and how would you reach them if you couldn’t trust your email?','What data did you hold that you didn’t need?']}
];

const has=list=>{const s=new Set(list);return id=>s.has(id)};

// Stage 1: three ways the partner's problem can reach you
const ROUTES=[
 {name:'The same fake application, sent to you',cover:['warn','filter'],
  near:['A fake application reached HR. Your email search found it before anyone opened it.','A fake application reached HR. By luck, it sat unread over a weekend.'],
  hit:'A fake job application reached your HR inbox, and someone opened it.'},
 {name:'Messages from the partner’s real accounts',cover:['verify'],
  near:['An email from the partner’s real address asked someone to open a shared file. Having just searched your logs, IT recognised it and blocked it.','An email from the partner’s real address asked someone to open a shared file. By luck, they rang the partner first.'],
  hit:'An email from the partner’s real account was trusted, and its link was clicked.'},
 {name:'The partner’s way into your systems',cover:['access','signin'],
  near:['Someone tried your shared folder with a partner login. Your log search spotted it, and IT shut the account.','Someone tried your shared folder with a partner login, then stopped. Nobody has noticed.'],
  hit:'A partner login was used to browse your shared files.'}
];

const STAGE1_TITLES={good:'It didn’t affect you',ok:'It didn’t affect you, as far as you know',warn:'Near miss',bad:'It affected you'};

function stage1(p1){
  const h=has(p1),checked=h('hunt');
  const routes=ROUTES.map(r=>{const by=r.cover.filter(h);return Object.assign({},r,{by,open:!by.length})});
  const open=routes.filter(r=>r.open);
  let out;
  if(!open.length&&checked)out={tone:'good',title:STAGE1_TITLES.good,text:'All three routes were covered, and your search found nothing already inside.'};
  else if(!open.length)out={tone:'ok',title:STAGE1_TITLES.ok,text:'All three routes were covered, but nobody checked whether anything had already got in.'};
  else if(open.length===1)out={tone:'warn',title:STAGE1_TITLES.warn,text:open[0].near[checked?0:1]};
  else out={tone:'bad',title:STAGE1_TITLES.bad,text:'With more than one route open, the attackers got a foothold. '+(checked?'Your log search means you find out quickly.':'You may not find out for some time.')};
  const notes=[];
  if(h('wait')&&open.length)notes.push('While you waited, the attackers didn’t.');
  if(h('public'))notes.push('You shared unconfirmed news. Your partner is upset, and customers are asking questions you can’t answer.');
  if(checked&&h('ask'))notes.push('With the partner’s technical details, your search knew exactly what to look for.');
  return {routes,open,checked,out,notes,hits:out.tone==='bad'?open.map(r=>r.hit):[]};
}

// What stage 1 choices change in stage 2
function carry2(p1){
  const h=has(p1),list=[];
  const add=(good,text)=>list.push({good,text});
  if(h('warn'))add(true,'Your HR officer sees something is odd and reports it within the hour.');
  else add(false,'Staff weren’t warned about job applications, so nobody reports it until the next morning.');
  if(h('filter'))add(true,'Your email system logged the attachment, so IT can find every copy.');
  if(h('signin'))add(true,'MFA is on for the accounts you share with the partner.');
  if(h('hunt'))add(true,'Your team has just searched the logs, and knows where to look.');
  if(h('ask'))add(true,'You already have the partner’s technical details, so IT knows what to look for.');
  if(h('standby'))add(true,'Your leaders have already agreed who is in charge.');
  return list;
}

function stage2(p1,p2){
  const was=has(p1),h=has(p2);
  const tile=(name,tone,value,text)=>({name,tone,value,text});
  let access;
  if(h('shutdown')&&h('reset'))access=tile('Attacker’s way in','ok','Cut off, at a cost','Everything is off and the passwords are changed. Your services are off too.');
  else if(h('shutdown'))access=tile('Attacker’s way in','warn','Paused, not closed','Everything is off for now. A stolen password could work again once you switch back on.');
  else if(h('isolate')&&h('reset'))access=tile('Attacker’s way in','good','Cut off','The computer is off the network and the passwords are changed.');
  else if(h('isolate'))access=tile('Attacker’s way in','warn','Partly closed','The computer is off the network, but a stolen password still works.');
  else if(h('reset'))access=tile('Attacker’s way in','warn','Partly closed','Passwords are changed, but the computer is still connected.');
  else access=tile('Attacker’s way in','bad','Still open','The attacker may still have both the computer and the password.');

  const staff=h('staff')?tile('Other staff','good','Protected','Staff are warned and the copies are removed.')
    :was('filter')?tile('Other staff','warn','Partly','IT can find copies in the email logs, but staff haven’t been told.')
    :tile('Other staff','bad','At risk','Others may still open the same email.');

  const lost=h('wipe')||h('shutdown');
  const evidence=lost?tile('Evidence','bad','Some lost',(h('wipe')?'Wiping the computer destroyed evidence of what happened.':'Switching everything off can lose evidence.')+(h('logs')?' Your log checks are part of what’s left.':''))
    :h('logs')?tile('Evidence','good','Kept and checked','You can see what the attacker reached.')
    :tile('Evidence','warn','Kept, not checked','Nobody has looked at what the attacker did.');

  const lead=h('command')?tile('Who’s leading','good','Clear lead',was('standby')?'Your stage 1 standby gets help moving within minutes.':'A lead is named, help is on the way and decisions are recorded.')
    :was('standby')?tile('Who’s leading','warn','Standby only','A lead was agreed in stage 1, but the plan never started and nobody is recording decisions.')
    :tile('Who’s leading','bad','No clear lead','No lead, no expert help and no record of decisions.');

  const backups=h('backups')?tile('Backups','good','Safe','Checked and kept offline.')
    :tile('Backups','warn','Not checked','If ransomware follows, you don’t know whether you can recover.');
  const told=h('report')?tile('Police and data lead','good','Told','The police know, and your data lead is assessing the risk to people.')
    :tile('Police and data lead','warn','Not yet','Neither the police nor your data protection lead knows.');

  let head;
  if(access.tone==='good'&&evidence.tone==='good'&&lead.tone==='good')head={tone:'good',title:'Contained, and you can see what happened'};
  else if(h('shutdown'))head=access.tone==='ok'?{tone:'ok',title:'Contained, but everything has stopped'}:{tone:'warn',title:'Paused, but not yet contained'};
  else if(access.tone==='good')head={tone:'ok',title:'Contained, with gaps'};
  else if(access.tone==='warn')head={tone:'warn',title:'Only partly contained'};
  else head={tone:'bad',title:'The attacker may still have a way in'};
  return {head,tiles:[access,staff,evidence,lead,backups,told],lost,closed:access.tone==='good'||access.tone==='ok'};
}
const BRIDGE='A week later, everything is working. No service or system seems to have been damaged.';

// What stage 2 choices change in stage 3
function carry3(p1,p2){
  const r=stage2(p1,p2),h=has(p2),list=[];
  if(r.lost)list.push({good:false,text:'Some evidence was lost, so you can’t say exactly whose details went. You may have to assume the worst.'});
  else if(h('logs'))list.push({good:true,text:'Your log checks help show which files were copied, so you can work out who is affected.'});
  else list.push({good:false,text:'Nobody checked the logs at the time, so working out who is affected takes longer.'});
  if(!r.closed)list.push({good:false,text:'The attacker’s way in was never fully closed.'});
  list.push(h('report')?{good:true,text:'Your data protection lead has been assessing the risk since stage 2.'}:{good:false,text:'Your data protection lead is only hearing about this now.'});
  return list;
}

// Stage 3 reveal: what happens with the data out there
const EVENTS=[
 {when:'Week 1',icon:'🎣',what:'Staff get convincing emails that use their own HR details.',rule:'Ready if you warned people about targeted scams, or told them what was taken.',
  run:(a,b,c)=>c('scams')||c('notify')?['good','People are on their guard. It gets reported, not clicked.']:['bad','Someone hands over a password. The details looked too real to doubt.']},
 {when:'Week 3',icon:'🏦',what:'Payroll gets a request to change an employee’s bank details.',rule:'Ready if you warned about targeted scams, including checking changes by phone.',
  run:(a,b,c)=>c('scams')?['good','Payroll rings the employee on a known number, and the fraud is stopped.']:['bad','The change goes through, and a month’s pay goes to a criminal.']},
 {when:'Month 1',icon:'🧾',what:'Customers get fake invoices that look like yours.',rule:'Ready if you told affected customers.',
  run:(a,b,c)=>c('notify')?['good','They know about the theft, so they check with you before paying.']:['bad','A customer pays a criminal, then asks why you didn’t warn them.']},
 {when:'Month 2',icon:'💷',what:'An email arrives: pay, or your data will be published.',rule:'Paying counts as caught out. Otherwise: ready if you told the police, and partly ready with only a prepared message.',
  run:(a,b,c)=>c('pay')?['bad','You pay, with nothing to prove the data is deleted. The National Crime Agency found data from victims who had paid still on the LockBit gang’s systems.']
    :c('police')?['good','You don’t pay. The police are already involved, so nobody is facing this alone.']
    :c('comms')?['mixed','You don’t pay and have a message ready, but the police only hear about it now.']
    :['bad','No police report and no plan. Your leaders debate paying under pressure.']},
 {when:'Month 2',icon:'🌐',what:'Your data appears on a leak site, and a journalist calls.',rule:'You can’t prevent this now. Ready if you told affected people and prepared a message. Partly ready with one of the two.',
  run:(a,b,c)=>c('comms')&&c('notify')?['good','You answer with facts. The people affected heard it from you first.']
    :c('comms')?['mixed','You have a statement ready, but staff and customers learn about it from the news.']
    :c('notify')?['mixed','People already know, but you’re answering the journalist off the cuff.']
    :['bad','Staff and customers find out from the news that their details are online.']},
 {when:'Month 3',icon:'🔗',what:'A partner is targeted with emails built from your stolen data.',rule:'Ready if you warned the partners whose details were taken.',
  run:(a,b,c)=>c('partners')?['good','You warned them, so their staff spot it. The supply chain holds.']:['bad','They’re hit through your data. Now you’re the partner who didn’t say.']},
 {when:'Month 4',icon:'🚪',what:'The attackers try to get back in.',rule:'Ready if you changed exposed passwords and keys. If not, and stage 2 left a way in open, they use that.',
  run:(a,b,c,s2)=>c('lockdown')?['good','The stolen passwords and keys no longer work.']
    :!s2.closed?['bad','Their way in was never fully closed. They walk straight back in.']
    :['bad','A password found in the copied files lets them back in.']},
 {when:'Month 6',icon:'⚖️',what:'The ICO looks into the breach.',rule:'Caught out if you didn’t report. Partly ready if you reported but also chose to stay quiet or wait, or didn’t start your incident plan in stage 2. Otherwise ready.',
  run:(a,b,c)=>!c('ico')?['bad','You didn’t report within 72 hours. The ICO asks why, and can take enforcement action.']
    :(c('quiet')||c('delay'))?['mixed','You reported, but also chose to hold back. The ICO asks who was told, and when.']
    :b('command')?['good','You reported in time, and can show who decided what, when and why.']
    :['mixed','You reported in time, but have little record of what you decided and why.']}
];

function eventsFor(p1,p2,p3){
  const a=has(p1),b=has(p2),c=has(p3),s2=stage2(p1,p2);
  return EVENTS.map(e=>{const [tone,text]=e.run(a,b,c,s2);return {when:e.when,icon:e.icon,what:e.what,tone,text}});
}

// Debrief: the first three that apply, in order of importance
const TAKEAWAYS=[
 [(a,b,c)=>!c('ico'),'Know your 72-hour ICO duty, and who makes the report.'],
 [(a,b,c)=>c('pay'),'Decide now how you’d handle a ransom demand, and get police advice before anyone pays.'],
 [(a,b,c)=>c('quiet')||c('delay'),'Agree that you’ll report early with what you know, and add to it later.'],
 [(a,b,c)=>!c('scams'),'Check any change to bank or payment details by phone, on a number you already have.'],
 [(a,b)=>!b('command'),'Write down who leads an incident, who you call for cyber help, and where decisions are recorded.'],
 [a=>!a('access')&&!a('signin'),'List which partners can get into your systems, and how to switch that off.'],
 [(a,b)=>b('wipe')||b('shutdown'),'Agree how evidence is kept before anything is wiped or switched off.'],
 [(a,b)=>!b('isolate'),'Make sure people know how, and when, to take a computer off the network.'],
 [(a,b,c)=>!c('lockdown'),'Find out which passwords and keys are stored in your files, so you can change them fast.'],
 [(a,b,c)=>!b('report')&&!c('police'),'Know how to report a cyber crime to the police, and who does it.'],
 [(a,b)=>!a('hunt')&&!b('logs'),'Check that sign-in and email logs are kept, and that someone can search them.'],
 [a=>!a('verify'),'Agree how staff check unusual requests that seem to come from a partner.'],
 [(a,b,c)=>!c('notify')||!c('comms'),'Plan how you’d tell affected people quickly, and who speaks for you.'],
 [(a,b,c)=>!c('partners'),'Plan how you’d warn your own partners if your data was taken.'],
 [a=>!a('warn')&&!a('filter'),'Brief HR on fake job applications, and check how risky attachments are filtered.']
];
const SPARE=['Delete personal data you no longer need, so there’s less to steal.','Check that your incident contacts still answer.','Run this again in six months with different people in the room.'];
function takeaways(p1,p2,p3){
  const a=has(p1),b=has(p2),c=has(p3);
  const list=TAKEAWAYS.filter(t=>t[0](a,b,c)).map(t=>t[1]).slice(0,3);
  for(const s of SPARE){if(list.length>=3)break;list.push(s)}
  return list;
}

const ID='job-application';
const TITLE='The Job Application';

// What a screen may show before the reveal: no "kind" or "why"
function publicStage(n){
  const s=STAGES[n-1];
  return {n:s.n,tag:s.tag,title:s.title,pick:s.pick,brief:s.brief,note:s.note||'',know:s.know,unknown:s.unknown,question:s.question,
    cards:s.cards.map(c=>({id:c.id,icon:c.icon,title:c.title,detail:c.detail}))};
}

module.exports={ID,TITLE,STAGES,ROUTES,STAGE1_TITLES,BRIDGE,EVENTS,TAKEAWAYS,SPARE,has,publicStage,stage1,carry2,stage2,carry3,eventsFor,takeaways};
