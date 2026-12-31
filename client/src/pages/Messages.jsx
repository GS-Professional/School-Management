import { useEffect, useMemo, useRef, useState } from 'react';
import { Send, Users } from 'lucide-react';
import { io } from 'socket.io-client';
import Avatar from '../components/Avatar.jsx';
import { Button, cx, Empty, Input, PageTitle, Sheet, Tabs } from '../components/ui.jsx';
import { backend } from '../lib/api.js';
import { useMe } from '../lib/session.jsx';

const portraitFor = (id) => {
  let h = 2166136261;
  const s = String(id);
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 760;
};
const timeOf = (v) => (v ? new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

export default function Messages() {
  const { data: me } = useMe();
  const [tab, setTab] = useState('private');
  const [contacts, setContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [onlineIds, setOnlineIds] = useState([]);
  const [typing, setTyping] = useState('');
  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const activeRef = useRef(null);
  activeRef.current = active;

  useEffect(() => {
    backend.get('/api/chat/contacts')
      .then((d) => {
        setContacts(d.contacts || []);
        setGroups(d.groups || []);
        const firstContact = (d.contacts || [])[0];
        const firstGroup = (d.groups || [])[0];
        if (firstContact) setActive({ type: 'private', id: firstContact.id, roomId: firstContact.roomId, name: firstContact.name, meta: firstContact.role, color: firstContact.avatarColor });
        else if (firstGroup) setActive({ type: 'group', id: firstGroup.id, roomId: `class:${firstGroup.id}`, name: `${firstGroup.name} Group`, meta: `${firstGroup.studentCount || 0} students` });
      })
      .catch((e) => setError(e.message));

    const socket = io(undefined, { withCredentials: true, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('presence:update', ({ onlineIds: ids }) => setOnlineIds(ids || []));
    socket.on('message:new', (msg) => {
      if (activeRef.current && msg.roomId === activeRef.current.roomId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    });
    socket.on('typing', (d) => setTyping(d.isTyping ? d.name : ''));
    return () => socket.disconnect();
  }, []);

  useEffect(() => {
    if (!active) return;
    setMessages([]);
    backend.get(`/api/chat/messages?room=${encodeURIComponent(active.roomId)}`)
      .then((d) => setMessages(d.messages || []))
      .catch((e) => setError(e.message));
  }, [active?.roomId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length, typing]);

  const onlineSet = useMemo(() => new Set(onlineIds.map(String)), [onlineIds]);
  const typingTarget = active ? (active.type === 'group' ? active.roomId : `user:${active.id}`) : '';

  const send = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !active) return;
    setDraft('');
    setError('');
    const socket = socketRef.current;
    socket?.emit('typing', { roomId: typingTarget, isTyping: false });
    const done = (res) => {
      if (res?.error) { setError(res.error); setDraft(text); }
      if (res?.message) setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
    };
    if (active.type === 'group') socket?.emit('group:message', { classId: active.id, message: text }, done);
    else socket?.emit('private:message', { receiverId: active.id, message: text }, done);
    if (!socket?.connected) {
      try {
        const data = await backend.post('/api/chat/messages', { room: active.roomId, message: text });
        setMessages((prev) => [...prev, data.message]);
      } catch (err) { setError(err.message); setDraft(text); }
    }
  };

  return (
    <>
      <PageTitle title="Messages" sub="Private chats with teachers and classmates, plus every class group." />
      {error && <p role="alert" className="rise mb-4 font-medium text-red">{error}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[300px_1fr]">
        <Sheet className="p-3">
          <Tabs label="Conversations" value={tab} onChange={setTab} options={[{ value: 'private', label: 'Direct' }, { value: 'group', label: 'Class groups' }]} />
          <div className="mt-3 grid max-h-[55dvh] gap-1 overflow-y-auto">
            {tab === 'private' && contacts.map((c, i) => (
              <button key={c.id} type="button" onClick={() => setActive({ type: 'private', id: c.id, roomId: c.roomId, name: c.name, meta: `${c.role}${c.subject ? ` · ${c.subject}` : ''}`, color: c.avatarColor })}
                className={cx('rise flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', active?.type === 'private' && active.id === c.id ? 'bg-ink/6 font-semibold' : 'hover:bg-raised')} style={{ '--i': i }}>
                <span className="relative shrink-0">
                  <Avatar id={portraitFor(c.id)} size={40} />
                  <i className={cx('absolute right-0 bottom-0 size-3 rounded-full border-2 border-sheet', onlineSet.has(String(c.id)) || c.online ? 'bg-green' : 'bg-faint')} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{c.name}</span>
                  <span className="block truncate text-sm text-mute capitalize">{c.role}{c.subject ? ` · ${c.subject}` : ''}{c.rollNumber ? ` · ${c.rollNumber}` : ''}</span>
                </span>
              </button>
            ))}
            {tab === 'group' && groups.map((g, i) => (
              <button key={g.id} type="button" onClick={() => setActive({ type: 'group', id: g.id, roomId: `class:${g.id}`, name: `${g.name} Group`, meta: `${g.studentCount || 0} students · ${g.teacherName || 'Class room'}` })}
                className={cx('rise flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', active?.type === 'group' && active.id === g.id ? 'bg-ink/6 font-semibold' : 'hover:bg-raised')} style={{ '--i': i }}>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--color-sky)_35%,var(--sheet))]"><Users className="size-5" /></span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{g.name} Group</span>
                  <span className="block truncate text-sm text-mute">{g.studentCount || 0} students · {g.teacherName || 'Class room'}</span>
                </span>
              </button>
            ))}
            {tab === 'private' && contacts.length === 0 && <p className="p-3 text-sm text-mute">No one to message yet.</p>}
            {tab === 'group' && groups.length === 0 && <p className="p-3 text-sm text-mute">No class groups yet.</p>}
          </div>
        </Sheet>

        <Sheet className="flex min-h-[520px] flex-col overflow-hidden">
          {active ? (
            <>
              <header className="flex items-center gap-3 border-b border-line px-5 py-4">
                {active.type === 'group'
                  ? <span className="grid size-10 place-items-center rounded-full bg-[color-mix(in_oklab,var(--color-sky)_35%,var(--sheet))]"><Users className="size-5" /></span>
                  : <span className="relative shrink-0"><Avatar id={portraitFor(active.id)} size={40} /><i className={cx('absolute right-0 bottom-0 size-3 rounded-full border-2 border-sheet', onlineSet.has(String(active.id)) ? 'bg-green' : 'bg-faint')} /></span>}
                <div>
                  <p className="font-semibold">{active.name}</p>
                  <p className="text-sm text-mute">{active.meta}</p>
                </div>
              </header>
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-5">
                {messages.length === 0 && (
                  <div className="m-auto max-w-sm text-center text-mute">
                    <p className="font-display text-xl font-semibold text-ink">Say hello</p>
                    <p className="mt-1 text-sm">No messages yet — start the conversation below.</p>
                  </div>
                )}
                {messages.map((m) => {
                  const mine = String(m.sender) === String(me.id);
                  return (
                    <div key={m.id} className={cx('bubble-in flex max-w-[78%] gap-2.5', mine && 'self-end flex-row-reverse')}>
                      {!mine && <Avatar id={portraitFor(m.sender)} size={32} />}
                      <div className={cx('rounded-[20px] px-4 py-2.5 leading-relaxed whitespace-pre-wrap', mine ? 'rounded-br-md bg-ink text-sheet' : 'rounded-bl-md bg-raised')}>
                        {active.type === 'group' && !mine && <p className="mb-0.5 text-[13px] font-semibold">{m.senderName}</p>}
                        {m.message}
                        <p className={cx('mt-1 text-[12px]', mine ? 'text-sheet/60' : 'text-mute')}>{timeOf(m.timestamp)}{mine ? ' · You' : ''}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
              {typing && <p className="px-5 pb-1 text-sm text-mute italic">{typing} is typing…</p>}
              <form onSubmit={send} className="flex gap-2 border-t border-line p-4">
                <Input value={draft} onChange={(e) => { setDraft(e.target.value); socketRef.current?.emit('typing', { roomId: typingTarget, isTyping: Boolean(e.target.value) }); }}
                  placeholder={`Message ${active.name}…`} maxLength={4000} aria-label="Message" />
                <Button type="submit" kind="ink" disabled={!draft.trim()} className="h-11 px-4"><Send className="size-[18px]" /></Button>
              </form>
            </>
          ) : (
            <Empty title="Pick a conversation">Your chats will appear here.</Empty>
          )}
        </Sheet>
      </div>
    </>
  );
}
