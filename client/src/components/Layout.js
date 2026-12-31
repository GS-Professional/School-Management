import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, LogOut, ExternalLink, Bell } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import Avatar from './Avatar';

export default function Layout({ title, subtitle, nav = [], active, onNavigate, headerActions, children }) {
  const { user, logout, storeMode } = useAuth();
  const { notifications } = useSocket();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate(user.role === 'admin' ? '/admin' : '/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/" className="brand-mark">
          <span className="brand-icon"><GraduationCap size={21} /></span>
          <span>ScholarOS</span>
        </Link>
        {nav.length > 0 && <div className="sidebar-section">Workspace</div>}
        {nav.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-item ${active === item.key ? 'active' : ''}`}
            onClick={() => onNavigate(item.key)}
          >
            {item.icon}
            <span className="nav-label">{item.label}</span>
            {item.count !== undefined && <span className="nav-count">{item.count}</span>}
          </button>
        ))}
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <Avatar name={user.name} color={user.avatarColor} size="avatar-sm" />
            <div className="sidebar-user-text">
              <div className="sidebar-user-name">{user.name}</div>
              <div className="sidebar-user-role">{user.role} · {user.className || 'Dashboard'}</div>
            </div>
          </div>
          {user.role === 'admin' ? (
            <a className="nav-item" href="/login" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
              <ExternalLink size={16} />
              <span className="nav-label">Main site login</span>
            </a>
          ) : null}
          <button type="button" className="nav-item" onClick={handleLogout}>
            <LogOut size={16} />
            <span className="nav-label">Sign out</span>
          </button>
          {storeMode === 'memory' && (
            <div style={{ fontSize: 10.5, color: '#64748b', padding: '10px 4px 0', lineHeight: 1.4 }}>
              Demo data mode · set MONGODB_URI for MongoDB
            </div>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <h1 className="page-title">{title}</h1>
            {subtitle && <p className="page-subtitle">{subtitle}</p>}
          </div>
          <div className="d-flex align-items-center gap-2">
            <span className="position-relative d-inline-flex">
              <Bell size={19} color="#475569" />
              {notifications.length > 0 && (
                <span className="status-dot status-online" style={{ position: 'absolute', top: -2, right: -2 }} />
              )}
            </span>
            {headerActions}
            <Avatar name={user.name} color={user.avatarColor} size="avatar-sm" />
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>

      <div className="toast-stack">
        {notifications.map((n) => (
          <div className="toast-item" key={n.id}>
            <strong>{n.from}</strong> · {n.message}
          </div>
        ))}
      </div>
    </div>
  );
}
