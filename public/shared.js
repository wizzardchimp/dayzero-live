// Day Zero Live — Shared Game Data
// Single source of truth for attacks, defences, and constants.
// Used by server.js (via require), play.html, and dashboard.html.

(function(root){
const ATTACKS=[
  {id:'phishing',name:'Phishing',icon:'🎣',desc:'Deceptive emails to steal credentials',plain:'A fake message that tries to steal a password or get someone to click a bad link.',example:'An email says your password expires today, with a link to a fake sign-in page'},
  {id:'malware',name:'Malware',icon:'🦠',desc:'Malicious software to compromise systems',plain:'Harmful software that gets onto a device and spies, damages, or takes control.',example:'An innocent-looking PDF attachment installs a keylogger'},
  {id:'ransomware',name:'Ransomware',icon:'🔒',desc:'Encrypts data and demands payment',plain:'Software that locks your files and demands money to give them back.',example:'All company files encrypted — pay 10 BTC within 48 hours'},
  {id:'ddos',name:'DDoS',icon:'🌊',desc:'Overwhelming traffic to disrupt services',plain:'So much fake traffic that a website or service falls over.',example:'A sudden flood of website requests overwhelmed the servers and shut customer contact down'},
  {id:'sql_injection',name:'SQL Injection',icon:'💉',desc:'Database manipulation via input fields',plain:'A trick that uses a login or search box to steal what is in the database.',example:'A hacker has exploited the customer login screen to dump the entire user database contents!'},
  {id:'zero_day',name:'Zero-Day Exploit',icon:'⚡',desc:'Attacking unknown vulnerabilities',plain:'An attack through a brand-new weakness, so there is no update to fix it yet.',example:'A flaw nobody knew about in an office router lets attackers into the whole network'},
  {id:'insider',name:'Insider Threat',icon:'🏢',desc:'Malicious or negligent internal actors',plain:'Someone who already works there misusing their access.',example:'A departing employee deletes the client database on their last day'},
  {id:'data_exfil',name:'Data Exfiltration',icon:'📤',desc:'Stealing sensitive data from systems',plain:'Sensitive files being copied out of the organisation.',example:'Sensitive spreadsheets are accidentally uploaded to a personal cloud account!'},
  {id:'social_eng',name:'Social Engineering',icon:'🎭',desc:'Psychological manipulation to gain access',plain:'Someone talked into giving access, often by a person pretending to be IT.',example:'Caller posing as IT support asks you to "verify" your password'}
];

const DEFENCES=[
  {id:'firewall',name:'Firewall',icon:'🛡️',desc:'Monitors and controls network traffic',plain:'A gate that checks what is allowed in and out of the network.',counters:['malware','ddos']},
  {id:'endpoint',name:'Endpoint Protection',icon:'💻',desc:'Antivirus and protection on every laptop and phone',plain:'Antivirus for every laptop and phone. It blocks viruses and ransomware on the device itself.',counters:['malware','ransomware']},
  {id:'mfa',name:'MFA & Passkeys',icon:'🔐',desc:'Multi-factor and phishing-resistant sign-in',plain:'An extra check when signing in, like a code, fingerprint or passkey, so a stolen password alone is not enough.',counters:['phishing','social_eng']},
  {id:'encryption',name:'Encryption',icon:'🔒',desc:'Scrambles data to prevent unauthorised access',plain:'Scrambles stored data, so stolen files or database records cannot be read.',counters:['data_exfil','sql_injection']},
  {id:'seg',name:'Network Segmentation',icon:'🔀',desc:'Separates the network into departmental areas',plain:'Splits the network so one break-in cannot reach everything.',counters:['ransomware','zero_day']},
  {id:'backup',name:'Backup & Recovery',short:'Backup',icon:'🗄️',desc:'Restores data after loss or attack',plain:'A spare copy of your data, so you can get it back if it is locked or deleted.',counters:['ransomware','insider']},
  {id:'threat',name:'Threat Detection',icon:'👁️',desc:'Spots attacks that are already under way across the network',plain:'An alarm for the whole network. It spots unusual activity, from a brand-new attack or someone on the inside.',counters:['zero_day','insider']},
  {id:'updates',name:'Updates & Secure Coding',short:'Updates & Coding',icon:'🛠️',desc:'Patching software and building secure websites',plain:'Keeps software up to date and builds websites safely, so known holes are closed.',counters:['sql_injection','malware']},
  {id:'training',name:'Security Training',icon:'📚',desc:'Educates users to recognise threats',plain:'Teaches people to spot scams and not click risky links.',counters:['phishing','social_eng']},
  {id:'monitoring',name:'Continuous Monitoring',icon:'📊',desc:'Records activity and watches for data leaving the organisation',plain:'CCTV for your data. It records who is doing what and notices when information is leaving.',counters:['data_exfil','zero_day']},
  {id:'webshield',name:'DDoS & Web Protection',short:'DDoS & Web',icon:'🌐',desc:'Absorbs traffic floods and filters web attacks',plain:'A shield in front of your website. It soaks up floods of fake traffic and blocks attacks typed into web forms.',counters:['ddos','sql_injection']},
  {id:'policy',name:'Policy & Procedure',short:'Policy',icon:'📋',desc:'Ensuring robust processes are in place',plain:'Written rules and checks so the right security steps are followed every time.',counters:['insider','data_exfil']}
];

const EFFECTIVENESS={};
DEFENCES.forEach(d=>{EFFECTIVENESS[d.id]=d.counters});

const PRIORITY_MAP={
  'Money':['ransomware','insider','social_eng'],
  'Data':['phishing','sql_injection','data_exfil'],
  'Maintain Services':['malware','ddos','zero_day']
};
const PRIORITY_EMOJIS={'Money':'💰','Data':'💾','Maintain Services':'⚙️'};

// Which priorities each defence protects (Money, Data, Maintain Services), worked out
// from the attacks it counters. Shown as tags on the phone and used in the guides.
const PRIORITY_ORDER=['Money','Data','Maintain Services'];
const DEFENCE_PRIORITIES={};
DEFENCES.forEach(d=>{
  DEFENCE_PRIORITIES[d.id]=PRIORITY_ORDER.filter(p=>d.counters.some(a=>PRIORITY_MAP[p].includes(a)));
});

const ATTACK_COST=100000;
const START_BUDGET=300000; // three lives: a player is only out after a third breach
const LIVES=START_BUDGET/ATTACK_COST;
const MAX_ROUNDS=3;
const SPIN_DURATION=6500;
const DEFAULT_TIMER=120;

// Bump this whenever the rules change, so the insights page can judge older games by
// the rules they were played under.
// 1 = two lives and the original cards. 2 = three lives and the revised cards.
const RULES_VERSION=2;
// What each card stopped under the original rules, including the two since retired
const LEGACY_COUNTERS={
  1:{firewall:['phishing','ddos'],endpoint:['malware','ransomware'],mfa:['social_eng'],encryption:['ransomware'],
    seg:['sql_injection','insider'],backup:['ransomware','ddos'],threat:['zero_day','phishing'],passwords:['sql_injection','social_eng'],
    training:['malware','social_eng'],monitoring:['data_exfil','zero_day'],passkeys:['phishing','social_eng'],policy:['insider','data_exfil']}
};
const RETIRED_DEFENCES=[
  {id:'passwords',name:'Secure Passwords',icon:'🔑'},
  {id:'passkeys',name:'Passkeys',icon:'🗝️'}
];
// Card id → attacks it stopped, for every card that existed under that version of the rules
function countersFor(version){
  if(LEGACY_COUNTERS[version])return LEGACY_COUNTERS[version];
  const map={};
  DEFENCES.forEach(d=>{map[d.id]=d.counters});
  return map;
}

const GAME_DATA={
  ATTACKS,DEFENCES,EFFECTIVENESS,
  PRIORITY_MAP,PRIORITY_EMOJIS,PRIORITY_ORDER,DEFENCE_PRIORITIES,
  ATTACK_COST,START_BUDGET,LIVES,MAX_ROUNDS,SPIN_DURATION,DEFAULT_TIMER,
  RULES_VERSION,countersFor,RETIRED_DEFENCES
};

// Node.js or browser
if(typeof module!=='undefined'&&module.exports){
  module.exports=GAME_DATA;
}else{
  root.GAME_DATA=GAME_DATA;
}
})(typeof globalThis!=='undefined'?globalThis:this);
