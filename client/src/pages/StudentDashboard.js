import React, { useEffect, useState } from 'react';
import { LayoutDashboard, MessageSquareText, Sparkles, Users, BookOpen, Hash } from 'lucide-react';
import Layout from '../components/Layout';
import ChatPanel from '../components/ChatPanel';
import AiHelper from '../components/AiHelper';
import { api } from '../api';
import { useAuth } from '../contexts/AuthContext';

export default function StudentDashboard() {
  const { user, aiEnabled } = useAuth();
  const [tab, setTab] = useState('overview');
  const [classes, setClasses] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api('/api/classes').catch(() => ({ classes: [] })),
      api('/api/chat/contacts').catch(() => ({ contacts: [], groups: [] })),
    ]).then(([c, chat]) => {
      setClasses(c.classes || []);
      setContacts(chat.contacts || []);
    }).finally(() => setLoading(false));
  }, []);

  const myClass = classes.find((c) => String(c.id) === String(user.classId));
  const myTeacher = classes.length ? myClass : null;

  const nav = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { key: 'chat', label: 'Messages', icon: <MessageSquareText size={17} />, count: contacts.length || undefined },
    { key: 'ai', label: 'AI Homework Helper', icon: <Sparkles size={17} /> },
  ];

  const titles = {
    overview: [`Good day, ${user.name.split(' ')[0]}`, `${user.className || 'Student'} dashboard · Roll ${user.rollNumber || '—'}`],
    chat: ['Messages', 'Chat with your teacher, classmates and your class group.'],
    ai: ['AI Homework Helper', aiEnabled ? 'Live AI answers, step by step.' : 'Built-in tutor mode — add OPENAI_API_KEY on the server for live AI answers.'],
  };

  return (
    <Layout title={titles[tab][0]} subtitle={titles[tab][1]} nav={nav} active={tab} onNavigate={setTab}>
      {tab === 'overview' && (
        <>
          <div className="row g-3 mb-4">
            <div className="col-md-4 col-sm-6">
              <div className="kpi-card">
                <span className="kpi-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}><BookOpen size={21} /></span>
                <div><div className="kpi-value" style={{ fontSize: 20 }}>{user.className || '—'}</div><div className="kpi-label">My class</div></div>
              </div>
            </div>
            <div className="col-md-4 col-sm-6">
              <div className="kpi-card">
                <span className="kpi-icon" style={{ background: '#dbeafe', color: '#1d4ed8' }}><Users size={21} /></span>
                <div><div className="kpi-value" style={{ fontSize: 20 }}>{myClass ? `${myClass.studentCount || 0} students` : '—'}</div><div className="kpi-label">Classmates</div></div>
              </div>
            </div>
            <div className="col-md-4 col-sm-6">
              <div className="kpi-card">
                <span className="kpi-icon" style={{ background: '#fef3c7', color: '#b45309' }}><Hash size={21} /></span>
                <div><div className="kpi-value" style={{ fontSize: 20 }}>{user.rollNumber || '—'}</div><div className="kpi-label">Roll number</div></div>
              </div>
            </div>
          </div>

          {loading ? <div className="spinner-border spinner-border-sm text-primary" /> : (
            <div className="row g-3">
              <div className="col-lg-6">
                <div className="card-soft h-100">
                  <h5 className="fw-bold mb-2" style={{ fontSize: 16 }}>Your class group</h5>
                  <p className="text-muted small">Post questions and see announcements from {myTeacher?.teacherName || 'your teacher'} in the {user.className || 'class'} group.</p>
                  <button type="button" className="btn btn-brand btn-sm" onClick={() => setTab('chat')}>Open messages</button>
                </div>
              </div>
              <div className="col-lg-6">
                <div className="card-soft h-100" style={{ background: 'linear-gradient(135deg,#312e81,#4f46e5)', color: '#fff', borderColor: 'transparent' }}>
                  <h5 className="fw-bold mb-2" style={{ fontSize: 16 }}>Stuck on homework?</h5>
                  <p className="small" style={{ color: 'rgba(255,255,255,0.82)' }}>Ask Scholar AI — get step-by-step explanations for equations, concepts and essays.</p>
                  <button type="button" className="btn btn-light btn-sm fw-bold" onClick={() => setTab('ai')}>
                    <Sparkles size={14} className="me-1" /> Ask Scholar AI
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {tab === 'chat' && <ChatPanel defaultMode="private" />}
      {tab === 'ai' && <AiHelper />}
    </Layout>
  );
}
