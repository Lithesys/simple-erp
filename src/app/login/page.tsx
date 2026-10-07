'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Boxes } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { getUserPermissions } from '@/lib/auth';
import { getLandingPath } from '@/lib/access-control';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    if (!isSupabaseConfigured()) { setBusy(false); setError('Ứng dụng chưa được cấu hình Supabase. Hãy điền các biến NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY.'); return; }
    const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setBusy(false); setError(result.error || 'Tên đăng nhập hoặc mật khẩu chưa chính xác.'); return; }
    const { error: authError } = await createClient().auth.setSession({ access_token: result.access_token, refresh_token: result.refresh_token });
    if (authError) { setBusy(false); setError('Không thể tạo phiên đăng nhập. Vui lòng thử lại.'); return; }
    const access = await getUserPermissions();
    setBusy(false);
    router.replace(getLandingPath(access?.permissions || [])); router.refresh();
  }
  return <main className="auth-page"><section className="card auth-card">
    <div className="brand" style={{ color: 'var(--primary)', marginBottom: 28 }}><span className="brand-mark" style={{ color: 'var(--surface)', background: 'var(--primary)' }}><Boxes size={18} /></span><span>LAN DUY LINH</span></div>
    <h1>Đăng nhập</h1><p className="muted" style={{ margin: 0, fontSize: 13 }}>Đăng nhập để bắt đầu phiên bán hàng.</p>
    <form className="auth-form" onSubmit={submit}>
      <label className="form-label">Tên đăng nhập<input className="field" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} /></label>
      <label className="form-label">Mật khẩu<input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <div className="alert">{error}</div>}
      <button className="btn btn-primary" style={{ height: 44, marginTop: 4 }} disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    </form>
    <p className="muted" style={{ fontSize: 11, margin: '20px 0 0' }}>Tài khoản được quản lý bởi quản trị viên.</p>
  </section></main>;
}
