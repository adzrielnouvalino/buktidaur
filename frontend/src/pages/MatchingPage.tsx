import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Filter, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { KpiCard } from '../components/ui/KpiCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { api } from '../lib/api';
import { formatDateShort, formatKg, formatNum, shortHash } from '../lib/format';
import type { MatchingOffer, MatchingOffersOut, PlasticType } from '../types';

export function MatchingPage() {
  const [plasticType, setPlasticType] = useState<PlasticType | ''>('');
  const [region, setRegion] = useState<string>('');
  const [minWeight, setMinWeight] = useState<string>('');

  const [data, setData] = useState<MatchingOffersOut | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<MatchingOffer | null>(null);
  const [contactConfirmed, setContactConfirmed] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMatchingOffers({
        plastic_type: plasticType || undefined,
        region: region.trim() || undefined,
        min_weight_kg: minWeight ? Number(minWeight) : undefined,
        limit: 50,
      });
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memuat katalog penawaran F9');
    } finally {
      setLoading(false);
    }
  }, [plasticType, region, minWeight]);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const excludedTotal = data
    ? data.excluded.flagged_alerts +
      data.excluded.in_transit +
      data.excluded.signature_or_chain
    : 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[24px] font-extrabold tracking-tight text-[#141A16]">
          F9 — Verified Supplier–Buyer Matching
        </h1>
        <p className="mt-0.5 text-[13px] text-[#616E66]">
          Katalog batch bahan baku daur ulang dari TPS3R &amp; Pengepul yang lolos seluruh pemeriksaan
          kriptografi dan bebas dari alert penipuan (F1–F8).
        </p>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <KpiCard
          variant="primary"
          label="Penawaran terverifikasi bersih"
          value={`${formatNum(data?.total || 0, 0)} batch`}
          subtitle={`Diurutkan untuk wilayah pembeli (${data?.buyer.region || 'Jawa Timur'})`}
        />
        <KpiCard
          label="Integritas rantai ledger"
          value={data?.ledger_chain_valid !== false ? '100% Utuh' : 'Perlu Audit'}
          subtitle="Seluruh tanda tangan ECDSA & hash SHA-256 valid"
        />
        <KpiCard
          label="Disaring otomatis (ditolak masuk katalog)"
          value={`${excludedTotal} batch`}
          valueClassName="text-[#B42318]"
          subtitle={`${data?.excluded.flagged_alerts || 0} memiliki alert · ${
            data?.excluded.in_transit || 0
          } sedang transit`}
        />
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white border border-[#E6ECE7] p-4 shadow-card">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#145338] pb-2 pr-1">
            <Filter className="h-4 w-4" />
            <span>Filter Katalog</span>
          </div>

          <div className="w-full sm:w-44">
            <label className="block text-[11px] font-semibold text-[#5E6B63] mb-1">
              Jenis Plastik
            </label>
            <select
              value={plasticType}
              onChange={(e) => setPlasticType(e.target.value as PlasticType | '')}
              className="w-full rounded-xl border border-[#DCE3DE] bg-[#F8FAF8] px-3 py-2 text-xs font-semibold text-[#141A16] focus:border-[#145338] focus:outline-none"
            >
              <option value="">Semua Jenis</option>
              {(['PET', 'HDPE', 'PP', 'LDPE', 'PVC', 'PS', 'OTHER'] as PlasticType[]).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="w-full sm:w-52">
            <label className="block text-[11px] font-semibold text-[#5E6B63] mb-1">
              Wilayah Pemasok
            </label>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="Contoh: Surabaya, Sidoarjo"
              className="w-full rounded-xl border border-[#DCE3DE] bg-[#F8FAF8] px-3 py-2 text-xs text-[#141A16] focus:border-[#145338] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="w-full sm:w-44">
            <label className="block text-[11px] font-semibold text-[#5E6B63] mb-1">
              Berat Minimum (kg)
            </label>
            <input
              type="number"
              min="0"
              step="10"
              value={minWeight}
              onChange={(e) => setMinWeight(e.target.value)}
              placeholder="Contoh: 200"
              className="w-full rounded-xl border border-[#DCE3DE] bg-[#F8FAF8] px-3 py-2 text-xs text-[#141A16] focus:border-[#145338] focus:bg-white focus:outline-none"
            />
          </div>

          {(plasticType || region || minWeight) && (
            <button
              type="button"
              onClick={() => {
                setPlasticType('');
                setRegion('');
                setMinWeight('');
              }}
              className="rounded-xl border border-[#CBD5CE] px-3.5 py-2 text-xs font-semibold text-[#414D45] hover:bg-[#F3F6F4]"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {contactConfirmed && (
        <div className="rounded-xl bg-[#E8F3ED] border border-[#C1DFCE] px-4 py-3 text-xs font-semibold text-[#145338]">
          ✓ {contactConfirmed}
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-[#FDECEC] border border-[#F5C6C4] p-5 text-xs font-medium text-[#B42318]">
          {error}
        </div>
      )}

      {/* Offers Grid */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[#5F6D64]">
          Memverifikasi tanda tangan &amp; menyaring batch bersih...
        </div>
      ) : (data?.offers.length || 0) === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E6ECE7] p-10 text-center text-sm text-[#647168]">
          Tidak ada batch terverifikasi bersih yang cocok dengan kriteria filter saat ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data?.offers.map((offer) => (
            <div
              key={offer.batch_id}
              className="rounded-2xl bg-white border border-[#E6ECE7] p-5 shadow-card flex flex-col justify-between hover:border-[#145338]/50 transition-all"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge variant="success" dot>
                    Bebas Alert Fraud
                  </StatusBadge>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F5F3] px-2.5 py-0.5 text-[11px] font-bold text-[#145338]">
                    <Sparkles className="h-3 w-3" />
                    Skor {formatNum(offer.match_score, 1)}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <div>
                    <div className="font-mono text-[15px] font-extrabold text-[#141A16]">
                      {offer.batch_code}
                    </div>
                    <div className="text-xs text-[#6B7870]">
                      Dibuat {formatDateShort(offer.batch_created_at)} ·{' '}
                      {offer.verification.events_count} segel ledger
                    </div>
                  </div>
                  <span className="rounded-lg bg-[#145338] px-2.5 py-1 text-xs font-extrabold text-white">
                    {offer.plastic_type}
                  </span>
                </div>

                <div className="mt-3 rounded-xl bg-[#F4F7F5] p-3.5">
                  <div className="text-[11px] text-[#66736B]">Berat Tersedia Terverifikasi</div>
                  <div className="text-[22px] font-extrabold text-[#145338]">
                    {formatKg(offer.available_weight_kg)}
                  </div>
                </div>

                <div className="mt-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#6E7B73]">Pemasok Saat Ini</span>
                    <span className="font-bold text-[#141A16] text-right">
                      {offer.supplier.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#6E7B73]">Wilayah</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#2B352E]">
                      <MapPin className="h-3 w-3 text-[#145338]" />
                      {offer.supplier.region}
                      {offer.same_region_as_buyer && (
                        <span className="rounded bg-[#E7F3EC] px-1.5 py-0.2 text-[10px] font-bold text-[#145338]">
                          1 Wilayah
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#6E7B73]">Asal Hulu</span>
                    <span className="text-[#2B352E] text-right">
                      {offer.origin.name || offer.supplier.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#6E7B73]">Hash Segel Terakhir</span>
                    <span className="font-mono text-[11px] text-[#4C5951]">
                      {shortHash(offer.verification.last_event_hash, 10)}…
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#EEF2EF] flex items-center justify-between gap-2">
                <Link
                  to={`/audit?tab=f6&batch=${encodeURIComponent(offer.batch_code)}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#145338] hover:underline"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Cek Merkle F6
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedOffer(offer)}
                  className="rounded-xl bg-[#145338] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0F422C] transition-colors"
                >
                  Ajukan Pembelian
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Buyer Offer Request Modal */}
      <ConfirmModal
        open={Boolean(selectedOffer)}
        title={`Ajukan Pembelian · ${selectedOffer?.batch_code || ''}`}
        description={
          selectedOffer
            ? `Hubungi pemasok terverifikasi ${selectedOffer.supplier.name} (${selectedOffer.supplier.region}) untuk batch ${selectedOffer.plastic_type} seberat ${formatKg(selectedOffer.available_weight_kg)}.`
            : undefined
        }
        confirmLabel="Kirim Permintaan ke Pemasok"
        onConfirm={() => {
          if (selectedOffer) {
            setContactConfirmed(
              `Permintaan pengadaan batch ${selectedOffer.batch_code} (${formatKg(
                selectedOffer.available_weight_kg
              )}) tercatat untuk ${selectedOffer.supplier.name} (${selectedOffer.supplier.email}).`
            );
          }
          setSelectedOffer(null);
        }}
        onClose={() => setSelectedOffer(null)}
      >
        {selectedOffer && (
          <div className="rounded-xl bg-[#F4F7F5] border border-[#E1EAE3] p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-[#145338]">
              <CheckCircle2 className="h-4 w-4" />
              Jaminan Verifikasi BuktiDaur
            </div>
            <div className="text-[#4B5850]">
              • Rantai hash SHA-256 utuh ({selectedOffer.verification.events_count} event)
            </div>
            <div className="text-[#4B5850]">• Seluruh tanda tangan ECDSA P-256 valid</div>
            <div className="text-[#4B5850]">• 0 alert aktif dari mesin audit F1–F8</div>
            <div className="pt-1 font-mono text-[11px] text-[#5E6B63]">
              Kontak pemasok: {selectedOffer.supplier.email}
            </div>
          </div>
        )}
      </ConfirmModal>
    </div>
  );
}
