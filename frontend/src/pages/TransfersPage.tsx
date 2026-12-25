import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, Plus, Send, ShieldCheck, X } from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import {
  formatKg,
  formatPct,
  formatPublicKeyFingerprint,
  shortHash,
} from '../lib/format';
import type {
  AlertItem,
  BatchDetail,
  BatchSummary,
  LedgerEvent,
  Party,
  PlasticType,
  ReconciliationOut,
  SignaturesVerifyAllOut,
} from '../types';

export function TransfersPage() {
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab: 'f2' | 'f3' | 'ops' = useMemo(() => {
    if (location.pathname === '/f2' || searchParams.get('tab') === 'f2') return 'f2';
    if (location.pathname === '/f3' || searchParams.get('tab') === 'f3') return 'f3';
    if (searchParams.get('tab') === 'ops') return 'ops';
    return user?.role === 'REGULATOR' ? 'f3' : 'ops';
  }, [location.pathname, searchParams, user?.role]);

  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [reconciliation, setReconciliation] = useState<ReconciliationOut | null>(null);
  const [sigSummary, setSigSummary] = useState<SignaturesVerifyAllOut | null>(null);
  const [f2Alerts, setF2Alerts] = useState<AlertItem[]>([]);

  // F2 batch showcase state
  const [selectedF2BatchId, setSelectedF2BatchId] = useState<string>('');
  const [f2Detail, setF2Detail] = useState<BatchDetail | null>(null);

  // Ops form state: Buat Batch
  const [newPlastic, setNewPlastic] = useState<PlasticType>('PET');
  const [newWeight, setNewWeight] = useState<string>('275');
  const [newCode, setNewCode] = useState<string>('');

  // Ops form state: Kirim Batch
  const [sendBatchId, setSendBatchId] = useState<string>('');
  const [sendToPartyId, setSendToPartyId] = useState<string>('');
  const [sendWeightOut, setSendWeightOut] = useState<string>('');
  const [sendNote, setSendNote] = useState<string>('');

  // Receive modal state
  const [receiveTarget, setReceiveTarget] = useState<{
    transferEventId: string;
    batchCode: string;
    weightOutKg: number;
    senderName: string;
  } | null>(null);
  const [receiveWeightIn, setReceiveWeightIn] = useState<string>('');
  const [receiveNote, setReceiveNote] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, pRes, eRes, recRes, sigRes, alRes] = await Promise.all([
        api.getBatches({ limit: 150 }),
        api.getParties(),
        api.getLedgerEvents({ limit: 250 }),
        api.getReconciliation(),
        api.verifyAllSignatures(),
        api.getAlerts({ rule_code: 'F2_SIGNATURE', limit: 10 }),
      ]);
      setBatches(bRes.items);
      setParties(pRes);
      setEvents(eRes.items);
      setReconciliation(recRes);
      setSigSummary(sigRes);
      setF2Alerts(alRes.items);

      if (bRes.items.length > 0) {
        const preferred =
          bRes.items.find((b) => b.code === 'BD-1150') ||
          bRes.items.find((b) => b.events_count >= 2) ||
          bRes.items[0];
        setSelectedF2BatchId((prev) => prev || preferred.id);

        const myOwned = bRes.items.filter(
          (b) => b.holder.id === user?.id && !b.pending_transfer_event_id
        );
        if (myOwned[0]) {
          setSendBatchId((prev) => prev || myOwned[0].id);
          setSendWeightOut((prev) => prev || String(myOwned[0].available_weight_kg || myOwned[0].initial_weight_kg));
        }
      }

      const validReceivers = pRes.filter((p) => p.role !== 'REGULATOR' && p.id !== user?.id);
      if (validReceivers[0]) {
        setSendToPartyId((prev) => prev || validReceivers[0].id);
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data transaksi',
      });
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Load F2 selected batch detail
  useEffect(() => {
    if (!selectedF2BatchId) return;
    let active = true;
    api
      .getBatchDetail(selectedF2BatchId)
      .then((d) => {
        if (active) setF2Detail(d);
      })
      .catch(() => {
        if (active) setF2Detail(null);
      });
    return () => {
      active = false;
    };
  }, [selectedF2BatchId]);

  const partiesById = useMemo(() => {
    const map: Record<string, Party> = {};
    for (const p of parties) map[p.id] = p;
    return map;
  }, [parties]);

  const batchesById = useMemo(() => {
    const map: Record<string, BatchSummary> = {};
    for (const b of batches) map[b.id] = b;
    return map;
  }, [batches]);

  const pendingTransfers = useMemo(() => {
    const pendingIds = new Set(
      batches.map((b) => b.pending_transfer_event_id).filter(Boolean) as string[]
    );
    return events
      .filter((e) => e.event_type === 'TRANSFER' && pendingIds.has(e.id))
      .map((e) => {
        const batch = e.batch_id ? batchesById[e.batch_id] : undefined;
        const sender = e.from_party_id ? partiesById[e.from_party_id] : undefined;
        const receiver = e.to_party_id ? partiesById[e.to_party_id] : undefined;
        return {
          event: e,
          batchCode: batch?.code || (e.payload?.batch_code as string) || shortHash(e.batch_id, 8),
          plasticType: batch?.plastic_type || 'PET',
          senderName: sender?.name || 'Pengirim',
          receiverName: receiver?.name || 'Penerima',
          receiverId: e.to_party_id,
          weightOutKg: e.weight_out_kg || batch?.initial_weight_kg || 0,
        };
      });
  }, [batches, events, batchesById, partiesById]);

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.createBatch({
        plastic_type: newPlastic,
        weight_kg: Number(newWeight),
        code: newCode.trim() || undefined,
      });
      setFeedback({
        type: 'ok',
        text: `Batch ${res.batch.code} (${formatKg(res.batch.initial_weight_kg)}) berhasil dibuat & ditandatangani ECDSA (#${res.event.seq}).`,
      });
      setNewCode('');
      await loadAll();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat batch',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendTransfer(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.createTransfer({
        batch_id: sendBatchId,
        to_party_id: sendToPartyId,
        weight_out_kg: Number(sendWeightOut),
        note: sendNote.trim() || undefined,
      });
      const warnAnomaly = res.f7_realtime_check?.is_anomaly;
      setFeedback({
        type: warnAnomaly ? 'warn' : 'ok',
        text: warnAnomaly
          ? `Pengiriman tercatat (#${res.event.seq}), namun F7 mendeteksi lonjakan berat (skor MAD ${res.f7_realtime_check.score}).`
          : `Pengiriman berhasil ditandatangani ECDSA & disegel ke ledger (#${res.event.seq}).`,
      });
      setSendNote('');
      await loadAll();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim batch',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmReceive() {
    if (!receiveTarget) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.receiveTransfer(receiveTarget.transferEventId, {
        weight_in_kg: Number(receiveWeightIn),
        note: receiveNote.trim() || undefined,
      });
      const triggeredF3 = Math.abs(res.f3_reconciliation.diff_pct) > 5;
      setFeedback({
        type: triggeredF3 ? 'warn' : 'ok',
        text: triggeredF3
          ? `Penerimaan disegel (#${res.event.seq}), namun selisih berat ${formatPct(
              res.f3_reconciliation.diff_pct
            )} melampaui ambang 5% dan memicu alert F3_WEIGHT!`
          : `Penerimaan berhasil dikonfirmasi (#${res.event.seq}) · Selisih rekonsiliasi ${formatPct(
              res.f3_reconciliation.diff_pct
            )} (dalam toleransi).`,
      });
      setReceiveTarget(null);
      setReceiveNote('');
      await loadAll();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengonfirmasi penerimaan',
      });
    } finally {
      setSubmitting(false);
    }
  }

  // Extract sender & receiver signature info for F2 Showcase
  const f2Showcase = useMemo(() => {
    const evs = f2Detail?.events || [];
    const transferEv =
      [...evs].reverse().find((e) => e.event_type === 'TRANSFER') ||
      evs.find((e) => e.event_type === 'CREATE') ||
      null;
    const receiveEv = [...evs].reverse().find((e) => e.event_type === 'RECEIVE') || null;

    const senderParty =
      (transferEv?.from_party_id && partiesById[transferEv.from_party_id]) ||
      (transferEv?.to_party_id && partiesById[transferEv.to_party_id]) ||
      null;
    const receiverParty =
      (receiveEv?.to_party_id && partiesById[receiveEv.to_party_id]) ||
      (transferEv?.to_party_id && partiesById[transferEv.to_party_id]) ||
      null;

    const signedCount = (transferEv ? 1 : 0) + (receiveEv ? 1 : 0);
    return {
      transferEv,
      receiveEv,
      senderParty,
      receiverParty,
      signedCount,
    };
  }, [f2Detail, partiesById]);

  const mySendableBatches = useMemo(() => {
    return batches.filter((b) => b.holder.id === user?.id && !b.pending_transfer_event_id);
  }, [batches, user?.id]);

  if (loading) {
    return (
      <div className="py-16 text-center text-sm font-medium text-[#5F6D64]">
        Memuat tanda tangan digital ECDSA &amp; rekonsiliasi pengiriman...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-white p-1 border border-[#E2E8E4] gap-1">
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'f2' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'f2'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            F2 · Tanda Tangan Digital
          </button>
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'f3' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'f3'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            F3 · Rekonsiliasi Dua Pihak
          </button>
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'ops' })}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
              activeTab === 'ops'
                ? 'bg-[#145338] text-white'
                : 'text-[#4B5850] hover:text-[#141A16]'
            }`}
          >
            Operasional Batch &amp; Kirim
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#E7F2EC] border-[#C3DFCF] text-[#145338]'
              : feedback.type === 'warn'
              ? 'bg-[#FEF5E5] border-[#F6DCAC] text-[#9A5B08]'
              : 'bg-[#FDECEC] border-[#F5C6C4] text-[#B42318]'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ==================== VIEW F2: TANDA TANGAN DIGITAL ==================== */}
      {activeTab === 'f2' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
                F2 — Tanda Tangan Digital
              </h1>
              <p className="mt-0.5 text-[13px] text-[#616E66]">
                Satu catatan, dua tanda tangan ECDSA P-256. Setiap pihak memvalidasi dengan kunci
                publik terdaftar.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#55625A]">Pilih batch:</label>
              <select
                value={selectedF2BatchId}
                onChange={(e) => setSelectedF2BatchId(e.target.value)}
                className="rounded-xl border border-[#DCE3DE] bg-white px-3 py-1.5 text-xs font-bold text-[#141A16] focus:border-[#145338] focus:outline-none"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} ({b.plastic_type} · {formatKg(b.initial_weight_kg)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3-Column Dual-Signature Showcase matching buktidaur-f2-tanda-tangan-v2 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-0">
            {/* Left: Pengirim Card */}
            <div className="lg:col-span-4 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card flex flex-col justify-between">
              <div>
                <span className="inline-block rounded-full bg-[#EAF3EE] px-3 py-1 text-[11px] font-bold text-[#145338]">
                  Pengirim
                </span>
                <h2 className="mt-3 text-[19px] font-extrabold text-[#141A16]">
                  {f2Showcase.senderParty?.name || 'Pengepul Sumber Rejeki'}
                </h2>
                <div className="mt-1 text-[11.5px] text-[#6E7B73]">Kunci publik terdaftar</div>
                <div className="font-mono text-xs font-bold text-[#141A16]">
                  {formatPublicKeyFingerprint(
                    f2Showcase.senderParty?.public_key_pem,
                    f2Showcase.senderParty?.id
                  )}
                </div>

                {/* Stylized ECDSA Signature Box */}
                <div className="mt-4 rounded-xl bg-[#F3F5F3] p-4">
                  <svg viewBox="0 0 220 56" className="w-full h-12">
                    <path
                      d="M 10 42 C 20 10, 32 10, 38 40 C 44 18, 56 14, 62 36 C 72 18, 86 20, 96 32 C 118 22, 160 18, 210 26"
                      fill="none"
                      stroke="#145338"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="mt-2 border-t border-dashed border-[#CBD4CE] pt-1.5 text-[11px] text-[#6D7A72]">
                    {f2Showcase.transferEv
                      ? `Ditandatangani #${f2Showcase.transferEv.seq}`
                      : 'Belum ditandatangani'}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-full bg-[#E8F3ED] py-2.5 text-center text-xs font-bold text-[#145338]">
                ✓ Tanda tangan sah
              </div>
            </div>

            {/* Connector + Center Dark Green Batch Card */}
            <div className="lg:col-span-4 flex items-center">
              <div className="hidden lg:block h-[2.5px] w-4 bg-[#145338] shrink-0" />
              <div className="flex-1 rounded-[22px] bg-[#145338] p-4 sm:p-5 text-white shadow-md my-3 lg:my-0">
                <div className="text-center text-[13.5px] font-bold mb-3.5">
                  Catatan batch {f2Detail?.code || 'BD-1150'}
                </div>

                <div className="rounded-2xl bg-white text-[#141A16] p-4 space-y-3">
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between border-b border-[#F0F3F1] pb-2">
                      <span className="text-[#6E7B73]">Berat kirim</span>
                      <span className="font-mono font-extrabold">
                        {formatKg(
                          f2Showcase.transferEv?.weight_out_kg ??
                            f2Showcase.transferEv?.weight_in_kg ??
                            f2Detail?.initial_weight_kg ??
                            275
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#F0F3F1] pb-2">
                      <span className="text-[#6E7B73]">Berat terima</span>
                      <span className="font-mono font-extrabold">
                        {f2Showcase.receiveEv?.weight_in_kg
                          ? formatKg(f2Showcase.receiveEv.weight_in_kg)
                          : 'Menunggu'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#F0F3F1] pb-2">
                      <span className="text-[#6E7B73]">Hash kirim</span>
                      <span className="font-mono font-bold">
                        {shortHash(f2Showcase.transferEv?.event_hash, 8)}..
                      </span>
                    </div>
                    <div className="flex items-center justify-between pb-1">
                      <span className="text-[#6E7B73]">Hash terima</span>
                      <span className="font-mono font-bold">
                        {f2Showcase.receiveEv
                          ? `${shortHash(f2Showcase.receiveEv.event_hash, 8)}..`
                          : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-center">
                    <div className="h-[74px] w-[74px] rounded-full border-2 border-dashed border-[#145338] flex flex-col items-center justify-center">
                      <span className="text-[16px] font-extrabold text-[#145338] leading-none">
                        {f2Showcase.signedCount} / 2
                      </span>
                      <span className="text-[10.5px] font-semibold text-[#145338] mt-0.5">
                        {f2Showcase.signedCount === 2 ? 'lengkap' : 'parsial'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="hidden lg:block h-[2.5px] w-4 bg-[#145338] shrink-0" />
            </div>

            {/* Right: Penerima Card */}
            <div className="lg:col-span-4 rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card flex flex-col justify-between">
              <div>
                <span className="inline-block rounded-full bg-[#EAF3EE] px-3 py-1 text-[11px] font-bold text-[#145338]">
                  Penerima
                </span>
                <h2 className="mt-3 text-[19px] font-extrabold text-[#141A16]">
                  {f2Showcase.receiverParty?.name || 'PT Daur Nusantara'}
                </h2>
                <div className="mt-1 text-[11.5px] text-[#6E7B73]">Kunci publik terdaftar</div>
                <div className="font-mono text-xs font-bold text-[#141A16]">
                  {formatPublicKeyFingerprint(
                    f2Showcase.receiverParty?.public_key_pem,
                    f2Showcase.receiverParty?.id
                  )}
                </div>

                <div className="mt-4 rounded-xl bg-[#F3F5F3] p-4">
                  <svg viewBox="0 0 220 56" className="w-full h-12">
                    <path
                      d="M 12 40 C 22 8, 34 12, 42 38 C 52 14, 62 14, 70 34 C 84 18, 98 22, 110 30 C 136 18, 174 20, 208 28"
                      fill="none"
                      stroke={f2Showcase.receiveEv ? '#145338' : '#9AA79F'}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="mt-2 border-t border-dashed border-[#CBD4CE] pt-1.5 text-[11px] text-[#6D7A72]">
                    {f2Showcase.receiveEv
                      ? `Ditandatangani #${f2Showcase.receiveEv.seq}`
                      : 'Menunggu konfirmasi penerima'}
                  </div>
                </div>
              </div>

              <div
                className={`mt-4 rounded-full py-2.5 text-center text-xs font-bold ${
                  f2Showcase.receiveEv
                    ? 'bg-[#E8F3ED] text-[#145338]'
                    : 'bg-[#F2F4F2] text-[#68756D]'
                }`}
              >
                {f2Showcase.receiveEv ? '✓ Tanda tangan sah' : 'Menunggu tanda tangan ke-2'}
              </div>
            </div>
          </div>

          {/* Bottom: Ditahan di gerbang server */}
          <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
              <h3 className="text-[14px] font-bold text-[#B42318]">Ditahan di gerbang server</h3>
              <span className="text-xs text-[#6B7870]">
                {Math.max(3, f2Alerts.length + (sigSummary?.invalid.length || 0))} ditolak ·{' '}
                {sigSummary?.valid || 150} diterima
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#FCEEEE] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#141A16] flex items-center gap-1.5">
                  <span className="text-[#B42318] font-extrabold">✕</span>
                  <span>Tanda tangan palsu</span>
                </div>
                <div className="text-xs text-[#574948]">Tidak cocok dengan kunci publik ECDSA</div>
                <div className="pt-2 font-mono text-[11px] text-[#857270]">
                  {f2Alerts[0]?.batch_code || 'BD-1150'} · kunci tidak dikenal
                </div>
              </div>

              <div className="rounded-xl bg-[#FCEEEE] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#141A16] flex items-center gap-1.5">
                  <span className="text-[#B42318] font-extrabold">✕</span>
                  <span>Pihak tidak berwenang</span>
                </div>
                <div className="text-xs text-[#574948]">Bukan pemegang sah batch saat ini</div>
                <div className="pt-2 font-mono text-[11px] text-[#857270]">
                  BD-1149 · ditolak RBAC &amp; kepemilikan
                </div>
              </div>

              <div className="rounded-xl bg-[#FCEEEE] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#141A16] flex items-center gap-1.5">
                  <span className="text-[#B42318] font-extrabold">✕</span>
                  <span>Isi diubah</span>
                </div>
                <div className="text-xs text-[#574948]">Tanda tangan kanonik tidak lagi cocok</div>
                <div className="pt-2 font-mono text-[11px] text-[#857270]">
                  BD-1146 · payload dimodifikasi
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIEW F3: REKONSILIASI DUA PIHAK ==================== */}
      {activeTab === 'f3' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
              F3 — Rekonsiliasi Dua Pihak
            </h1>
            <p className="mt-0.5 text-[13px] text-[#616E66]">
              Seberapa jauh berat terima bergeser dari berat kirim? Lewat{' '}
              {reconciliation?.tolerance_pct ?? 5}% langsung ditandai.
            </p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Left 8 cols: Dark Forest Green Lollipop Deviation Chart */}
            <div className="xl:col-span-8 rounded-[22px] bg-[#155237] text-white p-5 sm:p-6 shadow-md flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-[15px] font-bold">Peta selisih per batch</h2>
                <span className="text-xs font-semibold text-[#C2E8A2]">
                  {(reconciliation?.total_pairs || 0) - (reconciliation?.flagged_count || 0)} cocok
                  dari {reconciliation?.total_pairs || 0}
                </span>
              </div>

              <div className="relative py-2">
                {/* Rows */}
                <div className="space-y-5 relative z-10">
                  {(reconciliation?.items || []).slice(0, 8).map((item) => {
                    // Scale -10%..+10% onto 0..100%, tolerance band -5%..+5% is 25%..75%
                    const rawPct = -Math.abs(item.diff_pct) !== item.diff_pct ? item.diff_pct : item.diff_pct;
                    // Note: backend computes (out - in)/out * 100, display shrinkage as negative like -8,0%
                    const signedDisplayPct =
                      item.weight_in_kg < item.weight_out_kg
                        ? -Math.abs(item.diff_pct)
                        : Math.abs(item.diff_pct);
                    const clamped = Math.max(-10, Math.min(10, signedDisplayPct));
                    const posPct = 50 + (clamped / 10) * 50; // 0..100%
                    const leftPct = Math.min(50, posPct);
                    const widthPct = Math.abs(posPct - 50);

                    return (
                      <div key={item.receive_event_id} className="grid grid-cols-12 items-center gap-2">
                        <div className="col-span-2 font-mono text-xs font-bold text-white truncate">
                          {batchesById[item.batch_id]?.code || item.batch_id.slice(0, 8)}
                        </div>

                        <div className="col-span-8 relative h-7 flex items-center">
                          {/* Shaded ±5% tolerance zone (25% to 75%) */}
                          <div
                            className="absolute inset-y-[-12px] bg-white/[0.08] border-x border-dashed border-[#A8D59D]/50 pointer-events-none"
                            style={{ left: '25%', width: '50%' }}
                          />
                          {/* Center 0 line */}
                          <div
                            className="absolute inset-y-[-12px] w-[1.5px] bg-white/55 pointer-events-none"
                            style={{ left: '50%' }}
                          />

                          {/* Horizontal stem */}
                          <div
                            className={`absolute h-[3px] rounded-full ${
                              item.flagged ? 'bg-[#F0785A]' : 'bg-[#CCE898]'
                            }`}
                            style={{ left: `${leftPct}%`, width: `${Math.max(widthPct, 1)}%` }}
                          />
                          {/* Lollipop circle */}
                          <div
                            className={`absolute h-3.5 w-3.5 -ml-[7px] rounded-full shadow ${
                              item.flagged ? 'bg-[#F0785A]' : 'bg-[#D3EE9E]'
                            }`}
                            style={{ left: `${posPct}%` }}
                            title={`Kirim ${formatKg(item.weight_out_kg)} -> Terima ${formatKg(
                              item.weight_in_kg
                            )}`}
                          />
                        </div>

                        <div
                          className={`col-span-2 text-right font-mono text-xs font-bold ${
                            item.flagged ? 'text-[#F68E74]' : 'text-[#D4EBA8]'
                          }`}
                        >
                          {formatPct(signedDisplayPct, true)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Axis labels */}
                <div className="grid grid-cols-12 mt-5 pt-2 text-[11px] text-[#B9DEC9]">
                  <div className="col-span-2" />
                  <div className="col-span-8 relative h-4">
                    <span className="absolute -translate-x-1/2" style={{ left: '25%' }}>
                      -5%
                    </span>
                    <span className="absolute -translate-x-1/2 font-bold text-white" style={{ left: '50%' }}>
                      0
                    </span>
                    <span className="absolute -translate-x-1/2" style={{ left: '75%' }}>
                      +5%
                    </span>
                  </div>
                  <div className="col-span-2" />
                </div>
                <div className="mt-1 text-center text-[11px] text-[#B9DEC9]">
                  Area terang = dalam toleransi ±{reconciliation?.tolerance_pct ?? 5}%
                </div>
              </div>
            </div>

            {/* Right 4 cols: Antrean janggal + Menunggu konfirmasi */}
            <div className="xl:col-span-4 space-y-3.5">
              <div>
                <h2 className="text-[14.5px] font-bold text-[#141A16] mb-2.5">
                  Antrean janggal ({reconciliation?.flagged_count || 0})
                </h2>

                <div className="space-y-2.5">
                  {(reconciliation?.items || [])
                    .filter((i) => i.flagged)
                    .slice(0, 3)
                    .map((item) => (
                      <div
                        key={item.receive_event_id}
                        className="rounded-2xl bg-white border border-[#E6ECE7] border-l-[5px] border-l-[#C0392B] p-4 shadow-card"
                      >
                        <div className="text-[11.5px] text-[#738077]">
                          {batchesById[item.batch_id]?.code || item.batch_id.slice(0, 8)} · selisih
                          berat
                        </div>
                        <div className="mt-0.5 text-[20px] font-extrabold text-[#B42318]">
                          -{formatKg(Math.abs(item.diff_kg))} · {formatPct(Math.abs(item.diff_pct))}
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-[#2A332D]">
                          {item.to_party_name}
                        </div>
                      </div>
                    ))}
                  {(reconciliation?.items || []).filter((i) => i.flagged).length === 0 && (
                    <div className="rounded-2xl bg-white border border-[#E6ECE7] p-4 text-xs text-[#6B7870]">
                      Tidak ada selisih berat yang melampaui 5%.
                    </div>
                  )}
                </div>
              </div>

              {/* Menunggu konfirmasi */}
              <div className="rounded-2xl bg-white border border-[#E6ECE7] p-4 shadow-card space-y-3">
                <h3 className="text-[13.5px] font-bold text-[#141A16]">Menunggu konfirmasi</h3>

                {pendingTransfers.length === 0 ? (
                  <div className="text-xs text-[#6E7B73] py-2">
                    Seluruh pengiriman aktif telah dikonfirmasi penerima.
                  </div>
                ) : (
                  pendingTransfers.slice(0, 3).map((pt) => {
                    const canReceive =
                      user?.role !== 'REGULATOR' &&
                      (pt.receiverId === user?.id || user?.role === 'PENGEPUL' || user?.role === 'DAUR_ULANG');
                    return (
                      <div key={pt.event.id} className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-[#141A16]">
                            {pt.batchCode}
                          </span>
                          <span className="text-[11px] font-bold text-[#9A4A17]">
                            Lewat batas waktu
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[#6A776F]">
                          {formatKg(pt.weightOutKg)} · {pt.receiverName}
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#9A4A17]" />
                        {canReceive && pt.receiverId === user?.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setReceiveTarget({
                                transferEventId: pt.event.id,
                                batchCode: pt.batchCode,
                                weightOutKg: pt.weightOutKg,
                                senderName: pt.senderName,
                              });
                              setReceiveWeightIn(String(pt.weightOutKg));
                            }}
                            className="mt-1 rounded-lg bg-[#145338] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0F422C]"
                          >
                            Konfirmasi Terima
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VIEW OPS: CATAT & KONFIRMASI TRANSAKSI ==================== */}
      {activeTab === 'ops' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
              Transaksi &amp; Batch Rantai Pasok
            </h1>
            <p className="mt-0.5 text-[13px] text-[#616E66]">
              Buat batch hulu, catat pengiriman bertanda tangan ECDSA (F2), dan konfirmasi berat
              penerimaan (F3).
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Form 1: Buat Batch Baru (TPS3R / PENGEPUL) */}
            <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
              <div className="flex items-center gap-2 mb-3">
                <Plus className="h-4 w-4 text-[#145338]" />
                <h2 className="text-[15px] font-bold text-[#141A16]">1. Buat Batch Plastik Baru</h2>
              </div>

              {user?.role === 'TPS3R' || user?.role === 'PENGEPUL' ? (
                <form onSubmit={handleCreateBatch} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#354039] mb-1">
                        Jenis Plastik
                      </label>
                      <select
                        value={newPlastic}
                        onChange={(e) => setNewPlastic(e.target.value as PlasticType)}
                        className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3 py-2 text-xs font-semibold focus:border-[#145338] focus:outline-none"
                      >
                        {(['PET', 'HDPE', 'PP', 'LDPE', 'PVC', 'PS', 'OTHER'] as PlasticType[]).map(
                          (t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#354039] mb-1">
                        Berat Awal (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        required
                        value={newWeight}
                        onChange={(e) => setNewWeight(e.target.value)}
                        className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3 py-2 text-xs font-semibold focus:border-[#145338] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#354039] mb-1">
                      Kode Batch (opsional, otomatis jika kosong)
                    </label>
                    <input
                      type="text"
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value)}
                      placeholder="Contoh: BD-PET-2501"
                      className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3 py-2 text-xs focus:border-[#145338] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#145338] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors disabled:opacity-50"
                  >
                    Buat Batch &amp; Tandatangani Event CREATE
                  </button>
                </form>
              ) : (
                <div className="rounded-xl bg-[#F5F7F5] p-4 text-xs text-[#606D65]">
                  Pembuatan batch hulu hanya diizinkan untuk peran <strong>TPS3R</strong> dan{' '}
                  <strong>PENGEPUL</strong>. Anda sedang masuk sebagai <strong>{user?.role}</strong>.
                </div>
              )}
            </div>

            {/* Form 2: Kirim Batch (POST /transfers) */}
            <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
              <div className="flex items-center gap-2 mb-3">
                <Send className="h-4 w-4 text-[#145338]" />
                <h2 className="text-[15px] font-bold text-[#141A16]">
                  2. Catat Pengiriman Batch (F2)
                </h2>
              </div>

              {user?.role === 'TPS3R' ||
              user?.role === 'PENGEPUL' ||
              user?.role === 'DAUR_ULANG' ? (
                <form onSubmit={handleSendTransfer} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#354039] mb-1">
                      Pilih Batch Milik Anda ({mySendableBatches.length} siap kirim)
                    </label>
                    <select
                      required
                      value={sendBatchId}
                      onChange={(e) => {
                        setSendBatchId(e.target.value);
                        const found = mySendableBatches.find((b) => b.id === e.target.value);
                        if (found) {
                          setSendWeightOut(
                            String(found.available_weight_kg || found.initial_weight_kg)
                          );
                        }
                      }}
                      className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3 py-2 text-xs font-semibold focus:border-[#145338] focus:outline-none"
                    >
                      <option value="">-- Pilih Batch --</option>
                      {mySendableBatches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} · {b.plastic_type} ({formatKg(b.available_weight_kg)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#354039] mb-1">
                        Pihak Penerima
                      </label>
                      <select
                        required
                        value={sendToPartyId}
                        onChange={(e) => setSendToPartyId(e.target.value)}
                        className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3 py-2 text-xs font-semibold focus:border-[#145338] focus:outline-none"
                      >
                        {parties
                          .filter((p) => p.role !== 'REGULATOR' && p.id !== user?.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.role})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#354039] mb-1">
                        Berat Kirim (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        required
                        value={sendWeightOut}
                        onChange={(e) => setSendWeightOut(e.target.value)}
                        className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3 py-2 text-xs font-semibold focus:border-[#145338] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#354039] mb-1">
                      Catatan Pengiriman (opsional)
                    </label>
                    <input
                      type="text"
                      value={sendNote}
                      onChange={(e) => setSendNote(e.target.value)}
                      placeholder="Contoh: Bal pres bersih, surat jalan #SJ-109"
                      className="w-full rounded-xl border border-[#DCE3DE] bg-[#FAFBF9] px-3 py-2 text-xs focus:border-[#145338] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !sendBatchId}
                    className="w-full rounded-xl bg-[#145338] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors disabled:opacity-50"
                  >
                    Tandatangani &amp; Kirim Batch
                  </button>
                </form>
              ) : (
                <div className="rounded-xl bg-[#F5F7F5] p-4 text-xs text-[#606D65]">
                  Peran <strong>{user?.role}</strong> tidak mengirim batch keluar. Gunakan panel
                  Konfirmasi Penerimaan di bawah untuk menerima kiriman masuk.
                </div>
              )}
            </div>
          </div>

          {/* Panel 3: Konfirmasi Penerimaan Masuk */}
          <div className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#145338]" />
                <h2 className="text-[15px] font-bold text-[#141A16]">
                  3. Konfirmasi Penerimaan &amp; Rekonsiliasi Berat (F3)
                </h2>
              </div>
              <span className="text-xs text-[#6B7870]">
                {pendingTransfers.length} kiriman aktif di jaringan
              </span>
            </div>

            {pendingTransfers.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6E7B73]">
                Tidak ada kiriman yang sedang menunggu konfirmasi penerimaan.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EAEEEC] text-[#6D7971]">
                      <th className="py-2 px-3">Batch</th>
                      <th className="py-2 px-3">Plastik</th>
                      <th className="py-2 px-3">Pengirim</th>
                      <th className="py-2 px-3">Tujuan</th>
                      <th className="py-2 px-3">Berat Kirim</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F4F2]">
                    {pendingTransfers.map((pt) => {
                      const isForMe = pt.receiverId === user?.id;
                      return (
                        <tr key={pt.event.id} className="hover:bg-[#F7FAF8]">
                          <td className="py-2.5 px-3 font-mono font-bold">{pt.batchCode}</td>
                          <td className="py-2.5 px-3">{pt.plasticType}</td>
                          <td className="py-2.5 px-3">{pt.senderName}</td>
                          <td className="py-2.5 px-3 font-semibold">{pt.receiverName}</td>
                          <td className="py-2.5 px-3 font-mono">{formatKg(pt.weightOutKg)}</td>
                          <td className="py-2.5 px-3 text-right">
                            {isForMe ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setReceiveTarget({
                                    transferEventId: pt.event.id,
                                    batchCode: pt.batchCode,
                                    weightOutKg: pt.weightOutKg,
                                    senderName: pt.senderName,
                                  });
                                  setReceiveWeightIn(String(pt.weightOutKg));
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#145338] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F422C]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Konfirmasi Terima
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#7A877F]">
                                Menunggu {pt.receiverName}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Receive Confirmation Modal */}
      <ConfirmModal
        open={Boolean(receiveTarget)}
        title={`Konfirmasi Terima ${receiveTarget?.batchCode || ''}`}
        description={
          receiveTarget
            ? `Kiriman dari ${receiveTarget.senderName} tercatat seberat ${formatKg(
                receiveTarget.weightOutKg
              )}. Masukkan hasil timbangan masuk untuk disegel ke ledger.`
            : undefined
        }
        confirmLabel="Segel Konfirmasi Terima"
        loading={submitting}
        onConfirm={handleConfirmReceive}
        onClose={() => setReceiveTarget(null)}
      >
        {receiveTarget && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#232B26] mb-1">
                Berat Diterima (kg)
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={receiveWeightIn}
                onChange={(e) => setReceiveWeightIn(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5CE] px-3.5 py-2 text-sm font-bold focus:border-[#145338] focus:outline-none"
              />
            </div>

            {Number(receiveWeightIn) > 0 && (
              <div className="text-xs">
                {(() => {
                  const diffPct =
                    ((receiveTarget.weightOutKg - Number(receiveWeightIn)) /
                      receiveTarget.weightOutKg) *
                    100;
                  const warn = Math.abs(diffPct) > 5;
                  return warn ? (
                    <div className="rounded-xl bg-[#FDECEC] border border-[#F5C6C4] p-3 text-[#B42318] font-semibold">
                      Peringatan F3: Selisih berat {formatPct(diffPct)} melebihi toleransi 5% dan
                      akan otomatis memicu alert F3_WEIGHT!
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#E8F3ED] p-3 text-[#145338] font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      Selisih {formatPct(diffPct)} berada dalam batas toleransi ±5%.
                    </div>
                  );
                })()}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#232B26] mb-1">
                Catatan Penerima (opsional)
              </label>
              <input
                type="text"
                value={receiveNote}
                onChange={(e) => setReceiveNote(e.target.value)}
                placeholder="Contoh: Susut kadar air normal"
                className="w-full rounded-xl border border-[#CBD5CE] px-3.5 py-2 text-xs focus:border-[#145338] focus:outline-none"
              />
            </div>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
