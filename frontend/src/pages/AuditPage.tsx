import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Check, Copy, Download, Lock, RefreshCw } from 'lucide-react';
import { KpiCard } from '../components/ui/KpiCard';
import { api } from '../lib/api';
import { eventTypeLabel, formatNum, middleEllipsisHash, shortHash } from '../lib/format';
import type {
  BatchDetail,
  BatchSummary,
  LedgerEvent,
  LedgerVerifyOut,
  MerkleProofOut,
  MerkleRootOut,
} from '../types';

export function AuditPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab: 'f1' | 'f6' = useMemo(() => {
    if (location.pathname === '/f6' || searchParams.get('tab') === 'f6') return 'f6';
    return 'f1';
  }, [location.pathname, searchParams]);

  // F1 State
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [totalEvents, setTotalEvents] = useState<number>(0);
  const [batchesMap, setBatchesMap] = useState<Record<string, BatchSummary>>({});
  const [verifyOut, setVerifyOut] = useState<LedgerVerifyOut | null>(null);
  const [selectedEventSeq, setSelectedEventSeq] = useState<number | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);

  // F6 State
  const [merkleRoot, setMerkleRoot] = useState<MerkleRootOut | null>(null);
  const [batchQuery, setBatchQuery] = useState<string>(searchParams.get('batch') || 'BD-1054');
  const [proofState, setProofState] = useState<'idle' | 'loading' | 'found' | 'not_found'>('idle');
  const [checkedBatch, setCheckedBatch] = useState<BatchDetail | null>(null);
  const [merkleProof, setMerkleProof] = useState<MerkleProofOut | null>(null);
  const [copiedRoot, setCopiedRoot] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [evRes, verRes, bRes, mRoot] = await Promise.all([
          api.getLedgerEvents({ limit: 200 }),
          api.verifyLedger(),
          api.getBatches({ limit: 200 }),
          api.getMerkleRoot().catch(() => null),
        ]);
        if (!mounted) return;
        const sortedDesc = [...evRes.items].sort((a, b) => b.seq - a.seq);
        setEvents(sortedDesc);
        setTotalEvents(verRes.total_events || evRes.total);
        setVerifyOut(verRes);
        setMerkleRoot(mRoot);

        const bMap: Record<string, BatchSummary> = {};
        for (const b of bRes.items) {
          bMap[b.id] = b;
        }
        setBatchesMap(bMap);

        if (sortedDesc.length > 0) {
          setSelectedEventSeq(sortedDesc[0].seq);
        }
      } catch (err: unknown) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data ledger & Merkle');
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, []);

  const handleCheckProof = useCallback(
    async (targetInput?: string) => {
      const q = (targetInput ?? batchQuery).trim();
      if (!q) {
        setProofState('idle');
        return;
      }
      setProofState('loading');
      try {
        // Support either batch code/id or direct event_id
        let targetEventId = q;
        let detail: BatchDetail | null = null;
        try {
          detail = await api.getBatchDetail(q);
          if (detail.events.length > 0) {
            targetEventId = detail.events[detail.events.length - 1].id;
          }
        } catch {
          detail = null;
        }

        const proof = await api.getMerkleProof(targetEventId);
        // Also call POST /merkle/verify to exercise partial proof verification endpoint
        const verifiedCheck = await api.verifyMerkleProof({
          event_hash: proof.event_hash,
          proof: proof.proof,
          merkle_root: proof.merkle_root,
        });
        setCheckedBatch(detail);
        setMerkleProof({ ...proof, verified: proof.verified && verifiedCheck.verified });
        setProofState('found');
      } catch {
        setCheckedBatch(null);
        setMerkleProof(null);
        setProofState('not_found');
      }
    },
    [batchQuery]
  );

  // Auto-run proof check when opening F6 tab if a default/query batch exists
  useEffect(() => {
    const paramBatch = searchParams.get('batch');
    if (paramBatch) {
      setBatchQuery(paramBatch);
      if (activeTab === 'f6') {
        handleCheckProof(paramBatch);
      }
    } else if (activeTab === 'f6' && proofState === 'idle' && !loading && batchQuery) {
      handleCheckProof(batchQuery);
    }
  }, [activeTab, searchParams, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleReverifyChain() {
    setVerifyingChain(true);
    try {
      const res = await api.verifyLedger();
      setVerifyOut(res);
      setTotalEvents(res.total_events);
    } finally {
      setVerifyingChain(false);
    }
  }

  function handleCopyRoot() {
    if (!merkleRoot?.merkle_root) return;
    navigator.clipboard.writeText(merkleRoot.merkle_root);
    setCopiedRoot(true);
    setTimeout(() => setCopiedRoot(false), 1800);
  }

  function handleDownloadProof() {
    if (!merkleProof) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            batch_code: checkedBatch?.code || batchQuery,
            merkle_proof: merkleProof,
            exported_at: new Date().toISOString(),
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bukti-merkle-${checkedBatch?.code || merkleProof.event_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const brokenSeqSet = useMemo(() => {
    return new Set((verifyOut?.errors || []).map((e) => e.seq));
  }, [verifyOut]);

  const latestChainFive = useMemo(() => {
    return [...events.slice(0, 5)].reverse();
  }, [events]);

  const selectedEvent = useMemo(() => {
    return events.find((e) => e.seq === selectedEventSeq) || events[0] || null;
  }, [events, selectedEventSeq]);

  function getBatchCode(ev: LedgerEvent): string {
    if (typeof ev.payload?.batch_code === 'string') return ev.payload.batch_code;
    if (ev.batch_id && batchesMap[ev.batch_id]) return batchesMap[ev.batch_id].code;
    return ev.batch_id ? shortHash(ev.batch_id, 8) : '—';
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm font-medium text-[#5F6D64]">
        Memuat buku besar kriptografi &amp; pohon Merkle...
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
      {/* Mode Tabs switcher (F1 vs F6) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white p-1 border border-[#E2E8E4]">
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'f1' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'f1'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            F1 · Segel Catatan (Hash Berantai)
          </button>
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'f6' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'f6'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            F6 · Laporan Terverifikasi (Merkle Tree)
          </button>
        </div>
      </div>

      {activeTab === 'f1' ? (
        /* ==================== TAB F1: SEGEL CATATAN ==================== */
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
                F1 — Segel Catatan (Hash Berantai)
              </h1>
              <p className="mt-1 text-[13px] text-[#616E66] max-w-2xl leading-relaxed">
                Setiap catatan kirim atau konfirmasi dikunci dengan hash yang terhubung ke catatan
                sebelumnya. Database menolak UPDATE dan DELETE. Manipulasi diam-diam membuat rantai
                hash terdeteksi putus.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReverifyChain}
              disabled={verifyingChain}
              className="inline-flex items-center gap-2 rounded-full bg-[#145338] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#0F422C] transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${verifyingChain ? 'animate-spin' : ''}`} />
              {verifyingChain ? 'Memeriksa...' : 'Periksa Rantai'}
            </button>
          </div>

          {/* 3 KPI Cards matching buktidaur-f1-segel-catatan 1 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <KpiCard
              label="Catatan tersegel"
              value={formatNum(totalEvents, 0)}
              subtitle="Kirim, buat batch, dan konfirmasi"
            />
            <KpiCard
              variant={verifyOut?.valid !== false ? 'primary' : 'danger'}
              label="Status rantai"
              value={verifyOut?.valid !== false ? 'Utuh' : 'Putus'}
              subtitle={
                verifyOut?.valid !== false
                  ? `#1 sampai #${totalEvents} tersambung`
                  : `${verifyOut?.errors.length || 1} sambungan hash rusak`
              }
            />
            <KpiCard
              label="Perintah ubah / hapus"
              value={verifyOut?.append_only_triggers?.installed !== false ? 'Ditolak' : 'Peringatan'}
              subtitle={
                verifyOut?.append_only_triggers?.installed !== false
                  ? 'UPDATE dan DELETE diblokir trigger MySQL'
                  : 'Trigger belum terpasang di MySQL'
              }
            />
          </div>

          {/* Rantai segel terbaru horizontal chain */}
          <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card space-y-3.5">
            <h2 className="text-[15px] font-bold text-[#141A16]">Rantai segel terbaru</h2>

            <div className="flex items-center overflow-x-auto pb-1">
              {latestChainFive.map((ev, idx) => {
                const isSelected = selectedEvent?.seq === ev.seq;
                const isBroken = brokenSeqSet.has(ev.seq);
                return (
                  <React.Fragment key={ev.id}>
                    <div
                      onClick={() => setSelectedEventSeq(ev.seq)}
                      className={`shrink-0 w-[195px] rounded-xl p-3.5 cursor-pointer border transition-all ${
                        isBroken
                          ? 'bg-[#FDECEC] border-[#E08A86]'
                          : isSelected
                          ? 'bg-[#E9F3ED] border-[#145338]'
                          : 'bg-[#F3F5F3] border-[#E4E9E5] hover:border-[#145338]/40'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#145338]">
                        #{ev.seq} · {getBatchCode(ev)}
                      </div>
                      <div className="mt-1.5 font-mono text-[11.5px] text-[#738077]">
                        prev {shortHash(ev.prev_hash, 8)}
                      </div>
                      <div className="font-mono text-[11.5px] font-bold text-[#141A16]">
                        hash {shortHash(ev.event_hash, 8)}
                      </div>
                      <div className="mt-1 text-[11px] text-[#68756C]">
                        {eventTypeLabel(ev.event_type)}
                      </div>
                    </div>
                    {idx < latestChainFive.length - 1 && (
                      <div className="h-[2.5px] w-6 shrink-0 bg-[#145338]" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {verifyOut && verifyOut.errors.length > 0 ? (
              <div className="rounded-xl bg-[#FDECEC] border border-[#F5C7C5] px-4 py-2.5 text-xs font-semibold text-[#B42318]">
                Manipulasi terdeteksi pertama kali pada catatan #{verifyOut.errors[0].seq} (
                {verifyOut.errors[0].error})! Rantai ditandai PUTUS.
              </div>
            ) : (
              <div className="rounded-xl bg-[#FCEEEE] px-4 py-2.5 text-xs font-semibold text-[#B42318]">
                Contoh: jika isi #{latestChainFive[2]?.seq || 148} diubah, hash-nya tidak lagi cocok
                dengan &ldquo;prev&rdquo; di #{(latestChainFive[2]?.seq || 148) + 1}, lalu rantai
                ditandai PUTUS.
              </div>
            )}
          </div>

          {/* Buku besar (hanya tambah) + Struk segel */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-8 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
              <h2 className="text-[15px] font-bold text-[#141A16] mb-3">
                Buku besar (hanya tambah)
              </h2>

              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead>
                    <tr className="border-b border-[#EAEEEC] text-[11.5px] text-[#6D7971]">
                      <th className="py-2 px-2.5 font-medium">#</th>
                      <th className="py-2 px-2.5 font-medium">Batch</th>
                      <th className="py-2 px-2.5 font-medium">Jenis</th>
                      <th className="py-2 px-2.5 font-medium">Berat (kg)</th>
                      <th className="py-2 px-2.5 font-medium">Prev</th>
                      <th className="py-2 px-2.5 font-medium">Hash</th>
                      <th className="py-2 px-2.5 font-medium">Segel</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F4F2]">
                    {events.map((ev) => {
                      const isSelected = selectedEvent?.seq === ev.seq;
                      const isBroken = brokenSeqSet.has(ev.seq);
                      const weight = ev.weight_in_kg ?? ev.weight_out_kg;
                      return (
                        <tr
                          key={ev.id}
                          onClick={() => setSelectedEventSeq(ev.seq)}
                          className={`cursor-pointer transition-colors ${
                            isBroken
                              ? 'bg-[#FDECEC]'
                              : isSelected
                              ? 'bg-[#E7F1EC]'
                              : 'hover:bg-[#F7FAF8]'
                          }`}
                        >
                          <td className="py-2.5 px-2.5 font-mono font-semibold text-[#232C26]">
                            {ev.seq}
                          </td>
                          <td className="py-2.5 px-2.5 font-medium text-[#1D2520]">
                            {getBatchCode(ev)}
                          </td>
                          <td className="py-2.5 px-2.5 text-[#37423B]">
                            {eventTypeLabel(ev.event_type)}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[#232C26]">
                            {weight !== null ? formatNum(weight, 1) : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[#5B675F]">
                            {shortHash(ev.prev_hash, 8)}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono text-[#232C26]">
                            {shortHash(ev.event_hash, 8)}
                          </td>
                          <td className="py-2.5 px-2.5 font-bold">
                            {isBroken ? (
                              <span className="text-[#B42318]">Putus</span>
                            ) : (
                              <span className="text-[#145338]">Cocok</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right 4 cols: Struk segel #seq */}
            <div className="xl:col-span-4 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card flex flex-col justify-between">
              {selectedEvent ? (
                <>
                  <div>
                    <h2 className="text-[15px] font-bold text-[#141A16] mb-4">
                      Struk segel #{selectedEvent.seq}
                    </h2>

                    <div className="space-y-2.5 text-[12.5px]">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6C7870]">Batch</span>
                        <span className="font-mono font-bold text-[#141A16]">
                          {getBatchCode(selectedEvent)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6C7870]">Jenis</span>
                        <span className="font-bold text-[#141A16]">
                          {eventTypeLabel(selectedEvent.event_type)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6C7870]">Berat</span>
                        <span className="font-mono font-bold text-[#141A16]">
                          {formatNum(
                            selectedEvent.weight_in_kg ?? selectedEvent.weight_out_kg ?? 0,
                            1
                          )}{' '}
                          kg
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6C7870]">Data</span>
                        <span className="font-bold text-[#141A16]">Simulasi</span>
                      </div>
                    </div>

                    <div className="my-4 border-t border-dashed border-[#D5DDD8]" />

                    <div className="space-y-2.5">
                      <div>
                        <div className="text-[11px] text-[#6C7870]">Hash sebelumnya</div>
                        <div className="mt-0.5 font-mono text-xs text-[#2B352E]">
                          {shortHash(selectedEvent.prev_hash, 12)}…
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6C7870]">SHA-256 catatan ini</div>
                        <div className="mt-0.5 font-mono text-[11.5px] leading-relaxed break-all text-[#141A16]">
                          {selectedEvent.event_hash}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    <div
                      className={`w-full rounded-xl border py-2.5 text-center text-xs font-extrabold tracking-wider ${
                        brokenSeqSet.has(selectedEvent.seq)
                          ? 'border-[#C0392B] bg-[#FDECEC] text-[#B42318]'
                          : 'border-[#145338] bg-[#E8F3ED] text-[#145338]'
                      }`}
                    >
                      {brokenSeqSet.has(selectedEvent.seq) ? 'SEGEL RUSAK' : 'TERSEGEL'}
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-xs text-[#6B7870]">
                  Pilih baris buku besar untuk melihat struk segel.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ==================== TAB F6: LAPORAN TERVERIFIKASI (MERKLE) ==================== */
        <div className="space-y-4">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
              F6 — Laporan Terverifikasi
            </h1>
            <p className="mt-1 text-[13px] text-[#616E66]">
              Periksa apakah batch tercatat dalam laporan audit tanpa membuka data pihak lain.
            </p>
          </div>

          {/* Ringkasan laporan */}
          <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
            <h2 className="text-[15px] font-bold text-[#141A16] mb-3.5">Ringkasan laporan</h2>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-8">
                <div>
                  <div className="text-[11.5px] text-[#6E7B73]">Periode laporan</div>
                  <div className="mt-0.5 text-[14px] font-extrabold text-[#141A16]">
                    1–31 Desember 2025
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#6E7B73]">Total catatan / batch</div>
                  <div className="mt-0.5 text-[14px] font-extrabold text-[#141A16]">
                    {merkleRoot?.leaf_count || totalEvents} catatan
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11.5px] text-[#6E7B73]">
                    Merkle Root · contoh data simulasi
                  </div>
                  <div className="mt-0.5 font-mono text-[12.5px] text-[#1D2620] break-all">
                    {merkleRoot?.merkle_root || 'Ledger belum memiliki leaf'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyRoot}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8F3ED] px-3.5 py-2 text-xs font-bold text-[#145338] hover:bg-[#D8ECE1] transition-colors"
              >
                {copiedRoot ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedRoot ? 'Tersalin' : 'Salin'}
              </button>
            </div>
          </div>

          {/* Periksa bukti batch */}
          <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
            <h2 className="text-[15px] font-bold text-[#141A16] mb-3">Periksa bukti batch</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCheckProof();
              }}
              className="flex flex-wrap items-center gap-2.5"
            >
              <input
                type="text"
                value={batchQuery}
                onChange={(e) => setBatchQuery(e.target.value)}
                placeholder="Contoh: BD-1054 atau ID event"
                className="w-full sm:w-[270px] rounded-xl border border-[#DCE3DE] bg-[#F5F7F5] px-3.5 py-2 text-[13px] font-medium text-[#141A16] focus:border-[#145338] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={proofState === 'loading'}
                className="rounded-xl bg-[#145338] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0F422C] transition-colors disabled:opacity-50"
              >
                {proofState === 'loading' ? 'Memeriksa...' : 'Periksa bukti'}
              </button>
              <span className="text-xs text-[#6E7B73]">
                Masukkan kode batch atau pilih contoh:
              </span>
              {Object.values(batchesMap)
                .slice(0, 3)
                .map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBatchQuery(b.code);
                      handleCheckProof(b.code);
                    }}
                    className="rounded-full bg-[#EFF3F0] px-2.5 py-1 text-[11px] font-semibold text-[#2E3932] hover:bg-[#E1EAE4]"
                  >
                    {b.code}
                  </button>
                ))}
            </form>
          </div>

          {/* Proof Verification Result */}
          {proofState === 'found' && merkleProof && (
            <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-[18px] font-extrabold text-[#145338]">
                    {merkleProof.verified
                      ? 'Batch tercatat dalam laporan'
                      : 'Bukti Merkle ditolak'}
                  </h3>
                  <p className="text-xs text-[#5E6B62] mt-0.5">
                    {checkedBatch?.code || batchQuery} · Pencatatan kriptografis membuktikan
                    keberadaan di buku besar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadProof}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#145338] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh bukti
                </button>
              </div>

              {checkedBatch && checkedBatch.alerts.length > 0 && (
                <div>
                  <span className="inline-block rounded-full bg-[#FCEEEE] px-3 py-1 text-xs font-bold text-[#B42318]">
                    Ditandai: {checkedBatch.alerts[0].rule_code} ·{' '}
                    {checkedBatch.alerts[0].description.slice(0, 62)}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="text-xs font-bold text-[#141A16]">
                  Jalur Merkle · {merkleProof.proof.length + 2} langkah
                </div>
                <div className="inline-flex items-center gap-1 text-[11.5px] text-[#6B7870]">
                  <Lock className="h-3 w-3" />
                  Data pihak lain disamarkan
                </div>
              </div>

              {/* Horizontal Merkle Steps */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <div className="shrink-0 rounded-xl bg-[#F3F5F3] border border-[#E4E9E5] px-3 py-2.5 min-w-[110px]">
                  <div className="text-[11px] font-bold text-[#141A16]">1 · Batch</div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#66736B]">
                    {checkedBatch?.code || shortHash(merkleProof.event_hash, 7)}
                  </div>
                </div>

                {merkleProof.proof.map((step, i) => (
                  <React.Fragment key={i}>
                    <span className="text-xs text-[#7D8A82] shrink-0">→</span>
                    <div className="shrink-0 rounded-xl bg-[#F3F5F3] border border-[#E4E9E5] px-3 py-2.5 min-w-[110px]">
                      <div className="text-[11px] font-bold text-[#141A16]">
                        {i + 2} · Tingkat {i + 1}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#66736B]">
                        {shortHash(step.hash, 5)}..
                      </div>
                    </div>
                  </React.Fragment>
                ))}

                <span className="text-xs text-[#7D8A82] shrink-0">→</span>
                <div className="shrink-0 rounded-xl bg-[#E7F3EC] border border-[#C1DFCE] px-3 py-2.5 min-w-[122px]">
                  <div className="text-[11px] font-bold text-[#145338]">
                    {merkleProof.proof.length + 2} · Merkle Root
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-semibold text-[#145338]">
                    {middleEllipsisHash(merkleProof.merkle_root, 4, 4)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Keadaan pemeriksaan lainnya */}
          <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
            <h2 className="text-[13.5px] font-bold text-[#141A16] mb-3">
              Keadaan pemeriksaan lainnya
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div
                className={`rounded-xl p-3.5 border ${
                  proofState === 'idle'
                    ? 'bg-[#EFF3F0] border-[#CBD6CE]'
                    : 'bg-[#F5F7F5] border-[#EAEFEA] opacity-80'
                }`}
              >
                <div className="text-xs font-bold text-[#141A16]">Belum diperiksa</div>
                <div className="mt-0.5 text-[11.5px] text-[#68756C]">
                  Masukkan ID batch atau ID event untuk memulai verifikasi parsial.
                </div>
              </div>
              <div
                className={`rounded-xl p-3.5 border ${
                  proofState === 'not_found'
                    ? 'bg-[#FDECEC] border-[#F0B5B2]'
                    : 'bg-[#FCEEEE] border-[#F7D7D5] opacity-85'
                }`}
              >
                <div className="text-xs font-bold text-[#B42318]">ID tidak ditemukan</div>
                <div className="mt-0.5 text-[11.5px] text-[#6D5553]">
                  {proofState === 'not_found'
                    ? `Batch atau event "${batchQuery}" tidak ditemukan di pohon Merkle.`
                    : 'Periksa kembali ID batch dan coba lagi.'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
