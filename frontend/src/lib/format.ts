import type { AlertSeverity, EventType, Role } from '../types';

const idNumberFmt1 = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const idNumberFmt0 = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatKg(val: number | null | undefined, decimals: 0 | 1 = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return decimals === 0 ? `${idNumberFmt0.format(val)} kg` : `${idNumberFmt1.format(val)} kg`;
}

export function formatNum(val: number | null | undefined, decimals: 0 | 1 = 1): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return decimals === 0 ? idNumberFmt0.format(val) : idNumberFmt1.format(val);
}

export function formatPct(val: number | null | undefined, withSign = false): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const formatted = idNumberFmt1.format(val);
  if (withSign && val > 0) return `+${formatted}%`;
  return `${formatted}%`;
}

export function shortHash(hash: string | null | undefined, len = 8): string {
  if (!hash) return '—';
  if (hash.length <= len) return hash;
  return hash.slice(0, len);
}

export function middleEllipsisHash(hash: string | null | undefined, start = 4, end = 4): string {
  if (!hash) return '—';
  if (hash.length <= start + end + 2) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

export function formatPublicKeyFingerprint(pem?: string | null, fallbackId?: string | null): string {
  if (pem) {
    const body = pem
      .replace(/-----BEGIN PUBLIC KEY-----/g, '')
      .replace(/-----END PUBLIC KEY-----/g, '')
      .replace(/\s+/g, '');
    if (body.length > 16) {
      const hexLike = Array.from(body.slice(-16))
        .map((c) => c.charCodeAt(0).toString(16).slice(-1))
        .join('');
      return `pk_${hexLike.slice(0, 4)}…${hexLike.slice(-4)}`;
    }
  }
  if (fallbackId) {
    const clean = fallbackId.replace(/-/g, '').toLowerCase();
    return `pk_${clean.slice(0, 4)}…${clean.slice(-4)}`;
  }
  return 'pk_a91d…07bf';
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export function formatDateTimeId(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${hh}.${mm}`;
}

export function roleLabel(role?: Role | string | null): string {
  switch (role) {
    case 'TPS3R':
      return 'TPS3R (Hulu)';
    case 'PENGEPUL':
      return 'Pengepul (Tengah)';
    case 'DAUR_ULANG':
      return 'Pabrik Daur Ulang (Hilir)';
    case 'BRAND':
      return 'Brand FMCG / EPR';
    case 'REGULATOR':
      return 'Regulator';
    default:
      return role || 'Pengguna';
  }
}

export function roleTierLabel(role?: Role | string | null): string {
  switch (role) {
    case 'TPS3R':
      return 'Hulu';
    case 'PENGEPUL':
      return 'Tengah';
    case 'DAUR_ULANG':
    case 'BRAND':
      return 'Hilir';
    case 'REGULATOR':
      return 'Auditor';
    default:
      return 'Aktor';
  }
}

export function eventTypeLabel(t: EventType | string): string {
  switch (t) {
    case 'CREATE':
      return 'Buat Batch';
    case 'TRANSFER':
      return 'Kirim';
    case 'RECEIVE':
      return 'Konfirmasi';
    case 'PROCESS':
      return 'Olah';
    default:
      return t;
  }
}

export function ruleCodeBadge(ruleCode: string): { short: string; title: string } {
  switch (ruleCode) {
    case 'F1_CHAIN':
      return { short: 'F1 · Hash', title: 'Manipulasi Rantai Ledger' };
    case 'F2_SIGNATURE':
      return { short: 'F2 · ECDSA', title: 'Tanda Tangan Tidak Valid' };
    case 'F3_WEIGHT':
      return { short: 'F3 · Kirim', title: 'Selisih Berat >5%' };
    case 'F4_MASS_BALANCE':
      return { short: 'F4 · Massa', title: 'Melebihi Stok / Klaim Ganda' };
    case 'F5_CYCLE':
      return { short: 'F5 · Siklus', title: 'Putaran Fiktif' };
    case 'F6_MERKLE':
      return { short: 'F6 · Merkle', title: 'Bukti Merkle Palsu' };
    case 'F7_MAD':
      return { short: 'F7 · MAD', title: 'Lonjakan Statistik' };
    default:
      return { short: ruleCode, title: ruleCode };
  }
}

export function severityStyle(severity: AlertSeverity | string): string {
  switch (severity) {
    case 'CRITICAL':
      return 'bg-[#FDECEC] text-[#B42318] border-[#F7C7C5]';
    case 'HIGH':
      return 'bg-[#FEF0E6] text-[#B93815] border-[#FAD5B8]';
    case 'MEDIUM':
      return 'bg-[#FEF6E6] text-[#A15C07] border-[#F8DFAC]';
    default:
      return 'bg-[#EDF3EF] text-[#145338] border-[#CBE0D3]';
  }
}
