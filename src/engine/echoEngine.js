// ═══════════════════════════════════════════════════
// ECHO ENGINE — Our Own AI. No API. No Internet.
// ═══════════════════════════════════════════════════

// ── MODULE 1: LEXICAL PARSER ─────────────────────────
const EMOTION_LEXICON = {
  joy:      ['happy','excited','great','wonderful','love','amazing','joyful','grateful','thrilled','delighted','proud','blessed','fantastic'],
  sadness:  ['sad','down','depressed','unhappy','lost','empty','grief','lonely','hopeless','heartbroken','miserable','blue'],
  fear:     ['afraid','scared','anxious','worried','nervous','terrified','dread','panic','uncertain','overwhelmed','uneasy'],
  anger:    ['angry','frustrated','annoyed','furious','mad','irritated','rage','upset','resentful','bitter'],
  confusion:['confused','unsure','lost','unclear','don\'t know','wondering','puzzled','torn','conflicted'],
  hope:     ['hope','maybe','possibility','could','wish','want','dream','aspire','believe','someday'],
  love:     ['love','care','cherish','adore','miss','appreciate','value','treasure'],
  calm:     ['calm','peaceful','okay','fine','neutral','stable','centered','grounded','content','settled'],
};

const INTENT_LEXICON = {
  seeking_advice:   ['should i','what do i','help me','advice','suggest','recommend','what would'],
  venting:          ['i feel','i am','i\'m','it\'s so','nobody','everyone','always','never','why does'],
  reflecting:       ['i think','i believe','i realize','i notice','i wonder','makes me think'],
  questioning:      ['why','how','what','when','who','explain','understand','make sense'],
  deciding:         ['choose','decide','pick','option','or','versus','between','either'],
  celebrating:      ['i did','i achieved','i got','i made','i finished','i finally','success'],
};

export function parseInput(text) {
  const lower = text.toLowerCase();
  const words = lower.split(/\W+/).filter(Boolean);

  // Detect emotions
  const emotionScores = {};
  for (const [emotion, keywords] of Object.entries(EMOTION_LEXICON)) {
    emotionScores[emotion] = keywords.filter(k => lower.includes(k)).length;
  }
  const dominantEmotion = Object.entries(emotionScores).sort((a,b) => b[1]-a[1])[0][0];

  // Detect intent
  const intentScores = {};
  for (const [intent, phrases] of Object.entries(INTENT_LEXICON)) {
    intentScores[intent] = phrases.filter(p => lower.includes(p)).length;
  }
  const dominantIntent = Object.entries(intentScores).sort((a,b) => b[1]-a[1])[0][0];

  // Extract concepts (nouns/meaningful words, 4+ chars, not stopwords)
  const stopwords = new Set(['that','this','with','from','they','have','been','will','would','could','should','when','what','where','which','about','just','more','also','into','than','then','your','their','there','here','very','some','most','much','many','only','still','even','over','after','before','because','although','however']);
  const concepts = [...new Set(words.filter(w => w.length >= 4 && !stopwords.has(w) && isNaN(w)))].slice(0, 8);

  // Detect urgency
  const urgencyWords = ['urgent','immediately','asap','now','quickly','crisis','emergency','desperate','help'];
  const urgency = urgencyWords.some(u => lower.includes(u)) ? 'high' : 'normal';

  // Detect depth
  const depthIndicators = lower.length > 200 || lower.includes('deeply') || lower.includes('honestly') || lower.includes('truth');
  const depth = depthIndicators ? 'deep' : 'surface';

  return { dominantEmotion, dominantIntent, concepts, urgency, depth, wordCount: words.length };
}

// ── MODULE 2: PERSONAL KNOWLEDGE GRAPH ───────────────
export class KnowledgeGraph {
  constructor(data = { nodes: {}, edges: {}, profile: {} }) {
    this.nodes = data.nodes || {};
    this.edges = data.edges || {};
    this.profile = data.profile || {};
  }

  addConcepts(concepts, emotion, timestamp = Date.now()) {
    concepts.forEach(concept => {
      if (!this.nodes[concept]) {
        this.nodes[concept] = { weight: 0, emotions: {}, firstSeen: timestamp, lastSeen: timestamp, count: 0 };
      }
      this.nodes[concept].weight += 1;
      this.nodes[concept].count += 1;
      this.nodes[concept].lastSeen = timestamp;
      this.nodes[concept].emotions[emotion] = (this.nodes[concept].emotions[emotion] || 0) + 1;
    });

    // Create edges between co-occurring concepts
    for (let i = 0; i < concepts.length; i++) {
      for (let j = i + 1; j < concepts.length; j++) {
        const key = [concepts[i], concepts[j]].sort().join('::');
        this.edges[key] = (this.edges[key] || 0) + 1;
      }
    }
  }

  updateProfile(parsed, text) {
    const p = this.profile;

    // Extract name
    const nameMatch = text.match(/(?:i'm|i am|call me|my name is)\s+([A-Z][a-z]+)/i);
    if (nameMatch) p.name = nameMatch[1];

    // Track emotions
    if (!p.emotionHistory) p.emotionHistory = [];
    p.emotionHistory.push({ emotion: parsed.dominantEmotion, timestamp: Date.now() });
    if (p.emotionHistory.length > 200) p.emotionHistory = p.emotionHistory.slice(-200);

    // Extract values
    const valuePhrases = ['i value','what matters','important to me','i care about','i believe in'];
    valuePhrases.forEach(phrase => {
      if (text.toLowerCase().includes(phrase)) {
        if (!p.values) p.values = [];
        const after = text.toLowerCase().split(phrase)[1]?.split(/[.!?]/)[0]?.trim();
        if (after && after.length > 3 && !p.values.includes(after)) p.values.push(after.substring(0, 50));
      }
    });

    // Extract fears
    const fearPhrases = ['i\'m afraid','i fear','scared of','worried about','terrifies me'];
    fearPhrases.forEach(phrase => {
      if (text.toLowerCase().includes(phrase)) {
        if (!p.fears) p.fears = [];
        const after = text.toLowerCase().split(phrase)[1]?.split(/[.!?]/)[0]?.trim();
        if (after && after.length > 3 && !p.fears.includes(after)) p.fears.push(after.substring(0, 50));
      }
    });

    // Extract goals
    const goalPhrases = ['i want to','i want','my goal','i hope to','i dream of','i wish'];
    goalPhrases.forEach(phrase => {
      if (text.toLowerCase().includes(phrase)) {
        if (!p.goals) p.goals = [];
        const after = text.toLowerCase().split(phrase)[1]?.split(/[.!?]/)[0]?.trim();
        if (after && after.length > 3 && !p.goals.includes(after)) p.goals.push(after.substring(0, 50));
      }
    });

    return p;
  }

  getTopConcepts(n = 5) {
    return Object.entries(this.nodes)
      .sort((a,b) => b[1].weight - a[1].weight)
      .slice(0, n)
      .map(([concept]) => concept);
  }

  serialize() {
    return { nodes: this.nodes, edges: this.edges, profile: this.profile };
  }
}

// ── MODULE 3: PATTERN REASONER ────────────────────────
export function detectPatterns(sessions, graph) {
  const patterns = [];
  if (!sessions || sessions.length < 2) return patterns;

  const recentEmotions = sessions.slice(-10).map(s => s.dominantEmotion).filter(Boolean);

  // Recurring emotion
  const emotionCounts = recentEmotions.reduce((acc, e) => { acc[e] = (acc[e]||0)+1; return acc; }, {});
  const topEmotion = Object.entries(emotionCounts).sort((a,b)=>b[1]-a[1])[0];
  if (topEmotion && topEmotion[1] >= 3) {
    patterns.push({ type: 'emotion_cycle', label: `Recurring ${topEmotion[0]}`, detail: `You've felt ${topEmotion[0]} in ${topEmotion[1]} of your recent conversations.`, icon: '🔄' });
  }

  // Growth signal
  const old = sessions.slice(0, Math.floor(sessions.length/2)).map(s=>s.dominantEmotion);
  const recent = sessions.slice(Math.floor(sessions.length/2)).map(s=>s.dominantEmotion);
  const oldNeg = old.filter(e=>['sadness','fear','anger'].includes(e)).length / (old.length||1);
  const recentNeg = recent.filter(e=>['sadness','fear','anger'].includes(e)).length / (recent.length||1);
  if (oldNeg - recentNeg > 0.2) {
    patterns.push({ type: 'growth', label: 'Emotional Growth', detail: 'Your conversations have shifted toward more positive emotional states over time.', icon: '🌱' });
  }

  // Avoidance (topic appears then disappears)
  const topConcepts = graph.getTopConcepts(10);
  const recentConcepts = sessions.slice(-3).flatMap(s => s.concepts || []);
  const avoidedConcepts = topConcepts.filter(c => !recentConcepts.includes(c));
  if (avoidedConcepts.length > 0) {
    patterns.push({ type: 'avoidance', label: 'Unspoken Topics', detail: `You used to talk about "${avoidedConcepts[0]}" often. You haven't mentioned it recently.`, icon: '🔇' });
  }

  // Goal-fear contradiction
  const goals = graph.profile.goals || [];
  const fears = graph.profile.fears || [];
  if (goals.length > 0 && fears.length > 0) {
    patterns.push({ type: 'contradiction', label: 'Inner Tension', detail: `You want ${goals[0]} but fear ${fears[0]}. This tension shapes many of your decisions.`, icon: '⚡' });
  }

  return patterns;
}

// ── MODULE 4: RESPONSE CONSTRUCTOR ───────────────────
const WISDOM_LIBRARY = {
  seeking_advice: [
    "What does the version of you that already made this decision look like?",
    "If your fear weren't involved, what would you choose?",
    "What advice would you give a friend facing exactly this?",
    "Which option aligns most with what you've told me you value?",
    "What would you regret more — trying and failing, or never trying?",
  ],
  venting: [
    "That sounds genuinely heavy. What's the part that's weighing on you most?",
    "I hear you. What do you need right now — to be heard, or to think through it?",
    "It makes sense you feel this way. How long have you been carrying this?",
    "What would make today even slightly better?",
  ],
  reflecting: [
    "That's a real insight. What does it change for you?",
    "You noticed something important there. What do you want to do with it?",
    "That kind of clarity is rare. Where do you think it came from?",
  ],
  questioning: [
    "Good question. What's your instinct telling you, before you think about it?",
    "What do you already believe about this, even if you're not sure?",
    "I'm curious what made you think of this now.",
  ],
  deciding: [
    "What does your gut say, before logic weighs in?",
    "Which option feels more like you?",
    "Imagine yourself 5 years out — which choice do you not regret?",
  ],
  celebrating: [
    "You did that. How does it feel?",
    "I want you to sit with this for a moment. You earned this.",
    "What did this teach you about what you're capable of?",
  ],
};

export function constructResponse(parsed, graph, sessionCount, mode = 'chat') {
  const { dominantEmotion, dominantIntent, concepts } = parsed;
  const profile = graph.profile;
  const topConcepts = graph.getTopConcepts(5);
  const isNewUser = sessionCount < 3;

  if (mode === 'wiser') {
    return constructWiserResponse(parsed, graph, profile);
  }

  let parts = [];

  // Opening acknowledgment
  const acks = {
    joy:      ['That joy is real.', 'I can feel that.', 'Something opened up for you.'],
    sadness:  ['I hear the weight in that.', 'That matters.', 'Something hurts here.'],
    fear:     ['Fear is information.', 'That uncertainty is real.', 'I hear the worry underneath that.'],
    anger:    ['That frustration is valid.', 'Something crossed a line for you.', 'That anger is pointing at something.'],
    confusion:['Being unsure is the most honest place to start.', 'Confusion often comes before clarity.'],
    hope:     ['There\'s something alive in that.', 'I hear the possibility in that.'],
    calm:     ['You\'re thinking clearly right now.', 'There\'s steadiness in you.'],
    love:     ['That care for others says a lot about you.', 'Love is a value you return to.'],
  };
  const ack = acks[dominantEmotion] || ['I hear you.'];
  parts.push(ack[Math.floor(Math.random() * ack.length)]);

  // Personalized middle — reference their actual concepts/values
  if (!isNewUser && topConcepts.length > 0 && concepts.some(c => topConcepts.includes(c))) {
    const sharedConcept = concepts.find(c => topConcepts.includes(c));
    parts.push(`${sharedConcept} keeps coming up for you — I notice that.`);
  } else if (!isNewUser && profile.values?.length > 0 && dominantIntent === 'deciding') {
    parts.push(`You've said ${profile.values[0]} matters to you. Does this decision honor that?`);
  }

  // Question from wisdom library
  const pool = WISDOM_LIBRARY[dominantIntent] || WISDOM_LIBRARY.venting;
  parts.push(pool[Math.floor(Math.random() * pool.length)]);

  // Early sessions — ask to know them better
  if (isNewUser && sessionCount < 2) {
    parts.push("Tell me more — I'm just beginning to know you.");
  }

  return parts.join(' ');
}

function constructWiserResponse(parsed, graph, profile) {
  const goals = profile.goals || [];
  const fears = profile.fears || [];
  const values = profile.values || [];
  const topConcepts = graph.getTopConcepts(5);
  const name = profile.name || 'you';

  let parts = [];

  parts.push(`I've been listening to ${name === 'you' ? 'you' : name} for a while now.`);

  if (goals.length > 0 && fears.length > 0) {
    parts.push(`You say you want ${goals[0]}, but you keep circling back to ${fears[0]}. The wanting and the fearing are both true. The question is which one you let drive.`);
  } else if (goals.length > 0) {
    parts.push(`What you keep reaching for is ${goals[0]}. But reaching isn't the same as moving toward it. What's one concrete thing between you and that?`);
  } else if (topConcepts.length > 0) {
    parts.push(`${topConcepts[0].charAt(0).toUpperCase() + topConcepts[0].slice(1)} keeps appearing in your thoughts. It's significant — even if you haven't named why yet.`);
  }

  if (values.length > 0) {
    parts.push(`Your actions will feel right when they're aligned with ${values[0]}. That's not advice — that's something you already know.`);
  }

  parts.push('What are you avoiding saying, even here?');

  return parts.join(' ');
}

// ── MODULE 5: METACOGNITIVE LAYER ────────────────────
export class MetacognitiveLayer {
  constructor(graph) {
    this.graph = graph;
  }

  getConfidence() {
    const nodeCount = Object.keys(this.graph.nodes).length;
    const profile = this.graph.profile;
    let score = 0;
    if (nodeCount > 5) score += 20;
    if (nodeCount > 20) score += 20;
    if (profile.name) score += 10;
    if (profile.values?.length > 0) score += 15;
    if (profile.fears?.length > 0) score += 15;
    if (profile.goals?.length > 0) score += 15;
    if (profile.emotionHistory?.length > 5) score += 5;
    return Math.min(100, score);
  }

  getKnowledgeGaps() {
    const profile = this.graph.profile;
    const gaps = [];
    if (!profile.name) gaps.push('your name');
    if (!profile.values?.length) gaps.push('what you value most');
    if (!profile.fears?.length) gaps.push('what you fear');
    if (!profile.goals?.length) gaps.push('what you\'re working toward');
    return gaps;
  }

  shouldAskClarification(sessionCount) {
    return sessionCount < 5 && this.getConfidence() < 40;
  }

  getClarifyingQuestion() {
    const gaps = this.getKnowledgeGaps();
    const questionMap = {
      'your name': 'What should I call you?',
      'what you value most': 'What matters most to you in life right now?',
      'what you fear': 'What\'s your biggest fear these days?',
      'what you\'re working toward': 'What are you working toward?',
    };
    if (gaps.length > 0) return questionMap[gaps[0]] || null;
    return null;
  }
}

// ── MODULE 6: WISER SELF ENGINE ──────────────────────
export function isWiserSelfReady(confidence) {
  return confidence >= 40;
}

export function getWiserReadinessMessage(confidence) {
  if (confidence < 20) return "I'm just beginning to know you. Keep sharing.";
  if (confidence < 40) return "I'm learning who you are. A little more time.";
  if (confidence < 70) return "I know enough to begin. But the more you share, the sharper I become.";
  return "I know you well enough to speak honestly.";
}
