import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { resetMockState } from '../lib/mockApi';
import type { SimulatorRunAllItem, SimulatorRunOut, SimulatorScenario } from '../types';

const FEATURE_META: Record<string, { label: string; link: string }> = {
  F1: { label: 'F1 · Segel Catatan', link: '/audit?tab=f1' },
  F2: { label: 'F2 · Tanda Tangan Digital', link: '/transfers?tab=f2' },
  F3: { label: 'F3 · Rekonsiliasi Kirim', link: '/transfers?tab=f3' },
  F4: { label: 'F4 · Neraca Massa', link: '/graph?tab=f4' },
  F5: { label: 'F5 · Putaran Fiktif', link: '/graph?tab=f5' },
  F6: { label: 'F6 · Laporan Terverifikasi', link: '/audit?tab=f6' },
  F7: { label: 'F7 · Anomali Statistik', link: '/alerts' },
};

const FALLBACK_SCENARIOS: SimulatorScenario[] = [
  {
    code: 'S1',
    title: 'Ubah data setelah disegel',
    feature: 'F1',
    expected: 'Mendeteksi perubahan pada catatan tersegel; UPDATE/DELETE ditolak trigger.',
  },
  {
    code: 'S2',
    title: 'Tanda tangan palsu',
    feature: 'F2',
    expected: 'Menandai dan menolak tanda tangan ECDSA yang tidak valid.',
  },
  {
    code: 'S3',
    title: 'Selisih berat ekstrem',
    feature: 'F3',
    expected: 'Menandai berat kirim vs terima (1000 -> 640 kg) yang tidak cocok.',
  },
  {
    code: 'S4',
    title: 'Putaran fiktif A → B → C → A',
    feature: 'F5',
    expected: 'Mendeteksi aliran material tertutup yang kembali ke pihak awal.',
  },
  {
    code: 'S5',
    title: 'Jual melebihi stok',
    feature: 'F4',
    expected: 'Menandai klaim penjualan yang melampaui stok masuk tercatat.',
  },
  {
    code: 'S6',
    title: 'Klaim ganda / double counting',
    feature: 'F4',
    expected: 'Menandai satu batch yang diklaim kirim ke dua pihak berbeda.',
  },
  {
    code: 'S7',
    title: 'Lonjakan berat tidak wajar',
    feature: 'F7',
    expected: 'Menandai lonjakan berat ekstrem terhadap median & MAD riwayat.',
  },
  {
    code: 'S8',
    title: 'Lonjakan frekuensi transaksi',
    feature: 'F7',
    expected: 'Menandai semburan transaksi harian di luar pola normal.',
  },
  {
    code: 'S9',
    title: 'Bukti Merkle palsu',
    feature: 'F6',
    expected: 'Menolak leaf atau jalur bukti Merkle yang dimanipulasi.',
  },
];

export function SimulatorPage() {
  const { isMockMode } = useAuth();
  const [scenarios, setScenarios] = useState<SimulatorScenario[]>(FALLBACK_SCENARIOS);
  const [execState, setExecState] = useState<'idle' | 'running' | 'caught'>('idle');
  const [runningCode, setRunningCode] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SimulatorRunOut | null>(null);
  const [batchResults, setBatchResults] = useState<SimulatorRunAllItem[] | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getSimulatorScenarios()
      .then((list) => {
        if (active && list.length > 0) setScenarios(list);
      })
      .catch(() => {
        // fallback scenarios stay visible
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRunOne(code: string) {
    setError(null);
    setBatchResults(null);
    setRunningCode(code);
    setExecState('running');
    try {
      const res = await api.runSimulatorScenario(code);
      setLastResult(res);
      setExecState('caught');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Gagal menjalankan skenario ${code}`);
      setExecState('idle');
    } finally {
      setRunningCode(null);
    }
  }

  async function handleRunAll() {
    setError(null);
    setLastResult(null);
    setRunningCode('ALL');
    setExecState('running');
    try {
      const res = await api.runAllSimulatorScenarios();
      setBatchResults(res);
      setExecState('caught');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan seluruh skenario S1–S9');
      setExecState('idle');
    } finally {
      setRunningCode(null);
    }
  }

  function handleResetDemo() {
    if (isMockMode) {
      resetMockState();
    }
    setLastResult(null);
    setBatchResults(null);
    setError(null);
    setExecState('idle');
  }

  const caughtFeatureMeta = lastResult
    ? FEATURE_META[lastResult.feature] || { label: lastResult.feature, link: '/alerts' }
    : { label: 'F3 · Rekonsiliasi Kirim', link: '/transfers?tab=f3' };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
          F8 — Simulator Penipuan
        </h1>
        <p className="mt-0.5 text-[13px] text-[#616E66]">
          Jalankan skenario serangan S1–S9 untuk melihat bagaimana BuktiDaur mendeteksi pelanggaran
          secara real-time.
        </p>
      </div>

      {/* Mode Demo Green Banner matching F8 · Simulator Penipuan */}
      <div className="rounded-2xl bg-[#E7F3EC] border border-[#C5E0D0] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs sm:text-[13px] font-bold text-[#145338]">
          Mode Demo Juri: picu skenario kecurangan S1–S9 secara langsung pada mesin audit F1–F7
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunAll}
            disabled={execState === 'running'}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#145338] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningCode === 'ALL' ? 'Menjalankan S1–S9...' : 'Jalankan Semua (S1–S9)'}
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#145338]/40 bg-white px-3.5 py-1.5 text-xs font-bold text-[#145338] hover:bg-[#F3F8F5] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset tampilan demo
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-[#FDECEC] border border-[#F5C6C4] px-4 py-3 text-xs font-semibold text-[#B42318]">
          {error}
        </div>
      )}

      {/* Skenario simulasi 3x3 Grid */}
      <div>
        <h2 className="text-[16px] font-bold text-[#141A16] mb-3">Skenario simulasi (S1–S9)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {scenarios.map((sc, idx) => {
            const numLabel = String(idx + 1).padStart(2, '0');
            const fMeta = FEATURE_META[sc.feature] || { label: sc.feature, link: '/alerts' };
            const isThisRunning = runningCode === sc.code;
            const isLastCaught = lastResult?.scenario === sc.code;

            return (
              <div
                key={sc.code}
                className={`rounded-2xl bg-white border p-4 shadow-card flex flex-col justify-between transition-all ${
                  isLastCaught
                    ? 'border-[#C0392B] ring-1 ring-[#C0392B]/20'
                    : 'border-[#E6ECE7] hover:border-[#145338]/40'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center rounded-full bg-[#EAF3EE] px-2 py-0.5 text-[11px] font-extrabold text-[#145338]">
                      {numLabel} · {sc.code}
                    </span>
                    <h3 className="text-[14px] font-extrabold text-[#141A16] leading-snug">
                      {sc.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-xs text-[#647169] leading-relaxed">{sc.expected}</p>
                </div>

                <div className="mt-4 pt-2 flex items-center justify-between gap-2">
                  <Link
                    to={fMeta.link}
                    className="text-xs font-bold text-[#145338] hover:underline"
                  >
                    {fMeta.label}
                  </Link>
                  <button
                    type="button"
                    disabled={execState === 'running'}
                    onClick={() => handleRunOne(sc.code)}
                    className="rounded-xl bg-[#145338] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors disabled:opacity-50"
                  >
                    {isThisRunning ? 'Memeriksa...' : 'Jalankan'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Hasil simulasi card matching F8 · Simulator Penipuan */}
      <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-extrabold text-[#141A16]">Hasil simulasi</h2>
          {lastResult && (
            <span className="text-xs text-[#6B7870]">
              Hasil aktif · Skenario {lastResult.scenario}: {lastResult.title}
            </span>
          )}
        </div>

        {/* Single scenario caught banner */}
        {lastResult && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#FCEEEE] border border-[#F5C9C7] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-start sm:items-center gap-3">
                <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#B42318] shadow-sm">
                  Tertangkap
                </span>
                <div>
                  <div className="text-[13.5px] font-extrabold text-[#B42318]">
                    Ditangkap oleh {caughtFeatureMeta.label}
                    {lastResult.alerts_created[0]?.rule_code
                      ? ` (${lastResult.alerts_created[0].rule_code})`
                      : ''}
                  </div>
                  <div className="text-xs text-[#3D3130] mt-0.5">
                    {lastResult.alerts_created[0]?.description || lastResult.expected}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowRawJson(!showRawJson)}
                  className="text-xs font-semibold text-[#6E5654] hover:underline"
                >
                  {showRawJson ? 'Sembunyikan bukti JSON' : 'Detail bukti JSON'}
                </button>
                <Link
                  to={caughtFeatureMeta.link}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#145338] hover:underline"
                >
                  Lihat di halaman fitur
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {showRawJson && (
              <div className="rounded-xl bg-[#F4F6F4] border border-[#E2E8E4] p-3.5 font-mono text-[11px] text-[#1D2520] overflow-x-auto max-h-[240px]">
                <pre>{JSON.stringify(lastResult, null, 2)}</pre>
              </div>
            )}
          </div>
        )}

        {/* Run-All summary table */}
        {batchResults && (
          <div className="rounded-2xl bg-[#FCEEEE] border border-[#F5C9C7] p-4 space-y-2.5">
            <div className="text-xs font-extrabold text-[#B42318]">
              ✓ Seluruh {batchResults.length} skenario serangan (S1–S9) berhasil ditangkap mesin
              audit BuktiDaur:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {batchResults.map((br) => (
                <div
                  key={br.scenario}
                  className="rounded-xl bg-white/90 px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <span className="font-bold text-[#141A16]">
                    {br.scenario} · {br.feature}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#B42318]">
                    {br.alerts_created.join(', ') || 'DITOLAK'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Keadaan hasil 3-state cards */}
        <div>
          <div className="text-xs font-bold text-[#141A16] mb-2.5">Keadaan hasil</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div
              className={`rounded-xl p-3.5 border transition-all ${
                execState === 'idle'
                  ? 'bg-[#EFF3F0] border-[#C5D1C8]'
                  : 'bg-[#F6F8F6] border-[#ECEFEC] opacity-75'
              }`}
            >
              <div className="text-xs font-bold text-[#141A16]">Belum dijalankan</div>
              <div className="mt-0.5 text-[11.5px] text-[#66736B]">
                Pilih Jalankan pada salah satu skenario S1–S9.
              </div>
            </div>

            <div
              className={`rounded-xl p-3.5 border transition-all ${
                execState === 'running'
                  ? 'bg-[#FBF0D9] border-[#E7C98C]'
                  : 'bg-[#FCF5E6] border-[#F3E4C2] opacity-80'
              }`}
            >
              <div className="text-xs font-bold text-[#8A5A0A]">Sedang diperiksa</div>
              <div className="mt-0.5 text-[11.5px] text-[#7A6236]">
                BuktiDaur sedang menguji transaksi &amp; menjalankan audit F1–F7.
              </div>
            </div>

            <div
              className={`rounded-xl p-3.5 border transition-all ${
                execState === 'caught'
                  ? 'bg-[#FCEEEE] border-[#EBACA8]'
                  : 'bg-[#FDF3F3] border-[#F6D9D7] opacity-80'
              }`}
            >
              <div className="text-xs font-bold text-[#B42318]">Tertangkap</div>
              <div className="mt-0.5 text-[11.5px] text-[#705351]">
                Fitur penangkap, rule_code, dan bukti penolakan ditampilkan.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
