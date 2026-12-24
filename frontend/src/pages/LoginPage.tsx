import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { DEMO_ACCOUNTS, useAuth } from '../context/AuthContext';
import { API_URL } from '../lib/api';
import type { Role } from '../types';

export function LoginPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const { login, register, user, isMockMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // Login form state
  const [email, setEmail] = useState('regulator@buktidaur.id');
  const [password, setPassword] = useState('password123');

  // Register form state
  const [name, setName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [role, setRole] = useState<Role>('TPS3R');
  const [region, setRegion] = useState('Surabaya');

  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(location.pathname === '/register' ? 'register' : 'login');
  }, [location.pathname]);

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: regEmail.trim(),
        password: regPassword,
        role,
        region: region.trim(),
      });
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Pendaftaran gagal');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDemo(demoEmail: string) {
    setError(null);
    setDemoLoadingEmail(demoEmail);
    try {
      await login({ email: demoEmail, password: 'password123' });
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login demo gagal');
    } finally {
      setDemoLoadingEmail(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#ECEFEC] p-4 flex items-center justify-center">
      <div className="w-full max-w-[1060px] rounded-[28px] bg-[#F7F9F7] border border-[#DFE5E0] p-4 sm:p-6 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Brand & Architecture Panel */}
        <div className="lg:col-span-5 rounded-[22px] bg-[#145338] text-white p-6 sm:p-7 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11.5px] font-semibold text-[#B9E6CE]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Data Simulasi &amp; Baseline Satu Data Indonesia
            </div>

            <h1 className="mt-5 text-[30px] font-extrabold tracking-tight leading-tight">
              BuktiDaur
            </h1>
            <p className="text-sm font-medium text-[#B3DFC8]">
              Lapisan Audit &amp; Verifikasi Rantai Pasok Daur Ulang Plastik
            </p>

            <div className="mt-6 space-y-3.5 text-[13px] text-[#DCEFE4]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#80DFB0] shrink-0 mt-0.5" />
                <span>
                  <strong>F1 &amp; F2:</strong> Buku besar append-only berantai SHA-256 &amp; tanda tangan digital ECDSA P-256 per aktor.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#80DFB0] shrink-0 mt-0.5" />
                <span>
                  <strong>F3–F7:</strong> Rekonsiliasi selisih berat, graf neraca massa, deteksi putaran fiktif DFS, Merkle proof, dan anomali MAD.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#80DFB0] shrink-0 mt-0.5" />
                <span>
                  <strong>F8 &amp; F9:</strong> Simulator serangan S1–S9 real-time dan katalog pemasok terverifikasi bersih untuk pembeli EPR.
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 rounded-2xl bg-black/15 p-4 text-xs text-[#C7E6D5] space-y-1">
            <div className="font-semibold text-white flex items-center justify-between">
              <span>Target Endpoint API</span>
              {isMockMode ? (
                <span className="rounded-full bg-[#FEF6E6] px-2 py-0.5 text-[10.5px] font-bold text-[#9A5B08]">
                  MOCK AKTIF
                </span>
              ) : (
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  LIVE API
                </span>
              )}
            </div>
            <div className="font-mono text-[11.5px] opacity-90">{API_URL}</div>
          </div>
        </div>

        {/* Right Auth Forms + Quick Demo Login */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          <div className="rounded-[22px] bg-white border border-[#E5EAE6] p-6 shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-[#EEF2EF] pb-4">
              <div>
                <h2 className="text-[20px] font-extrabold text-[#141A16]">
                  {mode === 'login' ? 'Masuk ke BuktiDaur' : 'Daftar Aktor Rantai Pasok'}
                </h2>
                <p className="text-xs text-[#6B7870] mt-0.5">
                  {mode === 'login'
                    ? 'Gunakan kredensial akun atau tombol Quick Demo Login di bawah.'
                    : 'Membuat akun baru beserta pasangan kunci kriptografi ECDSA P-256.'}
                </p>
              </div>
              <div className="flex rounded-xl bg-[#F1F4F1] p-1 text-xs font-semibold">
                <Link
                  to="/login"
                  onClick={() => setMode('login')}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${
                    mode === 'login'
                      ? 'bg-[#145338] text-white'
                      : 'text-[#4D5951] hover:text-[#141A16]'
                  }`}
                >
                  Masuk
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMode('register')}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${
                    mode === 'register'
                      ? 'bg-[#145338] text-white'
                      : 'text-[#4D5951] hover:text-[#141A16]'
                  }`}
                >
                  Daftar
                </Link>
              </div>
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-[#FDECEC] border border-[#F5C6C4] px-4 py-3 text-xs font-medium text-[#B42318]">
                {error}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#313B35] mb-1">
                    Alamat Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@buktidaur.id"
                    className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3.5 py-2.5 text-[13px] focus:border-[#145338] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#313B35] mb-1">
                    Kata Sandi
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3.5 py-2.5 text-[13px] focus:border-[#145338] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#145338] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#0F422C] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  {submitting ? 'Memverifikasi...' : 'Masuk dengan JWT'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#313B35] mb-1">
                      Nama Organisasi / Pihak
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: TPS3R Sukolilo"
                      className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3.5 py-2 text-[13px] focus:border-[#145338] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#313B35] mb-1">
                      Wilayah Operasi
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="Contoh: Surabaya"
                      className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3.5 py-2 text-[13px] focus:border-[#145338] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#313B35] mb-1">
                      Peran Rantai Pasok (RBAC)
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as Role)}
                      className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3.5 py-2 text-[13px] focus:border-[#145338] focus:bg-white focus:outline-none"
                    >
                      <option value="TPS3R">TPS3R (Pemasok Hulu)</option>
                      <option value="PENGEPUL">PENGEPUL (Perantara)</option>
                      <option value="DAUR_ULANG">DAUR_ULANG (Pabrik Daur Ulang)</option>
                      <option value="BRAND">BRAND (Pembeli / EPR)</option>
                      <option value="REGULATOR">REGULATOR (Auditor / DLH)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#313B35] mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="aktor@buktidaur.id"
                      className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3.5 py-2 text-[13px] focus:border-[#145338] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#313B35] mb-1">
                    Kata Sandi (minimal 8 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3.5 py-2 text-[13px] focus:border-[#145338] focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#145338] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#0F422C] transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Membuat akun & kunci ECDSA...' : 'Daftar & Buat Kunci Publik ECDSA'}
                </button>
              </form>
            )}
          </div>

          {/* Quick Demo Login Panel */}
          <div className="rounded-[22px] bg-white border border-[#E5EAE6] p-5 shadow-card">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#145338]" />
                <h3 className="text-[13.5px] font-bold text-[#141A16]">
                  Quick Demo Login (Khusus Demo Juri · 5 Peran RBAC)
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#6D7A72]">sandi: password123</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const isLoading = demoLoadingEmail === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={Boolean(demoLoadingEmail)}
                    onClick={() => handleQuickDemo(acc.email)}
                    className={`group text-left rounded-xl border px-3.5 py-2.5 transition-all flex items-center justify-between gap-2 ${
                      acc.role === 'REGULATOR'
                        ? 'sm:col-span-2 bg-[#EAF3EE] border-[#C3DDD0] hover:bg-[#DCECE3]'
                        : 'bg-[#F8FAF8] border-[#E5EAE6] hover:border-[#145338]/40 hover:bg-[#EFF6F2]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-[#145338] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {acc.role}
                        </span>
                        <span className="text-[12.5px] font-bold text-[#161E19] truncate">
                          {acc.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#606E65] truncate">
                        {acc.subtitle} · {acc.email}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#145338] shrink-0 inline-flex items-center gap-1">
                      {isLoading ? '...' : 'Masuk'}
                      <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
