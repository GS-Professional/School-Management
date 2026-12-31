import { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, Trash2, User } from 'lucide-react';
import { Button, Input, PageTitle, Sheet, cx } from '../components/ui.jsx';
import { backend } from '../lib/api.js';

const SUGGESTIONS = [
  'Solve 3x + 4 = 19',
  'What is 48 × 12 ÷ 8?',
  'Explain photosynthesis in simple words',
  'How do I write a good paragraph for an essay?',
  'What caused World War II?',
];

function renderRich(text) {
  return String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i} className="rounded bg-ink/8 px-1">{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}

export default function AiHelper() {
  const [turns, setTurns] = useState([]);
  const [history, setHistory] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadHistory = async () => {
    try {
      const data = await backend.get('/api/ai/history');
      const chats = data.chats || [];
      setHistory(chats);
      setTurns((prev) => (prev.length ? prev : chats.flatMap((c) => [
        { role: 'user', text: c.question },
        { role: 'assistant', text: c.answer, subject: c.subject, source: c.source },
      ])));
    } catch { /* history is a nice-to-have */ }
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
      const data = await backend.post('/api/ai', { question: q });
      const chat = data.chat || {};
      setTurns((prev) => [...prev, { role: 'assistant', text: chat.answer || 'No answer returned.', subject: chat.subject, source: data.source }]);
      loadHistory();
    } catch (err) {
      setError(err.message);
      setTurns((prev) => [...prev, { role: 'assistant', text: 'Sorry, I could not answer that just now. Please try again in a moment.' }]);
    } finally { setBusy(false); }
  };

  const clearHistory = async () => {
    try { await backend.delete('/api/ai/history'); setTurns([]); setHistory([]); }
    catch (err) { setError(err.message); }
  };

  return (
    <>
      <PageTitle title="AI Homework Helper" sub="Step-by-step help for maths, science, English and more — ask anything.">
        <Button kind="plain" onClick={clearHistory}><Trash2 className="size-4" />Clear history</Button>
      </PageTitle>
      {error && <p role="alert" className="rise mb-4 font-medium text-red">{error}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_300px]">
        <Sheet className="flex h-[calc(100dvh-220px)] min-h-[480px] flex-col overflow-hidden">
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
            {turns.length === 0 && !busy && (
              <div className="m-auto max-w-sm text-center">
                <span className="rise mx-auto mb-4 grid size-14 place-items-center rounded-full bg-sun text-poster"><Sparkles className="size-6" /></span>
                <h2 className="font-display text-2xl font-semibold">Stuck on homework?</h2>
                <p className="mt-2 text-mute">Type a question — an equation, a science idea, an essay prompt — and we'll work through it step by step.</p>
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={cx('rise flex max-w-[88%] gap-2.5', t.role === 'user' ? 'self-end flex-row-reverse' : 'self-start')} style={{ '--i': Math.min(i, 8) }}>
                <span className={cx('grid size-8 shrink-0 place-items-center rounded-full', t.role === 'user' ? 'bg-ink text-sheet' : 'bg-sun text-poster')}>
                  {t.role === 'user' ? <User className="size-4" /> : <Bot className="size-4" />}
                </span>
                <div>
                  <div className={cx('rounded-[20px] px-4 py-3 leading-relaxed whitespace-pre-wrap', t.role === 'user' ? 'rounded-br-md bg-ink text-sheet' : 'rounded-bl-md bg-raised')}>
                    {renderRich(t.text)}
                  </div>
                  {t.role === 'assistant' && t.subject && <p className="mt-1 text-[13px] text-mute">{t.subject}{t.source === 'openai' ? ' · Live AI' : ' · Built-in tutor'}</p>}
                </div>
              </div>
            ))}
            {busy && <div className="rise self-start rounded-[20px] rounded-bl-md bg-raised px-4 py-3 text-mute">Thinking…</div>}
            <div ref={bottomRef} />
          </div>
          <form className="flex gap-2 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); ask(draft); setDraft(''); }}>
            <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask a homework question… e.g. Solve 2x + 5 = 17" maxLength={1500} disabled={busy} aria-label="Your question" />
            <Button type="submit" kind="ink" disabled={busy || !draft.trim()} className="h-11 px-4"><Send className="size-[18px]" /></Button>
          </form>
        </Sheet>

        <div className="grid gap-5">
          <aside className="paper rise rounded-[32px] bg-mint p-6 text-poster" style={{ '--i': 2 }}>
            <h2 className="font-display text-xl font-semibold">Try asking</h2>
            <p className="mt-1 text-poster/70">Tap a prompt to send it instantly.</p>
            <div className="mt-4 grid gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" disabled={busy} onClick={() => ask(s)}
                  className="rounded-2xl bg-white/55 px-4 py-2.5 text-left font-medium transition hover:bg-white/80 active:scale-[.98] disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          </aside>
          <Sheet className="p-6">
            <h2 className="font-display text-lg font-semibold">Recent questions</h2>
            {history.length === 0 ? (
              <p className="mt-2 text-sm text-mute">Your previous questions will appear here.</p>
            ) : (
              <div className="mt-3 grid gap-2">
                {history.slice(0, 6).map((c) => (
                  <button key={c.id} type="button" disabled={busy} onClick={() => ask(c.question)}
                    className="rounded-2xl bg-raised px-4 py-2.5 text-left transition hover:bg-ink/6 active:scale-[.98] disabled:opacity-50">
                    <span className="block truncate font-medium">{c.question}</span>
                    <span className="block text-sm text-mute">{c.subject || 'General'}</span>
                  </button>
                ))}
              </div>
            )}
          </Sheet>
        </div>
      </div>
    </>
  );
}
