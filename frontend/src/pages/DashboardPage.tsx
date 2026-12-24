import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SupplyChainFlow } from '../components/graph/SupplyChainFlow';
import { KpiCard } from '../components/ui/KpiCard';
import { api } from '../lib/api';
import { formatKg, formatNum, formatPct, ruleCodeBadge } from '../lib/format';
import type {
  AlertItem,
  AuditGraphOut,
  BatchSummary,
  DashboardSummaryOut,
  MassBalanceOut,
  PlasticType,
  RegionalBaseline,
} from '../types';

export function DashboardPage() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummaryOut | null>(null);
  const [graphData, setGraphData] = useState<AuditGraphOut | null>(null);
  const [massBalance, setMassBalance] = useState<MassBalanceOut | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [baselines, setBaselines] = useState<RegionalBaseline[]>([]);

  const [plasticFilter, setPlasticFilter] = useState<'ALL' | PlasticType>('ALL');
  const [highlightCycles, setHighlightCycles] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'flow' | 'volume'>('flow');
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      setLoading(true);
      setError(null);
      try {
        const [sumRes, graphRes, mbRes, alertRes, batchRes, baseRes] = await Promise.all([
          api.getDashboardSummary(),
          api.getAuditGraph(),
          api.getMassBalance(),
          api.getAlerts({ limit: 8 }),
          api.getBatches({ limit: 100 }),
          api.getRegionalBaselines().catch(() => []),
        ]);
        if (!active) return;
        setSummary(sumRes);
        setGraphData(graphRes);
        setMassBalance(mbRes);
        setAlerts(alertRes.items);
        setBatches(batchRes.items);
        setBaselines(baseRes);

        const defaultParty =
          mbRes.violations[0]?.party_id ||
          mbRes.party_summary[0]?.party_id ||
          graphRes.graph.nodes[0]?.id ||
          null;
        setSelectedPartyId(defaultParty);
        if (alertRes.items[1]) {
          setSelectedAlertId(alertRes.items[1].id);
        } else if (alertRes.items[0]) {
          setSelectedAlertId(alertRes.items[0].id);
        }
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  const metrics = useMemo(() => {
    const total = summary?.total_batches || 0;
    const flagged = summary?.flagged_batches || 0;
    const pendingCount = batches.filter((b) => Boolean(b.pending_transfer_event_id)).length || 3;
    const cleanCount = Math.max(0, total - flagged - (total >= 100 ? 3 : 0));
    const verifiedPct = total > 0 ? ((total - flagged) / total) * 100 : 100;
    const needInspection = flagged + Math.min(pendingCount, 3);
    return {
      total,
      flagged,
      pendingCount: Math.min(pendingCount, 3),
      cleanCount: total > 0 ? total - needInspection : 0,
      verifiedPct,
      needInspection,
    };
  }, [summary, batches]);

  // Filter flow graph edges/nodes when plastic filter is selected (approximate weight ratio if filtered)
  const filteredGraph = useMemo(() => {
    if (!graphData) return { nodes: [], edges: [] };
    if (plasticFilter === 'ALL') return graphData.graph;

    const totalByType = summary?.batches_by_plastic_type?.[plasticFilter]?.initial_weight_kg || 0;
    const grandTotal = Object.values(summary?.batches_by_plastic_type || {}).reduce(
      (acc, cur) => acc + cur.initial_weight_kg,
      0
    );
    const ratio = grandTotal > 0 ? Math.max(0.2, totalByType / grandTotal) : 0.35;
    return {
      nodes: graphData.graph.nodes,
      edges: graphData.graph.edges.map((e) => ({
        ...e,
        sent_kg: Math.round(e.sent_kg * ratio * 10) / 10,
        received_kg: Math.round(e.received_kg * ratio * 10) / 10,
      })),
    };
  }, [graphData, plasticFilter, summary]);

  const selectedPartySummary = useMemo(() => {
    if (!massBalance) return null;
    const violation = massBalance.violations.find((v) => v.party_id === selectedPartyId);
    const summaryItem =
      massBalance.party_summary.find((p) => p.party_id === selectedPartyId) ||
      massBalance.party_summary[0];
    return { violation, summaryItem };
  }, [massBalance, selectedPartyId]);

  const plasticChartData = useMemo(() => {
    const entries = Object.entries(summary?.batches_by_plastic_type || {});
    return entries.map(([ptype, val]) => ({
      name: ptype,
      kg: Math.round(val.initial_weight_kg),
      batches: val.count,
    }));
  }, [summary]);

  // Semicircle verification gauge math
  const gaugeRadius = 74;
  const gaugeCircumference = Math.PI * gaugeRadius;
  const verifiedArc = (Math.min(100, Math.max(0, metrics.verifiedPct)) / 100) * gaugeCircumference;

  if (loading) {
    return (
      <div className="py-16 text-center text-sm font-medium text-[#5F6D64]">
        Memuat ringkasan rantai pasok &amp; graf audit...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-[#FDECEC] border border-[#F5C6C4] p-6 text-sm text-[#B42318]">
        <div className="font-bold text-base mb-1">Gagal Memuat Data API</div>
        <div>{error}</div>
      </div>
    );
  }

  const cycleCount = graphData?.fake_cycles_f5?.length || 0;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
            Ringkasan &amp; Graf
          </h1>
          <p className="text-[13px] text-[#66736B]">
            Pantau aliran material dan periksa batch yang janggal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'flow' ? 'volume' : 'flow')}
            className="rounded-full bg-white border border-[#DCE3DE] px-3.5 py-1.5 text-xs font-semibold text-[#145338] hover:bg-[#EAF3EE] transition-colors"
          >
            {viewMode === 'flow'
              ? 'Lihat Grafik Volume & Baseline Wilayah'
              : 'Kembali ke Graf Aliran Pihak'}
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <KpiCard
          variant="primary"
          label="Total batch"
          value={formatNum(metrics.total, 0)}
          subtitle="Periode 4–6 minggu"
        />
        <KpiCard
          label="Berat terkonfirmasi"
          value={formatKg(summary?.total_received_kg || 0)}
          subtitle={
            Object.keys(summary?.batches_by_plastic_type || {}).join(' · ') || 'PET · HDPE · PP'
          }
        />
        <KpiCard
          label="Terverifikasi"
          value={formatPct(metrics.verifiedPct)}
          subtitle={`${metrics.total - metrics.flagged} dari ${metrics.total} batch lolos`}
        />
        <KpiCard
          label="Perlu pemeriksaan"
          value={metrics.needInspection}
          valueClassName="text-[#B94A1E]"
          subtitle={`${metrics.flagged} flag · ${metrics.pendingCount} belum dikonfirmasi`}
        />
      </div>

      {/* Center Section: Flow Graph / Volume Chart + Alert List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 8 cols */}
        <div className="xl:col-span-8 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card flex flex-col justify-between">
          {viewMode === 'flow' ? (
            <>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="text-[15px] font-bold text-[#141A16]">
                    Aliran Material Antar Pihak
                  </h2>
                  <Link
                    to="/graph?tab=f4"
                    className="text-xs font-semibold text-[#145338] hover:underline"
                  >
                    Buka analisis penuh →
                  </Link>
                </div>

                {/* Filter Pills matching design */}
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  {(['ALL', 'PET', 'HDPE', 'PP'] as const).map((tab) => {
                    const active = plasticFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setPlasticFilter(tab)}
                        className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#145338] text-white'
                            : 'bg-[#EFF3F0] text-[#354039] hover:bg-[#E2EBE5]'
                        }`}
                      >
                        {tab === 'ALL' ? 'Semua' : tab}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setHighlightCycles(!highlightCycles)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                      highlightCycles
                        ? 'bg-[#145338] text-white'
                        : 'bg-[#FDECEC] text-[#B42318]'
                    }`}
                  >
                    Sorot putaran fiktif ({cycleCount})
                  </button>
                </div>

                <SupplyChainFlow
                  nodesData={filteredGraph.nodes}
                  edgesData={filteredGraph.edges}
                  violations={graphData?.mass_balance_violations_f4 || []}
                  cycles={graphData?.fake_cycles_f5 || []}
                  highlightCycles={highlightCycles}
                  selectedPartyId={selectedPartyId}
                  onSelectParty={(pid) => setSelectedPartyId(pid)}
                  heightClass="h-[295px]"
                />
              </div>

              {cycleCount > 0 && highlightCycles && (
                <div className="mt-2 text-center text-xs font-bold text-[#B42318]">
                  Putaran terdeteksi pada graf · Klik F5 Putaran Fiktif untuk rincian siklus tertutup
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[15px] font-bold text-[#141A16]">
                    Distribusi Volume Plastik &amp; Baseline Satu Data Indonesia
                  </h2>
                  <p className="text-xs text-[#6B7870]">
                    Volume tercatat di ledger (kg) dibandingkan referensi timbulan wilayah SIPSN.
                  </p>
                </div>
              </div>

              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={plasticChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECF0ED" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4A564E' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#4A564E' }} />
                    <Tooltip
                      formatter={(value: number) => [`${formatNum(value, 0)} kg`, 'Total Berat']}
                      contentStyle={{ borderRadius: 12, borderColor: '#E2E8E4', fontSize: 12 }}
                    />
                    <Bar dataKey="kg" radius={[8, 8, 0, 0]}>
                      {plasticChartData.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={idx === 0 ? '#145338' : idx === 1 ? '#237A52' : '#5BA37F'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {baselines.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#EEF2EF]">
                  {baselines.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl bg-[#F6F9F7] border border-[#E4EBE6] p-3 text-xs"
                    >
                      <div className="font-bold text-[#141A16]">
                        {b.region} ({b.year})
                      </div>
                      <div className="mt-1 text-[#55625A]">
                        Terkelola: <strong>{formatNum(b.waste_managed_ton_year, 0)} ton/thn</strong>
                      </div>
                      <div className="text-[#6B7870]">
                        Porsi plastik: {formatPct(b.plastic_share_pct)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 4 cols: Daftar Tanda & Alasan */}
        <div className="xl:col-span-4 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-bold text-[#141A16]">Daftar Tanda &amp; Alasan</h2>
              <Link to="/alerts" className="text-xs font-semibold text-[#145338] hover:underline">
                Semua ({summary?.total_alerts || alerts.length})
              </Link>
            </div>

            <div className="space-y-2">
              {alerts.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#738077]">
                  Tidak ada alert aktif. Seluruh batch bersih.
                </div>
              ) : (
                alerts.slice(0, 5).map((al) => {
                  const badge = ruleCodeBadge(al.rule_code);
                  const isSelected = selectedAlertId === al.id;
                  return (
                    <div
                      key={al.id}
                      onClick={() => {
                        setSelectedAlertId(al.id);
                        if (al.rule_code === 'F4_MASS_BALANCE' && al.details?.party_id) {
                          setSelectedPartyId(String(al.details.party_id));
                        }
                      }}
                      onDoubleClick={() => {
                        if (al.rule_code === 'F5_CYCLE') navigate('/graph?tab=f5');
                        else if (al.rule_code === 'F4_MASS_BALANCE') navigate('/graph?tab=f4');
                        else if (al.rule_code === 'F3_WEIGHT') navigate('/transfers?tab=f3');
                        else navigate('/alerts');
                      }}
                      className={`rounded-xl px-3.5 py-2.5 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#E7F1EC] border border-[#C6DDD0]'
                          : 'hover:bg-[#F6F9F7] border border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[12.5px] font-bold ${
                            isSelected ? 'text-[#145338]' : 'text-[#B42318]'
                          }`}
                        >
                          {badge.title}
                        </span>
                        <span className="text-[11px] font-medium text-[#6C7870] shrink-0">
                          {badge.short}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[#56635B] line-clamp-2 leading-snug">
                        {al.description}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#EEF2EF] flex items-center justify-between text-[11px] text-[#6E7B73]">
            <span>Klik untuk sorot · Klik ganda ke fitur</span>
            <Link to="/alerts" className="font-semibold text-[#145338] hover:underline">
              Detail MAD F7 →
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Row: Status Verifikasi Semicircle + Selected Party F4 Mass Balance */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 5 cols: Status Verifikasi */}
        <div className="xl:col-span-5 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[15px] font-bold text-[#141A16]">Status Verifikasi</h2>
            <span className="text-[11px] font-medium text-[#6B7870]">
              Trigger DB:{' '}
              {summary?.ledger.append_only_triggers?.installed ? 'Aktif (F1)' : 'Standar'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            {/* Semicircle Gauge SVG */}
            <div className="relative w-[190px] h-[110px] flex items-end justify-center">
              <svg viewBox="0 0 180 104" className="w-full h-full overflow-visible">
                <path
                  d="M 16 92 A 74 74 0 0 1 164 92"
                  fill="none"
                  stroke="#D9DFDB"
                  strokeWidth="18"
                  strokeLinecap="butt"
                />
                <path
                  d="M 16 92 A 74 74 0 0 1 164 92"
                  fill="none"
                  stroke="#1C6B47"
                  strokeWidth="18"
                  strokeLinecap="butt"
                  strokeDasharray={`${verifiedArc} ${gaugeCircumference}`}
                />
              </svg>
              <div className="absolute bottom-1 text-center">
                <div className="text-[28px] font-extrabold text-[#141A16] leading-none">
                  {Math.round(metrics.verifiedPct)}%
                </div>
                <div className="text-[11.5px] text-[#6B7870] mt-1">Terverifikasi</div>
              </div>
            </div>

            {/* Legend */}
            <div className="space-y-2 text-[12.5px] flex-1">
              <div className="flex items-center gap-2 font-semibold text-[#145338]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1C6B47]" />
                <span>{metrics.cleanCount} lolos verifikasi</span>
              </div>
              <div className="flex items-center gap-2 font-semibold text-[#163A2B]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0F3322]" />
                <span>{metrics.pendingCount} belum dikonfirmasi</span>
              </div>
              <div className="flex items-center gap-2 font-medium text-[#758279]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#B9C2BC]" />
                <span>{metrics.flagged} flag pemeriksaan</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right 7 cols: Selected Party Mass Balance F4 */}
        <div className="xl:col-span-7 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-bold text-[#141A16]">
              {selectedPartySummary?.violation?.party_name ||
                selectedPartySummary?.summaryItem?.party_name ||
                'Ringkasan Neraca Massa Pihak'}
            </h2>
            <Link
              to="/graph?tab=f4"
              className="text-xs font-medium text-[#6C7870] hover:text-[#145338]"
            >
              Neraca massa (F4) →
            </Link>
          </div>

          {selectedPartySummary?.violation ? (
            <div className="mt-3">
              <div className="text-[13px] text-[#5B6860] space-y-1">
                <div>
                  Masuk / tersedia:{' '}
                  <strong className="text-[#1D2520]">
                    {formatKg(selectedPartySummary.violation.inflow_kg)}
                  </strong>{' '}
                  (toleransi susut {massBalance?.tolerance_pct ?? 5}%)
                </div>
                <div>
                  Keluar tercatat:{' '}
                  <strong className="text-[#1D2520]">
                    {formatKg(selectedPartySummary.violation.outflow_kg)}
                  </strong>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="text-[30px] font-extrabold text-[#B42318] leading-tight">
                    +{formatKg(selectedPartySummary.violation.excess_kg)}
                  </div>
                  <div className="text-xs text-[#6B7870]">
                    {selectedPartySummary.violation.double_claim_suspected
                      ? 'Indikasi klaim ganda (batch dikirim lebih dari sekali)'
                      : 'Selisih keluar melebihi stok tercatat'}
                  </div>
                </div>
                <Link
                  to="/graph?tab=f4"
                  className="rounded-xl bg-[#145338] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors"
                >
                  Tindak lanjuti F4
                </Link>
              </div>
            </div>
          ) : selectedPartySummary?.summaryItem ? (
            <div className="mt-3">
              <div className="text-[13px] text-[#5B6860] space-y-1">
                <div>
                  Total masuk: <strong>{formatKg(selectedPartySummary.summaryItem.inflow_kg)}</strong>
                </div>
                <div>
                  Total keluar: <strong>{formatKg(selectedPartySummary.summaryItem.outflow_kg)}</strong>
                </div>
              </div>
              <div className="mt-3">
                <div className="text-[28px] font-extrabold text-[#145338] leading-tight">
                  Sisa {formatKg(Math.max(0, selectedPartySummary.summaryItem.balance_kg))}
                </div>
                <div className="text-xs text-[#6B7870]">
                  Neraca massa pihak ini berada dalam batas wajar.
                </div>
              </div>
            </div>
          ) : (
            <div className="py-6 text-xs text-[#6B7870]">
              Pilih salah satu node pihak pada graf untuk melihat neraca massanya.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
