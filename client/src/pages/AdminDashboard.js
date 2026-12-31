import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, Users, BookOpen, Image as ImageIcon, MessageSquareText,
  UserPlus, Pencil, Trash2, LogOut, Search, X, GraduationCap, Database,
} from 'lucide-react';
import Layout from '../components/Layout';
import ChatPanel from '../components/ChatPanel';
import Avatar from '../components/Avatar';
import { api, formatDate } from '../api';
import { DEMO_PASSWORD } from '../config';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';

const emptyUser = { name: '', email: '', password: '', role: 'student', classId: '', rollNumber: '', subject: '', phone: '' };
const emptyClass = { name: '', grade: '', description: '', teacherId: '' };
const emptyImage = { title: '', url: '', category: 'gallery', description: '' };

export default function AdminDashboard() {
  const { user } = useAuth();
  const { onlineIds } = useSocket();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [activeUsers, setActiveUsers] = useState([]);
  const [users, setUsers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // users tab state
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [userForm, setUserForm] = useState(emptyUser);
  const [editingUser, setEditingUser] = useState(null);
  const [showUserForm, setShowUserForm] = useState(false);

  // classes tab state
  const [classForm, setClassForm] = useState(emptyClass);
  const [editingClass, setEditingClass] = useState(null);
  const [showClassForm, setShowClassForm] = useState(false);

  // images tab state
  const [imageForm, setImageForm] = useState(emptyImage);
  const [editingImage, setEditingImage] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [showImageForm, setShowImageForm] = useState(false);

  const flash = (msg) => { setNotice(msg); setTimeout(() => setNotice(''), 4000); };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [s, a, u, c, i] = await Promise.all([
        api('/api/admin/stats').catch(() => ({})),
        api('/api/admin/active-users').catch(() => ({ users: [] })),
        api('/api/users').catch(() => ({ users: [] })),
        api('/api/classes').catch(() => ({ classes: [] })),
        api('/api/images').catch(() => ({ images: [] })),
      ]);
      setStats(s); setActiveUsers(a.users || []); setUsers(u.users || []); setClasses(c.classes || []); setImages(i.images || []);
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const onlineSet = new Set(onlineIds.map(String));
  const teachers = users.filter((u) => u.role === 'teacher');

  // ---------- Users ----------
  const submitUser = async (e) => {
    e.preventDefault(); setError('');
    try {
      if (editingUser) {
        const body = { ...userForm };
        if (!body.password) delete body.password;
        await api(`/api/users/${editingUser.id}`, { method: 'PUT', body });
        flash('User updated');
      } else {
        const data = await api('/api/users', { method: 'POST', body: { ...userForm, password: userForm.password || DEMO_PASSWORD } });
        flash(data.temporaryPassword ? `User created · temporary password: ${data.temporaryPassword}` : 'User created');
      }
      setUserForm(emptyUser); setEditingUser(null); setShowUserForm(false); loadAll();
    } catch (err) { setError(err.message); }
  };

  const deleteUser = async (u) => {
    if (!window.confirm(`Delete ${u.name} (${u.email})? This also removes their messages.`)) return;
    try { await api(`/api/users/${u.id}`, { method: 'DELETE' }); flash(`${u.name} deleted`); loadAll(); }
    catch (err) { setError(err.message); }
  };

  const kickUser = async (u) => {
    if (!window.confirm(`Sign out ${u.name} from all devices?`)) return;
    try { const d = await api(`/api/admin/users/${u.id}/kick`, { method: 'POST' }); flash(d.message); loadAll(); }
    catch (err) { setError(err.message); }
  };

  // ---------- Classes ----------
  const submitClass = async (e) => {
    e.preventDefault(); setError('');
    try {
      if (editingClass) { await api(`/api/classes/${editingClass.id}`, { method: 'PUT', body: classForm }); flash('Class updated'); }
      else { await api('/api/classes', { method: 'POST', body: classForm }); flash('Class created'); }
      setClassForm(emptyClass); setEditingClass(null); setShowClassForm(false); loadAll();
    } catch (err) { setError(err.message); }
  };

  const deleteClass = async (c) => {
    if (!window.confirm(`Delete ${c.name}? Members will be unassigned.`)) return;
    try { await api(`/api/classes/${c.id}`, { method: 'DELETE' }); flash('Class deleted'); loadAll(); }
    catch (err) { setError(err.message); }
  };

  // ---------- Images ----------
  const submitImage = async (e) => {
    e.preventDefault(); setError('');
    try {
      if (editingImage) {
        await api(`/api/images/${editingImage.id}`, { method: 'PUT', body: imageForm });
        flash('Image updated');
      } else if (imageFile) {
        const fd = new FormData();
        fd.append('file', imageFile);
        fd.append('title', imageForm.title); fd.append('category', imageForm.category); fd.append('description', imageForm.description);
        await api('/api/images', { method: 'POST', body: fd });
        flash('Image uploaded');
      } else {
        await api('/api/images', { method: 'POST', body: imageForm });
        flash('Image added');
      }
      setImageForm(emptyImage); setEditingImage(null); setImageFile(null); setShowImageForm(false); loadAll();
    } catch (err) { setError(err.message); }
  };

  const deleteImage = async (img) => {
    if (!window.confirm(`Remove "${img.title}" from the main site?`)) return;
    try { await api(`/api/images/${img.id}`, { method: 'DELETE' }); flash('Image removed'); loadAll(); }
    catch (err) { setError(err.message); }
  };

  const filteredUsers = users.filter((u) =>
    (!roleFilter || u.role === roleFilter) &&
    (!search || `${u.name} ${u.email} ${u.rollNumber || ''} ${u.subject || ''}`.toLowerCase().includes(search.toLowerCase()))
  );

  const nav = [
    { key: 'overview', label: 'Overview & Monitoring', icon: <LayoutDashboard size={17} /> },
    { key: 'users', label: 'User Management', icon: <Users size={17} />, count: users.length || undefined },
    { key: 'classes', label: 'Classes', icon: <BookOpen size={17} />, count: classes.length || undefined },
    { key: 'images', label: 'Site Images', icon: <ImageIcon size={17} />, count: images.length || undefined },
    { key: 'chat', label: 'Messages', icon: <MessageSquareText size={17} /> },
  ];

  const titles = {
    overview: ['Admin Overview', 'Live monitoring, stats and quick actions for ScholarOS.'],
    users: ['User Management', 'Add, update and remove students and teachers; assign classes and roll numbers.'],
    classes: ['Class Management', 'Each class gets its own group chat room automatically.'],
    images: ['Image Management', 'Control the images shown on the main-site login page.'],
    chat: ['Messages', 'Chat privately with any user or post in any class group.'],
  };

  return (
    <Layout title={titles[tab][0]} subtitle={titles[tab][1]} nav={nav} active={tab} onNavigate={setTab}
      headerActions={
        <span className="badge rounded-pill" style={{ background: stats?.storeMode === 'mongodb' ? '#dcfce7' : '#fef3c7', color: stats?.storeMode === 'mongodb' ? '#15803d' : '#92400e' }}>
          <Database size={11} className="me-1" />{stats?.storeMode === 'mongodb' ? 'MongoDB' : 'Demo data mode'}
        </span>
      }
    >
      {error && <div className="alert alert-danger alert-soft d-flex justify-content-between align-items-center">{error}<button type="button" className="btn-close btn-sm" onClick={() => setError('')} /></div>}
      {notice && <div className="alert alert-success alert-soft">{notice}</div>}

      {tab === 'overview' && (
        <>
          <div className="row g-3 mb-4">
            {[
              { label: 'Students', value: stats?.students ?? '—', bg: '#dcfce7', color: '#15803d', icon: <GraduationCap size={21} /> },
              { label: 'Teachers', value: stats?.teachers ?? '—', bg: '#dbeafe', color: '#1d4ed8', icon: <Users size={21} /> },
              { label: 'Classes', value: stats?.classes ?? '—', bg: '#eef2ff', color: '#4f46e5', icon: <BookOpen size={21} /> },
              { label: 'Online now', value: stats?.onlineNow ?? onlineSet.size, bg: '#fef3c7', color: '#b45309', icon: <span className="status-dot status-online" style={{ width: 12, height: 12 }} /> },
            ].map((k) => (
              <div className="col-md-3 col-sm-6" key={k.label}>
                <div className="kpi-card">
                  <span className="kpi-icon" style={{ background: k.bg, color: k.color }}>{k.icon}</span>
                  <div><div className="kpi-value">{k.value}</div><div className="kpi-label">{k.label}</div></div>
                </div>
              </div>
            ))}
          </div>

          <div className="card-soft">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div>
                <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>User Monitoring — who is logged in</h5>
                <span className="text-muted small">Sign out a user remotely or remove their account entirely.</span>
              </div>
              <button type="button" className="btn btn-soft btn-sm" onClick={loadAll}>Refresh</button>
            </div>
            {loading ? <div className="spinner-border spinner-border-sm text-primary" /> : (
              <div className="table-responsive">
                <table className="table">
                  <thead><tr><th>User</th><th>Role</th><th>Class</th><th>Status</th><th>Last active</th><th className="text-end">Actions</th></tr></thead>
                  <tbody>
                    {activeUsers.map((u) => {
                      const online = onlineSet.has(String(u.id)) || u.online;
                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <Avatar name={u.name} color={u.avatarColor} size="avatar-sm" online={online} />
                              <div>
                                <div className="fw-bold" style={{ fontSize: 13 }}>{u.name}{u.isCurrentUser && <span className="text-muted fw-normal"> (you)</span>}</div>
                                <div className="text-muted" style={{ fontSize: 11.5 }}>{u.email} · {u.rollNumber || 'no roll no.'}</div>
                              </div>
                            </div>
                          </td>
                          <td><span className={`role-pill role-${u.role}`}>{u.role}</span></td>
                          <td>{u.className || classes.find((c) => String(c.id) === String(u.classId))?.name || '—'}</td>
                          <td><span className={`status-dot ${online ? 'status-online' : 'status-offline'} me-1`} />{online ? 'Online' : 'Offline'}</td>
                          <td className="text-muted">{formatDate(u.lastActive)}</td>
                          <td className="text-end text-nowrap">
                            {!u.isCurrentUser && (
                              <>
                                <button type="button" className="btn btn-sm btn-outline-warning me-1" title="Sign out everywhere" onClick={() => kickUser(u)}><LogOut size={14} /></button>
                                <button type="button" className="btn btn-sm btn-outline-danger" title="Remove user" onClick={() => deleteUser(u)}><Trash2 size={14} /></button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {activeUsers.length === 0 && <p className="text-muted small mb-0">No users found.</p>}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'users' && (
        <>
          <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
            <div className="input-icon" style={{ minWidth: 220, flex: '1 1 220px' }}>
              <Search size={15} />
              <input className="form-control" placeholder="Search name, email, roll number…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="form-select" style={{ width: 170 }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">All roles</option><option value="admin">Admin</option><option value="teacher">Teacher</option><option value="student">Student</option>
            </select>
            <button type="button" className="btn btn-brand" onClick={() => { setUserForm(emptyUser); setEditingUser(null); setShowUserForm(!showUserForm); }}>
              <UserPlus size={16} className="me-1" /> Add user
            </button>
          </div>

          {showUserForm && (
            <form className="card-soft mb-4" onSubmit={submitUser}>
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>{editingUser ? `Edit ${editingUser.name}` : 'Create user'}</h5>
                <button type="button" className="btn btn-link btn-sm text-muted" onClick={() => setShowUserForm(false)}><X size={16} /></button>
              </div>
              <div className="row g-3">
                <div className="col-md-4"><label className="form-label">Full name *</label><input className="form-control" required value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} /></div>
                <div className="col-md-4"><label className="form-label">Email *</label><input type="email" className="form-control" required value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></div>
                <div className="col-md-4"><label className="form-label">Password {editingUser ? '(leave blank to keep)' : `(default ${DEMO_PASSWORD})`}</label><input type="text" className="form-control" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} placeholder={editingUser ? '••••••••' : DEMO_PASSWORD} /></div>
                <div className="col-md-3"><label className="form-label">Role</label><select className="form-select" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}><option value="student">Student</option><option value="teacher">Teacher</option><option value="admin">Admin</option></select></div>
                <div className="col-md-3"><label className="form-label">Class</label><select className="form-select" value={userForm.classId} onChange={(e) => setUserForm({ ...userForm, classId: e.target.value })}><option value="">No class</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                <div className="col-md-3"><label className="form-label">Roll number</label><input className="form-control" value={userForm.rollNumber} onChange={(e) => setUserForm({ ...userForm, rollNumber: e.target.value })} placeholder="STU-1009" /></div>
                <div className="col-md-3"><label className="form-label">Subject (teachers)</label><input className="form-control" value={userForm.subject} onChange={(e) => setUserForm({ ...userForm, subject: e.target.value })} placeholder="Mathematics" /></div>
                <div className="col-md-4"><label className="form-label">Phone</label><input className="form-control" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} /></div>
              </div>
              <div className="mt-3 d-flex gap-2">
                <button type="submit" className="btn btn-brand">{editingUser ? 'Save changes' : 'Create user'}</button>
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowUserForm(false)}>Cancel</button>
              </div>
            </form>
          )}

          <div className="card-soft p-0 overflow-hidden">
            <div className="table-responsive">
              <table className="table">
                <thead><tr><th>User</th><th>Role</th><th>Class</th><th>Roll / Subject</th><th>Joined</th><th className="text-end">Actions</th></tr></thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td><div className="d-flex align-items-center gap-2"><Avatar name={u.name} color={u.avatarColor} size="avatar-sm" online={onlineSet.has(String(u.id))} /><div><div className="fw-bold" style={{ fontSize: 13 }}>{u.name}</div><div className="text-muted" style={{ fontSize: 11.5 }}>{u.email}</div></div></div></td>
                      <td><span className={`role-pill role-${u.role}`}>{u.role}</span></td>
                      <td>{u.className || '—'}</td>
                      <td className="text-muted">{u.rollNumber || u.subject || '—'}</td>
                      <td className="text-muted">{formatDate(u.createdAt)}</td>
                      <td className="text-end text-nowrap">
                        <button type="button" className="btn btn-sm btn-outline-primary me-1" onClick={() => { setEditingUser(u); setUserForm({ name: u.name, email: u.email, password: '', role: u.role, classId: u.classId || '', rollNumber: u.rollNumber || '', subject: u.subject || '', phone: u.phone || '' }); setShowUserForm(true); }}><Pencil size={14} /></button>
                        {String(u.id) !== String(user.id) && <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => deleteUser(u)}><Trash2 size={14} /></button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredUsers.length === 0 && <p className="text-muted small p-3 mb-0">No users match. Create one with “Add user”.</p>}
            </div>
          </div>
        </>
      )}

      {tab === 'classes' && (
        <>
          <div className="d-flex justify-content-end mb-3">
            <button type="button" className="btn btn-brand" onClick={() => { setClassForm(emptyClass); setEditingClass(null); setShowClassForm(!showClassForm); }}>
              <BookOpen size={16} className="me-1" /> Add class
            </button>
          </div>
          {showClassForm && (
            <form className="card-soft mb-4" onSubmit={submitClass}>
              <h5 className="fw-bold mb-3" style={{ fontSize: 16 }}>{editingClass ? `Edit ${editingClass.name}` : 'Create class'}</h5>
              <div className="row g-3">
                <div className="col-md-3"><label className="form-label">Class name *</label><input className="form-control" required value={classForm.name} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} placeholder="Class 5" /></div>
                <div className="col-md-3"><label className="form-label">Grade</label><input className="form-control" value={classForm.grade} onChange={(e) => setClassForm({ ...classForm, grade: e.target.value })} placeholder="Grade 5" /></div>
                <div className="col-md-3"><label className="form-label">Class teacher</label><select className="form-select" value={classForm.teacherId} onChange={(e) => setClassForm({ ...classForm, teacherId: e.target.value })}><option value="">Unassigned</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.subject || 'Teacher'}</option>)}</select></div>
                <div className="col-md-3"><label className="form-label">Description</label><input className="form-control" value={classForm.description} onChange={(e) => setClassForm({ ...classForm, description: e.target.value })} /></div>
              </div>
              <div className="mt-3 d-flex gap-2">
                <button type="submit" className="btn btn-brand">{editingClass ? 'Save changes' : 'Create class'}</button>
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowClassForm(false)}>Cancel</button>
              </div>
            </form>
          )}
          <div className="row g-3">
            {classes.map((c) => (
              <div className="col-md-4" key={c.id}>
                <div className="card-soft h-100">
                  <div className="fw-bold" style={{ fontSize: 16 }}>{c.name}</div>
                  <div className="text-muted small mb-2">{c.grade || ''} · {c.studentCount || 0} students</div>
                  <div className="small mb-1">Teacher: <strong>{c.teacherName || 'Unassigned'}</strong></div>
                  <div className="text-muted small mb-3">{c.description || 'Class group chat is ready.'}</div>
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setEditingClass(c); setClassForm({ name: c.name, grade: c.grade || '', description: c.description || '', teacherId: c.teacherId || '' }); setShowClassForm(true); }}><Pencil size={13} className="me-1" /> Edit</button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => deleteClass(c)}><Trash2 size={13} className="me-1" /> Delete</button>
                  </div>
                </div>
              </div>
            ))}
            {classes.length === 0 && <p className="text-muted small">No classes yet — create Class 1, Class 2… to get group chats.</p>}
          </div>
        </>
      )}

      {tab === 'images' && (
        <>
          <div className="d-flex justify-content-end mb-3">
            <button type="button" className="btn btn-brand" onClick={() => { setImageForm(emptyImage); setEditingImage(null); setImageFile(null); setShowImageForm(!showImageForm); }}>
              <ImageIcon size={16} className="me-1" /> Add image
            </button>
          </div>
          {showImageForm && (
            <form className="card-soft mb-4" onSubmit={submitImage}>
              <h5 className="fw-bold mb-3" style={{ fontSize: 16 }}>{editingImage ? `Edit ${editingImage.title}` : 'Add site image'}</h5>
              <div className="row g-3">
                <div className="col-md-4"><label className="form-label">Title *</label><input className="form-control" required value={imageForm.title} onChange={(e) => setImageForm({ ...imageForm, title: e.target.value })} /></div>
                <div className="col-md-2"><label className="form-label">Category</label><select className="form-select" value={imageForm.category} onChange={(e) => setImageForm({ ...imageForm, category: e.target.value })}><option value="hero">Hero (login)</option><option value="banner">Banner</option><option value="gallery">Gallery</option></select></div>
                <div className="col-md-6"><label className="form-label">Image URL {editingImage ? '' : '(or upload below)'}</label><input className="form-control" value={imageForm.url} onChange={(e) => setImageForm({ ...imageForm, url: e.target.value })} placeholder="https://…" /></div>
                {!editingImage && <div className="col-md-6"><label className="form-label">Or upload a file (max 2 MB)</label><input type="file" accept="image/*" className="form-control" onChange={(e) => setImageFile(e.target.files?.[0] || null)} /></div>}
                <div className="col-md-6"><label className="form-label">Description</label><input className="form-control" value={imageForm.description} onChange={(e) => setImageForm({ ...imageForm, description: e.target.value })} /></div>
              </div>
              <div className="mt-3 d-flex gap-2">
                <button type="submit" className="btn btn-brand">{editingImage ? 'Save changes' : 'Add image'}</button>
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowImageForm(false)}>Cancel</button>
              </div>
            </form>
          )}
          <div className="image-grid">
            {images.map((img) => (
              <div className="image-card" key={img.id}>
                <img src={img.url} alt={img.title} />
                <div className="image-card-body">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div className="fw-bold" style={{ fontSize: 13.5 }}>{img.title}</div>
                    <span className="badge bg-primary text-capitalize">{img.category}</span>
                  </div>
                  <div className="text-muted small mb-2">{img.description || '—'}</div>
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setEditingImage(img); setImageForm({ title: img.title, url: img.url?.startsWith('data:') ? '' : img.url || '', category: img.category, description: img.description || '' }); setShowImageForm(true); }}><Pencil size={13} className="me-1" /> Edit</button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => deleteImage(img)}><Trash2 size={13} className="me-1" /> Remove</button>
                  </div>
                </div>
              </div>
            ))}
            {images.length === 0 && <p className="text-muted small">No images yet. Add a hero image to customise the login page.</p>}
          </div>
        </>
      )}

      {tab === 'chat' && <ChatPanel defaultMode="private" />}
    </Layout>
  );
}
