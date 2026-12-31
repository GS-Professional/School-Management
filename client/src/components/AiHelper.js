import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, Trash2, User } from 'lucide-react';
import { api } from '../api';

const SUGGESTIONS = [
  'Solve 3x + 4 = 19',
  'What is 48 × 12 ÷ 8?',
  'Explain photosynthesis in simple words',
  'How do I write a good paragraph for an essay?',
  'What caused World War II?',
];

function renderRich(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}

export default function AiHelper() {
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const bottomRef = useRef(null);

  const loadHistory = async () => {
    try {
      const data = await api('/api/ai/history');
      const chats = data.chats || [];
      setHistory(chats);
      setTurns((prev) => (prev.length ? prev : chats.flatMap((c) => [
        { role: 'user', text: c.question },
        { role: 'assistant', text: c.answer, subject: c.subject, source: c.source },
      ])));
    } catch {
      // AI history is optional; ignore failures
    }
  };

  useEffect(() => { loadHistory(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [turns, busy]);

  const ask = async (question) => {
    const q = String(question || '').trim();
    if (!q || busy) return;
    setError('');
    setBusy(true);
    setTurns((prev) => [...prev, { role: 'user', text: q }]);
    try {
      const data = await api('/api/ai', { method: 'POST', body: { question: q } });
      const chat = data.chat || {};
      setTurns((prev) => [...prev, { role: 'assistant', text: chat.answer || 'No answer returned.', subject: chat.subject, source: data.source }]);
      loadHistory();
    } catch (err) {
      setError(err.message);
      setTurns((prev) => [...prev, { role: 'assistant', text: 'Sorry, I could not answer that just now. Please try again in a moment.' }]);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e) => { e.preventDefault(); ask(draft); setDraft(''); };

  const clearHistory = async () => {
    try {
      await api('/api/ai/history', { method: 'DELETE' });
      setTurns([]);
      setHistory([]);
    } catch (err) { setError(err.message); }
  };

  return (
    <div className="ai-layout">
      <div className="ai-thread">
        <div className="chat-head">
          <span className="avatar" style={{ background: 'linear-gradient(135deg,#4f46e5,#0ea5e9)' }}><Bot size={20} /></span>
          <div>
            <div className="fw-bold" style={{ fontSize: 14.5 }}>Scholar AI · Homework Helper</div>
            <div className="text-muted" style={{ fontSize: 11.5 }}>Step-by-step guidance for math, science, English &amp; more</div>
          </div>
          <button type="button" className="btn btn-link btn-sm text-danger ms-auto" onClick={clearHistory} title="Clear history">
            <Trash2 size={16} /> Clear
          </button>
        </div>
        <div className="ai-messages">
          {turns.length === 0 && !busy && (
            <div className="ai-empty">
              <span className="avatar avatar-lg mb-3" style={{ background: 'linear-gradient(135deg,#4f46e5,#0ea5e9)' }}><Sparkles size={22} /></span>
              <h5 className="fw-bold">Ask me anything about your homework</h5>
              <p className="small">Try one of the suggested questions, or type your own — for example an equation, a science concept, or an essay prompt.</p>
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} className={`ai-msg ${t.role === 'user' ? 'user' : 'assistant'} d-flex gap-2 ${t.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <span className="avatar avatar-sm" style={{ background: t.role === 'user' ? '#0f172a' : 'linear-gradient(135deg,#4f46e5,#0ea5e9)' }}>
                {t.role === 'user' ? <User size={14} /> : <Bot size={14} />}
              </span>
              <div>
                <div className="ai-bubble">{renderRich(t.text)}</div>
                {t.role === 'assistant' && t.subject && (
                  <div className="bubble-meta">{t.subject}{t.source === 'openai' ? ' · Live AI' : ' · Built-in tutor'}</div>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="ai-msg assistant"><div className="ai-bubble">Thinking…</div></div>}
          <div ref={bottomRef} />
        </div>
        {error && <div className="alert alert-danger mx-3 mb-2 py-2 small">{error}</div>}
        <form className="chat-composer" onSubmit={onSubmit}>
          <input
            className="form-control"
            placeholder="Ask a homework question… e.g. Solve 2x + 5 = 17"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1500}
            disabled={busy}
          />
          <button className="btn btn-brand px-3" type="submit" disabled={busy || !draft.trim()}>
            <Send size={16} />
          </button>
        </form>
      </div>

      <div>
        <div className="ai-side-card">
          <div className="fw-bold mb-1" style={{ fontSize: 13 }}>Try asking</div>
          <p className="text-muted small mb-3">Tap a prompt to send it instantly.</p>
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="prompt-chip" onClick={() => ask(s)} disabled={busy}>{s}</button>
          ))}
        </div>
        <div className="ai-side-card">
          <div className="fw-bold mb-2" style={{ fontSize: 13 }}>Recent questions</div>
          {history.length === 0 ? (
            <p className="text-muted small mb-0">Your previous questions will appear here.</p>
          ) : history.slice(0, 6).map((c) => (
            <button key={c.id} type="button" className="prompt-chip" onClick={() => ask(c.question)} disabled={busy}>
              {c.question}
              <div className="text-muted" style={{ fontSize: 10.5 }}>{c.subject || 'General'}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
