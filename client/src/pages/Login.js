import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, Mail, Lock, Search, Sparkles, MessageSquareText, Users, ShieldCheck, BookOpenCheck } from 'lucide-react';
import { api, initials } from '../api';
import { DEMO_PASSWORD } from '../config';
import { useAuth } from '../contexts/AuthContext';

const ROLE_HOME = { admin: '/admin', teacher: '/teacher', student: '/student' };

export default function Login() {
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lookedUp, setLookedUp] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [hero, setHero] = useState(null);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const lookupTimer = useRef(null);

  useEffect(() => { if (user) navigate(ROLE_HOME[user.role] || '/login', { replace: true }); }, [user, navigate]);
  useEffect(() => {
    api('/api/images').then((d) => {
      const img = (d.images || []).find((i) => i.category === 'hero') || (d.images || [])[0];
      if (img) setHero(img);
    }).catch(() => {});
    api('/api/auth/demo-accounts').then((d) => setDemoAccounts(d.accounts || [])).catch(() => {});
  }, []);

  // Auto-fetch user details when a roll number is typed (admin-site login integration)
  const handleIdentifier = (value) => {
    setIdentifier(value);
    setLookedUp(null);
    setLookupError('');
    if (lookupTimer.current) clearTimeout(lookupTimer.current);
    const roll = value.trim();
    if (!roll.includes('@') && roll.length >= 4) {
      lookupTimer.current = setTimeout(async () => {
        setLookupBusy(true);
        try {
          const data = await api(`/api/auth/lookup?rollNumber=${encodeURIComponent(roll)}`);
          setLookedUp(data.user);
          setLookupError('');
        } catch (err) {
          setLookupError(err.message);
        } finally { setLookupBusy(false); }
      }, 400);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const u = await login(identifier.trim(), password);
      navigate(ROLE_HOME[u.role] || '/login', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  const fillDemo = (account) => {
    setIdentifier(account.rollNumber || '');
    if (account.rollNumber) handleIdentifier(account.rollNumber);
    setPassword(DEMO_PASSWORD);
    setError('');
  };

  if (loading) {
    return <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh' }}><div className="spinner-border text-primary" role="status" /></div>;
  }

  return (
    <div className="login-shell">
      <div className="login-pane">
        <div className="login-inner">
          <div className="brand-mark">
            <span className="brand-icon"><GraduationCap size={21} /></span>
            ScholarOS
          </div>
          <h1 className="login-title">Welcome back</h1>
          <p className="login-sub">Sign in to your school workspace — dashboards, class chat and AI help in one place.</p>

          <form onSubmit={handleSubmit}>
            <label className="form-label" htmlFor="identifier">Email or Roll Number</label>
            <div className="input-icon mb-1">
              {lookedUp ? <Search size={16} /> : <Mail size={16} />}
              <input
                id="identifier"
                className="form-control"
                placeholder="student@school.edu or STU-1001"
                value={identifier}
                onChange={(e) => handleIdentifier(e.target.value)}
                required
                autoComplete="username"
              />
            </div>
            {lookupBusy && <div className="small text-muted mb-2">Looking up roll number…</div>}
            {lookedUp && (
              <div className="lookup-box d-flex align-items-center gap-2 mb-2">
                <span className="avatar avatar-sm" style={{ background: '#4f46e5' }}>{initials(lookedUp.name)}</span>
                <div>
                  <div className="fw-bold" style={{ fontSize: 13 }}>{lookedUp.name}</div>
                  <div className="text-muted" style={{ fontSize: 11.5, textTransform: 'capitalize' }}>
                    {lookedUp.role} · {lookedUp.className || 'No class assigned'} · {lookedUp.email}
                  </div>
                </div>
                <ShieldCheck size={18} className="ms-auto" color="#10b981" />
              </div>
            )}
            {lookupError && !lookedUp && identifier.trim().length >= 4 && !identifier.includes('@') && (
              <div className="small text-danger mb-2">{lookupError}</div>
            )}

            <label className="form-label mt-3" htmlFor="password">Password</label>
            <div className="input-icon mb-3">
              <Lock size={16} />
              <input
                id="password"
                type="password"
                className="form-control"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            {error && <div className="alert alert-danger alert-soft py-2">{error}</div>}

            <button type="submit" className="btn btn-brand w-100 py-2" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-4">
            <div className="small fw-bold text-muted mb-2">DEMO ACCOUNTS · password {DEMO_PASSWORD}</div>
            <div className="demo-chip-row">
              {demoAccounts.map((a) => (
                <button key={a.role} type="button" className="demo-chip" onClick={() => fillDemo(a)}>
                  {a.role === 'admin' ? '👑' : a.role === 'teacher' ? '👩‍🏫' : '🎒'} {a.name} ({a.role})
                </button>
              ))}
              {demoAccounts.length === 0 && <span className="small text-muted">Loading demo accounts…</span>}
            </div>
          </div>

          <p className="small text-muted mt-4 mb-0">
            New to the school? Ask your administrator for an account — admins can create students and teachers from the Admin dashboard.
          </p>
        </div>
      </div>

      <div className="login-hero">
        {hero?.url && <img src={hero.url} alt={hero.title || 'School campus'} />}
        <div>
          <span className="hero-badge"><Sparkles size={13} /> AI-powered school management</span>
        </div>
        <div>
          <h2 className="hero-headline">One campus.<br />Every classroom connected.</h2>
          <p className="hero-copy">
            ScholarOS brings administrators, teachers and students together with real-time class chat,
            role-based dashboards and a built-in AI homework helper.
          </p>
          <div className="hero-features">
            <span className="hero-feature"><MessageSquareText size={14} /> Private &amp; group chat</span>
            <span className="hero-feature"><Sparkles size={14} /> AI homework help</span>
            <span className="hero-feature"><Users size={14} /> Class management</span>
            <span className="hero-feature"><BookOpenCheck size={14} /> Live user monitoring</span>
          </div>
        </div>
      </div>
    </div>
  );
}
