'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Boxes } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@gmail.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    if (!isSupabaseConfigured()) { setBusy(false); setError('Ứng dụng chưa được cấu hình Supabase. Hãy điền các biến NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY.'); return; }
    const { error: authError } = await createClient().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (authError) { setError('Email hoặc mật khẩu chưa chính xác.'); return; }
    router.replace('/pos'); router.refresh();
  }
  return <main className="auth-page"><section className="card auth-card">
    <div className="brand" style={{ color: 'var(--primary)', marginBottom: 28 }}><span className="brand-mark" style={{ color: 'var(--surface)', background: 'var(--primary)' }}><Boxes size={18} /></span><span>LAN DUY LINH</span></div>
    <h1>Đăng nhập</h1><p className="muted" style={{ margin: 0, fontSize: 13 }}>Đăng nhập để bắt đầu phiên bán hàng.</p>
    <form className="auth-form" onSubmit={submit}>
      <label className="form-label">Email<input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="form-label">Mật khẩu<input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <div className="alert">{error}</div>}
      <button className="btn btn-primary" style={{ height: 44, marginTop: 4 }} disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    </form>
    <p className="muted" style={{ fontSize: 11, margin: '20px 0 0' }}>Tài khoản được quản lý bởi quản trị viên.</p>
  </section></main>;
}
