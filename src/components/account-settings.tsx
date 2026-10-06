'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function AccountSettings() {
  const supabase = createClient();
  const [email, setEmail] = useState(''); const [name, setName] = useState(''); const [password, setPassword] = useState(''); const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { void (async () => { const { data: { user } } = await supabase.auth.getUser(); setEmail(user?.email || ''); const { data } = await supabase.from('profiles').select('display_name').eq('id', user?.id).single(); setName(data?.display_name || ''); })(); }, [supabase]);
  async function save(event: React.FormEvent) { event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const authUpdate: { email?: string; password?: string } = {}; if (email) authUpdate.email = email; if (password) authUpdate.password = password;
    if (Object.keys(authUpdate).length) { const { error: authError } = await supabase.auth.updateUser(authUpdate); if (authError) { setError(authError.message); setBusy(false); return; } }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError('Phiên đăng nhập đã hết hạn.'); setBusy(false); return; }
    const { error: profileError } = await supabase.from('profiles').update({ display_name: name }).eq('id', user.id);
    setBusy(false); if (profileError) setError(profileError.message); else { setPassword(''); setMessage('Đã lưu thay đổi. Nếu đổi email, hãy xác nhận email mới theo hướng dẫn từ Supabase.'); }
  }
  return <><div className="page-heading"><div><h1>Tài khoản của tôi</h1><p>Cập nhật email đăng nhập, tên hiển thị và mật khẩu.</p></div></div><section className="card" style={{ maxWidth: 560, padding: 22 }}><form className="auth-form" style={{ marginTop: 0 }} onSubmit={save}><label className="form-label">Email đăng nhập<input className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label className="form-label">Tên hiển thị<input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label><label className="form-label">Mật khẩu mới<input className="field" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Để trống nếu không đổi" /></label>{error && <div className="alert">{error}</div>}{message && <div className="badge badge-green" style={{ display: 'block', borderRadius: 8, padding: 10 }}>{message}</div>}<button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button></form></section></>;
}
