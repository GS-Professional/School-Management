import React, { useEffect, useState } from 'react';
import { LayoutDashboard, MessageSquareText, Users, BookOpen, Hash } from 'lucide-react';
import Layout from '../components/Layout';
import ChatPanel from '../components/ChatPanel';
import { api } from '../api';
import { useAuth } from '../contexts/AuthContext';

export default function TeacherDashboard() {
  const { user } = useAuth();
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

  const myClasses = classes.filter((c) => String(c.teacherId) === String(user.id) || String(c.id) === String(user.classId));
  const myStudents = contacts.filter((c) => c.role === 'student');

  const nav = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
    { key: 'chat', label: 'Messages', icon: <MessageSquareText size={17} />, count: contacts.length || undefined },
  ];

  return (
    <Layout
      title={tab === 'chat' ? 'Messages' : `Good day, ${user.name.split(' ')[0]}`}
      subtitle={tab === 'chat' ? 'Chat privately with your students or post in your class groups.' : `${user.subject || 'Teacher'} dashboard · ${user.className || 'Your classes'}`}
      nav={nav}
      active={tab}
      onNavigate={setTab}
    >
      {tab === 'overview' && (
        <>
          <div className="row g-3 mb-4">
            <div className="col-md-4 col-sm-6">
              <div className="kpi-card">
                <span className="kpi-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}><BookOpen size={21} /></span>
                <div><div className="kpi-value">{myClasses.length}</div><div className="kpi-label">My classes</div></div>
              </div>
            </div>
            <div className="col-md-4 col-sm-6">
              <div className="kpi-card">
                <span className="kpi-icon" style={{ background: '#dbeafe', color: '#1d4ed8' }}><Users size={21} /></span>
                <div><div className="kpi-value">{myStudents.length}</div><div className="kpi-label">Students I can message</div></div>
              </div>
            </div>
            <div className="col-md-4 col-sm-6">
              <div className="kpi-card">
                <span className="kpi-icon" style={{ background: '#dcfce7', color: '#15803d' }}><Hash size={21} /></span>
                <div><div className="kpi-value">{classes.length}</div><div className="kpi-label">Total class groups</div></div>
              </div>
            </div>
          </div>

          <div className="card-soft mb-4">
            <h5 className="fw-bold mb-3" style={{ fontSize: 16 }}>My classes</h5>
            {loading ? <div className="spinner-border spinner-border-sm text-primary" /> : myClasses.length === 0 ? (
              <p className="text-muted small mb-0">No class assigned yet. Your administrator can assign you a class from the Admin dashboard.</p>
            ) : (
              <div className="row g-3">
                {myClasses.map((c) => (
                  <div className="col-md-4" key={c.id}>
                    <div className="border rounded-3 p-3 h-100">
                      <div className="fw-bold">{c.name} Group</div>
                      <div className="text-muted small">{c.grade || ''} · {c.studentCount || 0} students</div>
                      <button type="button" className="btn btn-soft btn-sm mt-2" onClick={() => setTab('chat')}>Open group chat</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-soft">
            <h5 className="fw-bold mb-2" style={{ fontSize: 16 }}>Quick tips</h5>
            <ul className="small text-muted mb-0" style={{ lineHeight: 1.9 }}>
              <li>Use <strong>Messages → Class Groups</strong> to post announcements to your whole class.</li>
              <li>Use <strong>Direct</strong> chats for one-on-one questions with a student.</li>
              <li>Students always see your name and subject next to your messages — keep it friendly and clear.</li>
            </ul>
          </div>
        </>
      )}
      {tab === 'chat' && <ChatPanel defaultMode="group" />}
    </Layout>
  );
}
