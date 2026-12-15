import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth';

const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
const KEYS = ['A', 'B', 'C', 'D'];
const PRAISE = ['Spot on! 🎯', 'Nailed it! ⚡', 'Word wizard! 🪄', 'Brilliant! 🌟', 'On fire! 🔥'];
const CONFETTI_COLORS = ['#5b4df1', '#0ea5e9', '#16a34a', '#f59e0b', '#ec4899'];
const QUESTION_SECONDS = 15;

function playTone(kind, enabled) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes =
      kind === 'good' ? [523.25, 659.25, 783.99]
      : kind === 'win' ? [523.25, 659.25, 783.99, 1046.5]
      : [260, 196];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'bad' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.08, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.24);
    });
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

export default function Quiz() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [lists, setLists] = useState([]);
  const [sel, setSel] = useState(params.get('list') || '');
  const [mode, setMode] = useState('classic'); // classic | reverse | mixed
  const [count, setCount] = useState(10);
  const [timed, setTimed] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const [qs, setQs] = useState(null);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [picked, setPicked] = useState(null);
  const [eliminated, setEliminated] = useState([]);
  const [fiftyLeft, setFiftyLeft] = useState(2);
  const [hintShown, setHintShown] = useState(false);
  const [timeLeft, setTimeLeft] = useState(QUESTION_SECONDS);
  const [history, setHistory] = useState([]);
  const [confettiKey, setConfettiKey] = useState(0);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const praiseRef = useRef(PRAISE[0]);

  useEffect(() => {
    supabase.from('word_lists').select('id,title').eq('owner_id', user.id).order('title')
      .then(({ data }) => setLists(data || []));
  }, [user.id]);

  async function start() {
    setError('');
    setDone(false);
    setI(0);
    setScore(0);
    setXp(0);
    setStreak(0);
    setBestStreak(0);
    setPicked(null);
    setEliminated([]);
    setFiftyLeft(2);
    setHintShown(false);
    setTimeLeft(QUESTION_SECONDS);
    setHistory([]);

    const all = (await supabase.from('words').select('word, definition')).data || [];
    let pool;
    if (sel) {
      const { data } = await supabase
        .from('word_list_items')
        .select('words(word, definition, part_of_speech, example_sentence, difficulty)')
        .eq('list_id', sel);
      pool = (data || []).map((x) => x.words).filter(Boolean);
    } else {
      pool = (await supabase.from('words').select('word, definition, part_of_speech, example_sentence, difficulty')).data || [];
    }

    if (all.length < 4) return setError('The dictionary needs at least 4 words for a quiz.');
    if (pool.length === 0) return setError('That list has no words yet.');

    const built = shuffle(pool).slice(0, count).map((w) => {
      const qType = mode === 'mixed' ? (Math.random() < 0.5 ? 'classic' : 'reverse') : mode;
      if (qType === 'reverse') {
        const distractors = shuffle(all.filter((x) => x.word !== w.word && x.definition !== w.definition))
          .slice(0, 3)
          .map((x) => x.definition);
        return {
          qType,
          word: w.word,
          definition: w.definition,
          part_of_speech: w.part_of_speech,
          example_sentence: w.example_sentence,
          difficulty: w.difficulty,
          promptLabel: 'Which definition matches this word?',
          prompt: w.word,
          answer: w.definition,
          options: shuffle([w.definition, ...distractors]),
        };
      }
      const distractors = shuffle(all.filter((x) => x.word !== w.word))
        .slice(0, 3)
        .map((x) => x.word);
      return {
        qType,
        word: w.word,
        definition: w.definition,
        part_of_speech: w.part_of_speech,
        example_sentence: w.example_sentence,
        difficulty: w.difficulty,
        promptLabel: 'Which word matches this definition?',
        prompt: w.definition,
        answer: w.word,
        options: shuffle([w.word, ...distractors]),
      };
    });

    setQs(built);
  }

  const recordAnswer = useCallback((choice) => {
    if (!qs || picked) return;
    const current = qs[i];
    const isCorrect = choice === current.answer;
    setPicked(choice);

    if (isCorrect) {
      const nextStreak = streak + 1;
      const earned = 10 + (nextStreak > 1 ? Math.min(20, (nextStreak - 1) * 5) : 0) + (timed && timeLeft >= 10 ? 5 : 0);
      praiseRef.current = PRAISE[Math.floor(Math.random() * PRAISE.length)];
      setScore((s) => s + 1);
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      setXp((x) => x + earned);
      setConfettiKey((k) => k + 1);
      playTone('good', soundOn);
    } else {
      setStreak(0);
      playTone('bad', soundOn);
    }

    setHistory((h) => [
      ...h,
      {
        word: current.word,
        definition: current.definition,
        example_sentence: current.example_sentence,
        prompt: current.prompt,
        picked: choice,
        answer: current.answer,
        correct: isCorrect,
      },
    ]);
  }, [qs, picked, i, streak, timed, timeLeft, soundOn]);

  // Countdown timer when Speed Timer is enabled
  useEffect(() => {
    if (!qs || done || !timed || picked) return;
    if (timeLeft <= 0) {
      recordAnswer('__TIMEOUT__');
      return;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [qs, done, timed, picked, timeLeft, recordAnswer]);

  const next = useCallback(async () => {
    if (!qs) return;
    if (i + 1 < qs.length) {
      setI(i + 1);
      setPicked(null);
      setEliminated([]);
      setHintShown(false);
      setTimeLeft(QUESTION_SECONDS);
      return;
    }
    setSaving(true);
    const { error: err } = await supabase.from('quiz_attempts')
      .insert({ user_id: user.id, list_id: sel || null, score, total: qs.length });
    setSaving(false);
    if (err) setError(err.message);
    if (score / qs.length >= 0.7) {
      setConfettiKey((k) => k + 1);
      playTone('win', soundOn);
    }
    setDone(true);
  }, [qs, i, user.id, sel, score, soundOn]);

  const useFifty = useCallback(() => {
    if (!qs || picked || fiftyLeft <= 0 || eliminated.length > 0) return;
    const wrongs = shuffle(qs[i].options.filter((o) => o !== qs[i].answer)).slice(0, 2);
    setEliminated(wrongs);
    setFiftyLeft((n) => n - 1);
  }, [qs, picked, fiftyLeft, eliminated.length, i]);

  // Keyboard shortcuts: 1-4 / A-D to answer, Enter / Space for next
  useEffect(() => {
    if (!qs || done) return;
    const onKey = (e) => {
      if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
      const k = e.key.toUpperCase();
      if (!picked) {
        const idx = KEYS.indexOf(k) !== -1 ? KEYS.indexOf(k) : ['1', '2', '3', '4'].indexOf(k);
        if (idx !== -1 && qs[i]?.options[idx] && !eliminated.includes(qs[i].options[idx])) {
          e.preventDefault();
          recordAnswer(qs[i].options[idx]);
        } else if (k === 'H') {
          setHintShown(true);
        }
      } else if ((e.key === 'Enter' || e.key === ' ') && !saving) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [qs, done, picked, i, eliminated, saving, recordAnswer, next]);

  // Setup & Results screen
  if (!qs || done) {
    const pct = qs ? Math.round((score * 100) / qs.length) : 0;
    const rank =
      pct >= 90 ? { icon: '🏆', title: 'Vocabulary Champion!', sub: 'Unbelievable mastery — you crushed it!' }
      : pct >= 70 ? { icon: '🌟', title: 'Sharp Mind!', sub: 'Great recall and strong momentum!' }
      : pct >= 50 ? { icon: '📚', title: 'Solid Effort!', sub: 'Getting stronger with every round!' }
      : { icon: '💪', title: 'Keep Growing!', sub: 'Review the words below and try again!' };

    return (
      <section className="quiz-shell quiz-setup">
        {confettiKey > 0 && done && pct >= 70 && (
          <div className="confetti-layer" key={confettiKey} aria-hidden="true">
            {Array.from({ length: 24 }).map((_, idx) => (
              <span
                key={idx}
                className="confetti-piece"
                style={{
                  left: `${(idx * 4.1) % 96 + 2}%`,
                  background: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
                  animationDelay: `${(idx % 6) * 0.06}s`,
                }}
              />
            ))}
          </div>
        )}

        <div className="quiz-hero">
          <h2>🎮 Vocabulary Quiz Arena</h2>
          <p>Choose your challenge mode, build a hot streak, and earn XP while mastering words.</p>
        </div>

        {done && (
          <div className="card result-banner">
            <div className="result-trophy" aria-hidden="true">{rank.icon}</div>
            <h3>{rank.title}</h3>
            <p className="mu">{rank.sub}</p>
            <div className="result-stats">
              <div className="stat-box"><small>Score</small><strong>{score} / {qs.length}</strong></div>
              <div className="stat-box"><small>Accuracy</small><strong>{pct}%</strong></div>
              <div className="stat-box"><small>Best Streak</small><strong>🔥 {bestStreak}</strong></div>
              <div className="stat-box"><small>XP Earned</small><strong>+{xp} XP</strong></div>
            </div>
          </div>
        )}

        <div className="card">
          <span className="setup-label">1. Pick a Game Mode</span>
          <div className="mode-grid">
            {[
              ['classic', '📖 Classic Match', 'Definition → pick the word'],
              ['reverse', '🔄 Reverse Recall', 'Word → pick the definition'],
              ['mixed', '⚡ Mixed Blitz', 'Both directions at random'],
            ].map(([id, title, desc]) => (
              <button
                key={id}
                type="button"
                className={`mode-pill ${mode === id ? 'active' : ''}`}
                onClick={() => setMode(id)}
              >
                <strong>{title}</strong>
                <small>{desc}</small>
              </button>
            ))}
          </div>

          <span className="setup-label">2. Word Source & Options</span>
          <div className="bar">
            <select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Word list">
              <option value="">All dictionary words</option>
              {lists.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Question count">
              <option value={5}>5 questions</option>
              <option value={10}>10 questions</option>
              <option value={15}>15 questions</option>
            </select>
          </div>

          <div className="toggle-row">
            <button
              type="button"
              className={`chip-toggle ${timed ? 'on' : ''}`}
              onClick={() => setTimed((v) => !v)}
            >
              ⏱️ Speed Timer ({timed ? '15s On' : 'Off'})
            </button>
            <button
              type="button"
              className={`chip-toggle ${soundOn ? 'on' : ''}`}
              onClick={() => setSoundOn((v) => !v)}
            >
              {soundOn ? '🔊 Sound FX On' : '🔇 Sound FX Off'}
            </button>
          </div>

          <button className="btn" onClick={start}>
            {done ? '🔁 Play Again' : '🚀 Start Quiz'}
          </button>
        </div>

        {error && <p className="err">{error}</p>}

        {done && history.length > 0 && (
          <div>
            <h3>Round Review</h3>
            <div className="review-list">
              {history.map((item, idx) => (
                <div key={idx} className={`review-item ${item.correct ? 'ok-row' : 'bad-row'}`}>
                  <div>
                    <strong>{idx + 1}. {item.word}</strong> — <span className="mu">{item.definition}</span>
                    {!item.correct && (
                      <div style={{ marginTop: 4, fontSize: 13 }}>
                        <span className="err">
                          {item.picked === '__TIMEOUT__' ? 'Timed out' : `Your pick: ${item.picked}`}
                        </span>
                      </div>
                    )}
                    {item.example_sentence && (
                      <div className="mu" style={{ marginTop: 4, fontSize: 13 }}>
                        “{item.example_sentence}”
                      </div>
                    )}
                  </div>
                  <span className={`badge ${item.correct ? 'mastered' : 'hard'}`}>
                    {item.correct ? '✓ Correct' : '✕ Missed'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  // Active Quiz Arena
  const q = qs[i];
  const progressPct = Math.round(((i + (picked ? 1 : 0)) / qs.length) * 100);
  const isRight = picked === q.answer;

  return (
    <section className="quiz-shell">
      {confettiKey > 0 && picked && isRight && (
        <div className="confetti-layer" key={confettiKey} aria-hidden="true">
          {Array.from({ length: 16 }).map((_, idx) => (
            <span
              key={idx}
              className="confetti-piece"
              style={{
                left: `${(idx * 6) % 92 + 4}%`,
                background: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
                animationDelay: `${(idx % 4) * 0.05}s`,
              }}
            />
          ))}
        </div>
      )}

      <div className="quiz-hud">
        <div className="hud-top">
          <h2>Question {i + 1} of {qs.length}</h2>
          <div className="hud-pills">
            {timed && (
              <span className={`hud-pill timer ${!picked && timeLeft <= 5 ? 'urgent' : ''}`}>
                ⏱️ {picked ? 'Paused' : `${timeLeft}s`}
              </span>
            )}
            <span className="hud-pill streak">🔥 {streak} streak</span>
            <span className="hud-pill xp">✨ {xp} XP</span>
            <button
              type="button"
              className="ghost"
              onClick={() => setSoundOn((v) => !v)}
              title="Toggle sound effects"
            >
              {soundOn ? '🔊' : '🔇'}
            </button>
          </div>
        </div>
        <div className="q-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="q-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className="card q-card" key={i}>
        <div className="q-meta">
          <small className="mu">{q.promptLabel}</small>
          <div style={{ display: 'flex', gap: 6 }}>
            {q.part_of_speech && <span className="badge pos">{q.part_of_speech}</span>}
            {q.difficulty && <span className={`badge ${q.difficulty}`}>{q.difficulty}</span>}
          </div>
        </div>
        <p className="q-prompt">{q.prompt}</p>
        {hintShown && !picked && (
          <div className="q-hint-box">
            💡 Hint:{' '}
            {q.qType === 'classic'
              ? `Starts with "${q.word[0].toUpperCase()}" (${q.word.length} letters, ${q.part_of_speech || 'word'})`
              : q.example_sentence
                ? `Example: “${q.example_sentence}”`
                : `This is a ${q.difficulty || ''} ${q.part_of_speech || 'word'}.`}
          </div>
        )}
      </div>

      <div className="opts">
        {q.options.map((o, idx) => {
          const isEliminated = eliminated.includes(o);
          const stateClass = picked
            ? o === q.answer
              ? 'right'
              : o === picked
                ? 'wrong'
                : ''
            : '';
          return (
            <button
              key={`${idx}-${o}`}
              disabled={Boolean(picked) || isEliminated}
              onClick={() => recordAnswer(o)}
              className={`opt ${stateClass} ${isEliminated ? 'eliminated' : ''}`}
            >
              <span className="opt-key">{KEYS[idx]}</span>
              <span className="opt-text">{o}</span>
            </button>
          );
        })}
      </div>

      {picked && (
        <div className={`quiz-feedback ${isRight ? 'good' : 'bad'}`}>
          <strong>
            {isRight
              ? praiseRef.current
              : picked === '__TIMEOUT__'
                ? `⏱️ Time's up! The answer was "${q.answer}".`
                : `Almost! The correct answer is "${q.answer}".`}
          </strong>
          {q.example_sentence && <p>Example: “{q.example_sentence}”</p>}
        </div>
      )}

      <div className="quiz-actions">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!picked && (
            <>
              <button
                type="button"
                className="ghost"
                disabled={fiftyLeft <= 0 || eliminated.length > 0}
                onClick={useFifty}
              >
                🎯 50/50 ({fiftyLeft})
              </button>
              <button
                type="button"
                className="ghost"
                disabled={hintShown}
                onClick={() => setHintShown(true)}
              >
                💡 Hint (H)
              </button>
            </>
          )}
        </div>
        {picked && (
          <button className="btn" disabled={saving} onClick={next}>
            {saving ? 'Saving score…' : i + 1 < qs.length ? 'Next Question →' : 'See Results 🏆'}
          </button>
        )}
      </div>

      {error && <p className="err">{error}</p>}
    </section>
  );
}
