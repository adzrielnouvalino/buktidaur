import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { DEMO_ACCOUNTS, useAuth } from '../context/AuthContext';
import type { Role } from '../types';

const ROLE_SHORT_LABEL: Record<Role, string> = {
  REGULATOR: 'Regulator',
  TPS3R: 'TPS3R',
  PENGEPUL: 'Pengepul',
  DAUR_ULANG: 'Daur Ulang',
  BRAND: 'Brand',
};

function CircularEconomyIllustration() {
  return (
    <svg
      viewBox="0 0 420 340"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full max-w-[210px] sm:max-w-[270px] lg:max-w-[380px] xl:max-w-[420px] h-auto select-none"
      role="img"
      aria-label="Ilustrasi ekonomi sirkular dan verifikasi rantai pasok daur ulang BuktiDaur"
    >
      {/* Floating soft mint bubbles (matching reference ambiance) */}
      <circle cx="98" cy="48" r="24" fill="#EDF7F2" />
      <circle cx="54" cy="96" r="14" fill="#E6F4EE" />
      <circle cx="344" cy="212" r="16" fill="#EDF7F2" />
      <circle cx="318" cy="284" r="11" fill="#E6F4EE" />
      <circle cx="242" cy="316" r="18" fill="#EFF8F4" />
      <circle cx="336" cy="144" r="7" fill="#D5ECE2" />

      {/* Main organic mint blob */}
      <path
        d="M84 114C106 72 152 46 206 42C264 38 308 76 322 128C336 180 326 244 278 274C230 304 160 308 112 280C64 252 38 198 54 148C60 130 72 128 84 114Z"
        fill="#E6F4EE"
      />
      {/* Subtle inner mint highlight oval */}
      <ellipse cx="192" cy="176" rx="108" ry="86" fill="#D6EDE3" opacity="0.6" />

      {/* Ground shadow under central emblem */}
      <ellipse cx="196" cy="242" rx="84" ry="12" fill="#BBDCD0" opacity="0.55" />

      {/* Circular economy curved flow arrows */}
      <g>
        {/* Top-left to top-right arc */}
        <path
          d="M118 158C122 114 158 84 202 84C232 84 258 98 272 120"
          stroke="#0F4C3A"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path d="M277 104L280 129L255 123L277 104Z" fill="#0F4C3A" />

        {/* Right to bottom arc */}
        <path
          d="M278 164C276 208 240 240 196 240C168 240 144 227 129 207"
          stroke="#10B981"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path d="M124 222L121 197L146 204L124 222Z" fill="#10B981" />
      </g>

      {/* Center Verified Shield Card */}
      <g>
        <path
          d="M196 108L244 126V165C244 196 223 221 196 232C169 221 148 196 148 165V126L196 108Z"
          fill="#0F4C3A"
        />
        <path
          d="M196 117L235 132V164C235 190 218 211 196 221C174 211 157 190 157 164V132L196 117Z"
          fill="#1B5E49"
        />
        {/* Inner bright emerald badge circle */}
        <circle cx="196" cy="164" r="24" fill="#10B981" />
        {/* Crisp white verified checkmark */}
        <path
          d="M185 164.5L192.5 172L208 156"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Left floating node: PET bottle icon card */}
      <g transform="translate(82 146)">
        <rect x="0" y="0" width="46" height="46" rx="14" fill="#FFFFFF" />
        <rect x="0.75" y="0.75" width="44.5" height="44.5" rx="13.25" stroke="#CBE5DA" strokeWidth="1.5" />
        {/* Stylized PET bottle */}
        <rect x="19" y="9" width="8" height="4" rx="1.5" fill="#0F4C3A" />
        <path
          d="M18 14H28L30 19V34C30 35.6569 28.6569 37 27 37H19C17.3431 37 16 35.6569 16 34V19L18 14Z"
          fill="#4DA68F"
        />
        <rect x="16" y="22" width="14" height="6" fill="#E6F4EE" />
        <line x1="19" y1="25" x2="27" y2="25" stroke="#0F4C3A" strokeWidth="1.8" strokeLinecap="round" />
      </g>

      {/* Top-right floating dark verified hash-block card (echoing reference top-right accent) */}
      <g className="animate-gentle-float">
        <g transform="translate(264 56) rotate(8)">
          <rect x="0" y="0" width="62" height="48" rx="12" fill="#162A24" />
          <rect x="8" y="10" width="22" height="4" rx="2" fill="#4DA68F" />
          <rect x="8" y="18" width="32" height="3.5" rx="1.75" fill="#FFFFFF" opacity="0.35" />
          <rect x="8" y="25" width="24" height="3.5" rx="1.75" fill="#FFFFFF" opacity="0.25" />
          <circle cx="48" cy="34" r="8" fill="#10B981" />
          <path
            d="M44.5 34L47 36.5L51.5 31.8"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>

      {/* Bottom-right node: Recycled plastic pellets / bale */}
      <g transform="translate(268 184)">
        <rect x="0" y="0" width="50" height="46" rx="14" fill="#FFFFFF" />
        <rect x="0.75" y="0.75" width="48.5" height="44.5" rx="13.25" stroke="#CBE5DA" strokeWidth="1.5" />
        <rect x="11" y="14" width="28" height="20" rx="5" fill="#1B4332" />
        <line x1="11" y1="24" x2="39" y2="24" stroke="#10B981" strokeWidth="2.5" />
        <line x1="25" y1="14" x2="25" y2="34" stroke="#10B981" strokeWidth="2.5" />
        <circle cx="25" cy="24" r="3.5" fill="#E6F4EE" />
      </g>

      {/* Bottom-left flat-vector character + plant accent (echoing reference silhouette) */}
      <g transform="translate(36 222)">
        {/* Ground line */}
        <line x1="2" y1="74" x2="88" y2="74" stroke="#C5DFD4" strokeWidth="2" strokeLinecap="round" />
        {/* Stylized leaf bush */}
        <path
          d="M58 74C46 66 44 46 58 34C72 46 70 66 58 74Z"
          fill="#1B4332"
        />
        <path d="M58 74V43" stroke="#4DA68F" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M72 74C66 67 66 56 75 50C82 57 80 68 72 74Z" fill="#4DA68F" />

        {/* Flat auditor figure */}
        <circle cx="22" cy="18" r="6" fill="#162A24" />
        {/* Body */}
        <path
          d="M15 27C15 25.3431 16.3431 24 18 24H26C27.6569 24 29 25.3431 29 27L31 46H14L15 27Z"
          fill="#0F4C3A"
        />
        {/* Arm holding verified tablet */}
        <path d="M27 29L37 36" stroke="#0F4C3A" strokeWidth="4" strokeLinecap="round" />
        <rect x="34" y="31" width="11" height="14" rx="2.5" fill="#10B981" />
        <line x1="37" y1="36" x2="42" y2="36" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="37" y1="40" x2="41" y2="40" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        {/* Legs */}
        <path d="M18 46L14 72" stroke="#162A24" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M26 46L30 72" stroke="#162A24" strokeWidth="4.5" strokeLinecap="round" />
      </g>

      {/* Small sparkles */}
      <circle cx="146" cy="90" r="3.5" fill="#10B981" />
      <circle cx="246" cy="256" r="3" fill="#0F4C3A" opacity="0.6" />
      <circle cx="106" cy="212" r="3" fill="#4DA68F" />
    </svg>
  );
}

export function LoginPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const { login, register, user, isMockMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // Login form state
  const [email, setEmail] = useState('regulator@buktidaur.id');
  const [password, setPassword] = useState('password123');
  const [showPassword, setShowPassword] = useState(false);

  // Register form state
  const [name, setName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [role, setRole] = useState<Role>('TPS3R');
  const [region, setRegion] = useState('Surabaya');

  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(location.pathname === '/register' ? 'register' : 'login');
    setError(null);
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

  const inputPillClass =
    'w-full rounded-full bg-black/25 border border-white/10 px-4 py-2.5 text-[13.5px] text-white placeholder:text-white/45 transition-all focus:border-[#10B981] focus:bg-black/35 focus:outline-none focus:ring-2 focus:ring-[#10B981]/25';

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-gradient-to-br from-[#0D3F30] via-[#0F4C3A] to-[#1B4332] px-3 py-4 sm:px-6 sm:py-8 flex items-center justify-center">
      {/* Ambient animated aurora & soft bokeh circles in background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="animate-aurora absolute -top-36 -right-28 h-[520px] w-[520px] rounded-full bg-[#10B981]/25 blur-[90px]"
          style={{ animationDuration: '17s' }}
        />
        <div
          className="animate-aurora absolute -bottom-44 -left-28 h-[540px] w-[540px] rounded-full bg-[#34D399]/20 blur-[95px]"
          style={{ animationDuration: '21s', animationDelay: '-7s' }}
        />
        <div
          className="animate-bokeh-b absolute -top-24 -right-20 h-[400px] w-[400px] rounded-full bg-black/15"
          style={{ animationDuration: '24s' }}
        />
        <div
          className="animate-bokeh-a absolute -bottom-36 -left-24 h-[460px] w-[460px] rounded-full bg-[#4DA68F]/15"
          style={{ animationDuration: '22s', animationDelay: '-4s' }}
        />
        <div
          className="animate-bokeh-a absolute top-[7%] left-[6%] h-24 w-24 rounded-full bg-white/[0.07] blur-[2px]"
          style={{ animationDuration: '13s', animationDelay: '-2s' }}
        />
        <div
          className="animate-bokeh-b absolute top-[10%] left-[27%] h-36 w-36 rounded-full bg-white/[0.07] blur-[3px]"
          style={{ animationDuration: '18s', animationDelay: '-6s' }}
        />
        <div
          className="animate-bokeh-a absolute top-[6%] left-[15%] h-10 w-10 rounded-full bg-[#6EE7B7]/20 blur-[1px]"
          style={{ animationDuration: '11s', animationDelay: '-3s' }}
        />
        <div
          className="animate-bokeh-b absolute top-[16%] left-[4%] h-7 w-7 rounded-full bg-white/15 blur-[1px]"
          style={{ animationDuration: '10s', animationDelay: '-1s' }}
        />
        <div
          className="animate-bokeh-a absolute bottom-[10%] right-[5%] h-32 w-32 rounded-full bg-[#6EE7B7]/12 blur-[2px]"
          style={{ animationDuration: '16s', animationDelay: '-5s' }}
        />
        <div
          className="animate-bokeh-b absolute bottom-[6%] right-[16%] h-16 w-16 rounded-full bg-white/[0.09] blur-[2px]"
          style={{ animationDuration: '14s', animationDelay: '-8s' }}
        />
        <div
          className="animate-bokeh-a absolute bottom-[14%] left-[46%] h-12 w-12 rounded-full bg-white/[0.08] blur-[1px]"
          style={{ animationDuration: '12s', animationDelay: '-4s' }}
        />
        <div
          className="animate-bokeh-b absolute bottom-[5%] left-[60%] h-9 w-9 rounded-full bg-[#6EE7B7]/18 blur-[1px]"
          style={{ animationDuration: '15s', animationDelay: '-9s' }}
        />
      </div>

      {/* Main Split Card with Smooth S-Wave Divider */}
      <div className="relative z-10 w-full max-w-[1220px] lg:min-h-[620px] xl:min-h-[670px] rounded-3xl bg-[#0F4C3A] shadow-[0_28px_72px_-12px_rgba(3,20,14,0.58)] ring-1 ring-white/10 overflow-hidden">
        {/* Desktop S-Wave White Surface SVG */}
        <svg
          viewBox="0 0 1000 620"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M 0 0 L 405 0 C 425 128, 545 215, 542 378 C 539 492, 495 562, 470 620 L 0 620 Z"
            fill="#FFFFFF"
          />
        </svg>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 lg:min-h-[620px] xl:min-h-[670px]">
          {/* LEFT PANEL (White): Logo + Circular Economy Vector Illustration + Footer */}
          <div className="lg:col-span-6 bg-white lg:bg-transparent px-6 pt-6 pb-10 sm:px-10 sm:pt-8 sm:pb-11 lg:py-9 flex flex-col justify-between relative">
            {/* Top-left Logo */}
            <div className="flex items-center justify-between gap-3">
              <img
                src="/logo-buktidaur.png"
                alt="BuktiDaur"
                className="h-8 sm:h-10 w-auto object-contain select-none"
              />
              {isMockMode && (
                <span className="lg:hidden rounded-full bg-[#E6F4EE] px-2.5 py-0.5 text-[10.5px] font-bold text-[#0F4C3A]">
                  MOCK MODE
                </span>
              )}
            </div>

            {/* Center Flat-Vector Circular Economy Illustration */}
            <div className="my-3 sm:my-4 lg:my-2 flex flex-col items-center justify-center lg:pr-6">
              <CircularEconomyIllustration />
            </div>

            {/* Bottom-left Copyright Footer (desktop) */}
            <div className="hidden lg:block text-[11px] font-medium text-[#5F7067]">
              © 2026 BuktiDaur · Digital Circular Economy
            </div>

            {/* Mobile horizontal wave transition into dark green panel */}
            <svg
              viewBox="0 0 400 28"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute -bottom-px left-0 w-full h-7"
            >
              <path d="M0 10 C120 32, 280 -6, 400 16 L400 28 L0 28 Z" fill="#0F4C3A" />
            </svg>
          </div>

          {/* RIGHT PANEL (Dark Forest Green #0F4C3A): Auth Form + Quick Demo Chips */}
          <div className="lg:col-span-6 px-6 pt-5 pb-7 sm:px-10 sm:py-8 lg:pl-14 lg:pr-12 lg:py-9 flex flex-col justify-between text-white">
            {/* Subtle top spacer / mode indicator on desktop */}
            <div className="hidden lg:flex items-center justify-end min-h-[20px]">
              {isMockMode && (
                <span className="rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#A7F3D0]">
                  MOCK PREVIEW
                </span>
              )}
            </div>

            {/* Form Container */}
            <div className="w-full max-w-[375px] mx-auto my-auto py-2">
              <h1 className="text-[30px] sm:text-[32px] font-extrabold tracking-tight text-white leading-tight">
                {mode === 'login' ? 'Masuk' : 'Daftar Akun'}
              </h1>
              <p className="mt-1 text-xs text-white/65">
                {mode === 'login'
                  ? 'Audit Data Daur Ulang'
                  : 'Daftar aktor baru · Audit Data Daur Ulang'}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-2xl bg-red-500/20 border border-red-300/35 px-4 py-2.5 text-xs font-medium text-red-100"
                >
                  {error}
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-white/85 mb-1.5 ml-1">
                      Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Masukkan alamat email"
                      className={inputPillClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="block text-xs font-medium text-white/85 mb-1.5 ml-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan password"
                        className={`${inputPillClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/55 hover:text-white transition-colors"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting || Boolean(demoLoadingEmail)}
                      className="w-full rounded-full bg-[#10B981] hover:bg-[#0EA572] active:scale-[0.99] px-5 py-2.5 text-[14px] font-bold text-white shadow-lg shadow-black/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {submitting ? 'Memverifikasi...' : 'Masuk'}
                    </button>
                  </div>

                  <p className="text-center text-xs text-white/75 pt-1">
                    Belum punya akun?{' '}
                    <Link
                      to="/register"
                      onClick={() => {
                        setMode('register');
                        setError(null);
                      }}
                      className="font-semibold text-[#6EE7B7] hover:text-white underline underline-offset-2 transition-colors"
                    >
                      Daftar Sekarang
                    </Link>
                  </p>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-name" className="block text-[11.5px] font-medium text-white/85 mb-1 ml-1">
                        Nama Organisasi
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="TPS3R Sukolilo"
                        className={`${inputPillClass} py-2 text-[13px]`}
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-region" className="block text-[11.5px] font-medium text-white/85 mb-1 ml-1">
                        Wilayah
                      </label>
                      <input
                        id="reg-region"
                        type="text"
                        required
                        minLength={2}
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        placeholder="Surabaya"
                        className={`${inputPillClass} py-2 text-[13px]`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-role" className="block text-[11.5px] font-medium text-white/85 mb-1 ml-1">
                        Peran Rantai Pasok
                      </label>
                      <select
                        id="reg-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value as Role)}
                        className={`${inputPillClass} py-2 text-[13px] cursor-pointer`}
                      >
                        <option value="TPS3R" className="bg-[#0F4C3A] text-white">
                          TPS3R (Pemasok Hulu)
                        </option>
                        <option value="PENGEPUL" className="bg-[#0F4C3A] text-white">
                          Pengepul (Perantara)
                        </option>
                        <option value="DAUR_ULANG" className="bg-[#0F4C3A] text-white">
                          Daur Ulang (Pabrik)
                        </option>
                        <option value="BRAND" className="bg-[#0F4C3A] text-white">
                          Brand (Pembeli EPR)
                        </option>
                        <option value="REGULATOR" className="bg-[#0F4C3A] text-white">
                          Regulator (Auditor)
                        </option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reg-email" className="block text-[11.5px] font-medium text-white/85 mb-1 ml-1">
                        Email
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="aktor@buktidaur.id"
                        className={`${inputPillClass} py-2 text-[13px]`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="block text-[11.5px] font-medium text-white/85 mb-1 ml-1">
                      Password (min. 8 karakter)
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        className={`${inputPillClass} py-2 pr-11 text-[13px]`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        aria-label={showRegPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/55 hover:text-white transition-colors"
                      >
                        {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-1.5">
                    <button
                      type="submit"
                      disabled={submitting || Boolean(demoLoadingEmail)}
                      className="w-full rounded-full bg-[#10B981] hover:bg-[#0EA572] active:scale-[0.99] px-5 py-2.5 text-[14px] font-bold text-white shadow-lg shadow-black/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {submitting ? 'Membuat akun...' : 'Daftar Sekarang'}
                    </button>
                  </div>

                  <p className="text-center text-xs text-white/75 pt-0.5">
                    Sudah punya akun?{' '}
                    <Link
                      to="/login"
                      onClick={() => {
                        setMode('login');
                        setError(null);
                      }}
                      className="font-semibold text-[#6EE7B7] hover:text-white underline underline-offset-2 transition-colors"
                    >
                      Masuk
                    </Link>
                  </p>
                </form>
              )}

              {/* Compact Quick Demo Account Chips */}
              <div className="mt-6 pt-4 border-t border-white/10">
                <div className="text-[11px] text-white/55 mb-2.5">
                  Akses Cepat Akun Demo
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const isLoading = demoLoadingEmail === acc.email;
                    return (
                      <button
                        key={acc.email}
                        type="button"
                        disabled={submitting || Boolean(demoLoadingEmail)}
                        onClick={() => handleQuickDemo(acc.email)}
                        title={`${acc.name} — ${acc.subtitle} (${acc.email})`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.09] hover:bg-[#10B981]/25 border border-white/15 hover:border-[#6EE7B7]/60 px-3 py-1 text-[11.5px] font-semibold text-white/90 transition-all disabled:opacity-50"
                      >
                        {isLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                        {ROLE_SHORT_LABEL[acc.role]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom-right Footer (+ copyright on mobile) */}
            <div className="mt-6 lg:mt-4 flex flex-col sm:flex-row items-center lg:justify-end justify-between gap-1.5 text-[11px] text-white/55">
              <span className="lg:hidden">© 2026 BuktiDaur · Digital Circular Economy</span>
              <span>
                Butuh bantuan?{' '}
                <a
                  href="mailto:support@buktidaur.id"
                  className="text-white/80 hover:text-[#6EE7B7] underline underline-offset-2 transition-colors"
                >
                  support@buktidaur.id
                </a>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
