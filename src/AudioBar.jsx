import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Square, Turtle } from 'lucide-react';

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

export function stopSpeech() {
  if (supported) window.speechSynthesis.cancel();
}

function pickVoice(lang) {
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang.toLowerCase().slice(0, 2);
  const exact = voices.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
  return exact || voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) || null;
}

/**
 * Reads the current question (and optionally its options) aloud using the
 * browser's built-in text-to-speech. Works offline and needs no audio files.
 */
export default function AudioBar({ question, examLang, onNotice }) {
  const [playing, setPlaying] = useState(null); // 'q' | 'all' | null
  const [voiceLang, setVoiceLang] = useState(examLang);
  const [slow, setSlow] = useState(false);
  const runId = useRef(0);

  // Stop whenever the question changes or the bar goes away.
  useEffect(() => {
    return () => {
      runId.current++;
      stopSpeech();
    };
  }, [question]);

  useEffect(() => { setPlaying(null); }, [question]);

  // Some browsers load voices lazily.
  useEffect(() => {
    if (!supported) return;
    const refresh = () => window.speechSynthesis.getVoices();
    refresh();
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
  }, []);

  function speak(mode) {
    if (!supported) return;
    if (playing === mode) {
      runId.current++;
      stopSpeech();
      setPlaying(null);
      return;
    }
    runId.current++;
    stopSpeech();
    const myRun = runId.current;
    const fr = voiceLang === 'fr';
    const lang = fr ? 'fr-FR' : 'en-GB';
    const text = fr ? question.question_fr : question.question_en;
    const options = (fr ? question.options_fr : question.options_en) || [];
    const word = fr ? 'Réponse' : 'Option';

    const parts = [text];
    if (mode === 'all') options.forEach((o, i) => o && parts.push(`${word} ${String.fromCharCode(65 + i)}. ${o}`));

    const voice = pickVoice(lang);
    if (!voice) onNotice?.warning?.(`No ${fr ? 'French' : 'English'} voice found on this device. Add one in your device's text-to-speech settings.`);

    setPlaying(mode);
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = lang;
      if (voice) u.voice = voice;
      u.rate = slow ? 0.65 : 0.95;
      const done = () => { if (i === parts.length - 1 && runId.current === myRun) setPlaying(null); };
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    });
  }

  if (!supported) {
    return <div className="audio-bar unsupported">Audio reading is not supported in this browser. Try Chrome, Edge or Safari.</div>;
  }

  return (
    <div className="audio-bar">
      <div className="audio-main">
        <button type="button" className={`btn btn-primary ${playing === 'q' ? 'is-active' : ''}`} onClick={() => speak('q')} aria-pressed={playing === 'q'}>
          {playing === 'q' ? <Square size={16} /> : <Volume2 size={18} />}
          {playing === 'q' ? 'Stop' : 'Listen to question'}
        </button>
        <button type="button" className={`btn btn-outline ${playing === 'all' ? 'is-active' : ''}`} onClick={() => speak('all')} aria-pressed={playing === 'all'}>
          {playing === 'all' ? <Square size={16} /> : <Volume2 size={18} />}
          {playing === 'all' ? 'Stop' : 'Listen with options'}
        </button>
      </div>
      <div className="audio-opts">
        <button type="button" className={`chip ${slow ? 'is-on' : ''}`} onClick={() => setSlow(!slow)} aria-pressed={slow} title="Speak more slowly">
          <Turtle size={16} /> Slow
        </button>
        <div className="segmented" role="group" aria-label="Voice language">
          <button type="button" className={voiceLang === 'fr' ? 'is-on' : ''} onClick={() => { stopSpeech(); setPlaying(null); setVoiceLang('fr'); }}>Français</button>
          <button type="button" className={voiceLang === 'en' ? 'is-on' : ''} onClick={() => { stopSpeech(); setPlaying(null); setVoiceLang('en'); }}>English</button>
        </div>
      </div>
    </div>
  );
}
