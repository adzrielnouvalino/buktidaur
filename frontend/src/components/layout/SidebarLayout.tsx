import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { roleLabel } from '../../lib/format';
import type { Role } from '../../types';

interface NavItem {
  code: string;
  label: string;
  to: string;
  match: (pathname: string, search: string) => boolean;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  {
    code: 'DB',
    label: 'Ringkasan & Graf',
    to: '/',
    match: (p) => p === '/',
    roles: ['REGULATOR', 'TPS3R', 'PENGEPUL', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'TX',
    label: 'Catat & Terima Batch',
    to: '/transfers?tab=ops',
    match: (p, s) => p === '/transfers' && s.includes('tab=ops'),
    roles: ['TPS3R', 'PENGEPUL', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F1',
    label: 'Segel Catatan',
    to: '/audit?tab=f1',
    match: (p, s) => (p === '/audit' && (!s || s.includes('tab=f1'))) || p === '/f1',
    roles: ['REGULATOR', 'TPS3R', 'PENGEPUL', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F2',
    label: 'Tanda Tangan Digital',
    to: '/transfers?tab=f2',
    match: (p, s) => (p === '/transfers' && s.includes('tab=f2')) || p === '/f2',
    roles: ['REGULATOR', 'TPS3R', 'PENGEPUL', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F3',
    label: 'Rekonsiliasi Kirim',
    to: '/transfers?tab=f3',
    match: (p, s) =>
      (p === '/transfers' && (s.includes('tab=f3') || (!s && true))) || p === '/f3',
    roles: ['REGULATOR', 'TPS3R', 'PENGEPUL', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F4',
    label: 'Neraca Massa',
    to: '/graph?tab=f4',
    match: (p, s) => (p === '/graph' && (!s || s.includes('tab=f4'))) || p === '/f4',
    roles: ['REGULATOR', 'PENGEPUL', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F5',
    label: 'Putaran Fiktif',
    to: '/graph?tab=f5',
    match: (p, s) => (p === '/graph' && s.includes('tab=f5')) || p === '/f5',
    roles: ['REGULATOR', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F6',
    label: 'Laporan Terverifikasi',
    to: '/audit?tab=f6',
    match: (p, s) => (p === '/audit' && s.includes('tab=f6')) || p === '/f6',
    roles: ['REGULATOR', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F7',
    label: 'Anomali Statistik',
    to: '/alerts',
    match: (p) => p === '/alerts' || p === '/f7',
    roles: ['REGULATOR', 'DAUR_ULANG', 'BRAND'],
  },
  {
    code: 'F8',
    label: 'Simulator Penipuan',
    to: '/simulator',
    match: (p) => p === '/simulator' || p === '/f8',
    roles: ['REGULATOR'],
  },
  {
    code: 'F9',
    label: 'Matching Pemasok',
    to: '/matching',
    match: (p) => p === '/matching' || p === '/f9',
    roles: ['DAUR_ULANG', 'BRAND', 'REGULATOR'],
  },
];

export function SidebarLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, isMockMode } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [meta, setMeta] = useState<{
    totalBatches: number;
    totalEvents: number;
    chainValid: boolean;
  }>({
    totalBatches: 150,
    totalEvents: 150,
    chainValid: true,
  });

  useEffect(() => {
    let mounted = true;
    api
      .getDashboardSummary()
      .then((s) => {
        if (!mounted) return;
        setMeta({
          totalBatches: s.total_batches,
          totalEvents: s.ledger.total_events,
          chainValid: s.ledger.chain_valid,
        });
      })
      .catch(() => {
        // silent fallback if backend offline
      });
    return () => {
      mounted = false;
    };
  }, [location.pathname]);

  const role = user?.role || 'REGULATOR';
  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(role));

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/audit?tab=f6&batch=${encodeURIComponent(q)}`);
  }

  const roleSubnote =
    role === 'REGULATOR'
      ? '(Baca Saja · Auditor)'
      : user?.region
      ? `${user.name} · ${user.region}`
      : user?.name || '';

  return (
    <div className="min-h-screen w-full bg-[#F8FAF8] p-3 sm:p-4 flex flex-col lg:flex-row gap-4">
        {/* Mobile Header */}
        <div className="flex lg:hidden items-center justify-between rounded-2xl bg-[#F1F4F1] px-4 py-3 border border-[#E3E9E4]">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-buktidaur.png"
              alt="BuktiDaur"
              className="h-7 w-auto object-contain select-none"
            />
            <span className="hidden sm:inline text-xs text-[#6B7870] truncate">
              Audit Data Daur Ulang
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-xl bg-white p-2 text-[#145338] border border-[#DCE3DE]"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Left Persistent Sidebar */}
        <aside
          className={`${
            mobileOpen ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-[252px] shrink-0 flex-col justify-between rounded-[22px] bg-[#F1F4F1] border border-[#E4E9E5] p-4 lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)] lg:overflow-y-auto`}
        >
          <div>
            <Link to="/" onClick={() => setMobileOpen(false)} className="block px-1.5 pt-1">
              <img
                src="/logo-buktidaur.png"
                alt="BuktiDaur"
                className="h-8 w-auto object-contain select-none"
              />
              <div className="mt-1.5 text-[11.5px] font-medium text-[#6C7870]">
                Audit Data Daur Ulang
              </div>
            </Link>

            <div className="mt-6 mb-2 px-1.5 text-[11.5px] font-semibold text-[#5E6A62]">
              Menu fitur
            </div>

            <nav className="space-y-1.5">
              {visibleNav.map((item) => {
                // Disambiguate default /transfers tab between role default (ops vs f3)
                let active = item.match(location.pathname, location.search);
                if (
                  item.code === 'F3' &&
                  location.pathname === '/transfers' &&
                  !location.search &&
                  role !== 'REGULATOR'
                ) {
                  active = false;
                }
                if (
                  item.code === 'TX' &&
                  location.pathname === '/transfers' &&
                  !location.search &&
                  role !== 'REGULATOR'
                ) {
                  active = true;
                }

                return (
                  <Link
                    key={item.code}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[12.5px] transition-all ${
                      active
                        ? 'bg-[#145338] text-white font-semibold shadow-sm'
                        : 'bg-white text-[#1E2621] font-medium hover:bg-[#E7F1EC] border border-[#E7ECE8]'
                    }`}
                  >
                    <span
                      className={`w-6 text-[11.5px] font-bold ${
                        active ? 'text-[#A7DEC2]' : 'text-[#145338]'
                      }`}
                    >
                      {item.code}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Bottom Role Card */}
          <div className="mt-6 space-y-2">
            <div className="rounded-2xl bg-[#145338] p-3.5 text-white">
              <div className="text-[12px] font-bold leading-snug">
                Peran: {roleLabel(user?.role)}
              </div>
              <div className="mt-0.5 text-[11px] text-[#A8D8BF] truncate" title={roleSubnote}>
                {roleSubnote}
              </div>
              <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between text-[11px]">
                <span className="text-[#CDE7D9] truncate max-w-[130px]" title={user?.email}>
                  {user?.email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition-colors"
                  title="Keluar / Ganti Akun"
                >
                  <LogOut className="h-3 w-3" />
                  Keluar
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col gap-3.5">
          {/* Topbar */}
          <header className="rounded-[20px] bg-[#F1F4F1] border border-[#E4E9E5] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-[320px] xl:w-[380px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7A877F]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tanda atau batch"
                className="w-full rounded-full bg-white pl-9 pr-4 py-1.5 text-[12.5px] text-[#1D2520] placeholder-[#87948C] border border-[#E5EAE6] focus:outline-none focus:border-[#145338]"
              />
            </form>

            <div className="flex flex-wrap items-center gap-2">
              {isMockMode && (
                <span className="rounded-full bg-[#FEF6E6] border border-[#F5D9A6] px-3 py-1 text-[11.5px] font-semibold text-[#9A5B08]">
                  Mode Preview Mock
                </span>
              )}
              <span
                className="rounded-full bg-white border border-[#E4EAE5] px-3 sm:px-3.5 py-1 text-[11.5px] font-medium text-[#2A332D]"
                title="Data Simulasi & Baseline Satu Data Indonesia"
              >
                <span className="hidden sm:inline">Data Simulasi &amp; Baseline Satu Data Indonesia</span>
                <span className="sm:hidden">Data Simulasi</span> · {meta.totalBatches} batch
              </span>
              <Link
                to="/audit?tab=f1"
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E4EAE5] px-3.5 py-1 text-[11.5px] font-semibold text-[#145338] hover:bg-[#EAF3EE] transition-colors"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    meta.chainValid ? 'bg-[#145338]' : 'bg-[#C0392B]'
                  }`}
                />
                {meta.chainValid
                  ? `Rantai #1–#${meta.totalEvents || 150} utuh`
                  : 'Rantai perlu diperiksa'}
              </Link>
            </div>
          </header>

          {/* Main Workspace Panel */}
          <main className="flex-1 rounded-[22px] bg-[#F1F4F1] border border-[#E4E9E5] p-4 sm:p-6">
            {children}
          </main>
        </div>
    </div>
  );
}
