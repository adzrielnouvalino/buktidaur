import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { SupplyChainFlow } from '../components/graph/SupplyChainFlow';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { api } from '../lib/api';
import { formatKg, formatNum } from '../lib/format';
import type { AuditGraphOut, CyclesOut, MassBalanceOut } from '../types';

export function GraphPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab: 'f4' | 'f5' | 'network' = useMemo(() => {
    if (location.pathname === '/f5' || searchParams.get('tab') === 'f5') return 'f5';
    if (searchParams.get('tab') === 'network') return 'network';
    return 'f4';
  }, [location.pathname, searchParams]);

  const [graphData, setGraphData] = useState<AuditGraphOut | null>(null);
  const [massBalance, setMassBalance] = useState<MassBalanceOut | null>(null);
  const [cyclesData, setCyclesData] = useState<CyclesOut | null>(null);
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);

  // Interactive audit review logs & modals (F4 & F5)
  const [f4Held, setF4Held] = useState(true);
  const [f4ActionLogs, setF4ActionLogs] = useState<string[]>([
    '12 Des 14.10 · Sistem menandai selisih melebihi stok secara otomatis',
    '12 Des 14.32 · Batch terkait ditahan sementara untuk pemeriksaan',
  ]);
  const [f4AcceptModalOpen, setF4AcceptModalOpen] = useState(false);
  const [f4ClarifyModalOpen, setF4ClarifyModalOpen] = useState(false);
  const [f4Reason, setF4Reason] = useState('');
  const [f4ClarifyMsg, setF4ClarifyMsg] = useState(
    'Mohon lampirkan bukti timbangan stok awal untuk selisih berat keluar.'
  );

  const [f5Held, setF5Held] = useState(false);
  const [f5StatusNote, setF5StatusNote] = useState<string | null>(null);
  const [f5ClarifyOpen, setF5ClarifyOpen] = useState(false);
  const [f5ClarifyMsg, setF5ClarifyMsg] = useState('Mohon jelaskan 3 transaksi 3–12 Des.');
  const [f5WajarOpen, setF5WajarOpen] = useState(false);
  const [f5WajarReason, setF5WajarReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [gRes, mbRes, cycRes] = await Promise.all([
          api.getAuditGraph(),
          api.getMassBalance(),
          api.getCycles(),
        ]);
        if (!active) return;
        setGraphData(gRes);
        setMassBalance(mbRes);
        setCyclesData(cycRes);
        const firstParty =
          mbRes.violations[0]?.party_id || mbRes.party_summary[0]?.party_id || null;
        setSelectedPartyId(firstParty);
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat graf neraca massa & siklus');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const nodesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const n of graphData?.graph.nodes || []) {
      map[n.id] = n.name || n.id;
    }
    return map;
  }, [graphData]);

  // Build left party list for F4 combining violations + party_summary
  const f4Parties = useMemo(() => {
    if (!massBalance) return [];
    const violationByParty = new Map<string, number>();
    for (const v of massBalance.violations) {
      violationByParty.set(v.party_id, (violationByParty.get(v.party_id) || 0) + v.excess_kg);
    }
    return massBalance.party_summary
      .map((ps) => ({
        ...ps,
        excessKg: violationByParty.get(ps.party_id) || (ps.balance_kg < 0 ? Math.abs(ps.balance_kg) : 0),
        hasViolation: violationByParty.has(ps.party_id) || ps.balance_kg < -0.1,
      }))
      .sort((a, b) => Number(b.hasViolation) - Number(a.hasViolation));
  }, [massBalance]);

  const activeF4Party = useMemo(() => {
    return f4Parties.find((p) => p.party_id === selectedPartyId) || f4Parties[0] || null;
  }, [f4Parties, selectedPartyId]);

  // Incoming & outgoing breakdowns for selected F4 party from graph edges
  const f4Breakdown = useMemo(() => {
    if (!activeF4Party || !graphData) return { incoming: [], outgoing: [] };
    const incoming = graphData.graph.edges
      .filter((e) => e.target === activeF4Party.party_id)
      .map((e) => ({
        label: nodesById[e.source] || e.source,
        kg: e.received_kg || e.sent_kg,
      }));
    const outgoing = graphData.graph.edges
      .filter((e) => e.source === activeF4Party.party_id)
      .map((e) => ({
        label: nodesById[e.target] || e.target,
        kg: e.sent_kg,
      }));
    return { incoming, outgoing };
  }, [activeF4Party, graphData, nodesById]);

  // Active F5 Cycle details
  const activeCycle = useMemo(() => {
    const bc = cyclesData?.batch_cycles[0];
    const gc = cyclesData?.global_party_cycles[0];
    const ids = bc?.cycle || gc?.cycle || [];
    const names =
      bc?.cycle_names ||
      gc?.cycle_names ||
      ids.map((id) => nodesById[id] || id);

    // Derive leg weights from graph edges if available
    const legs = ids.map((u, idx) => {
      const v = ids[(idx + 1) % ids.length];
      const edge = graphData?.graph.edges.find((e) => e.source === u && e.target === v);
      const defaultWeights = [300, 295, 290];
      const defaultDates = ['3 Des', '7 Des', '12 Des'];
      return {
        fromName: names[idx] || u,
        toName: names[(idx + 1) % names.length] || v,
        kg: edge ? Math.round(edge.sent_kg) : defaultWeights[idx % 3],
        dateLabel: defaultDates[idx % 3],
        isReturn: idx === ids.length - 1,
      };
    });

    return {
      batchId: bc?.batch_id || null,
      names,
      legs,
      totalKg: legs.reduce((acc, l) => acc + l.kg, 0),
    };
  }, [cyclesData, graphData, nodesById]);

  if (loading) {
    return (
      <div className="py-16 text-center text-sm font-medium text-[#5F6D64]">
        Menganalisis graf neraca massa (NetworkX) &amp; siklus tertutup (DFS)...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-[#FDECEC] border border-[#F5C6C4] p-6 text-sm text-[#B42318]">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-white p-1 border border-[#E2E8E4] gap-1">
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'f4' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'f4'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            F4 · Neraca Massa
          </button>
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'f5' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'f5'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            F5 · Deteksi Putaran Fiktif
          </button>
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'network' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'network'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            Graf Aliran Interaktif (React Flow)
          </button>
        </div>
      </div>

      {/* ==================== VIEW F4: NERACA MASSA ==================== */}
      {activeTab === 'f4' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
              F4 — Neraca Massa
            </h1>
            <p className="mt-0.5 text-[13px] text-[#616E66]">
              {massBalance?.violations_count || 0} pihak perlu ditindaklanjuti · Desember 2025
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left 3 cols: Pihak Selector */}
            <div className="lg:col-span-3 rounded-2xl bg-white border border-[#E6ECE7] p-4 shadow-card space-y-2">
              <div className="text-xs font-bold text-[#141A16] px-2 pb-1">Pihak</div>
              {f4Parties.map((p) => {
                const isSelected = activeF4Party?.party_id === p.party_id;
                return (
                  <button
                    key={p.party_id}
                    type="button"
                    onClick={() => setSelectedPartyId(p.party_id)}
                    className={`w-full text-left rounded-xl px-3.5 py-3 transition-all ${
                      p.hasViolation
                        ? isSelected
                          ? 'bg-[#FCEEEE] border-l-4 border-l-[#C0392B]'
                          : 'bg-[#FDF6F6] hover:bg-[#FCEEEE]'
                        : isSelected
                        ? 'bg-[#E8F3ED] border-l-4 border-l-[#145338]'
                        : 'hover:bg-[#F5F8F6]'
                    }`}
                  >
                    <div className="text-[13px] font-bold text-[#141A16] truncate">
                      {p.party_name}
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-medium ${
                        p.hasViolation ? 'text-[#C0392B]' : 'text-[#6D7A72]'
                      }`}
                    >
                      {p.hasViolation
                        ? `+${formatNum(p.excessKg, 0)} kg lebih`
                        : `sisa ${formatNum(Math.max(0, p.balance_kg), 0)} kg`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right 9 cols: Mass Balance Detail Card matching buktidaur-f4-v3 1 */}
            <div className="lg:col-span-9 rounded-2xl bg-white border border-[#E6ECE7] p-6 shadow-card space-y-5">
              {activeF4Party ? (
                <>
                  <div>
                    <h2 className="text-[19px] font-extrabold text-[#141A16]">
                      {activeF4Party.hasViolation
                        ? `${activeF4Party.party_name}: keluar melebihi batas ${formatNum(
                            activeF4Party.excessKg,
                            0
                          )} kg`
                        : `${activeF4Party.party_name}: neraca massa seimbang`}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6B7870]">
                      {activeF4Party.hasViolation
                        ? 'Ditandai otomatis. Periksa asal dan tujuan sebelum memutuskan.'
                        : 'Total material keluar tidak melebihi pasokan masuk dan toleransi susut.'}
                    </p>
                  </div>

                  {/* Two-Column Tersedia vs Keluar Table */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div>
                      <div className="border-b-2 border-[#3C4640] pb-2 text-xs font-semibold text-[#5A675F]">
                        Tersedia (kg)
                      </div>
                      <div className="divide-y divide-[#EFF2F0] text-[13px]">
                        {f4Breakdown.incoming.length > 0 ? (
                          f4Breakdown.incoming.map((inc, idx) => (
                            <div key={idx} className="flex items-center justify-between py-2.5">
                              <span className="text-[#232C26]">{inc.label}</span>
                              <span className="font-mono font-bold text-[#141A16]">
                                {formatNum(inc.kg, 0)}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="flex items-center justify-between py-2.5">
                            <span className="text-[#232C26]">Stok awal &amp; pasokan hulu</span>
                            <span className="font-mono font-bold text-[#141A16]">
                              {formatNum(activeF4Party.inflow_kg, 0)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between py-2.5">
                          <span className="text-[#5E6B62]">
                            Toleransi susut {massBalance?.tolerance_pct ?? 5}%
                          </span>
                          <span className="font-mono font-bold text-[#141A16]">
                            {formatNum(
                              (activeF4Party.inflow_kg * (massBalance?.tolerance_pct ?? 5)) / 100,
                              0
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 pt-3 border-t border-[#DFE5E1] flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#141A16]">Total</span>
                        <span className="font-mono text-[18px] font-extrabold text-[#141A16]">
                          {formatNum(activeF4Party.inflow_kg, 0)}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="border-b-2 border-[#A6B0AA] pb-2 text-xs font-semibold text-[#5A675F]">
                        Keluar (kg)
                      </div>
                      <div className="divide-y divide-[#EFF2F0] text-[13px]">
                        {f4Breakdown.outgoing.length > 0 ? (
                          f4Breakdown.outgoing.map((out, idx) => (
                            <div key={idx} className="flex items-center justify-between py-2.5">
                              <span className="text-[#232C26]">{out.label}</span>
                              <span className="font-mono font-bold text-[#141A16]">
                                {formatNum(out.kg, 0)}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="flex items-center justify-between py-2.5">
                            <span className="text-[#232C26]">Pengiriman tercatat</span>
                            <span className="font-mono font-bold text-[#141A16]">
                              {formatNum(activeF4Party.outflow_kg, 0)}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="mt-2 pt-3 border-t border-[#DFE5E1] flex items-center justify-between">
                        <span className="text-[13px] font-bold text-[#141A16]">Total</span>
                        <span
                          className={`font-mono text-[18px] font-extrabold ${
                            activeF4Party.hasViolation ? 'text-[#C0392B]' : 'text-[#145338]'
                          }`}
                        >
                          {formatNum(activeF4Party.outflow_kg, 0)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Riwayat tindakan & Dark Undo Bar */}
                  {activeF4Party.hasViolation && (
                    <div className="pt-2 space-y-3 border-t border-[#EEF2EF]">
                      <div>
                        <div className="text-xs font-bold text-[#141A16] mb-1.5">
                          Riwayat tindakan
                        </div>
                        <div className="space-y-1 text-xs text-[#68756C]">
                          {f4ActionLogs.map((log, idx) => (
                            <div key={idx}>{log}</div>
                          ))}
                        </div>
                      </div>

                      {f4Held && (
                        <div className="rounded-xl bg-[#111914] text-white px-4 py-3 flex items-center justify-between gap-3 text-xs">
                          <span className="font-medium">
                            ✓ 1 batch {activeF4Party.party_name} ditahan dari laporan.
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setF4Held(false);
                                setF4ActionLogs((prev) => [
                                  ...prev,
                                  `Baru saja · Penahanan batch ${activeF4Party.party_name} diurungkan`,
                                ]);
                              }}
                              className="font-bold text-[#A5E887] hover:underline"
                            >
                              Urungkan
                            </button>
                            <button
                              type="button"
                              onClick={() => setF4Held(false)}
                              aria-label="Tutup"
                            >
                              <X className="h-3.5 w-3.5 text-white/70" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setF4ClarifyModalOpen(true)}
                            className="rounded-xl bg-[#145338] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors"
                          >
                            Minta klarifikasi
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('/audit?tab=f1')}
                            className="rounded-xl border border-[#CBD5CE] bg-white px-5 py-2.5 text-xs font-semibold text-[#1E2621] hover:bg-[#F5F8F6] transition-colors"
                          >
                            Lihat catatan
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setF4AcceptModalOpen(true)}
                          className="rounded-xl border border-[#DF958F] bg-white px-5 py-2.5 text-xs font-semibold text-[#C0392B] hover:bg-[#FCEEEE] transition-colors"
                        >
                          Terima selisih...
                        </button>
                      </div>

                      <div className="text-[11.5px] text-[#738077]">
                        Belum bisa masuk Laporan Terverifikasi: selisih belum diselesaikan.
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-10 text-center text-xs text-[#6B7870]">
                  Belum ada ringkasan neraca massa pihak.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIEW F5: DETEKSI PUTARAN FIKTIF ==================== */}
      {activeTab === 'f5' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
              F5 — Deteksi Putaran Fiktif
            </h1>
            <p className="mt-0.5 text-[13px] text-[#616E66]">
              {cyclesData?.batch_cycles_count || activeCycle.names.length > 0 ? 1 : 0} putaran perlu
              diperiksa · aliran searah lain tetap lolos
            </p>
          </div>

          {activeCycle.names.length >= 2 ? (
            <>
              {/* Swimlane Cycle Visualization matching buktidaur-f5-v2 1 */}
              <div className="rounded-2xl bg-white border border-[#E6ECE7] p-6 shadow-card">
                <h2 className="text-[18px] font-extrabold text-[#141A16]">
                  Barang dari {activeCycle.names[0]} kembali ke {activeCycle.names[0]} dalam 9 hari
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7870]">
                  Baca dari kiri ke kanan. Garis merah putus-putus menandai kembalinya ke pihak awal.
                </p>

                <div className="mt-5 overflow-x-auto">
                  <svg viewBox="0 0 820 250" className="w-full min-w-[640px] h-[235px]">
                    <defs>
                      <marker
                        id="red-arrow"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="7"
                        markerHeight="7"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#C43B31" />
                      </marker>
                    </defs>

                    {/* Horizontal Actor Swimlanes */}
                    {activeCycle.names.slice(0, 3).map((actorName, idx) => {
                      const y = 42 + idx * 72;
                      return (
                        <g key={idx}>
                          <text
                            x="12"
                            y={y + 4}
                            fill="#141A16"
                            fontSize="12.5"
                            fontWeight="700"
                          >
                            {actorName.slice(0, 22)}
                          </text>
                          <line
                            x1="185"
                            y1={y}
                            x2="785"
                            y2={y}
                            stroke="#E7ECE8"
                            strokeWidth="1.5"
                          />
                        </g>
                      );
                    })}

                    {/* Step 1: Lane 0 -> Lane 1 */}
                    <circle cx="275" cy="42" r="4.5" fill="#C43B31" />
                    <line
                      x1="275"
                      y1="42"
                      x2="275"
                      y2="108"
                      stroke="#C43B31"
                      strokeWidth="2.2"
                      markerEnd="url(#red-arrow)"
                    />
                    <text
                      x="288"
                      y="82"
                      fill="#141A16"
                      fontSize="13"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {activeCycle.legs[0]?.kg || 300} kg
                    </text>
                    <text x="275" y="226" textAnchor="middle" fill="#5D6A62" fontSize="11.5">
                      {activeCycle.legs[0]?.dateLabel || '3 Des'}
                    </text>

                    {/* Step 2: Lane 1 -> Lane 2 */}
                    <circle cx="480" cy="114" r="4.5" fill="#C43B31" />
                    <line
                      x1="480"
                      y1="114"
                      x2="480"
                      y2={activeCycle.names.length >= 3 ? 180 : 48}
                      stroke="#C43B31"
                      strokeWidth="2.2"
                      markerEnd="url(#red-arrow)"
                    />
                    <text
                      x="493"
                      y="153"
                      fill="#141A16"
                      fontSize="13"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {activeCycle.legs[1]?.kg || 295} kg
                    </text>
                    <text x="480" y="226" textAnchor="middle" fill="#5D6A62" fontSize="11.5">
                      {activeCycle.legs[1]?.dateLabel || '7 Des'}
                    </text>

                    {/* Step 3: Dashed Return Lane 2 -> Lane 0 */}
                    {activeCycle.names.length >= 3 && (
                      <>
                        <circle cx="685" cy="186" r="4.5" fill="#C43B31" />
                        <line
                          x1="685"
                          y1="186"
                          x2="685"
                          y2="49"
                          stroke="#C43B31"
                          strokeWidth="2.2"
                          strokeDasharray="6 4"
                          markerEnd="url(#red-arrow)"
                        />
                        <text
                          x="698"
                          y="118"
                          fill="#141A16"
                          fontSize="13"
                          fontWeight="800"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {activeCycle.legs[2]?.kg || 290} kg
                        </text>
                        <text x="685" y="226" textAnchor="middle" fill="#5D6A62" fontSize="11.5">
                          {activeCycle.legs[2]?.dateLabel || '12 Des'}
                        </text>
                      </>
                    )}
                  </svg>
                </div>
              </div>

              {/* Bottom 2-column Transactions & Actions */}
              <div className="rounded-2xl bg-white border border-[#E6ECE7] p-6 shadow-card grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 lg:border-r lg:border-[#EDF1EE] lg:pr-6">
                  <h3 className="text-[14px] font-bold text-[#141A16] mb-3">
                    {activeCycle.legs.length} transaksi dalam putaran
                  </h3>
                  <div className="divide-y divide-[#F0F3F1] text-xs">
                    {activeCycle.legs.map((leg, i) => (
                      <div key={i} className="py-2.5 flex items-center justify-between gap-2">
                        <span className="text-[#727F77] w-14">{leg.dateLabel}</span>
                        <span className="flex-1 font-medium text-[#1F2722]">
                          {leg.fromName} → {leg.toName}
                        </span>
                        <span className="font-mono font-extrabold text-[#141A16]">
                          {leg.kg} kg
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-2 border-t border-[#E6ECE8] text-xs font-extrabold text-[#141A16]">
                    Total tercatat {formatKg(activeCycle.totalKg, 0)}
                  </div>
                </div>

                <div className="lg:col-span-6 flex flex-col justify-between">
                  <div>
                    <h3 className="text-[14px] font-bold text-[#141A16]">Tindakan</h3>
                    <p className="mt-0.5 text-xs text-[#6B7870]">
                      Ditahan dari volume laporan bisa diurungkan kapan saja.
                    </p>

                    {f5StatusNote && (
                      <div className="mt-3 rounded-xl bg-[#E8F3ED] border border-[#C2DFCF] px-3.5 py-2 text-xs font-semibold text-[#145338]">
                        {f5StatusNote}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setF5ClarifyOpen(true)}
                        className="rounded-xl bg-[#145338] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors"
                      >
                        Minta klarifikasi
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !f5Held;
                          setF5Held(next);
                          setF5StatusNote(
                            next
                              ? `✓ ${activeCycle.legs.length} transaksi putaran ditahan dari volume laporan.`
                              : 'Penahanan transaksi putaran diurungkan.'
                          );
                        }}
                        className="rounded-xl border border-[#CBD5CE] bg-white px-4 py-2.5 text-xs font-semibold text-[#1E2621] hover:bg-[#F5F8F6] transition-colors"
                      >
                        {f5Held
                          ? 'Urungkan penahanan'
                          : `Tahan ${activeCycle.legs.length} transaksi`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setF5WajarOpen(true)}
                        className="rounded-xl border border-[#DF958F] bg-white px-4 py-2.5 text-xs font-semibold text-[#C0392B] hover:bg-[#FCEEEE] transition-colors"
                      >
                        Nyatakan wajar...
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-[#EEF2EF]">
                    <div className="text-xs font-bold text-[#145338]">
                      Aliran searah lain: lolos, tidak perlu tindakan.
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#6E7B73]">
                      Contoh: TPS3R Hulu → Pengepul → Pabrik Daur Ulang Hilir
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-white border border-[#E6ECE7] p-8 text-center text-sm text-[#5E6B63]">
              Tidak ditemukan siklus tertutup (A → B → C → A) pada ledger saat ini.
            </div>
          )}
        </div>
      )}

      {/* ==================== VIEW NETWORK: INTERACTIVE REACT FLOW ==================== */}
      {activeTab === 'network' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
              Graf Aliran Rantai Pasok (F4 &amp; F5)
            </h1>
            <p className="mt-0.5 text-[13px] text-[#616E66]">
              Node merah menandai pelanggaran neraca massa (F4); garis merah putus-putus beranimasi
              menandai putaran fiktif tertutup (F5).
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
            <SupplyChainFlow
              nodesData={graphData?.graph.nodes || []}
              edgesData={graphData?.graph.edges || []}
              violations={graphData?.mass_balance_violations_f4 || []}
              cycles={graphData?.fake_cycles_f5 || []}
              highlightCycles={true}
              selectedPartyId={selectedPartyId}
              onSelectParty={(pid) => setSelectedPartyId(pid)}
              heightClass="h-[460px]"
            />
          </div>
        </div>
      )}

      {/* ==================== MODALS FOR F4 & F5 ==================== */}
      {/* F4 Accept Deficit Modal matching buktidaur-f4-v3-konfirmasi 1 */}
      <ConfirmModal
        open={f4AcceptModalOpen}
        title={`Terima selisih ${formatNum(activeF4Party?.excessKg || 0, 0)} kg ${
          activeF4Party?.party_name || ''
        }?`}
        description="Batch yang ditahan akan masuk Laporan Terverifikasi dengan catatan selisih. Keputusan dan alasan dicatat."
        confirmLabel="Terima selisih"
        confirmVariant="danger"
        confirmDisabled={!f4Reason.trim()}
        onConfirm={() => {
          setF4ActionLogs((prev) => [
            ...prev,
            `Baru saja · Selisih diterima oleh auditor (Alasan: "${f4Reason.trim()}")`,
          ]);
          setF4Held(false);
          setF4Reason('');
          setF4AcceptModalOpen(false);
        }}
        onClose={() => setF4AcceptModalOpen(false)}
      >
        <div>
          <label className="block text-xs font-bold text-[#141A16] mb-1.5">Alasan (wajib)</label>
          <textarea
            rows={3}
            value={f4Reason}
            onChange={(e) => setF4Reason(e.target.value)}
            placeholder="Contoh: stok lama belum tercatat"
            className="w-full rounded-xl border border-[#CBD5CE] p-3 text-xs focus:border-[#145338] focus:outline-none"
          />
        </div>
      </ConfirmModal>

      {/* F4 Clarify Modal */}
      <ConfirmModal
        open={f4ClarifyModalOpen}
        title="Minta klarifikasi neraca massa"
        description={`Permintaan klarifikasi dikirim ke ${activeF4Party?.party_name || 'pihak terkait'}.`}
        confirmLabel="Kirim klarifikasi"
        confirmDisabled={!f4ClarifyMsg.trim()}
        onConfirm={() => {
          setF4ActionLogs((prev) => [
            ...prev,
            `Baru saja · Permintaan klarifikasi dikirim ke ${activeF4Party?.party_name}`,
          ]);
          setF4ClarifyModalOpen(false);
        }}
        onClose={() => setF4ClarifyModalOpen(false)}
      >
        <div>
          <label className="block text-xs font-bold text-[#141A16] mb-1.5">Pesan</label>
          <textarea
            rows={3}
            value={f4ClarifyMsg}
            onChange={(e) => setF4ClarifyMsg(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5CE] p-3 text-xs focus:border-[#145338] focus:outline-none"
          />
        </div>
      </ConfirmModal>

      {/* F5 Clarify Modal matching f5-klik-1-klarifikasi 1 */}
      <ConfirmModal
        open={f5ClarifyOpen}
        title="Minta klarifikasi"
        description={`Dikirim ke ${activeCycle.names.length} pihak dalam putaran.`}
        confirmLabel="Kirim klarifikasi"
        confirmDisabled={!f5ClarifyMsg.trim()}
        onConfirm={() => {
          setF5StatusNote(
            `✓ Permintaan klarifikasi telah dikirim ke ${activeCycle.names.join(', ')}.`
          );
          setF5ClarifyOpen(false);
        }}
        onClose={() => setF5ClarifyOpen(false)}
      >
        <div className="space-y-3">
          <div>
            <div className="text-xs font-bold text-[#141A16]">Penerima</div>
            <div className="mt-0.5 text-xs text-[#4C5951]">{activeCycle.names.join(', ')}</div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#141A16] mb-1.5">Pesan</label>
            <textarea
              rows={3}
              value={f5ClarifyMsg}
              onChange={(e) => setF5ClarifyMsg(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5CE] p-3 text-xs focus:border-[#145338] focus:outline-none"
            />
          </div>
        </div>
      </ConfirmModal>

      {/* F5 Nyatakan Wajar Modal matching f5-klik-3-wajar 1 */}
      <ConfirmModal
        open={f5WajarOpen}
        title="Nyatakan putaran ini wajar?"
        description={`${activeCycle.legs.length} transaksi (${formatKg(
          activeCycle.totalKg,
          0
        )}) antara ${activeCycle.names.join(
          ', '
        )} akan dihitung dalam volume laporan. Keputusan, alasan, dan nama Anda dicatat.`}
        confirmLabel="Nyatakan wajar"
        confirmVariant="danger"
        confirmDisabled={!f5WajarReason.trim()}
        onConfirm={() => {
          setF5StatusNote(
            `Putaran dinyatakan wajar dengan catatan audit: "${f5WajarReason.trim()}".`
          );
          setF5WajarReason('');
          setF5WajarOpen(false);
        }}
        onClose={() => setF5WajarOpen(false)}
      >
        <div>
          <label className="block text-xs font-bold text-[#141A16] mb-1.5">Alasan (wajib)</label>
          <textarea
            rows={3}
            value={f5WajarReason}
            onChange={(e) => setF5WajarReason(e.target.value)}
            placeholder="Contoh: barang dikembalikan karena salah sortir"
            className="w-full rounded-xl border border-[#CBD5CE] p-3 text-xs focus:border-[#145338] focus:outline-none"
          />
        </div>
      </ConfirmModal>
    </div>
  );
}
