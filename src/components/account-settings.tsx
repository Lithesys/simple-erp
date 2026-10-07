'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { fetchCachedQuery } from '@/lib/query-cache';

export function AccountSettings() {
  const supabase = createClient();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(''); const [name, setName] = useState(''); const [oldPassword, setOldPassword] = useState(''); const [newPassword, setNewPassword] = useState(''); const [confirmPassword, setConfirmPassword] = useState(''); const [message, setMessage] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { let active = true; void fetchCachedQuery(queryClient, supabase, ['account-settings'], async () => { const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error('Phiên đăng nhập đã hết hạn.'); const { data, error } = await supabase.from('profiles').select('display_name').eq('id', user.id).single(); if (error) throw error; return { email: user.email || '', name: data?.display_name || '' }; }).then((profile) => { if (active) { setEmail(profile.email); setName(profile.name); } }).catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Không tải được thông tin tài khoản.'); }); return () => { active = false; }; }, [queryClient, supabase]);
  async function save(event: React.FormEvent) { event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const authUpdate: { email?: string } = {}; if (email) authUpdate.email = email;
    if (Object.keys(authUpdate).length) { const { error: authError } = await supabase.auth.updateUser(authUpdate); if (authError) { setError(authError.message); setBusy(false); return; } }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError('Phiên đăng nhập đã hết hạn.'); setBusy(false); return; }
    const { error: profileError } = await supabase.from('profiles').update({ display_name: name }).eq('id', user.id);
    setBusy(false); if (profileError) setError(profileError.message); else { await queryClient.invalidateQueries({ queryKey: ['account-settings'] }); setMessage('Đã lưu thay đổi. Nếu đổi email, hãy xác nhận email mới theo hướng dẫn từ Supabase.'); }
  }
  async function changePassword(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    if (newPassword.length < 8) { setError('Mật khẩu mới cần ít nhất 8 ký tự.'); return; }
    if (newPassword !== confirmPassword) { setError('Mật khẩu xác nhận không khớp.'); return; }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword, current_password: oldPassword });
    setBusy(false);
    if (updateError) setError(updateError.message);
    else { setOldPassword(''); setNewPassword(''); setConfirmPassword(''); setMessage('Đã đổi mật khẩu.'); }
  }
  return <><div className="page-heading"><div><h1>Tài khoản của tôi</h1><p>Cập nhật email đăng nhập và tên hiển thị.</p></div></div><section className="card" style={{ maxWidth: 560, padding: 22 }}><form className="auth-form" style={{ marginTop: 0 }} onSubmit={save}><label className="form-label">Email đăng nhập<input className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label className="form-label">Tên hiển thị<input className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>{error && <div className="alert">{error}</div>}{message && <div className="badge badge-green" style={{ display: 'block', borderRadius: 8, padding: 10 }}>{message}</div>}<button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button></form></section><section className="card" style={{ maxWidth: 560, padding: 22, marginTop: 14 }}><h2 style={{ marginTop: 0, fontSize: 17 }}>Đổi mật khẩu</h2><form className="auth-form" style={{ marginTop: 0 }} onSubmit={changePassword}><label className="form-label">Mật khẩu hiện tại<input className="field" type="password" autoComplete="current-password" required value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} /></label><label className="form-label">Mật khẩu mới<input className="field" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></label><label className="form-label">Xác nhận mật khẩu mới<input className="field" type="password" autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></label>{error && <div className="alert">{error}</div>}{message && <div className="badge badge-green" style={{ display: 'block', borderRadius: 8, padding: 10 }}>{message}</div>}<button className="btn btn-primary" disabled={busy}>{busy ? 'Đang cập nhật…' : 'Đổi mật khẩu'}</button></form></section></>;
}
