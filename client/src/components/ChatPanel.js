import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Send, Users, MessageSquare, Search } from 'lucide-react';
import { api, formatTime } from '../api';
import { useSocket } from '../contexts/SocketContext';
import { useAuth } from '../contexts/AuthContext';
import Avatar from './Avatar';

export default function ChatPanel({ defaultMode = 'private' }) {
  const { socket, onlineIds } = useSocket();
  const [contacts, setContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [tab, setTab] = useState(defaultMode);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [typingName, setTypingName] = useState('');
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadContacts = useCallback(async () => {
    try {
      const data = await api('/api/chat/contacts');
      setContacts(data.contacts || []);
      setGroups(data.groups || []);
      setActive((prev) => {
        if (prev) return prev;
        const list = defaultMode === 'group' ? data.groups || [] : data.contacts || [];
        if (!list.length) return null;
        const first = list[0];
        return defaultMode === 'group'
          ? { type: 'group', id: first.id, roomId: `class:${first.id}`, name: first.name, subtitle: `${first.studentCount || 0} members` }
          : { type: 'private', id: first.id, roomId: first.roomId, name: first.name, subtitle: first.role, avatarColor: first.avatarColor };
      });
    } catch (err) {
      setError(err.message);
    }
  }, [defaultMode]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const selectPrivate = (c) =>
    setActive({ type: 'private', id: c.id, roomId: c.roomId, name: c.name, subtitle: c.role, avatarColor: c.avatarColor });
  const selectGroup = (g) =>
    setActive({ type: 'group', id: g.id, roomId: `class:${g.id}`, name: g.name, subtitle: `${g.studentCount || 0} members` });

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    api(`/api/chat/messages?room=${encodeURIComponent(active.roomId)}`)
      .then((data) => {
        if (!cancelled) setMessages(data.messages || []);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => { cancelled = true; };
  }, [active?.roomId]);

  useEffect(() => {
    if (!socket) return undefined;
    const onMessage = (msg) => {
      if (active && msg.roomId === active.roomId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    };
    const onTyping = (data) => {
      if (data.isTyping) setTypingName(data.name);
      else setTypingName('');
    };
    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
    };
  }, [socket, active?.roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingName]);

  const visibleContacts = useMemo(
    () => contacts.filter((c) => `${c.name} ${c.role} ${c.subject || ''}`.toLowerCase().includes(query.toLowerCase())),
    [contacts, query]
  );

  const typingTarget = useMemo(() => {
    if (!active) return '';
    return active.type === 'group' ? active.roomId : `user:${active.id}`;
  }, [active]);

  const handleTyping = (value) => {
    setDraft(value);
    if (socket && typingTarget) socket.emit('typing', { roomId: typingTarget, isTyping: Boolean(value) });
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !active) return;
    setDraft('');
    setError('');
    if (socket) {
      socket.emit('typing', { roomId: typingTarget, isTyping: false });
      const payload = active.type === 'group'
        ? { classId: active.id, message: text }
        : { receiverId: active.id, message: text };
      socket.emit(active.type === 'group' ? 'group:message' : 'private:message', payload, (res) => {
        if (res?.error) {
          setError(res.error);
          setDraft(text);
        }
      });
    } else {
      try {
        const data = await api('/api/chat/messages', {
          method: 'POST',
          body: { room: active.roomId, message: text },
        });
        setMessages((prev) => [...prev, data.message]);
      } catch (err) {
        setError(err.message);
        setDraft(text);
      }
    }
  };

  const onlineSet = useMemo(() => new Set(onlineIds.map(String)), [onlineIds]);
  const { user } = useAuth();
  const currentUserId = user?.id;

  return (
    <div className="chat-layout">
      <div className="chat-sidebar">
        <div className="chat-sidebar-head">
          <div className="tabs-bar mb-2" style={{ marginBottom: 10 }}>
            <button type="button" className={`tab-btn ${tab === 'private' ? 'active' : ''}`} onClick={() => setTab('private')}>
              <MessageSquare size={15} /> Direct
            </button>
            <button type="button" className={`tab-btn ${tab === 'group' ? 'active' : ''}`} onClick={() => setTab('group')}>
              <Users size={15} /> Class Groups
            </button>
          </div>
          <div className="input-icon">
            <Search size={15} />
            <input
              className="form-control form-control-sm"
              placeholder={tab === 'private' ? 'Search people...' : 'Search classes...'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="chat-list">
          {tab === 'private'
            ? visibleContacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chat-contact ${active?.type === 'private' && active.id === c.id ? 'active' : ''}`}
                  onClick={() => selectPrivate(c)}
                >
                  <Avatar name={c.name} color={c.avatarColor} online={onlineSet.has(String(c.id))} size="avatar-sm" />
                  <div className="min-w-0">
                    <div className="chat-contact-name text-truncate">{c.name}</div>
                    <div className="chat-contact-meta text-capitalize">
                      {c.role}{c.subject ? ` · ${c.subject}` : ''}{c.rollNumber ? ` · ${c.rollNumber}` : ''}
                    </div>
                  </div>
                </button>
              ))
            : groups
                .filter((g) => g.name.toLowerCase().includes(query.toLowerCase()))
                .map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`chat-contact ${active?.type === 'group' && active.id === g.id ? 'active' : ''}`}
                    onClick={() => selectGroup(g)}
                  >
                    <span className="avatar avatar-sm" style={{ background: '#0ea5e9' }}><Users size={15} /></span>
                    <div>
                      <div className="chat-contact-name">{g.name} Group</div>
                      <div className="chat-contact-meta">{g.studentCount || 0} students · {g.teacherName || 'Class room'}</div>
                    </div>
                  </button>
                ))}
          {((tab === 'private' && !visibleContacts.length) || (tab === 'group' && !groups.length)) && (
            <div className="text-center text-muted small py-4">No conversations yet</div>
          )}
        </div>
      </div>

      <div className="chat-main">
        {active ? (
          <>
            <div className="chat-head">
              {active.type === 'group'
                ? <span className="avatar" style={{ background: '#0ea5e9' }}><Users size={18} /></span>
                : <Avatar name={active.name} color={active.avatarColor} online={onlineSet.has(String(active.id))} />}
              <div>
                <div className="fw-bold" style={{ fontSize: 14.5 }}>{active.name}{active.type === 'group' ? ' Group' : ''}</div>
                <div className="text-muted" style={{ fontSize: 11.5 }}>
                  {active.type === 'group' ? `Class group chat · ${active.subtitle}` : `${active.subtitle} · ${onlineSet.has(String(active.id)) ? 'Online now' : 'Offline'}`}
                </div>
              </div>
            </div>
            <div className="chat-messages">
              {messages.length === 0 && (
                <div className="text-center text-muted small my-auto">
                  No messages yet. Say hello to start the conversation!
                </div>
              )}
              {messages.map((m) => {
                const mine = String(m.sender) === String(currentUserId);
                return (
                  <div key={m.id} className={`bubble-row ${mine ? 'mine' : ''}`}>
                    {!mine && <Avatar name={m.senderName} color={m.avatarColor} size="avatar-sm" />}
                    <div>
                      <div className="bubble">
                        {active.type === 'group' && !mine && <div className="fw-bold mb-1" style={{ fontSize: 11.5, color: m.avatarColor }}>{m.senderName}</div>}
                        {m.message}
                        <div className="bubble-meta">{formatTime(m.timestamp)}{mine ? ' · You' : ''}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
            {typingName && <div className="typing-line">{typingName} is typing…</div>}
            {error && <div className="alert alert-danger mx-3 mt-2 py-2 small">{error}</div>}
            <form className="chat-composer" onSubmit={sendMessage}>
              <input
                className="form-control"
                placeholder={active.type === 'group' ? `Message ${active.name} group...` : `Message ${active.name}...`}
                value={draft}
                onChange={(e) => handleTyping(e.target.value)}
                maxLength={4000}
              />
              <button className="btn btn-brand px-3" type="submit" disabled={!draft.trim()}>
                <Send size={16} />
              </button>
            </form>
          </>
        ) : (
          <div className="d-flex align-items-center justify-content-center text-muted small h-100">
            Select a conversation to start chatting
          </div>
        )}
      </div>
    </div>
  );
}
