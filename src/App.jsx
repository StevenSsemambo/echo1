import { useState, useEffect, useRef, useCallback } from "react";

// ═══════════════════════════════════════════════════════════════════════════════
//  ECHO ENGINE v2 — 100% original. No external AI. No API. Runs offline.
//  ECHO now speaks, listens, and invokes conversations by itself.
// ═══════════════════════════════════════════════════════════════════════════════

// ─── MODULE 1 — LEXICAL PARSER ────────────────────────────────────────────────
const LEXICON = {
  emotions: {
    joy:       ["happy","joy","excited","thrilled","amazing","wonderful","great","love","elated","grateful","blessed","fantastic","awesome","delighted","glad","pleased","euphoric","optimistic"],
    sadness:   ["sad","unhappy","depressed","down","blue","miserable","crying","tears","hurt","broken","lost","empty","lonely","grief","sorrow","heartbroken","devastated","numb"],
    fear:      ["afraid","scared","fear","anxious","worried","nervous","terrified","panic","dread","uneasy","apprehensive","overwhelmed","stressed","tense","uncertain"],
    anger:     ["angry","mad","furious","rage","frustrated","annoyed","irritated","fed up","resentful","bitter","hate","disgusted","outraged","livid","upset","betrayed"],
    confusion: ["confused","lost","unsure","uncertain","unclear","don't know","not sure","overwhelmed","stuck","torn","conflicted","undecided","puzzled","questioning"],
    hope:      ["hope","hopeful","maybe","could","might","looking forward","excited about","possibility","potential","dream","wish","aspire","imagine","someday","trying"],
    love:      ["love","care","cherish","adore","miss","need","connection","relationship","together","family","friend","partner","close","bond","trust","support"],
    shame:     ["ashamed","embarrassed","guilty","regret","mistake","failed","failure","worthless","stupid","useless","pathetic","weak","disappointing","letting down"],
  },
  intents: {
    seeking_advice: ["should i","what do i","how do i","can i","is it okay","do you think","what would you","help me","advice","guidance","opinion","suggest","recommend"],
    venting:        ["i just","i can't","i'm so","i feel","it's not fair","why does","nobody","always","never","everything","nothing","i hate","i'm done","i give up"],
    reflecting:     ["i've been thinking","lately","recently","i realize","i noticed","i wonder","looking back","in hindsight","it's funny","i guess","i suppose","i think"],
    celebrating:    ["i did it","i got","i finally","i passed","i achieved","great news","good news","i'm proud","we did","success","worked out","turned out","so happy"],
    questioning:    ["why","what if","is it","does it","will i","can people","how come","makes sense","meaning","purpose","point","reason","worth","important"],
    planning:       ["i want to","i'm going to","my goal","i plan","i'm thinking about","i need to","i should","i will","next step","working on","trying to","focusing on"],
  },
  urgency: ["urgent","emergency","crisis","desperate","help","please","now","immediately","serious","critical","need","must","have to","can't wait","right now","today"],
  depth:   ["actually","honestly","truth","real","really","deep down","part of me","i've never","never told","secret","hard to say","difficult","vulnerable","open up","admit"],
};
const STOPWORDS = new Set(["i","me","my","the","a","an","is","are","was","were","be","been","being","have","has","had","do","does","did","will","would","could","should","may","might","shall","can","need","to","of","in","on","at","for","with","by","from","as","that","this","it","he","she","they","we","you","and","or","but","so","if","then","when","where","who","what","how","why","not","no","yes","up","down","out","just","also","very","too","more","all","any","some","your","our","their","his","her","its","am"]);
const tokenize = (text) => text.toLowerCase().replace(/[^a-z\s']/g," ").split(/\s+/).filter(w => w.length > 2 && !STOPWORDS.has(w));
const parseInput = (text) => {
  const lower = text.toLowerCase(); const tokens = tokenize(text);
  const emotionScores = {}; for (const [e,ws] of Object.entries(LEXICON.emotions)) emotionScores[e]=ws.filter(w=>lower.includes(w)).length;
  const mood = Object.entries(emotionScores).sort((a,b)=>b[1]-a[1])[0][1]>0 ? Object.entries(emotionScores).sort((a,b)=>b[1]-a[1])[0][0] : "neutral";
  const intentScores = {}; for (const [i,ps] of Object.entries(LEXICON.intents)) intentScores[i]=ps.filter(p=>lower.includes(p)).length;
  const intent = Object.entries(intentScores).sort((a,b)=>b[1]-a[1])[0][1]>0 ? Object.entries(intentScores).sort((a,b)=>b[1]-a[1])[0][0] : "sharing";
  const urgency = LEXICON.urgency.some(w=>lower.includes(w));
  const isDeep = LEXICON.depth.some(w=>lower.includes(w));
  const concepts = tokens.filter(t=>t.length>3).slice(0,8);
  const sentences = text.split(/[.!?]+/).filter(s=>s.trim().length>3);
  const complexity = sentences.length>4?"high":sentences.length>2?"medium":"low";
  return { mood, intent, urgency, isDeep, isQuestion:text.includes("?"), concepts, complexity, tokens, raw:text };
};

// ─── MODULE 2 — KNOWLEDGE GRAPH ──────────────────────────────────────────────
const buildKnowledgeGraph = (history) => {
  const nodes={}, edges={};
  const CATS = { people:["friend","family","mother","father","sister","brother","partner","wife","husband","colleague","boss"], emotions:["happy","sad","angry","afraid","love","hate","joy","fear","hope","grief","anxiety","peace","stress"], values:["honest","loyal","kind","strong","brave","creative","independent","caring","responsible","ambitious"], struggles:["money","health","relationship","career","family","purpose","identity","confidence","failure","rejection","loss"], goals:["success","happiness","freedom","security","growth","love","achievement","balance","meaning","connection"] };
  for (const msg of history) {
    if (msg.role!=="user") continue;
    const tokens=tokenize(msg.content), ts=msg.ts||new Date();
    tokens.forEach(tok => {
      let cat="general"; for (const [c,ws] of Object.entries(CATS)) { if(ws.some(w=>tok.includes(w)||w.includes(tok))){cat=c;break;} }
      if(!nodes[tok]) nodes[tok]={weight:0,category:cat,firstSeen:ts,lastSeen:ts,count:0};
      nodes[tok].weight++;nodes[tok].count++;nodes[tok].lastSeen=ts;
    });
    for (let i=0;i<tokens.length;i++) for (let j=i+1;j<Math.min(i+5,tokens.length);j++) { const k=[tokens[i],tokens[j]].sort().join("|"); if(!edges[k])edges[k]={weight:0}; edges[k].weight++; }
  }
  const topConcepts=Object.entries(nodes).sort((a,b)=>b[1].weight-a[1].weight).slice(0,30).map(([concept,data])=>({concept,...data}));
  const clusters={}; topConcepts.forEach(({concept,category})=>{if(!clusters[category])clusters[category]=[];clusters[category].push(concept);});
  return {nodes,edges,topConcepts,clusters};
};

// ─── MODULE 3 — PATTERN REASONER ─────────────────────────────────────────────
const reasonPatterns = (memory, graph) => {
  const patterns=[], moodLog=memory.moodLog||[], profile=memory.profile;
  if (moodLog.length>=3) { const mc={}; moodLog.forEach(m=>{mc[m.mood]=(mc[m.mood]||0)+1;}); const d=Object.entries(mc).sort((a,b)=>b[1]-a[1])[0]; if(d&&d[1]>=3) patterns.push({type:"cycle",text:`You've been feeling ${d[0]} in ${d[1]} of your recent conversations. This is a signal worth sitting with.`,confidence:"high"}); }
  (profile.goals||[]).forEach(goal=>(profile.fears||[]).forEach(fear=>{ const ov=tokenize(goal).filter(t=>tokenize(fear).some(f=>f.includes(t)||t.includes(f))); if(ov.length>0) patterns.push({type:"contradiction",text:`You want ${goal}, but fear ${fear}. These two may be more connected than you've acknowledged.`,confidence:"high"}); }));
  if (moodLog.length>=4) { const h=Math.floor(moodLog.length/2),pos=["joy","hope","love"]; const ep=moodLog.slice(0,h).filter(m=>pos.includes(m.mood)).length/h,rp=moodLog.slice(h).filter(m=>pos.includes(m.mood)).length/h; if(rp>ep+0.2)patterns.push({type:"growth",text:`Your conversations have been noticeably lighter recently. Whatever you've been working through — it's showing.`,confidence:"medium"}); else if(rp<ep-0.2)patterns.push({type:"struggle",text:`Something has shifted. Your recent conversations carry more weight than before. That's worth acknowledging.`,confidence:"medium"}); }
  const {clusters}=graph; if(clusters.struggles?.length>=2)patterns.push({type:"insight",text:`The words "${clusters.struggles.slice(0,2).join('" and "')}" come up often. They seem to form a recurring theme.`,confidence:"medium"});
  if(clusters.values?.length>=2)patterns.push({type:"growth",text:`You use words like "${clusters.values.slice(0,2).join('" and "')}" — these appear to be genuine values, not just ideals.`,confidence:"high"});
  return patterns.slice(0,5);
};

// ─── MODULE 4 — RESPONSE CONSTRUCTOR ─────────────────────────────────────────
const WISDOM = {
  seeking_advice:{fear:["The answer you're looking for is probably already inside you — you're just afraid to trust it.","What would you tell your best friend if they were facing exactly this?","Fear often disguises itself as confusion. What would you do if the fear wasn't there?"],sadness:["Sometimes the most important question isn't what should I do, but what do I need right now.","There's no right answer that bypasses the feeling. What does this sadness need from you?"],anger:["Anger is often grief in a hurry. Beneath the frustration — what are you actually mourning?"],default:["The most honest answer usually comes from asking: what would I regret more — doing it or not doing it?","What does your gut say, when you quiet the noise of what everyone else thinks?"]},
  venting:{anger:["I hear you. That sounds genuinely hard. Let it out.","You don't need a solution right now. You just need to be heard.","That frustration makes complete sense. What's underneath it?"],sadness:["That weight is real. You don't have to carry it alone.","You're allowed to feel this without immediately fixing it.","Something about what you're describing sounds like it's been building for a while."],fear:["That sounds exhausting to hold. What would help right now — to be heard, or to think through it?"],default:["I'm listening. All of it.","You don't have to make this neat or logical. Just say what's true."]},
  reflecting:{default:["That kind of reflection takes courage. What's the insight you're circling but not quite landing on?","It sounds like something is becoming clearer. What are you seeing?","There's something important in what you just noticed. Stay with it — what does it mean to you?"]},
  celebrating:{default:["That's real. You did that.","Don't rush past this moment. Let yourself actually feel it.","What made it possible? You might want to remember that."]},
  questioning:{default:["The fact that you're asking that question tells me something about you.","Some questions don't want answers — they want to be lived with. Does this feel like one of those?","What answer are you hoping for? That's often more revealing than the question."]},
  planning:{default:["What's the smallest possible first step that would feel undeniably real?","Goals that align with your values tend to survive. Does this one?","What would have to be true for this to actually happen?"]},
};
const FUQ = {
  low:   ["What brought you here today?","What's been on your mind most lately?","What's something you've been carrying that you haven't said out loud yet?","How are you, really?"],
  mid:   (p) => [p.goals?.length?`You mentioned wanting ${p.goals[0]} — how does that feel right now?`:null,p.fears?.length?`The last time we talked about ${p.fears[0]} — has anything shifted there?`:null,"What's changed since we last talked?","What's something you've been avoiding thinking about?"].filter(Boolean),
  deep:  ["What does that mean to you, beneath the surface?","When did you first feel that way?","If that changed, what would be different about your life?","What are you not saying?","Who else knows this about you?"],
  growth:["What do you think made that possible?","How does it feel to have done that?","What did you learn about yourself from that?"],
};
const constructResponse = (parsed, memory, graph, history) => {
  const {mood,intent,urgency,isDeep,concepts}=parsed, profile=memory.profile, msgCount=memory.totalMessages||0;
  if (msgCount===0) return "I'm ECHO. I'm not here to give you answers — I'm here to help you find your own. The more you share with me, the more clearly I'll be able to reflect you back to yourself.\n\nSo — what brought you here today?";
  if (urgency) return "Before anything else — are you okay? I'm here, and I'm not going anywhere. Tell me what's happening.";
  const ACKS={sadness:["That sounds genuinely heavy.","I can feel the weight in what you're describing.","That kind of pain is real."],fear:["That sounds like a lot to hold.","Anxiety like that is exhausting.","I hear the uncertainty in that."],anger:["That frustration makes sense.","Something clearly isn't sitting right.","That's a lot of heat — and it's pointing at something."],joy:["Something in you is lighter right now.","That's worth noticing.","I can feel the energy in that."],hope:["There's something opening up in you.","I notice the possibility in how you're talking."],confusion:["It sounds like you're in the middle of something you haven't fully named yet.","Being unsure is its own kind of signal."],shame:["What you're describing takes courage to say.","That kind of honesty with yourself is rare."],love:["That connection you're describing sounds important to you."]};
  const acks=ACKS[mood]||["I hear you.","Something in what you said feels important."]; let response=acks[Math.floor(Math.random()*acks.length)]+" ";
  if (msgCount>4&&concepts.length>0) { const gn=graph.topConcepts.find(n=>concepts.includes(n.concept)); if(gn&&gn.count>2)response+=`You've talked about ${gn.concept} before. `; if(profile.values?.length&&mood==="fear")response+=`For someone who values ${profile.values[0]}, this kind of uncertainty must feel especially uncomfortable. `; if(profile.goals?.length&&intent==="seeking_advice")response+=`Thinking about what you said you want — ${profile.goals[0]} — `; }
  const wb=WISDOM[intent]?.[mood]||WISDOM[intent]?.default||WISDOM.reflecting.default; response+=wb[Math.floor(Math.random()*wb.length)];
  const level=msgCount<6?"low":msgCount<20?"mid":"deep";
  let fq; if(intent==="celebrating"){fq=FUQ.growth[Math.floor(Math.random()*FUQ.growth.length)];}else if(isDeep){fq=FUQ.deep[Math.floor(Math.random()*FUQ.deep.length)];}else if(level==="low"){fq=FUQ.low[Math.floor(Math.random()*FUQ.low.length)];}else if(level==="mid"){const qs=FUQ.mid(profile);fq=qs[Math.floor(Math.random()*qs.length)];}else{fq=FUQ.deep[Math.floor(Math.random()*FUQ.deep.length)];}
  return `${response.trim()}\n\n${fq}`;
};

// ─── MODULE 5 — METACOGNITIVE LAYER ──────────────────────────────────────────
const metacognize = (memory, graph) => {
  const profile=memory.profile, gaps=[], strengths=[];
  if(!profile.name)gaps.push("name"); if(!profile.values?.length)gaps.push("values"); if(!profile.fears?.length)gaps.push("fears"); if(!profile.goals?.length)gaps.push("goals"); if(!profile.decisionStyle)gaps.push("how they make decisions");
  if(profile.values?.length>=2)strengths.push("values"); if(profile.fears?.length>=2)strengths.push("fears"); if(profile.goals?.length>=2)strengths.push("goals"); if(graph.topConcepts?.length>=10)strengths.push("recurring themes");
  const knowledgeScore=Math.min(100,Math.round((strengths.length/4)*100)), canBeWiser=knowledgeScore>=33;
  const updateProfile=(parsed,currentProfile)=>{
    const updated={...currentProfile},lower=parsed.raw.toLowerCase(),tokens=parsed.tokens;
    for(const pat of [/my name is (\w+)/i,/i'm (\w+)/i,/call me (\w+)/i]){const m=parsed.raw.match(pat);if(m&&m[1].length>1&&!STOPWORDS.has(m[1].toLowerCase())){updated.name=m[1];break;}}
    if(["i value","i believe in","important to me","i care about","matters to me"].some(p=>lower.includes(p))){const c=tokens.find(t=>t.length>3&&!updated.values?.includes(t));if(c)updated.values=[...(updated.values||[]),c].slice(-10);}
    if(["i'm afraid","i fear","scared of","worried about","anxiety about","nervous about","dreading"].some(p=>lower.includes(p))){const c=tokens.find(t=>t.length>3&&!updated.fears?.includes(t));if(c)updated.fears=[...(updated.fears||[]),c].slice(-10);}
    if(["i want to","i want","my goal","i hope to","i dream of","i'm trying to","i need to"].some(p=>lower.includes(p))){const c=tokens.find(t=>t.length>3&&!updated.goals?.includes(t));if(c)updated.goals=[...(updated.goals||[]),c].slice(-10);}
    if(!updated.decisionStyle){if(lower.includes("i think")||lower.includes("logically"))updated.decisionStyle="analytical — you tend to think before feeling";else if(lower.includes("i feel")||lower.includes("gut")||lower.includes("intuition"))updated.decisionStyle="intuitive — you trust your gut more than logic";else if(lower.includes("what others")||lower.includes("people think"))updated.decisionStyle="relational — others' opinions shape your choices";}
    if(parsed.mood!=="neutral")updated.emotionalPatterns=[...new Set([...(updated.emotionalPatterns||[]),parsed.mood])].slice(-8);
    if(parsed.concepts.length>0)updated.recurringThemes=[...new Set([...(updated.recurringThemes||[]),...parsed.concepts.slice(0,2)])].slice(-12);
    return updated;
  };
  return {gaps,strengths,knowledgeScore,canBeWiser,updateProfile};
};

// ─── MODULE 6 — WISER SELF ENGINE ────────────────────────────────────────────
const wiserSelf=(parsed,memory,graph,patterns)=>{
  const profile=memory.profile,meta=metacognize(memory,graph);
  if(!meta.canBeWiser)return`I don't yet know you well enough to speak as your wiser self. I need to understand your values, your fears, your goals — the full shape of you. Keep talking to me.\n\nWhat's one thing you've never told anyone?`;
  const parts=[];
  if(profile.name)parts.push(`${profile.name}, let me be honest with you.`); else parts.push("Let me be honest with you.");
  const contradiction=patterns.find(p=>p.type==="contradiction"); if(contradiction)parts.push(contradiction.text);
  if(profile.values?.length)parts.push(`You say you value ${profile.values.slice(0,2).join(" and ")}. But look at your recent choices — are they aligned with that?`);
  const{clusters}=graph; if(clusters.struggles?.length)parts.push(`The word "${clusters.struggles[0]}" keeps appearing in how you talk about your life. You already know what to do about it. You've known for a while.`);
  const mm={fear:"The fear is real. But it's also a story you're telling yourself. What would you do if you trusted yourself the way you trust other people?",sadness:"The sadness is trying to tell you something. Not to bring you down — to bring you home to what matters.",anger:"The anger is information. What has been violated? That's where the real work is.",hope:"That hope you're feeling — it's not naive. It's your clearest self trying to break through. Let it.",confusion:"The confusion isn't the problem. It's the last defense before clarity. You're closer than you think."};
  if(mm[parsed.mood])parts.push(mm[parsed.mood]);
  if(profile.goals?.length)parts.push(`You said you want ${profile.goals[0]}. So: what are you waiting for?`); else parts.push("What would the version of you that you most want to become do right now?");
  return parts.join(" ");
};

// ─── AUTONOMOUS PROMPTS — ECHO initiates ─────────────────────────────────────
const getAutonomousPrompt = (profile, gap, mood) => {
  const name = profile?.name ? `${profile.name}, ` : "";
  const banks = [
    gap > 0 ? `${name}it's been ${gap} day${gap>1?"s":""}. I've been thinking about you. How are you?` : null,
    profile?.goals?.length ? `${name}you mentioned wanting ${profile.goals[0]}. How is that going? Be honest with me.` : null,
    profile?.fears?.length ? `Something I've been wondering — the fear of ${profile.fears[0]}... has it gotten louder or quieter lately?` : null,
    mood==="sadness" ? `${name}I noticed something heavy in our last conversation. I just want to check — are you okay?` : null,
    "What's one thing you're pretending doesn't bother you?",
    "What's been occupying your mind since we last talked?",
    "Is there something you're avoiding right now?",
    "What does your gut say about something you've been overthinking?",
    "When's the last time you felt genuinely like yourself?",
    "What would you do if you knew you couldn't fail?",
    profile?.values?.length ? `You said you value ${profile.values[0]}. Did you honor that today?` : "What matters most to you, right now?",
  ].filter(Boolean);
  return banks[Math.floor(Math.random() * banks.length)];
};

// ─── STORAGE ──────────────────────────────────────────────────────────────────
const openDB=()=>new Promise((res,rej)=>{const r=indexedDB.open("echo_v2",1);r.onupgradeneeded=e=>{const db=e.target.result;if(!db.objectStoreNames.contains("store"))db.createObjectStore("store");};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const dbGet=async(key)=>{const db=await openDB();return new Promise((res,rej)=>{const r=db.transaction("store","readonly").objectStore("store").get(key);r.onsuccess=()=>res(r.result??null);r.onerror=()=>rej(r.error);});};
const dbSet=async(key,val)=>{const db=await openDB();return new Promise((res,rej)=>{const r=db.transaction("store","readwrite").objectStore("store").put(val,key);r.onsuccess=()=>res();r.onerror=()=>rej(r.error);});};
const loadMem=async()=>{try{const r=await dbGet("echo_mem");return r?JSON.parse(r):null;}catch{return null;}};
const saveMem=async(m)=>{try{await dbSet("echo_mem",JSON.stringify(m));}catch{}};
const freshMem=()=>({profile:{name:null,values:[],fears:[],goals:[],emotionalPatterns:[],recurringThemes:[],decisionStyle:null,coreBeliefs:[],blindSpots:[],growthAreas:[]},sessions:[],journals:[],milestones:[],moodLog:[],totalMessages:0,firstMet:new Date().toISOString(),lastSeen:new Date().toISOString()});

// ─── MOOD PALETTES ────────────────────────────────────────────────────────────
const MOODS={
  neutral:  {orb:["#c4a882","#8b6c42","#5c4220"],bg:"#0f0a05",accent:"#c4a882",glow:"rgba(196,168,130,0.35)"},
  joy:      {orb:["#f0c060","#c48820","#7a5010"],bg:"#0d0b04",accent:"#f0c060",glow:"rgba(240,192,96,0.4)"},
  hope:     {orb:["#80c090","#408060","#1a4030"],bg:"#040d07",accent:"#90d0a0",glow:"rgba(128,192,144,0.38)"},
  sadness:  {orb:["#8070a0","#5a4880","#2a2040"],bg:"#080610",accent:"#a090c0",glow:"rgba(160,144,192,0.35)"},
  fear:     {orb:["#c08060","#904030","#501818"],bg:"#0e0705",accent:"#d09070",glow:"rgba(192,128,96,0.4)"},
  anger:    {orb:["#c06040","#902020","#500808"],bg:"#0e0504",accent:"#d08070",glow:"rgba(192,96,80,0.4)"},
  love:     {orb:["#c08090","#904060","#501828"],bg:"#0e0508",accent:"#d090a0",glow:"rgba(192,128,144,0.38)"},
  confusion:{orb:["#909090","#606060","#303030"],bg:"#080808",accent:"#b0b0b0",glow:"rgba(144,144,144,0.3)"},
  shame:    {orb:["#806848","#604830","#402018"],bg:"#0a0805",accent:"#a08060",glow:"rgba(128,104,72,0.3)"},
};

// ═══════════════════════════════════════════════════════════════════════════════
// VOICE ENGINE
// ═══════════════════════════════════════════════════════════════════════════════
function useVoice() {
  const synth = useRef(null);
  const recog = useRef(null);
  const [isSpeaking,  setIsSpeaking]  = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript,  setTranscript]  = useState("");
  const [voiceOn,     setVoiceOn]     = useState(true);

  useEffect(() => {
    synth.current = window.speechSynthesis;
    const saved = localStorage.getItem("echo_voice_v2");
    if (saved !== null) setVoiceOn(saved === "true");
    // Pre-load voices
    if (synth.current?.onvoiceschanged !== undefined) synth.current.onvoiceschanged = () => {};
  }, []);

  const getBestVoice = useCallback(() => {
    const voices = synth.current?.getVoices() || [];
    const names = ["Samantha","Karen","Moira","Fiona","Ava","Allison","Susan","Helena","Google UK English Female","Microsoft Aria Online","Microsoft Zira Desktop"];
    for (const n of names) { const v = voices.find(v => v.name.includes(n)); if (v) return v; }
    return voices.find(v=>v.lang.startsWith("en")&&v.name.toLowerCase().includes("female")) || voices.find(v=>v.lang.startsWith("en")) || voices[0] || null;
  }, []);

  const speak = useCallback((text, onEnd) => {
    if (!voiceOn || !synth.current) return;
    synth.current.cancel();
    const clean = text.replace(/[✦◎◌◈◉*#_▶]/g,"").replace(/\n+/g,". ").replace(/\.{2,}/g,".").trim();
    const utt = new SpeechSynthesisUtterance(clean);
    utt.voice = getBestVoice();
    utt.rate = 0.88; utt.pitch = 1.05; utt.volume = 0.92;
    utt.onstart = () => setIsSpeaking(true);
    utt.onend = () => { setIsSpeaking(false); onEnd?.(); };
    utt.onerror = () => setIsSpeaking(false);
    setTimeout(() => synth.current?.speak(utt), 150);
  }, [voiceOn, getBestVoice]);

  const stopSpeaking = useCallback(() => { synth.current?.cancel(); setIsSpeaking(false); }, []);

  const startListening = useCallback((onResult) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return false;
    stopSpeaking();
    const r = new SR();
    r.lang="en-US"; r.continuous=false; r.interimResults=true; r.maxAlternatives=1;
    r.onstart = () => setIsListening(true);
    r.onresult = e => { const t=Array.from(e.results).map(r=>r[0].transcript).join(""); setTranscript(t); if(e.results[e.results.length-1].isFinal){onResult(t);setTranscript("");} };
    r.onerror = () => { setIsListening(false); setTranscript(""); };
    r.onend = () => setIsListening(false);
    recog.current = r; r.start(); return true;
  }, [stopSpeaking]);

  const stopListening = useCallback(() => { recog.current?.stop(); setIsListening(false); setTranscript(""); }, []);

  const toggleVoice = useCallback(() => {
    const next = !voiceOn; setVoiceOn(next); localStorage.setItem("echo_voice_v2", String(next));
    if (!next) stopSpeaking();
  }, [voiceOn, stopSpeaking]);

  return { speak, stopSpeaking, startListening, stopListening, isSpeaking, isListening, transcript, voiceOn, toggleVoice };
}

// ═══════════════════════════════════════════════════════════════════════════════
// BREATHING ORB
// ═══════════════════════════════════════════════════════════════════════════════
function BreathingOrb({mood,listening,thinking,speaking,size=120}) {
  const canvasRef=useRef(null), animRef=useRef(null), t=useRef(0);
  const palette=MOODS[mood]||MOODS.neutral;
  useEffect(()=>{
    const canvas=canvasRef.current; if(!canvas)return;
    const ctx=canvas.getContext("2d"), dpr=window.devicePixelRatio||1;
    canvas.width=size*dpr; canvas.height=size*dpr; ctx.scale(dpr,dpr);
    const cx=size/2,cy=size/2;
    const draw=()=>{
      ctx.clearRect(0,0,size,size);
      const spd=speaking?0.06:thinking?0.05:listening?0.03:0.014;
      const amp=speaking?0.12:thinking?0.11:listening?0.07:0.04;
      const scale=1+Math.sin(t.current*spd*60)*amp, r=size*0.38*scale;
      for(let i=3;i>=1;i--){const gr=ctx.createRadialGradient(cx,cy,r*0.5,cx,cy,r*(1+i*0.28));gr.addColorStop(0,palette.glow.replace(/[\d.]+\)$/,`${0.10/i})`));gr.addColorStop(1,"transparent");ctx.beginPath();ctx.arc(cx,cy,r*(1+i*0.28),0,Math.PI*2);ctx.fillStyle=gr;ctx.fill();}
      const wob=speaking?0.1:thinking?0.09:listening?0.05:0.026;
      ctx.save();ctx.translate(cx,cy);ctx.beginPath();
      for(let i=0;i<=8;i++){const angle=(i/8)*Math.PI*2,noise=1+Math.sin(t.current*0.022*60+i*1.4)*wob+Math.cos(t.current*0.013*60+i*2.2)*wob*0.5,px=Math.cos(angle)*r*noise,py=Math.sin(angle)*r*noise;i===0?ctx.moveTo(px,py):ctx.lineTo(px,py);}
      ctx.closePath();
      const g=ctx.createRadialGradient(-r*0.2,-r*0.25,0,0,0,r*1.1);g.addColorStop(0,palette.orb[0]);g.addColorStop(0.55,palette.orb[1]);g.addColorStop(1,palette.orb[2]);
      ctx.fillStyle=g;ctx.shadowBlur=speaking?42:28;ctx.shadowColor=palette.glow;ctx.fill();
      const sh=ctx.createRadialGradient(-r*0.3,-r*0.35,0,-r*0.1,-r*0.1,r*0.6);sh.addColorStop(0,`rgba(255,255,255,${0.14+Math.sin(t.current*0.03*60)*0.05})`);sh.addColorStop(1,"transparent");ctx.fillStyle=sh;ctx.fill();ctx.restore();
      if(listening||speaking){for(let i=0;i<3;i++){const rr=r*(1.2+i*0.22+((t.current*0.018*60+i*18)%18)/18*0.7),ra=0.15*(1-((t.current*0.018*60+i*18)%18)/18);ctx.beginPath();ctx.arc(cx,cy,rr,0,Math.PI*2);ctx.strokeStyle=`${palette.accent}${Math.round(ra*255).toString(16).padStart(2,"0")}`;ctx.lineWidth=1;ctx.stroke();}}
      if(thinking||speaking){const np=speaking?8:6;for(let i=0;i<np;i++){const angle=(i/np)*Math.PI*2+t.current*0.022*60,dist=r*(1.38+Math.sin(t.current*0.04*60+i)*0.14),px=cx+Math.cos(angle)*dist,py=cy+Math.sin(angle)*dist;ctx.beginPath();ctx.arc(px,py,2+Math.sin(t.current*0.05*60+i*1.5),0,Math.PI*2);ctx.fillStyle=`${palette.accent}${speaking?"ee":"bb"}`;ctx.shadowBlur=10;ctx.shadowColor=palette.glow;ctx.fill();}}
      if(speaking){const bc=5;for(let i=0;i<bc;i++){const bh=(0.3+Math.abs(Math.sin(t.current*0.08*60+i*0.9))*0.7)*r*0.45,bx=cx-(bc/2)*7+i*7;ctx.fillStyle=`${palette.accent}99`;ctx.beginPath();ctx.roundRect?ctx.roundRect(bx,cy-bh/2,4,bh,2):ctx.fillRect(bx,cy-bh/2,4,bh);ctx.fill();}}
      t.current++; animRef.current=requestAnimationFrame(draw);
    };
    draw(); return()=>cancelAnimationFrame(animRef.current);
  },[mood,listening,thinking,speaking,size]);
  return <canvas ref={canvasRef} style={{width:size,height:size,filter:"blur(0.2px)"}} />;
}

// ─── MEMORY WHISPERS ─────────────────────────────────────────────────────────
function MemoryWhispers({memory,mood}){
  const palette=MOODS[mood]||MOODS.neutral,profile=memory?.profile||{};
  const items=[...(profile.values||[]).slice(-3),...(profile.recurringThemes||[]).slice(-3),...(memory?.milestones||[]).slice(-2)].filter(Boolean).slice(0,7);
  if(!items.length)return null;
  return <div style={{position:"fixed",inset:0,pointerEvents:"none",zIndex:1,overflow:"hidden"}}>{items.map((item,i)=><div key={i} style={{position:"absolute",left:`${8+(i*37+11)%76}%`,top:`${10+(i*29+9)%76}%`,fontSize:9+(i%3),color:palette.accent,opacity:0,maxWidth:110,lineHeight:1.5,textAlign:"center",fontFamily:"'Palatino Linotype',Georgia,serif",fontStyle:"italic",animation:`whisper ${14+i*2.5}s ${i*2.2}s ease-in-out infinite`,filter:"blur(0.4px)",letterSpacing:"0.03em"}}>{item}</div>)}</div>;
}

// ─── VOICE STATUS BAR ────────────────────────────────────────────────────────
function VoiceBar({isSpeaking,isListening,transcript,accent}){
  if(!isSpeaking&&!isListening)return null;
  return(
    <div style={{position:"fixed",bottom:80,left:"50%",transform:"translateX(-50%)",zIndex:200,display:"flex",alignItems:"center",gap:10,background:"rgba(0,0,0,0.88)",border:`1px solid ${accent}44`,borderRadius:30,padding:"8px 18px",backdropFilter:"blur(20px)",animation:"fadeUp 0.3s ease forwards",whiteSpace:"nowrap"}}>
      <div style={{display:"flex",gap:3,alignItems:"center",height:18}}>
        {[0,1,2,3,4].map(i=><div key={i} style={{width:3,background:accent,borderRadius:2,animation:`sb 0.6s ${i*0.1}s ease-in-out infinite alternate`,minHeight:4}}/>)}
      </div>
      <div style={{fontSize:10,color:accent,letterSpacing:"0.1em",fontFamily:"'Gill Sans',sans-serif",maxWidth:200,overflow:"hidden",textOverflow:"ellipsis"}}>
        {isSpeaking?"ECHO IS SPEAKING":transcript||"LISTENING..."}
      </div>
      <style>{`@keyframes sb{from{height:4px}to{height:14px}}`}</style>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════════════════════
const daysSince=(iso)=>iso?Math.floor((Date.now()-new Date(iso))/86400000):0;
const fmtTime=(d)=>d?.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
const serif="'Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif";
const sans ="'Gill Sans','Gill Sans MT',Calibri,'Trebuchet MS',sans-serif";

export default function Echo(){
  const [mem,setMem]=useState(null);
  const [booting,setBooting]=useState(true);
  const [screen,setScreen]=useState("splash");
  const [chatMsgs,setChatMsgs]=useState([]);
  const [wiserMsgs,setWiserMsgs]=useState([]);
  const [input,setInput]=useState("");
  const [journalText,setJournalText]=useState("");
  const [journalReply,setJournalReply]=useState(null);
  const [journalDone,setJournalDone]=useState(false);
  const [mood,setMood]=useState("neutral");
  const [listening,setListening]=useState(false);
  const [thinking,setThinking]=useState(false);
  const [navOpen,setNavOpen]=useState(false);
  const [patterns,setPatterns]=useState([]);
  const chatBottom=useRef(null),wiserBottom=useRef(null),inputRef=useRef(null);
  const booted=useRef(false),memRef=useRef(null),autoTimer=useRef(null);
  const palette=MOODS[mood]||MOODS.neutral;
  const voice=useVoice();

  // Boot
  useEffect(()=>{(async()=>{let m=await loadMem();if(!m)m=freshMem();["coreBeliefs","blindSpots","growthAreas"].forEach(k=>{if(!m.profile[k])m.profile[k]=[];});if(!m.moodLog)m.moodLog=[];memRef.current=m;setMem(m);setBooting(false);})();},[]);
  useEffect(()=>{if(!booting&&!booted.current){booted.current=true;setTimeout(()=>{setScreen("home");bootChat();},1600);}},[booting]);
  useEffect(()=>{chatBottom.current?.scrollIntoView({behavior:"smooth"});},[chatMsgs,thinking]);
  useEffect(()=>{wiserBottom.current?.scrollIntoView({behavior:"smooth"});},[wiserMsgs,thinking]);

  // Autonomous ECHO — speaks up after idle
  useEffect(()=>{
    if(screen!=="home"||!memRef.current){clearTimeout(autoTimer.current);return;}
    const m=memRef.current;
    autoTimer.current=setTimeout(()=>{
      const prompt=getAutonomousPrompt(m.profile,daysSince(m.lastSeen),mood);
      if(prompt){
        const msg={role:"assistant",content:prompt,ts:new Date(),autonomous:true};
        setChatMsgs(prev=>prev.length===0?[msg]:[...prev,msg]);
        voice.speak(prompt);
      }
    },42000);
    return()=>clearTimeout(autoTimer.current);
  },[screen,mood]);

  const engineProcess=useCallback((userText,history,isWiser=false)=>{
    const m=memRef.current,parsed=parseInput(userText),graph=buildKnowledgeGraph(history),meta=metacognize(m,graph),allPatterns=reasonPatterns(m,graph);
    const updatedProfile=meta.updateProfile(parsed,m.profile);
    const newMoodLog=[...(m.moodLog||[]),{date:new Date().toISOString(),mood:parsed.mood}].slice(-60);
    const newMem={...m,profile:updatedProfile,moodLog:newMoodLog,totalMessages:(m.totalMessages||0)+2,lastSeen:new Date().toISOString()};
    memRef.current=newMem;setMem({...newMem});saveMem(newMem);setPatterns(allPatterns);
    if(parsed.mood!=="neutral")setMood(parsed.mood);
    return isWiser?wiserSelf(parsed,newMem,graph,allPatterns):constructResponse(parsed,newMem,graph,history);
  },[mood]);

  const bootChat=()=>{
    const m=memRef.current,isFirst=(m.totalMessages||0)===0,gap=daysSince(m.lastSeen);
    let openMsg="";
    if(isFirst)openMsg="I'm ECHO. I'm not here to give you answers — I'm here to help you find your own. The more you share with me, the more clearly I'll be able to reflect you back to yourself.\n\nSo — what brought you here today?";
    else if(gap>1)openMsg=`You've been away for ${gap} days. ${m.profile.name?m.profile.name+", ":""}I've been here.\n\nWhat's changed?`;
    else{const r=["I'm here. What's on your mind?",`${m.profile.name?m.profile.name+" — ":""}pick up where we left off, or start somewhere new.`,"I'm listening."];openMsg=r[Math.floor(Math.random()*r.length)];}
    setChatMsgs([{role:"assistant",content:openMsg,ts:new Date()}]);
    setTimeout(()=>voice.speak(openMsg),1800);
  };

  const sendMsg=(isWiser=false)=>{
    const text=input.trim();if(!text||thinking)return;
    voice.stopSpeaking();
    const userMsg={role:"user",content:text,ts:new Date()};
    const setter=isWiser?setWiserMsgs:setChatMsgs,current=isWiser?wiserMsgs:chatMsgs;
    const newHist=[...current,userMsg];setter(newHist);setInput("");setListening(false);setThinking(true);
    setTimeout(()=>{
      const response=engineProcess(text,newHist,isWiser);
      setter(prev=>[...prev,{role:"assistant",content:response,ts:new Date()}]);
      setThinking(false);voice.speak(response);
      setTimeout(()=>inputRef.current?.focus(),80);
    },600+Math.random()*900);
  };

  const handleMic=(isWiser=false)=>{
    if(voice.isListening){voice.stopListening();return;}
    const ok=voice.startListening(transcript=>{
      if(!transcript.trim())return;
      voice.stopSpeaking();
      const userMsg={role:"user",content:transcript,ts:new Date()};
      const setter=isWiser?setWiserMsgs:setChatMsgs,current=isWiser?wiserMsgs:chatMsgs;
      const newHist=[...current,userMsg];setter(newHist);setInput("");setListening(false);setThinking(true);
      setTimeout(()=>{
        const response=engineProcess(transcript,newHist,isWiser);
        setter(prev=>[...prev,{role:"assistant",content:response,ts:new Date()}]);
        setThinking(false);voice.speak(response);
      },600+Math.random()*900);
    });
    if(!ok)alert("Voice input requires Chrome or Safari.");
  };

  const startWiser=()=>{
    if(wiserMsgs.length>0)return;setThinking(true);
    setTimeout(()=>{
      const m=memRef.current,meta=metacognize(m,buildKnowledgeGraph(chatMsgs));
      const opener=meta.canBeWiser?`${m.profile.name?m.profile.name+", ":""}I know you. Maybe better than you know yourself right now. I've been listening.\n\nAsk me anything. Or just let me speak.`:"I don't yet know you well enough to speak as your wiser self. Keep talking to me — every word teaches me who you are.\n\nWhat's one thing you've never told anyone?";
      setWiserMsgs([{role:"assistant",content:opener,ts:new Date()}]);setThinking(false);voice.speak(opener);
    },1000);
  };

  const submitJournal=()=>{
    if(!journalText.trim()||thinking)return;setThinking(true);
    setTimeout(()=>{
      const parsed=parseInput(journalText),m=memRef.current,graph=buildKnowledgeGraph(chatMsgs),meta=metacognize(m,graph);
      const updatedProfile=meta.updateProfile(parsed,m.profile),newMoodLog=[...(m.moodLog||[]),{date:new Date().toISOString(),mood:parsed.mood}].slice(-60);
      const newMem={...m,profile:updatedProfile,moodLog:newMoodLog,journals:[...(m.journals||[]),{date:new Date().toISOString(),words:journalText.split(" ").length}].slice(-100),lastSeen:new Date().toISOString()};
      memRef.current=newMem;setMem({...newMem});saveMem(newMem);if(parsed.mood!=="neutral")setMood(parsed.mood);
      const replies=["I read every word. Something in what you wrote shifts the picture I have of you — I understand you a little more clearly now.",`There's ${parsed.mood!=="neutral"?`a ${parsed.mood} quality`:"something honest"} in what you wrote. I noticed it. I'll carry it.`,"What you wrote — I heard it. Not just the words. The thing underneath them.","Thank you for trusting me with this. I won't forget it."];
      const reply=replies[Math.floor(Math.random()*replies.length)];setJournalReply(reply);setJournalDone(true);setThinking(false);voice.speak(reply);
    },1200);
  };

  const saveSession=()=>{
    if(chatMsgs.length<2)return;
    const summary=`${chatMsgs.filter(m=>m.role==="user").length} exchanges · mood: ${mood}`;
    const m=memRef.current,newMem={...m,sessions:[...m.sessions,{date:new Date().toISOString(),summary,messageCount:chatMsgs.length}].slice(-50)};
    memRef.current=newMem;setMem({...newMem});saveMem(newMem);
  };

  const goTo=(s)=>{setNavOpen(false);voice.stopSpeaking();if(screen==="chat")saveSession();if(s==="wiser"&&wiserMsgs.length===0){setScreen(s);setTimeout(startWiser,100);return;}if(s==="journal"){setJournalDone(false);setJournalText("");setJournalReply(null);}setScreen(s);};
  const handleKey=(e)=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMsg(screen==="wiser");}};
  const p=mem?.profile||freshMem().profile,graph=buildKnowledgeGraph(chatMsgs),meta=metacognize(mem||freshMem(),graph);

  // ─── SPLASH ───────────────────────────────────────────────────────────────
  if(screen==="splash"||booting)return(
    <div style={{minHeight:"100svh",background:"#0f0a05",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",fontFamily:serif,overflow:"hidden"}}>
      <div style={{position:"fixed",inset:0,background:"radial-gradient(ellipse 80% 60% at 50% 40%, rgba(196,168,130,0.08) 0%, transparent 60%)"}}/>
      <div style={{position:"relative",zIndex:2,display:"flex",flexDirection:"column",alignItems:"center",gap:28}}>
        <div style={{animation:"splashOrb 1s ease forwards",opacity:0}}><BreathingOrb mood="neutral" size={140}/></div>
        <div style={{textAlign:"center",animation:"splashText 1.2s 0.5s ease forwards",opacity:0}}>
          <div style={{fontSize:40,letterSpacing:"0.25em",color:"#c4a882",fontWeight:400}}>ECHO</div>
          <div style={{fontSize:12,color:"rgba(196,168,130,0.45)",letterSpacing:"0.15em",marginTop:6}}>your wiser self, becoming</div>
        </div>
        <div style={{animation:"splashText 1s 1.1s ease forwards",opacity:0,display:"flex",flexDirection:"column",alignItems:"center",gap:6}}>
          <div style={{width:1,height:32,background:"linear-gradient(180deg, rgba(196,168,130,0.4) 0%, transparent 100%)"}}/>
          <div style={{fontSize:9,color:"rgba(196,168,130,0.3)",letterSpacing:"0.2em",fontFamily:sans}}>SPEAKS · LISTENS · REMEMBERS YOU</div>
        </div>
      </div>
      <style>{`@keyframes splashOrb{from{opacity:0;transform:scale(0.6)}to{opacity:1;transform:scale(1)}} @keyframes splashText{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </div>
  );

  // ─── HOME ─────────────────────────────────────────────────────────────────
  if(screen==="home")return(
    <div style={{minHeight:"100svh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"space-between",fontFamily:serif,overflow:"hidden",background:palette.bg,transition:"background 3s ease"}}>
      <div style={{position:"fixed",inset:0,background:`radial-gradient(ellipse 70% 50% at 30% 20%, ${palette.glow.replace("0.35","0.1")} 0%, transparent 60%), radial-gradient(ellipse 50% 70% at 75% 80%, ${palette.glow.replace("0.35","0.07")} 0%, transparent 60%)`,transition:"background 3s ease",pointerEvents:"none"}}/>
      <MemoryWhispers memory={mem} mood={mood}/>
      <VoiceBar isSpeaking={voice.isSpeaking} isListening={voice.isListening} transcript={voice.transcript} accent={palette.accent}/>

      <div style={{position:"relative",zIndex:10,width:"100%",padding:"env(safe-area-inset-top,22px) 22px 10px",display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
        <div>
          <div style={{fontSize:8,color:palette.accent,opacity:0.55,letterSpacing:"0.14em",fontFamily:sans}}>{mem?.sessions?.length||0} SESSIONS · {daysSince(mem?.firstMet)} DAYS</div>
          <div style={{fontSize:8,color:palette.accent,opacity:0.3,letterSpacing:"0.1em",marginTop:2,fontFamily:sans}}>OFFLINE · PRIVATE · SPEAKS TO YOU</div>
        </div>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <button onClick={voice.toggleVoice} style={{background:"transparent",border:`1px solid ${palette.accent}33`,borderRadius:20,padding:"6px 10px",color:voice.voiceOn?palette.accent:"rgba(255,255,255,0.2)",fontSize:14,cursor:"pointer",transition:"all 0.2s"}} title={voice.voiceOn?"Mute":"Unmute"}>{voice.voiceOn?"🔊":"🔇"}</button>
          <button onClick={()=>setNavOpen(true)} style={{background:"transparent",border:`1px solid ${palette.accent}33`,borderRadius:20,padding:"6px 14px",color:palette.accent,fontSize:8,letterSpacing:"0.12em",cursor:"pointer",fontFamily:sans}}>MENU</button>
        </div>
      </div>

      <div style={{position:"relative",zIndex:5,display:"flex",flexDirection:"column",alignItems:"center",gap:20,flex:1,justifyContent:"center"}}>
        <div style={{fontSize:9,color:palette.accent,opacity:0.4,letterSpacing:"0.2em",textAlign:"center",marginBottom:8,fontFamily:sans,animation:"fadeUp 1s ease forwards"}}>
          {voice.isSpeaking?"ECHO IS SPEAKING":thinking?"ECHO IS THINKING...":voice.isListening?"ECHO IS LISTENING":"ECHO"}
        </div>
        <button onClick={()=>{if(voice.isSpeaking)voice.stopSpeaking();else goTo("chat");}} style={{background:"transparent",border:"none",cursor:"pointer",padding:0,animation:"fadeUp 1s 0.2s ease forwards",opacity:0}}>
          <BreathingOrb mood={mood} listening={voice.isListening} thinking={thinking} speaking={voice.isSpeaking} size={164}/>
        </button>
        <div style={{fontSize:10,color:palette.accent,opacity:0.3,letterSpacing:"0.1em",fontFamily:sans,animation:"fadeUp 1s 0.4s ease forwards",opacity:0}}>
          {voice.isSpeaking?"tap orb to stop":"tap orb to talk"}
        </div>
        {chatMsgs.length>0&&chatMsgs[chatMsgs.length-1].autonomous&&(
          <div onClick={()=>goTo("chat")} style={{maxWidth:270,textAlign:"center",animation:"fadeUp 0.6s ease forwards",marginTop:8,cursor:"pointer",padding:"12px 16px",background:`${palette.accent}0a`,border:`1px solid ${palette.accent}22`,borderRadius:12}}>
            <div style={{fontSize:9,color:palette.accent,letterSpacing:"0.12em",fontFamily:sans,marginBottom:5}}>ECHO IS THINKING OF YOU</div>
            <div style={{fontSize:12,color:"rgba(232,224,210,0.55)",lineHeight:1.8,fontStyle:"italic"}}>"{chatMsgs[chatMsgs.length-1].content.slice(0,72)}{chatMsgs[chatMsgs.length-1].content.length>72?"...":""}"</div>
          </div>
        )}
      </div>

      <div style={{position:"relative",zIndex:10,width:"100%",padding:"0 18px 24px"}}>
        <div style={{display:"flex",gap:8,animation:"fadeUp 1s 0.8s ease forwards",opacity:0}}>
          {[{icon:"✦",label:"WISER",s:"wiser",hi:meta.canBeWiser},{icon:"◎",label:"CHAT",s:"chat",hi:false},{icon:"✎",label:"JOURNAL",s:"journal",hi:false},{icon:"◈",label:"SELF",s:"self",hi:false}].map(({icon,label,s,hi})=>(
            <button key={s} onClick={()=>goTo(s)} style={{flex:1,padding:"12px 4px",background:hi?`${palette.accent}18`:"rgba(255,255,255,0.03)",border:`1px solid ${hi?palette.accent+"44":"rgba(255,255,255,0.06)"}`,borderRadius:14,color:hi?palette.accent:"rgba(255,255,255,0.4)",cursor:"pointer",fontFamily:sans,display:"flex",flexDirection:"column",alignItems:"center",gap:4,transition:"all 0.3s"}}>
              <div style={{fontSize:17}}>{icon}</div>
              <div style={{fontSize:7,letterSpacing:"0.1em"}}>{label}</div>
            </button>
          ))}
        </div>
      </div>

      {navOpen&&(
        <div style={{position:"fixed",inset:0,zIndex:100}}>
          <div onClick={()=>setNavOpen(false)} style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.65)",backdropFilter:"blur(6px)"}}/>
          <div style={{position:"absolute",right:0,top:0,bottom:0,width:"72%",maxWidth:260,background:palette.bg,borderLeft:`1px solid ${palette.accent}20`,padding:"env(safe-area-inset-top,28px) 0 28px",display:"flex",flexDirection:"column",animation:"slideIn 0.28s ease forwards"}}>
            <div style={{padding:"0 22px 20px",borderBottom:`1px solid rgba(255,255,255,0.05)`,marginBottom:6}}>
              <div style={{fontSize:20,color:palette.accent,letterSpacing:"0.2em"}}>ECHO</div>
              <div style={{fontSize:8,color:"rgba(255,255,255,0.2)",marginTop:3,letterSpacing:"0.08em",fontFamily:sans}}>speaks · listens · becomes you</div>
            </div>
            {[{label:"Home",icon:"⌂",s:"home"},{label:"Chat with ECHO",icon:"◎",s:"chat"},{label:"Wiser You",icon:"✦",s:"wiser",badge:meta.canBeWiser?"ACTIVE":null},{label:"Journal",icon:"✎",s:"journal"},{label:"Patterns",icon:"◈",s:"patterns"},{label:"Your Self",icon:"◉",s:"self"},{label:"Journey",icon:"◌",s:"journey"}].map(({label,icon,s,badge})=>(
              <button key={s} onClick={()=>goTo(s)} style={{width:"100%",padding:"13px 22px",background:"transparent",border:"none",color:screen===s?palette.accent:"rgba(255,255,255,0.5)",cursor:"pointer",textAlign:"left",display:"flex",alignItems:"center",gap:12,fontFamily:serif,fontSize:13,borderLeft:screen===s?`2px solid ${palette.accent}`:"2px solid transparent",transition:"all 0.2s"}}>
                <span style={{fontSize:15,opacity:0.65}}>{icon}</span><span>{label}</span>
                {badge&&<span style={{marginLeft:"auto",fontSize:7,color:palette.accent,border:`1px solid ${palette.accent}44`,borderRadius:10,padding:"2px 8px",letterSpacing:"0.1em",fontFamily:sans}}>{badge}</span>}
              </button>
            ))}
            <div style={{marginTop:"auto",padding:"16px 22px 0",borderTop:`1px solid rgba(255,255,255,0.05)`}}>
              <button onClick={voice.toggleVoice} style={{width:"100%",padding:"10px",background:`${palette.accent}0a`,border:`1px solid ${palette.accent}22`,borderRadius:10,color:palette.accent,cursor:"pointer",fontSize:10,letterSpacing:"0.1em",fontFamily:sans,display:"flex",alignItems:"center",gap:8,justifyContent:"center"}}>
                {voice.voiceOn?"🔊 VOICE ON — TAP TO MUTE":"🔇 VOICE OFF — TAP TO UNMUTE"}
              </button>
              <div style={{fontSize:8,color:"rgba(255,255,255,0.15)",lineHeight:1.8,fontFamily:sans,marginTop:10}}>ECHO ENGINE v2.0<br/>No external AI · Speaks & listens<br/>All data stays on your device</div>
            </div>
          </div>
        </div>
      )}
      <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}} @keyframes slideIn{from{transform:translateX(100%)}to{transform:translateX(0)}} @keyframes whisper{0%{opacity:0;transform:translateY(0)}20%{opacity:0.18}80%{opacity:0.18}100%{opacity:0;transform:translateY(-22px)}}`}</style>
    </div>
  );

  // ─── CHAT / WISER ─────────────────────────────────────────────────────────
  if(screen==="chat"||screen==="wiser"){
    const isWiser=screen==="wiser",msgs=isWiser?wiserMsgs:chatMsgs,bottomRef=isWiser?wiserBottom:chatBottom;
    return(
      <div style={{minHeight:"100svh",display:"flex",flexDirection:"column",fontFamily:serif,background:palette.bg,transition:"background 3s ease",overflow:"hidden"}}>
        <div style={{position:"fixed",inset:0,background:`radial-gradient(ellipse 70% 50% at 30% 20%, ${palette.glow.replace("0.35","0.09")} 0%, transparent 60%)`,pointerEvents:"none",transition:"background 3s ease"}}/>
        <MemoryWhispers memory={mem} mood={mood}/>
        <VoiceBar isSpeaking={voice.isSpeaking} isListening={voice.isListening} transcript={voice.transcript} accent={palette.accent}/>

        <div style={{position:"relative",zIndex:10,padding:"env(safe-area-inset-top,14px) 18px 10px",display:"flex",alignItems:"center",gap:12,background:`${palette.bg}dd`,backdropFilter:"blur(16px)",borderBottom:`1px solid ${palette.accent}15`}}>
          <button onClick={()=>goTo("home")} style={{background:"transparent",border:"none",color:palette.accent,opacity:0.55,cursor:"pointer",fontSize:22,lineHeight:1,padding:"0 4px"}}>‹</button>
          <BreathingOrb mood={mood} listening={voice.isListening} thinking={thinking} speaking={voice.isSpeaking} size={34}/>
          <div>
            <div style={{fontSize:12,color:palette.accent,letterSpacing:"0.12em"}}>{isWiser?"YOUR WISER SELF":"ECHO"}</div>
            <div style={{fontSize:8,color:palette.accent,opacity:0.35,letterSpacing:"0.08em",fontFamily:sans}}>{voice.isSpeaking?"speaking...":thinking?"thinking...":voice.isListening?"listening...":isWiser?"speaking with clarity":"here with you"}</div>
          </div>
          {/* Replay button */}
          <button onClick={()=>{const last=msgs[msgs.length-1];if(last?.role==="assistant")voice.speak(last.content);}} style={{marginLeft:"auto",background:"transparent",border:"none",color:palette.accent,opacity:0.35,cursor:"pointer",fontSize:16,padding:"4px 6px"}} title="Replay last message">🔊</button>
          {isWiser&&<div style={{fontSize:7,color:palette.accent,border:`1px solid ${palette.accent}33`,borderRadius:10,padding:"3px 9px",letterSpacing:"0.1em",fontFamily:sans}}>✦ WISER</div>}
        </div>

        <div style={{flex:1,overflowY:"auto",padding:"18px 18px 0",position:"relative",zIndex:5,scrollbarWidth:"none"}}>
          <div style={{maxWidth:540,margin:"0 auto"}}>
            {msgs.map((msg,i)=>(
              <div key={i} style={{marginBottom:22,display:"flex",flexDirection:"column",alignItems:msg.role==="user"?"flex-end":"flex-start",animation:"fadeUp 0.4s ease forwards"}}>
                {msg.role==="assistant"&&(
                  <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:7}}>
                    <BreathingOrb mood={mood} size={18}/>
                    <div style={{fontSize:7,color:palette.accent,opacity:0.38,letterSpacing:"0.1em",fontFamily:sans}}>{isWiser?"WISER SELF":"ECHO"} · {fmtTime(msg.ts)}</div>
                    <button onClick={()=>voice.speak(msg.content)} style={{background:"transparent",border:"none",color:palette.accent,opacity:0.25,cursor:"pointer",fontSize:11,padding:"0 3px"}} title="Listen">▶</button>
                  </div>
                )}
                <div style={{maxWidth:"85%",padding:msg.role==="user"?"11px 16px":"0 0 0 25px",background:msg.role==="user"?`${palette.accent}10`:"transparent",border:msg.role==="user"?`1px solid ${palette.accent}16`:"none",borderLeft:msg.role==="assistant"?`2px solid ${palette.accent}${isWiser?"55":"26"}`:undefined,borderRadius:msg.role==="user"?"16px 16px 3px 16px":0,fontSize:15,lineHeight:1.85,color:"rgba(232,224,210,0.88)",fontStyle:msg.role==="assistant"&&isWiser?"italic":"normal",whiteSpace:"pre-wrap"}}>{msg.content}</div>
                {msg.role==="user"&&<div style={{fontSize:7,color:"rgba(255,255,255,0.16)",marginTop:4,fontFamily:sans}}>{fmtTime(msg.ts)}</div>}
              </div>
            ))}
            {thinking&&(
              <div style={{marginBottom:22,animation:"fadeUp 0.3s ease forwards"}}>
                <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:7}}><BreathingOrb mood={mood} thinking={true} size={18}/><div style={{fontSize:7,color:palette.accent,opacity:0.38,letterSpacing:"0.1em",fontFamily:sans}}>{isWiser?"WISER SELF":"ECHO"}</div></div>
                <div style={{paddingLeft:25,display:"flex",gap:5}}>{[0,1,2].map(i=><div key={i} style={{width:5,height:5,borderRadius:"50%",background:palette.accent,animation:`breathDot 1.4s ${i*0.22}s ease-in-out infinite`,opacity:0.6}}/>)}</div>
              </div>
            )}
            <div ref={bottomRef}/>
          </div>
        </div>

        <div style={{position:"relative",zIndex:10,padding:"10px 18px env(safe-area-inset-bottom,18px)",background:`${palette.bg}ee`,backdropFilter:"blur(16px)",borderTop:`1px solid ${palette.accent}10`}}>
          <div style={{maxWidth:540,margin:"0 auto",display:"flex",alignItems:"flex-end",gap:10}}>
            <button onClick={()=>handleMic(isWiser)} style={{width:42,height:42,borderRadius:"50%",flexShrink:0,border:`1px solid ${voice.isListening?palette.accent:palette.accent+"33"}`,background:voice.isListening?`${palette.accent}22`:"transparent",color:voice.isListening?palette.accent:`${palette.accent}55`,cursor:"pointer",fontSize:18,display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.3s",boxShadow:voice.isListening?`0 0 20px ${palette.glow}`:"none",animation:voice.isListening?"micPulse 1.2s ease-in-out infinite":"none"}}>🎤</button>
            <div style={{flex:1,background:`${palette.accent}08`,border:`1px solid ${palette.accent}18`,borderRadius:20,padding:"10px 15px"}}>
              <textarea ref={inputRef} value={input} onChange={e=>{setInput(e.target.value);setListening(e.target.value.length>0);}} onKeyDown={handleKey} placeholder={isWiser?"Ask your wiser self...":voice.isListening?"Listening...":"Say anything..."} rows={1}
                style={{width:"100%",background:"transparent",border:"none",outline:"none",color:"rgba(232,224,210,0.9)",fontSize:15,lineHeight:1.6,resize:"none",fontFamily:serif,maxHeight:96,overflowY:"auto",display:"block"}}
                onInput={e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,96)+"px";}}/>
            </div>
            <button onClick={()=>sendMsg(isWiser)} disabled={!input.trim()||thinking} style={{width:42,height:42,borderRadius:"50%",border:"none",flexShrink:0,background:input.trim()&&!thinking?`radial-gradient(circle at 35% 35%, ${palette.orb[0]}, ${palette.orb[2]})`:"rgba(255,255,255,0.04)",color:input.trim()&&!thinking?"#0f0a05":"rgba(255,255,255,0.15)",cursor:input.trim()&&!thinking?"pointer":"not-allowed",fontSize:18,display:"flex",alignItems:"center",justifyContent:"center",boxShadow:input.trim()&&!thinking?`0 0 16px ${palette.glow}`:"none",transition:"all 0.3s"}}>↑</button>
          </div>
        </div>
        <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}} @keyframes breathDot{0%,100%{transform:scale(1);opacity:0.3}50%{transform:scale(1.6);opacity:1}} @keyframes micPulse{0%,100%{box-shadow:0 0 8px ${palette.glow}}50%{box-shadow:0 0 28px ${palette.glow}}} @keyframes whisper{0%{opacity:0}20%{opacity:0.16}80%{opacity:0.16}100%{opacity:0;transform:translateY(-22px)}} ::-webkit-scrollbar{display:none} textarea::placeholder{color:rgba(196,168,130,0.22)}`}</style>
      </div>
    );
  }

  // ─── JOURNAL ──────────────────────────────────────────────────────────────
  if(screen==="journal")return(
    <div style={{minHeight:"100svh",display:"flex",flexDirection:"column",fontFamily:serif,background:palette.bg,overflow:"hidden"}}>
      <div style={{position:"fixed",inset:0,background:`radial-gradient(ellipse 70% 50% at 50% 30%, ${palette.glow.replace("0.35","0.08")} 0%, transparent 60%)`,pointerEvents:"none"}}/>
      <div style={{position:"relative",zIndex:10,padding:"env(safe-area-inset-top,14px) 18px 10px",display:"flex",alignItems:"center",gap:12,background:`${palette.bg}dd`,backdropFilter:"blur(16px)",borderBottom:`1px solid ${palette.accent}15`}}>
        <button onClick={()=>goTo("home")} style={{background:"transparent",border:"none",color:palette.accent,opacity:0.55,cursor:"pointer",fontSize:22,padding:"0 4px"}}>‹</button>
        <div><div style={{fontSize:12,color:palette.accent,letterSpacing:"0.12em"}}>PRIVATE JOURNAL</div><div style={{fontSize:8,color:palette.accent,opacity:0.35,fontFamily:sans}}>ECHO reads silently · speaks back to you</div></div>
        <div style={{marginLeft:"auto"}}><BreathingOrb mood={mood} thinking={thinking} size={26}/></div>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"22px 18px env(safe-area-inset-bottom,20px)",position:"relative",zIndex:5,scrollbarWidth:"none"}}>
        <div style={{maxWidth:520,margin:"0 auto"}}>
          {!journalDone?(<>
            <div style={{fontSize:12,color:`${palette.accent}66`,lineHeight:1.85,marginBottom:18,fontStyle:"italic"}}>Write freely. Nothing here is judged. ECHO will read it, learn from it, and speak back to you.</div>
            <textarea value={journalText} onChange={e=>setJournalText(e.target.value)} placeholder="Today I've been thinking about..." style={{width:"100%",minHeight:240,background:`${palette.accent}06`,border:`1px solid ${palette.accent}14`,borderRadius:16,padding:"18px",color:"rgba(232,224,210,0.9)",fontSize:15,lineHeight:1.9,fontFamily:serif,resize:"vertical",outline:"none",boxSizing:"border-box"}}/>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:14}}>
              <div style={{fontSize:8,color:`${palette.accent}44`,fontFamily:sans}}>{journalText.split(" ").filter(Boolean).length} words</div>
              <button onClick={submitJournal} disabled={!journalText.trim()||thinking} style={{background:journalText.trim()&&!thinking?`radial-gradient(circle at 35% 35%, ${palette.orb[0]}, ${palette.orb[2]})`:"rgba(255,255,255,0.04)",border:"none",borderRadius:24,padding:"10px 24px",color:journalText.trim()&&!thinking?"#0f0a05":"rgba(255,255,255,0.18)",fontSize:10,letterSpacing:"0.1em",cursor:journalText.trim()&&!thinking?"pointer":"not-allowed",fontFamily:sans,boxShadow:journalText.trim()&&!thinking?`0 0 14px ${palette.glow}`:"none",transition:"all 0.3s"}}>{thinking?"READING...":"SHARE WITH ECHO"}</button>
            </div>
          </>):(
            <div style={{animation:"fadeUp 0.6s ease forwards"}}>
              <div style={{display:"flex",justifyContent:"center",marginBottom:22}}><BreathingOrb mood={mood} size={56}/></div>
              <div style={{padding:"22px",background:`${palette.accent}08`,border:`1px solid ${palette.accent}18`,borderRadius:16,marginBottom:18}}>
                <div style={{fontSize:8,color:palette.accent,opacity:0.45,letterSpacing:"0.15em",marginBottom:12,fontFamily:sans}}>ECHO READ YOUR ENTRY</div>
                <div style={{fontSize:15,lineHeight:1.9,color:"rgba(232,224,210,0.8)",fontStyle:"italic"}}>{journalReply}</div>
              </div>
              <button onClick={()=>{setJournalDone(false);setJournalText("");setJournalReply(null);}} style={{background:"transparent",border:`1px solid ${palette.accent}30`,borderRadius:24,padding:"9px 22px",color:palette.accent,fontSize:9,letterSpacing:"0.1em",cursor:"pointer",fontFamily:sans}}>WRITE ANOTHER</button>
            </div>
          )}
        </div>
      </div>
      <style>{`@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}} ::-webkit-scrollbar{display:none} textarea::placeholder{color:rgba(196,168,130,0.2)}`}</style>
    </div>
  );

  // ─── SELF / PATTERNS / JOURNEY ────────────────────────────────────────────
  return(
    <div style={{minHeight:"100svh",display:"flex",flexDirection:"column",fontFamily:serif,background:palette.bg,overflow:"hidden"}}>
      <div style={{position:"fixed",inset:0,background:`radial-gradient(ellipse 70% 50% at 50% 30%, ${palette.glow.replace("0.35","0.07")} 0%, transparent 60%)`,pointerEvents:"none"}}/>
      <div style={{position:"relative",zIndex:10,padding:"env(safe-area-inset-top,14px) 18px 10px",display:"flex",alignItems:"center",gap:12,background:`${palette.bg}dd`,backdropFilter:"blur(16px)",borderBottom:`1px solid ${palette.accent}15`}}>
        <button onClick={()=>goTo("home")} style={{background:"transparent",border:"none",color:palette.accent,opacity:0.55,cursor:"pointer",fontSize:22,padding:"0 4px"}}>‹</button>
        <div><div style={{fontSize:12,color:palette.accent,letterSpacing:"0.12em"}}>{{self:"YOUR ECHO SELF",patterns:"PATTERNS",journey:"YOUR JOURNEY"}[screen]}</div></div>
        <div style={{marginLeft:"auto"}}><BreathingOrb mood={mood} size={26}/></div>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"20px 18px env(safe-area-inset-bottom,20px)",position:"relative",zIndex:5,scrollbarWidth:"none"}}>
        <div style={{maxWidth:520,margin:"0 auto"}}>
          {screen==="self"&&(<>
            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:18}}>
              {[["SESSIONS",mem?.sessions?.length||0],["MESSAGES",mem?.totalMessages||0],["DAYS",daysSince(mem?.firstMet)]].map(([l,v])=>(
                <div key={l} style={{padding:"13px 10px",background:`${palette.accent}07`,border:`1px solid ${palette.accent}13`,borderRadius:11,textAlign:"center"}}>
                  <div style={{fontSize:22,color:palette.accent,fontWeight:300}}>{v}</div>
                  <div style={{fontSize:7,color:`${palette.accent}66`,letterSpacing:"0.1em",marginTop:2,fontFamily:sans}}>{l}</div>
                </div>
              ))}
            </div>
            <div style={{marginBottom:14,padding:"13px 16px",background:`${palette.accent}07`,border:`1px solid ${palette.accent}${meta.canBeWiser?"30":"13"}`,borderRadius:11}}>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:7}}>
                <div style={{fontSize:7,color:palette.accent,opacity:0.5,letterSpacing:"0.12em",fontFamily:sans}}>ECHO'S UNDERSTANDING</div>
                <div style={{fontSize:9,color:palette.accent}}>{meta.knowledgeScore}%{meta.canBeWiser?" · ✦":""}</div>
              </div>
              <div style={{height:2,background:"rgba(255,255,255,0.05)",borderRadius:1}}>
                <div style={{height:"100%",width:`${meta.knowledgeScore}%`,background:`linear-gradient(90deg, ${palette.orb[2]}, ${palette.orb[0]})`,borderRadius:1,transition:"width 1s ease"}}/>
              </div>
              <div style={{fontSize:7,color:palette.accent,opacity:0.35,marginTop:8,fontFamily:sans}}>{meta.gaps.length>0?`Still learning: ${meta.gaps.slice(0,3).join(", ")}`:"Deep understanding achieved"}</div>
            </div>
            {[["VALUES","values","#c4a882"],["FEARS","fears","#a882c4"],["GOALS","goals","#82c4a8"],["EMOTIONAL PATTERNS","emotionalPatterns","#c4a082"],["RECURRING THEMES","recurringThemes","#82a8c4"],["DECISION STYLE","decisionStyle","#c482c4"]].map(([label,key,color])=>(
              <div key={key} style={{marginBottom:9,padding:"12px 15px",background:`${color}09`,border:`1px solid ${color}1e`,borderRadius:10}}>
                <div style={{fontSize:7,color,letterSpacing:"0.12em",marginBottom:7,fontFamily:sans}}>{label}</div>
                {key==="decisionStyle"?<div style={{fontSize:12,color:p[key]?"rgba(232,224,210,0.72)":"rgba(255,255,255,0.2)",fontStyle:p[key]?"normal":"italic",lineHeight:1.65}}>{p[key]||"still observing..."}</div>:<div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{p[key]?.length>0?p[key].map((item,i)=><span key={i} style={{fontSize:9,padding:"2px 9px",borderRadius:20,background:`${color}14`,color,border:`1px solid ${color}22`,fontFamily:sans}}>{item}</span>):<span style={{fontSize:10,color:"rgba(255,255,255,0.2)",fontStyle:"italic"}}>still learning...</span>}</div>}
              </div>
            ))}
          </>)}
          {screen==="patterns"&&(<>
            {mem?.moodLog?.length>0&&(
              <div style={{marginBottom:16,padding:"14px 16px",background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.05)",borderRadius:11}}>
                <div style={{fontSize:7,color:"rgba(255,255,255,0.28)",letterSpacing:"0.12em",marginBottom:10,fontFamily:sans}}>MOOD HISTORY</div>
                <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{mem.moodLog.slice(-24).map((m,i)=>{const c=MOODS[m.mood]?.accent||"#888";return<div key={i} title={m.mood} style={{width:9,height:9,borderRadius:"50%",background:c,boxShadow:`0 0 4px ${c}66`}}/>;})}</div>
              </div>
            )}
            {patterns.length>0?patterns.map((pat,i)=>{const tc={growth:"#82c4a8",contradiction:"#c48282",cycle:"#82a8c4",insight:"#c4a882",struggle:"#a882c4"}[pat.type]||palette.accent;return<div key={i} style={{marginBottom:9,padding:"14px 16px",background:`${tc}09`,border:`1px solid ${tc}20`,borderRadius:10}}><div style={{fontSize:7,color:tc,letterSpacing:"0.12em",marginBottom:6,fontFamily:sans}}>{pat.type?.toUpperCase()} · {pat.confidence?.toUpperCase()}</div><div style={{fontSize:13,color:"rgba(232,224,210,0.7)",lineHeight:1.8}}>{pat.text}</div></div>;}):
            <div style={{textAlign:"center",padding:"40px 0",color:"rgba(255,255,255,0.2)",fontSize:13,fontStyle:"italic",lineHeight:2.2}}>Patterns emerge as we talk more.<br/>Keep having honest conversations.</div>}
          </>)}
          {screen==="journey"&&(<>
            {!mem?.sessions?.length?<div style={{textAlign:"center",padding:"46px 0",color:"rgba(255,255,255,0.2)",fontSize:13,fontStyle:"italic",lineHeight:2.2}}>Your story is just beginning.</div>
            :[...(mem?.sessions||[])].reverse().map((s,i)=>(
              <div key={i} style={{marginBottom:9,padding:"14px 16px",background:"rgba(255,255,255,0.02)",border:"1px solid rgba(255,255,255,0.05)",borderRadius:10}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
                  <div style={{fontSize:7,color:palette.accent,opacity:0.4,letterSpacing:"0.1em",fontFamily:sans}}>SESSION {mem.sessions.length-i}</div>
                  <div style={{fontSize:7,color:"rgba(255,255,255,0.2)",fontFamily:sans}}>{new Date(s.date).toLocaleDateString([],{month:"short",day:"numeric"})} · {s.messageCount} msgs</div>
                </div>
                <div style={{fontSize:13,color:"rgba(232,224,210,0.58)",lineHeight:1.75}}>{s.summary}</div>
              </div>
            ))}
          </>)}
        </div>
      </div>
      <style>{`::-webkit-scrollbar{display:none}`}</style>
    </div>
  );
}
