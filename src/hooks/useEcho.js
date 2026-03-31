import { useState, useEffect, useCallback, useRef } from 'react';
import {
  parseInput, KnowledgeGraph, detectPatterns,
  constructResponse, MetacognitiveLayer, isWiserSelfReady
} from '../engine/echoEngine';
import {
  loadGraph, saveGraph, loadSessions, saveSession,
  loadMessages, saveMessages, loadMilestones, saveMilestone,
  loadLastSeen, saveLastSeen
} from '../engine/memory';

const MOOD_COLORS = {
  joy:       { bg: '#1a1200', accent: '#f0a500', orb: ['#f5c842', '#e8831a'], glow: 'rgba(240,165,0,0.3)' },
  sadness:   { bg: '#0a0e1a', accent: '#4a7fa5', orb: ['#2c5f8a', '#1a3a5c'], glow: 'rgba(74,127,165,0.3)' },
  fear:      { bg: '#0f0a1a', accent: '#7a5fa5', orb: ['#5a3a8a', '#3a1a6a'], glow: 'rgba(122,95,165,0.3)' },
  anger:     { bg: '#1a0a0a', accent: '#c04040', orb: ['#a03030', '#6a1a1a'], glow: 'rgba(192,64,64,0.3)' },
  confusion: { bg: '#0f1210', accent: '#6a9a70', orb: ['#4a7a5a', '#2a5a3a'], glow: 'rgba(106,154,112,0.3)' },
  hope:      { bg: '#0a1210', accent: '#50a88a', orb: ['#30886a', '#10684a'], glow: 'rgba(80,168,138,0.3)' },
  love:      { bg: '#1a0f12', accent: '#d06080', orb: ['#b04060', '#8a2040'], glow: 'rgba(208,96,128,0.3)' },
  calm:      { bg: '#0f1015', accent: '#8090b0', orb: ['#506080', '#304060'], glow: 'rgba(128,144,176,0.3)' },
};

export function useEcho() {
  const [messages, setMessages] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [graph, setGraph] = useState(null);
  const [mood, setMood] = useState('calm');
  const [patterns, setPatterns] = useState([]);
  const [isThinking, setIsThinking] = useState(false);
  const [screen, setScreen] = useState('splash');
  const [loaded, setLoaded] = useState(false);
  const [daysSinceLastVisit, setDaysSinceLastVisit] = useState(0);
  const graphRef = useRef(null);

  // Load everything on mount
  useEffect(() => {
    async function init() {
      const [graphData, savedSessions, savedMessages, savedMilestones, lastSeen] = await Promise.all([
        loadGraph(), loadSessions(), loadMessages(), loadMilestones(), loadLastSeen()
      ]);

      const g = new KnowledgeGraph(graphData);
      graphRef.current = g;
      setGraph(g);
      setSessions(savedSessions);
      setMessages(savedMessages);
      setMilestones(savedMilestones);

      if (lastSeen) {
        const days = Math.floor((Date.now() - lastSeen) / (1000 * 60 * 60 * 24));
        setDaysSinceLastVisit(days);
      }

      await saveLastSeen();

      // Detect patterns if enough sessions
      if (savedSessions.length >= 2) {
        setPatterns(detectPatterns(savedSessions, g));
      }

      // Welcome message
      const welcome = buildWelcomeMessage(savedMessages.length, savedSessions.length, lastSeen, g);
      if (savedMessages.length === 0) {
        const welcomeMsg = { role: 'echo', text: welcome, ts: Date.now(), id: 'w0' };
        const initial = [welcomeMsg];
        setMessages(initial);
        await saveMessages(initial);
      }

      setLoaded(true);
      setTimeout(() => setScreen('home'), 2800);
    }
    init();
  }, []);

  function buildWelcomeMessage(msgCount, sessionCount, lastSeen, g) {
    const name = g?.profile?.name;
    const nameStr = name ? `, ${name}` : '';

    if (msgCount === 0) {
      return `Hello${nameStr}. I'm ECHO.\n\nI'm not like anything you've used before. I don't give you generic answers. I learn you — your patterns, your fears, your way of thinking — and over time, I become a wiser version of you that can speak back to you clearly.\n\nThis is private. Everything stays on your device.\n\nWhat's on your mind right now?`;
    }

    if (lastSeen) {
      const days = Math.floor((Date.now() - lastSeen) / (1000 * 60 * 60 * 24));
      if (days >= 7) return `It's been ${days} days${nameStr}. A lot can happen in a week. What's changed?`;
      if (days >= 2) return `Welcome back${nameStr}. ${days} days. I've been holding what you shared. How are you now?`;
      if (days >= 1) return `You're back${nameStr}. What's moving in you today?`;
    }

    const topConcepts = g?.getTopConcepts(3) || [];
    if (topConcepts.length > 0) {
      return `Still here${nameStr}. ${topConcepts[0]} seems to live in your mind. What's alive for you right now?`;
    }
    return `You're back${nameStr}. I'm listening.`;
  }

  const sendMessage = useCallback(async (text) => {
    if (!text.trim() || !graphRef.current) return;

    const userMsg = { role: 'user', text, ts: Date.now(), id: `u${Date.now()}` };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setIsThinking(true);

    // Parse and update graph
    const parsed = parseInput(text);
    graphRef.current.addConcepts(parsed.concepts, parsed.dominantEmotion);
    graphRef.current.updateProfile(parsed, text);

    // Update mood with slight delay for animation
    setTimeout(() => setMood(parsed.dominantEmotion), 300);

    // Save session data
    const sessionEntry = {
      ts: Date.now(),
      dominantEmotion: parsed.dominantEmotion,
      dominantIntent: parsed.dominantIntent,
      concepts: parsed.concepts,
      summary: text.substring(0, 100),
    };

    const newSessions = [...sessions, sessionEntry];
    setSessions(newSessions);
    await saveSession(sessionEntry);

    // Detect milestones
    if (parsed.depth === 'deep' && milestones.length < 3) {
      const milestone = { text: text.substring(0, 80), ts: Date.now(), type: 'vulnerable' };
      const newMilestones = [...milestones, milestone];
      setMilestones(newMilestones);
      await saveMilestone(milestone);
    }

    // Save graph
    await saveGraph(graphRef.current);
    setGraph(new KnowledgeGraph(graphRef.current.serialize()));

    // Construct response
    const meta = new MetacognitiveLayer(graphRef.current);
    const confidence = meta.getConfidence();
    let responseText;

    // Add a clarifying question if metacognitive layer says we need it
    if (meta.shouldAskClarification(newSessions.length)) {
      const clarifyQ = meta.getClarifyingQuestion();
      if (clarifyQ) {
        responseText = constructResponse(parsed, graphRef.current, newSessions.length) + '\n\n' + clarifyQ;
      } else {
        responseText = constructResponse(parsed, graphRef.current, newSessions.length);
      }
    } else {
      responseText = constructResponse(parsed, graphRef.current, newSessions.length);
    }

    // Thinking delay — feels more alive
    await new Promise(r => setTimeout(r, 1200 + Math.random() * 800));

    const echoMsg = { role: 'echo', text: responseText, ts: Date.now(), id: `e${Date.now()}` };
    const finalMessages = [...updatedMessages, echoMsg];
    setMessages(finalMessages);
    setIsThinking(false);
    await saveMessages(finalMessages);

    // Update patterns
    if (newSessions.length >= 2) {
      setPatterns(detectPatterns(newSessions, graphRef.current));
    }
  }, [messages, sessions, milestones]);

  const sendWiserMessage = useCallback(async (text) => {
    if (!text.trim() || !graphRef.current) return;

    const userMsg = { role: 'user', text, ts: Date.now(), id: `wu${Date.now()}` };
    setIsThinking(true);

    const parsed = parseInput(text);
    graphRef.current.addConcepts(parsed.concepts, parsed.dominantEmotion);
    graphRef.current.updateProfile(parsed, text);
    await saveGraph(graphRef.current);

    await new Promise(r => setTimeout(r, 1500 + Math.random() * 1000));

    const responseText = constructResponse(parsed, graphRef.current, sessions.length, 'wiser');
    const echoMsg = { role: 'wiser', text: responseText, ts: Date.now(), id: `we${Date.now()}` };

    setIsThinking(false);
    return { userMsg, echoMsg };
  }, [sessions.length]);

  const getMoodColors = () => MOOD_COLORS[mood] || MOOD_COLORS.calm;
  const getConfidence = () => graphRef.current ? new MetacognitiveLayer(graphRef.current).getConfidence() : 0;
  const isWiserReady = () => getConfidence() >= 40;

  return {
    messages, sessions, milestones, graph, mood, patterns,
    isThinking, screen, setScreen, loaded, daysSinceLastVisit,
    sendMessage, sendWiserMessage,
    getMoodColors, getConfidence, isWiserReady,
  };
}
