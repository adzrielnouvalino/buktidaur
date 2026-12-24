import type {
  AlertItem,
  AnomaliesOut,
  AuditGraphOut,
  AuditRunOut,
  BatchCreateIn,
  BatchCreateOut,
  BatchDetail,
  BatchSummary,
  CyclesOut,
  DashboardSummaryOut,
  LedgerEvent,
  LedgerVerifyOut,
  LoginIn,
  MassBalanceOut,
  MatchingOffersOut,
  MerkleProofOut,
  MerkleRootOut,
  MerkleVerifyIn,
  MerkleVerifyOut,
  Party,
  PlasticType,
  ReceiveCreateIn,
  ReceiveCreateOut,
  ReconciliationOut,
  RegionalBaseline,
  RegisterIn,
  Role,
  SignatureVerifyDetailOut,
  SignaturesVerifyAllOut,
  SimulatorRunAllItem,
  SimulatorRunOut,
  SimulatorScenario,
  TokenOut,
  TransferCreateIn,
  TransferCreateOut,
} from '../types';

// Stateful mock data matching FastAPI backend schemas 1:1 (used ONLY when VITE_MOCK_MODE=true)

function pseudoHash(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;
  for (let i = 0; i < seed.length; i++) {
    h1 ^= seed.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= seed.charCodeAt(seed.length - 1 - i);
    h2 = Math.imul(h2, 0x01000193);
  }
  const parts: string[] = [];
  for (let k = 0; k < 8; k++) {
    const val = Math.imul(h1 ^ (k * 0x9e3779b9), h2 ^ (k * 0x85ebca6b)) >>> 0;
    parts.push(val.toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

const DEMO_PARTIES: Array<Party & { public_key_pem: string }> = [
  {
    id: 'p-tps3r-1',
    name: 'TPS3R Harapan Bersih',
    role: 'TPS3R',
    region: 'Surabaya',
    email: 'tps3r@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEa91d44b8f12c9e07bf\n-----END PUBLIC KEY-----',
    created_at: '2025-11-15T08:00:00',
  },
  {
    id: 'p-tps3r-2',
    name: 'Bank Sampah Melati Jaya',
    role: 'TPS3R',
    region: 'Sidoarjo',
    email: 'tps3r2@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEb83e11c9d20a4f19ca\n-----END PUBLIC KEY-----',
    created_at: '2025-11-15T08:05:00',
  },
  {
    id: 'p-tps3r-3',
    name: 'TPS3R Karya Lestari',
    role: 'TPS3R',
    region: 'Gresik',
    email: 'tps3r3@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEc14f88e2a39b7d64e1\n-----END PUBLIC KEY-----',
    created_at: '2025-11-15T08:10:00',
  },
  {
    id: 'p-pgp-1',
    name: 'Pengepul Sumber Rejeki',
    role: 'PENGEPUL',
    region: 'Surabaya',
    email: 'pengepul.sari@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE991d32c8a41b8807bf\n-----END PUBLIC KEY-----',
    created_at: '2025-11-16T09:00:00',
  },
  {
    id: 'p-pgp-2',
    name: 'Pengepul Maju Bersama',
    role: 'PENGEPUL',
    region: 'Surabaya',
    email: 'pengepul@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE44f177c2e90a31b8d2\n-----END PUBLIC KEY-----',
    created_at: '2025-11-16T09:10:00',
  },
  {
    id: 'p-pgp-3',
    name: 'Pengepul Tiga Putra',
    role: 'PENGEPUL',
    region: 'Sidoarjo',
    email: 'pengepul2@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE62a901e4b83c12f4a9\n-----END PUBLIC KEY-----',
    created_at: '2025-11-16T09:20:00',
  },
  {
    id: 'p-du-1',
    name: 'PT Daur Nusantara',
    role: 'DAUR_ULANG',
    region: 'Gresik',
    email: 'daurulang@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE7f3a61b8d90e44c21e\n-----END PUBLIC KEY-----',
    created_at: '2025-11-17T10:00:00',
  },
  {
    id: 'p-du-2',
    name: 'PT Polimer Hijau Abadi',
    role: 'DAUR_ULANG',
    region: 'Surabaya',
    email: 'daurulang2@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE51c892d7f13a66e8b0\n-----END PUBLIC KEY-----',
    created_at: '2025-11-17T10:15:00',
  },
  {
    id: 'p-brand-1',
    name: 'PT Minuman Segar Indonesia',
    role: 'BRAND',
    region: 'Surabaya',
    email: 'brand@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE33e109a4c71d29f5c3\n-----END PUBLIC KEY-----',
    created_at: '2025-11-18T08:30:00',
  },
  {
    id: 'p-reg-1',
    name: 'DLH Provinsi Jawa Timur',
    role: 'REGULATOR',
    region: 'Jawa Timur',
    email: 'regulator@buktidaur.id',
    public_key_pem: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE11a490f8e21b77d3e9\n-----END PUBLIC KEY-----',
    created_at: '2025-11-15T07:00:00',
  },
];

const MERKLE_ROOT_MOCK = '82af5e9c406b317df089045eb3c6e142f9b603417ac1e5d68283dc91ad7f8e42';

const INITIAL_BATCHES: BatchSummary[] = [
  {
    id: 'b-1150',
    code: 'BD-1150',
    plastic_type: 'PET',
    origin_party_id: 'p-tps3r-1',
    initial_weight_kg: 275.0,
    created_at: '2025-12-23T09:15:00',
    holder: { id: 'p-du-1', name: 'PT Daur Nusantara', role: 'DAUR_ULANG', region: 'Gresik' },
    available_weight_kg: 273.2,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: '70c0127f58ed4ada84fb98f8038cb57b217bd2ed6f593e5f3b4ac8e9a9cef3ea',
  },
  {
    id: 'b-1149',
    code: 'BD-1149',
    plastic_type: 'HDPE',
    origin_party_id: 'p-tps3r-2',
    initial_weight_kg: 486.0,
    created_at: '2025-12-22T14:20:00',
    holder: { id: 'p-du-1', name: 'PT Daur Nusantara', role: 'DAUR_ULANG', region: 'Gresik' },
    available_weight_kg: 481.5,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: '1db8e95c41a2b07d88f1203c941e77ab09214f6c8a32b10e47f892c11d4a70b2',
  },
  {
    id: 'b-1148',
    code: 'BD-1148',
    plastic_type: 'PP',
    origin_party_id: 'p-tps3r-3',
    initial_weight_kg: 312.4,
    created_at: '2025-12-21T11:10:00',
    holder: { id: 'p-pgp-1', name: 'Pengepul Sumber Rejeki', role: 'PENGEPUL', region: 'Surabaya' },
    available_weight_kg: 310.9,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: '171aa2029b41c80f72e1145a09d387bc55129e4f7c10a83e66b412c09f8e31a4',
  },
  {
    id: 'b-1144',
    code: 'BD-1144',
    plastic_type: 'PET',
    origin_party_id: 'p-tps3r-1',
    initial_weight_kg: 245.0,
    created_at: '2025-12-20T10:00:00',
    holder: { id: 'p-pgp-1', name: 'Pengepul Sumber Rejeki', role: 'PENGEPUL', region: 'Surabaya' },
    available_weight_kg: 242.0,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: pseudoHash('BD-1144'),
  },
  {
    id: 'b-1142',
    code: 'BD-1142',
    plastic_type: 'PET',
    origin_party_id: 'p-tps3r-2',
    initial_weight_kg: 400.0,
    created_at: '2025-12-19T13:45:00',
    holder: { id: 'p-pgp-2', name: 'Pengepul Maju Bersama', role: 'PENGEPUL', region: 'Surabaya' },
    available_weight_kg: 368.0,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: pseudoHash('BD-1142'),
  },
  {
    id: 'b-1139',
    code: 'BD-1139',
    plastic_type: 'HDPE',
    origin_party_id: 'p-tps3r-3',
    initial_weight_kg: 250.0,
    created_at: '2025-12-18T15:30:00',
    holder: { id: 'p-pgp-3', name: 'Pengepul Tiga Putra', role: 'PENGEPUL', region: 'Sidoarjo' },
    available_weight_kg: 232.5,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: pseudoHash('BD-1139'),
  },
  {
    id: 'b-1137',
    code: 'BD-1137',
    plastic_type: 'PET',
    origin_party_id: 'p-tps3r-1',
    initial_weight_kg: 180.0,
    created_at: '2025-12-17T09:00:00',
    holder: { id: 'p-tps3r-1', name: 'TPS3R Harapan Bersih', role: 'TPS3R', region: 'Surabaya' },
    available_weight_kg: 180.0,
    pending_transfer_event_id: 'ev-141',
    events_count: 2,
    last_event_hash: pseudoHash('BD-1137'),
  },
  {
    id: 'b-1133',
    code: 'BD-1133',
    plastic_type: 'HDPE',
    origin_party_id: 'p-tps3r-2',
    initial_weight_kg: 210.5,
    created_at: '2025-12-16T11:20:00',
    holder: { id: 'p-pgp-1', name: 'Pengepul Sumber Rejeki', role: 'PENGEPUL', region: 'Surabaya' },
    available_weight_kg: 210.5,
    pending_transfer_event_id: 'ev-140',
    events_count: 2,
    last_event_hash: pseudoHash('BD-1133'),
  },
  {
    id: 'b-1091',
    code: 'BD-1091',
    plastic_type: 'PET',
    origin_party_id: 'p-tps3r-1',
    initial_weight_kg: 1420.0,
    created_at: '2025-12-23T08:10:00',
    holder: { id: 'p-pgp-2', name: 'Pengepul Maju Bersama', role: 'PENGEPUL', region: 'Surabaya' },
    available_weight_kg: 1415.0,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: pseudoHash('BD-1091'),
  },
  {
    id: 'b-1054',
    code: 'BD-1054',
    plastic_type: 'PET',
    origin_party_id: 'p-tps3r-2',
    initial_weight_kg: 320.0,
    created_at: '2025-12-14T10:15:00',
    holder: { id: 'p-du-2', name: 'PT Polimer Hijau Abadi', role: 'DAUR_ULANG', region: 'Surabaya' },
    available_weight_kg: 289.6,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: pseudoHash('BD-1054'),
  },
  {
    id: 'b-cln-1',
    code: 'BD-CLN-PET-0118',
    plastic_type: 'PET',
    origin_party_id: 'p-tps3r-1',
    initial_weight_kg: 340.0,
    created_at: '2025-12-21T07:45:00',
    holder: { id: 'p-tps3r-1', name: 'TPS3R Harapan Bersih', role: 'TPS3R', region: 'Surabaya' },
    available_weight_kg: 340.0,
    pending_transfer_event_id: null,
    events_count: 1,
    last_event_hash: pseudoHash('BD-CLN-PET-0118'),
  },
  {
    id: 'b-cln-2',
    code: 'BD-CLN-HDPE-0124',
    plastic_type: 'HDPE',
    origin_party_id: 'p-tps3r-2',
    initial_weight_kg: 415.0,
    created_at: '2025-12-22T08:30:00',
    holder: { id: 'p-pgp-1', name: 'Pengepul Sumber Rejeki', role: 'PENGEPUL', region: 'Surabaya' },
    available_weight_kg: 412.5,
    pending_transfer_event_id: null,
    events_count: 3,
    last_event_hash: pseudoHash('BD-CLN-HDPE-0124'),
  },
  {
    id: 'b-cln-3',
    code: 'BD-CLN-PP-0131',
    plastic_type: 'PP',
    origin_party_id: 'p-tps3r-3',
    initial_weight_kg: 265.0,
    created_at: '2025-12-23T06:50:00',
    holder: { id: 'p-tps3r-3', name: 'TPS3R Karya Lestari', role: 'TPS3R', region: 'Gresik' },
    available_weight_kg: 265.0,
    pending_transfer_event_id: null,
    events_count: 1,
    last_event_hash: pseudoHash('BD-CLN-PP-0131'),
  },
];

const INITIAL_EVENTS: LedgerEvent[] = [
  {
    seq: 140,
    id: 'ev-140',
    batch_id: 'b-1133',
    event_type: 'TRANSFER',
    from_party_id: 'p-pgp-1',
    to_party_id: 'p-du-1',
    weight_in_kg: null,
    weight_out_kg: 210.5,
    payload: { batch_id: 'b-1133', batch_code: 'BD-1133', event_type: 'TRANSFER', signer_party_id: 'p-pgp-1', weight_out_kg: '210.500' },
    signature_b64: 'MEUCIQDf71b20a9c8e11b44f72c3a90e81b44c92a01f73e1IgH92a4c71d29f5c3b88a01e4b83c12f4a9==',
    prev_hash: '39a1c028f4e119b20c74d812e9a45f01b72c83d9104ef62a73c189b4d021e8a1',
    event_hash: '44b2d139a5f220c31d85e923f0b56a12c83d94e0215fa73b84d290c5e132f9b2',
    created_at: '2025-12-16T12:00:00',
  },
  {
    seq: 141,
    id: 'ev-141',
    batch_id: 'b-1137',
    event_type: 'TRANSFER',
    from_party_id: 'p-tps3r-1',
    to_party_id: 'p-pgp-3',
    weight_in_kg: null,
    weight_out_kg: 180.0,
    payload: { batch_id: 'b-1137', batch_code: 'BD-1137', event_type: 'TRANSFER', signer_party_id: 'p-tps3r-1', weight_out_kg: '180.000' },
    signature_b64: 'MEYCIQCa91d44b8f12c9e07bf812c409e11a73b502d89c14IhAK20a4f19cab83e11c9d771e2a39b7d64e==',
    prev_hash: '44b2d139a5f220c31d85e923f0b56a12c83d94e0215fa73b84d290c5e132f9b2',
    event_hash: '5ec1a0c98841b72e19f0341a7c82d650e194a83b72c109d4e68f31a2b904c7d5',
    created_at: '2025-12-17T10:15:00',
  },
  {
    seq: 145,
    id: 'ev-145',
    batch_id: 'b-1148',
    event_type: 'TRANSFER',
    from_party_id: 'p-tps3r-3',
    to_party_id: 'p-pgp-1',
    weight_in_kg: null,
    weight_out_kg: 312.4,
    payload: { batch_id: 'b-1148', batch_code: 'BD-1148', event_type: 'TRANSFER', signer_party_id: 'p-tps3r-3', weight_out_kg: '312.400' },
    signature_b64: 'MEUCIQDc14f88e2a39b7d64e190a31b8d244f177c2e88a12IgB7f3a61b8d90e44c21e51c892d7f13a66==',
    prev_hash: '5ec1a0c98841b72e19f0341a7c82d650e194a83b72c109d4e68f31a2b904c7d5',
    event_hash: '879bfdc8310a49e277c1840b52f91e38a64c209d18e73b50f91a62c4d830e1b7',
    created_at: '2025-12-21T11:30:00',
  },
  {
    seq: 146,
    id: 'ev-146',
    batch_id: 'b-1148',
    event_type: 'RECEIVE',
    from_party_id: 'p-tps3r-3',
    to_party_id: 'p-pgp-1',
    weight_in_kg: 310.9,
    weight_out_kg: null,
    payload: {
      batch_id: 'b-1148',
      batch_code: 'BD-1148',
      event_type: 'RECEIVE',
      transfer_event_id: 'ev-145',
      signer_party_id: 'p-pgp-1',
      weight_in_kg: '310.900',
    },
    signature_b64: 'MEUCIQD991d32c8a41b8807bf62a901e4b83c12f4a911c82IgD33e109a4c71d29f5c311a490f8e21b77==',
    prev_hash: '879bfdc8310a49e277c1840b52f91e38a64c209d18e73b50f91a62c4d830e1b7',
    event_hash: '171aa2029b41c80f72e1145a09d387bc55129e4f7c10a83e66b412c09f8e31a4',
    created_at: '2025-12-21T14:15:00',
  },
  {
    seq: 147,
    id: 'ev-147',
    batch_id: 'b-1149',
    event_type: 'TRANSFER',
    from_party_id: 'p-pgp-1',
    to_party_id: 'p-du-1',
    weight_in_kg: null,
    weight_out_kg: 486.0,
    payload: { batch_id: 'b-1149', batch_code: 'BD-1149', event_type: 'TRANSFER', signer_party_id: 'p-pgp-1', weight_out_kg: '486.000' },
    signature_b64: 'MEYCIQD44f177c2e90a31b8d2991d32c8a41b8807bf31a08IhAN82af5e9c406b317df089045eb3c6e142==',
    prev_hash: '171aa2029b41c80f72e1145a09d387bc55129e4f7c10a83e66b412c09f8e31a4',
    event_hash: '86810e7054c91a38e20f71b64d92c381a70e54f29b18c630d47e92a1f56b08c3',
    created_at: '2025-12-22T15:00:00',
  },
  {
    seq: 148,
    id: 'ev-148',
    batch_id: 'b-1149',
    event_type: 'RECEIVE',
    from_party_id: 'p-pgp-1',
    to_party_id: 'p-du-1',
    weight_in_kg: 481.5,
    weight_out_kg: null,
    payload: {
      batch_id: 'b-1149',
      batch_code: 'BD-1149',
      event_type: 'RECEIVE',
      transfer_event_id: 'ev-147',
      signer_party_id: 'p-du-1',
      weight_in_kg: '481.500',
    },
    signature_b64: 'MEUCIQD7f3a61b8d90e44c21e51c892d7f13a66e8b094c11IgC62a901e4b83c12f4a9b83e11c9d20a4f==',
    prev_hash: '86810e7054c91a38e20f71b64d92c381a70e54f29b18c630d47e92a1f56b08c3',
    event_hash: '1db8e95c41a2b07d88f1203c941e77ab09214f6c8a32b10e47f892c11d4a70b2',
    created_at: '2025-12-22T17:40:00',
  },
  {
    seq: 149,
    id: 'ev-149',
    batch_id: 'b-1150',
    event_type: 'TRANSFER',
    from_party_id: 'p-pgp-1',
    to_party_id: 'p-du-1',
    weight_in_kg: null,
    weight_out_kg: 275.0,
    payload: {
      batch_id: 'b-1150',
      batch_code: 'BD-1150',
      event_type: 'TRANSFER',
      from_party_id: 'p-pgp-1',
      to_party_id: 'p-du-1',
      signer_party_id: 'p-pgp-1',
      weight_out_kg: '275.000',
    },
    signature_b64: 'MEUCIQDa91d44b8f12c9e07bf991d32c8a41b8807bf55e21IgE70c0127f58ed4ada84fb98f8038cb57b==',
    prev_hash: '1db8e95c41a2b07d88f1203c941e77ab09214f6c8a32b10e47f892c11d4a70b2',
    event_hash: 'a5b1c718e309f42d76b81c049e52a73f18d60c94b27e81a53f09d46c82b17e90',
    created_at: '2025-12-23T10:12:00',
  },
  {
    seq: 150,
    id: 'ev-150',
    batch_id: 'b-1150',
    event_type: 'RECEIVE',
    from_party_id: 'p-pgp-1',
    to_party_id: 'p-du-1',
    weight_in_kg: 273.2,
    weight_out_kg: null,
    payload: {
      batch_id: 'b-1150',
      batch_code: 'BD-1150',
      event_type: 'RECEIVE',
      from_party_id: 'p-pgp-1',
      to_party_id: 'p-du-1',
      transfer_event_id: 'ev-149',
      signer_party_id: 'p-du-1',
      weight_in_kg: '273.200',
    },
    signature_b64: 'MEYCIQD7f3a61b8d90e44c21e82af5e9c406b317df089045IhA217bd2ed6f593e5f3b4ac8e9a9cef3ea==',
    prev_hash: 'a5b1c718e309f42d76b81c049e52a73f18d60c94b27e81a53f09d46c82b17e90',
    event_hash: '70c0127f58ed4ada84fb98f8038cb57b217bd2ed6f593e5f3b4ac8e9a9cef3ea',
    created_at: '2025-12-23T13:05:00',
  },
];

const INITIAL_ALERTS: AlertItem[] = [
  {
    id: 'al-f5-1',
    batch_id: 'b-cyc-01',
    batch_code: 'BD-1120',
    event_id: 'ev-145',
    rule_code: 'F5_CYCLE',
    severity: 'CRITICAL',
    description: 'Putaran fiktif terdeteksi: Pengepul Sumber Rejeki -> Pengepul Maju Bersama -> Pengepul Tiga Putra -> Pengepul Sumber Rejeki (420,0 kg PP)',
    details: {
      cycle: ['p-pgp-1', 'p-pgp-2', 'p-pgp-3'],
      cycle_names: ['Pengepul Sumber Rejeki', 'Pengepul Maju Bersama', 'Pengepul Tiga Putra'],
      volume_kg: 420.0,
      plastic_type: 'PP',
    },
    created_at: '2025-12-22T16:10:00',
  },
  {
    id: 'al-f4-1',
    batch_id: 'b-1142',
    batch_code: 'BD-1142',
    event_id: 'ev-146',
    rule_code: 'F4_MASS_BALANCE',
    severity: 'HIGH',
    description: 'Neraca massa dilanggar oleh Pengepul Maju Bersama: output melebihi input +289,5 kg (keluar 1.680,0 kg > tersedia 1.390,5 kg)',
    details: {
      party_id: 'p-pgp-2',
      party_name: 'Pengepul Maju Bersama',
      inflow_kg: 1390.5,
      outflow_kg: 1680.0,
      excess_kg: 289.5,
      double_claim_suspected: false,
    },
    created_at: '2025-12-22T14:32:00',
  },
  {
    id: 'al-f3-1',
    batch_id: 'b-1054',
    batch_code: 'BD-1054',
    event_id: 'ev-147',
    rule_code: 'F3_WEIGHT',
    severity: 'MEDIUM',
    description: 'Selisih berat 9.50% (kirim 320,0 kg, terima 289,6 kg) melebihi toleransi 5%',
    details: {
      batch_code: 'BD-1054',
      weight_out_kg: 320.0,
      weight_in_kg: 289.6,
      diff_kg: 30.4,
      diff_pct: 9.5,
      tolerance_pct: 5,
    },
    created_at: '2025-12-21T11:20:00',
  },
  {
    id: 'al-f3-2',
    batch_id: 'b-1142',
    batch_code: 'BD-1142',
    event_id: 'ev-148',
    rule_code: 'F3_WEIGHT',
    severity: 'MEDIUM',
    description: 'Selisih berat 8.00% pada BD-1142 (kirim 400,0 kg, terima 368,0 kg) melebihi toleransi 5%',
    details: {
      batch_code: 'BD-1142',
      weight_out_kg: 400.0,
      weight_in_kg: 368.0,
      diff_kg: 32.0,
      diff_pct: 8.0,
      tolerance_pct: 5,
    },
    created_at: '2025-12-19T16:40:00',
  },
  {
    id: 'al-f7-1',
    batch_id: 'b-1091',
    batch_code: 'BD-1091',
    event_id: 'ev-149',
    rule_code: 'F7_MAD',
    severity: 'MEDIUM',
    description: 'Lonjakan berat 1420.0 kg PET pada Pengepul Maju Bersama (median 460.0 kg, MAD 150.0 kg, skor-z modifikasi 6.4)',
    details: {
      kind: 'WEIGHT',
      party_id: 'p-pgp-2',
      party_name: 'Pengepul Maju Bersama',
      plastic_type: 'PET',
      value: 1420.0,
      median: 460.0,
      mad: 150.0,
      score: 6.4,
      threshold: 3.5,
    },
    created_at: '2025-12-23T08:15:00',
  },
];

const SCENARIOS_LIST: SimulatorScenario[] = [
  {
    code: 'S1',
    title: 'Manipulasi hash / ubah ledger',
    feature: 'F1',
    expected: 'UPDATE/DELETE ditolak trigger; manipulasi offline terdeteksi',
  },
  {
    code: 'S2',
    title: 'Tanda tangan palsu',
    feature: 'F2',
    expected: 'Transaksi ditolak, alert F2_SIGNATURE',
  },
  {
    code: 'S3',
    title: 'Susut berat ekstrem (1000 -> 640 kg)',
    feature: 'F3',
    expected: 'Alert F3_WEIGHT (HIGH)',
  },
  {
    code: 'S4',
    title: 'Putaran fiktif A -> B -> C -> A',
    feature: 'F5',
    expected: 'Alert F5_CYCLE (CRITICAL)',
  },
  {
    code: 'S5',
    title: 'Output melebihi input (penggelembungan)',
    feature: 'F4',
    expected: 'Alert F4_MASS_BALANCE',
  },
  {
    code: 'S6',
    title: 'Klaim ganda / double counting',
    feature: 'F4',
    expected: 'Alert F4_MASS_BALANCE (klaim ganda)',
  },
  {
    code: 'S7',
    title: 'Lonjakan berat tidak wajar',
    feature: 'F7',
    expected: 'Alert F7_MAD (berat)',
  },
  {
    code: 'S8',
    title: 'Lonjakan frekuensi transaksi',
    feature: 'F7',
    expected: 'Alert F7_MAD (frekuensi)',
  },
  {
    code: 'S9',
    title: 'Bukti Merkle palsu',
    feature: 'F6',
    expected: 'Proof palsu gagal diverifikasi, alert F6_MERKLE',
  },
];

const BASELINES_MOCK: RegionalBaseline[] = [
  {
    id: 1,
    region: 'Surabaya',
    year: 2025,
    waste_generation_ton_year: 600000,
    waste_managed_ton_year: 420000,
    plastic_share_pct: 18.0,
    source: 'Baseline Satu Data Indonesia / SIPSN KLHK (Simulasi)',
    source_url: 'https://data.go.id',
    created_at: '2025-11-15T07:00:00',
  },
  {
    id: 2,
    region: 'Sidoarjo',
    year: 2025,
    waste_generation_ton_year: 380000,
    waste_managed_ton_year: 230000,
    plastic_share_pct: 17.0,
    source: 'Baseline Satu Data Indonesia / SIPSN KLHK (Simulasi)',
    source_url: 'https://data.go.id',
    created_at: '2025-11-15T07:00:00',
  },
  {
    id: 3,
    region: 'Gresik',
    year: 2025,
    waste_generation_ton_year: 250000,
    waste_managed_ton_year: 150000,
    plastic_share_pct: 16.5,
    source: 'Baseline Satu Data Indonesia / SIPSN KLHK (Simulasi)',
    source_url: 'https://data.go.id',
    created_at: '2025-11-15T07:00:00',
  },
];

let mockParties = [...DEMO_PARTIES];
let mockBatches = [...INITIAL_BATCHES];
let mockEvents = [...INITIAL_EVENTS];
let mockAlerts = [...INITIAL_ALERTS];
let currentMockUser: (Party & { public_key_pem: string }) | null = null;

export function resetMockState(): void {
  mockParties = [...DEMO_PARTIES];
  mockBatches = [...INITIAL_BATCHES];
  mockEvents = [...INITIAL_EVENTS];
  mockAlerts = [...INITIAL_ALERTS];
}

function getActiveMockUser(): Party & { public_key_pem: string } {
  if (currentMockUser) return currentMockUser;
  const saved = localStorage.getItem('buktidaur_user');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      const found = mockParties.find((p) => p.email === parsed.email || p.id === parsed.id);
      if (found) {
        currentMockUser = found;
        return found;
      }
    } catch {
      // ignore
    }
  }
  return mockParties[mockParties.length - 1]; // default REGULATOR
}

export async function handleMockRequest<T>(
  method: string,
  rawPath: string,
  body?: unknown
): Promise<T> {
  const url = new URL(rawPath, 'http://localhost:8000');
  const pathname = url.pathname;
  const params = url.searchParams;

  // Auth
  if (method === 'POST' && pathname === '/auth/login') {
    const input = body as LoginIn;
    const found =
      mockParties.find((p) => p.email.toLowerCase() === input.email.toLowerCase()) ||
      mockParties[mockParties.length - 1];
    currentMockUser = found;
    const res: TokenOut = {
      access_token: `mock-jwt-${found.id}-${Date.now()}`,
      token_type: 'bearer',
      expires_in: 43200,
      party: found,
    };
    return res as unknown as T;
  }

  if (method === 'POST' && pathname === '/auth/register') {
    const input = body as RegisterIn;
    const created: Party & { public_key_pem: string } = {
      id: `p-${Date.now()}`,
      name: input.name,
      email: input.email.toLowerCase(),
      role: input.role as Role,
      region: input.region,
      public_key_pem:
        '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE88a12b49c01e7f3a61b8\n-----END PUBLIC KEY-----',
      created_at: new Date().toISOString(),
    };
    mockParties.push(created);
    currentMockUser = created;
    const res: TokenOut = {
      access_token: `mock-jwt-${created.id}-${Date.now()}`,
      token_type: 'bearer',
      expires_in: 43200,
      party: created,
    };
    return res as unknown as T;
  }

  if (method === 'GET' && pathname === '/auth/me') {
    return getActiveMockUser() as unknown as T;
  }

  // Dashboard
  if (method === 'GET' && pathname === '/dashboard/summary') {
    const alertsByRule: Record<string, Record<string, number>> = {};
    for (const a of mockAlerts) {
      alertsByRule[a.rule_code] = alertsByRule[a.rule_code] || {};
      alertsByRule[a.rule_code][a.severity] = (alertsByRule[a.rule_code][a.severity] || 0) + 1;
    }
    const res: DashboardSummaryOut = {
      parties_by_role: { TPS3R: 3, PENGEPUL: 3, DAUR_ULANG: 2, BRAND: 1, REGULATOR: 1 },
      batches_by_plastic_type: {
        PET: { count: 72, initial_weight_kg: 24310.5 },
        HDPE: { count: 46, initial_weight_kg: 15120.0 },
        PP: { count: 32, initial_weight_kg: 9190.0 },
      },
      total_batches: 150,
      flagged_batches: 9,
      ledger: {
        events_by_type: { CREATE: 50, TRANSFER: 52, RECEIVE: 48 },
        total_events: Math.max(150, mockEvents[mockEvents.length - 1]?.seq || 150),
        chain_valid: true,
        head_hash: mockEvents[mockEvents.length - 1]?.event_hash || MERKLE_ROOT_MOCK,
        merkle_root: MERKLE_ROOT_MOCK,
        append_only_triggers: {
          installed: true,
          triggers: {
            trg_ledger_events_no_update: true,
            trg_ledger_events_no_delete: true,
          },
        },
      },
      total_received_kg: 48620.5,
      alerts_by_rule: alertsByRule,
      total_alerts: Math.max(9, mockAlerts.length),
    };
    return res as unknown as T;
  }

  if (method === 'GET' && pathname === '/baselines') {
    return BASELINES_MOCK as unknown as T;
  }

  // Parties & Batches
  if (method === 'GET' && pathname === '/parties') {
    const role = params.get('role');
    const region = params.get('region');
    let list = [...mockParties];
    if (role) list = list.filter((p) => p.role === role.toUpperCase());
    if (region) list = list.filter((p) => p.region.toLowerCase().includes(region.toLowerCase()));
    return list as unknown as T;
  }

  if (method === 'GET' && pathname === '/batches') {
    const ptype = params.get('plastic_type');
    const holderId = params.get('holder_id');
    let items = [...mockBatches];
    if (ptype) items = items.filter((b) => b.plastic_type === ptype.toUpperCase());
    if (holderId) items = items.filter((b) => b.holder.id === holderId);
    return { total: items.length, items } as unknown as T;
  }

  if (method === 'POST' && pathname === '/batches') {
    const user = getActiveMockUser();
    const input = body as BatchCreateIn;
    const nextSeq = (mockEvents[mockEvents.length - 1]?.seq || 150) + 1;
    const code = input.code || `BD-${1150 + mockBatches.length}`;
    const id = `b-${Date.now()}`;
    const prevHash = mockEvents[mockEvents.length - 1]?.event_hash || MERKLE_ROOT_MOCK;
    const evHash = pseudoHash(`${code}-${nextSeq}`);
    const newEvent: LedgerEvent = {
      seq: nextSeq,
      id: `ev-${nextSeq}`,
      batch_id: id,
      event_type: 'CREATE',
      from_party_id: null,
      to_party_id: user.id,
      weight_in_kg: input.weight_kg,
      weight_out_kg: null,
      payload: {
        batch_id: id,
        batch_code: code,
        plastic_type: input.plastic_type,
        event_type: 'CREATE',
        signer_party_id: user.id,
        weight_in_kg: input.weight_kg.toFixed(3),
      },
      signature_b64: 'MEUCIQDa91d44b8f12c9e07bf991d32c8a41b8807bf55e21IgE70c0127f58ed4ada8==',
      prev_hash: prevHash,
      event_hash: evHash,
      created_at: new Date().toISOString(),
    };
    const newBatch: BatchSummary = {
      id,
      code,
      plastic_type: input.plastic_type,
      origin_party_id: user.id,
      initial_weight_kg: input.weight_kg,
      created_at: newEvent.created_at,
      holder: { id: user.id, name: user.name, role: user.role, region: user.region },
      available_weight_kg: input.weight_kg,
      pending_transfer_event_id: null,
      events_count: 1,
      last_event_hash: evHash,
    };
    mockEvents.push(newEvent);
    mockBatches.unshift(newBatch);
    const out: BatchCreateOut = { batch: newBatch, event: newEvent };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname.startsWith('/batches/')) {
    const key = decodeURIComponent(pathname.replace('/batches/', ''));
    const batch = mockBatches.find(
      (b) => b.id.toLowerCase() === key.toLowerCase() || b.code.toLowerCase() === key.toLowerCase()
    );
    if (!batch) {
      throw new Error('Batch tidak ditemukan');
    }
    const evs = mockEvents.filter((e) => e.batch_id === batch.id);
    const fallbackEvents: LedgerEvent[] =
      evs.length > 0
        ? evs
        : [
            {
              seq: 132,
              id: `ev-${batch.id}`,
              batch_id: batch.id,
              event_type: 'TRANSFER',
              from_party_id: batch.origin_party_id,
              to_party_id: batch.holder.id,
              weight_in_kg: null,
              weight_out_kg: batch.initial_weight_kg,
              payload: { batch_id: batch.id, batch_code: batch.code, event_type: 'TRANSFER' },
              signature_b64: 'MEUCIQD991d32c8a41b8807bf62a901e4b83c12f4a911c82==',
              prev_hash: pseudoHash(`prev-${batch.id}`),
              event_hash: batch.last_event_hash || pseudoHash(batch.id),
              created_at: batch.created_at,
            },
          ];
    const als = mockAlerts.filter((a) => a.batch_id === batch.id || a.batch_code === batch.code);
    const detail: BatchDetail = { ...batch, events: fallbackEvents, alerts: als };
    return detail as unknown as T;
  }

  // Transfers
  if (method === 'POST' && pathname === '/transfers') {
    const user = getActiveMockUser();
    const input = body as TransferCreateIn;
    const batch =
      mockBatches.find((b) => b.id === input.batch_id || b.code === input.batch_id) || mockBatches[0];
    const nextSeq = (mockEvents[mockEvents.length - 1]?.seq || 150) + 1;
    const prevHash = mockEvents[mockEvents.length - 1]?.event_hash || MERKLE_ROOT_MOCK;
    const evHash = pseudoHash(`transfer-${batch.code}-${nextSeq}`);
    const ev: LedgerEvent = {
      seq: nextSeq,
      id: `ev-${nextSeq}`,
      batch_id: batch.id,
      event_type: 'TRANSFER',
      from_party_id: user.id,
      to_party_id: input.to_party_id,
      weight_in_kg: null,
      weight_out_kg: input.weight_out_kg,
      payload: {
        batch_id: batch.id,
        batch_code: batch.code,
        event_type: 'TRANSFER',
        from_party_id: user.id,
        to_party_id: input.to_party_id,
        signer_party_id: user.id,
        weight_out_kg: input.weight_out_kg.toFixed(3),
        note: input.note || null,
      },
      signature_b64: 'MEUCIQDa91d44b8f12c9e07bf991d32c8a41b8807bf55e21==',
      prev_hash: prevHash,
      event_hash: evHash,
      created_at: new Date().toISOString(),
    };
    batch.pending_transfer_event_id = ev.id;
    batch.events_count += 1;
    batch.last_event_hash = evHash;
    mockEvents.push(ev);
    const isAnomaly = input.weight_out_kg > 950;
    const out: TransferCreateOut = {
      event: ev,
      f7_realtime_check: {
        is_anomaly: isAnomaly,
        score: isAnomaly ? 4.8 : 0.72,
        median: 280,
        n: 12,
      },
      alerts_created: [],
    };
    return out as unknown as T;
  }

  if (method === 'POST' && pathname.startsWith('/transfers/') && pathname.endsWith('/receive')) {
    const user = getActiveMockUser();
    const transferId = pathname.replace('/transfers/', '').replace('/receive', '');
    const input = body as ReceiveCreateIn;
    const tr = mockEvents.find((e) => e.id === transferId) || mockEvents[0];
    const batch = mockBatches.find((b) => b.id === tr.batch_id) || mockBatches[0];
    const nextSeq = (mockEvents[mockEvents.length - 1]?.seq || 150) + 1;
    const prevHash = mockEvents[mockEvents.length - 1]?.event_hash || MERKLE_ROOT_MOCK;
    const evHash = pseudoHash(`receive-${batch.code}-${nextSeq}`);
    const outKg = tr.weight_out_kg || batch.initial_weight_kg;
    const diffPct = Number((((outKg - input.weight_in_kg) / outKg) * 100).toFixed(3));
    const ev: LedgerEvent = {
      seq: nextSeq,
      id: `ev-${nextSeq}`,
      batch_id: batch.id,
      event_type: 'RECEIVE',
      from_party_id: tr.from_party_id,
      to_party_id: user.id,
      weight_in_kg: input.weight_in_kg,
      weight_out_kg: null,
      payload: {
        batch_id: batch.id,
        batch_code: batch.code,
        event_type: 'RECEIVE',
        transfer_event_id: tr.id,
        signer_party_id: user.id,
        weight_in_kg: input.weight_in_kg.toFixed(3),
      },
      signature_b64: 'MEYCIQD7f3a61b8d90e44c21e82af5e9c406b317df089045==',
      prev_hash: prevHash,
      event_hash: evHash,
      created_at: new Date().toISOString(),
    };
    batch.pending_transfer_event_id = null;
    batch.holder = { id: user.id, name: user.name, role: user.role, region: user.region };
    batch.available_weight_kg = input.weight_in_kg;
    batch.events_count += 1;
    batch.last_event_hash = evHash;
    mockEvents.push(ev);

    const createdAlerts: AlertItem[] = [];
    if (Math.abs(diffPct) > 5) {
      const al: AlertItem = {
        id: `al-${Date.now()}`,
        batch_id: batch.id,
        batch_code: batch.code,
        event_id: ev.id,
        rule_code: 'F3_WEIGHT',
        severity: Math.abs(diffPct) > 20 ? 'HIGH' : 'MEDIUM',
        description: `Selisih berat ${diffPct.toFixed(2)}% (kirim ${outKg} kg, terima ${input.weight_in_kg} kg) melebihi toleransi 5%`,
        details: { weight_out_kg: outKg, weight_in_kg: input.weight_in_kg, diff_pct: diffPct },
        created_at: ev.created_at,
      };
      mockAlerts.unshift(al);
      createdAlerts.push(al);
    }

    const out: ReceiveCreateOut = {
      event: ev,
      f3_reconciliation: {
        weight_out_kg: outKg,
        weight_in_kg: input.weight_in_kg,
        diff_pct: diffPct,
      },
      alerts_created: createdAlerts,
    };
    return out as unknown as T;
  }

  // Ledger F1 & Signatures F2
  if (method === 'GET' && pathname === '/ledger/events') {
    const batchKey = params.get('batch_id');
    const evType = params.get('event_type');
    let items = [...mockEvents];
    if (batchKey) {
      const b = mockBatches.find((x) => x.id === batchKey || x.code === batchKey);
      items = items.filter((e) => e.batch_id === (b ? b.id : batchKey));
    }
    if (evType) {
      items = items.filter((e) => e.event_type === evType.toUpperCase());
    }
    return { total: 150, items } as unknown as T;
  }

  if (method === 'GET' && pathname === '/ledger/verify') {
    const out: LedgerVerifyOut = {
      valid: true,
      total_events: Math.max(150, mockEvents[mockEvents.length - 1]?.seq || 150),
      head_hash: mockEvents[mockEvents.length - 1]?.event_hash || MERKLE_ROOT_MOCK,
      errors: [],
      append_only_triggers: {
        installed: true,
        triggers: {
          trg_ledger_events_no_update: true,
          trg_ledger_events_no_delete: true,
        },
      },
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname === '/signatures/verify') {
    const out: SignaturesVerifyAllOut = {
      checked: 150,
      valid: 150,
      invalid: [],
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname.startsWith('/signatures/verify/')) {
    const evId = pathname.replace('/signatures/verify/', '');
    const ev = mockEvents.find((e) => e.id === evId) || mockEvents[mockEvents.length - 1];
    const signerId = (ev.payload.signer_party_id as string) || ev.from_party_id || ev.to_party_id;
    const signer = mockParties.find((p) => p.id === signerId) || mockParties[3];
    const out: SignatureVerifyDetailOut = {
      event_id: ev.id,
      seq: ev.seq,
      signer_party_id: signer.id,
      signer_name: signer.name,
      signature_valid: true,
      payload_matches_columns: true,
      verified: true,
      algorithm: 'ECDSA P-256 / SHA-256',
      signed_payload: ev.payload,
      signature_b64: ev.signature_b64,
      public_key_pem: signer.public_key_pem,
    };
    return out as unknown as T;
  }

  // Audit F3, F4, F5, F7, Alerts
  if (method === 'GET' && pathname === '/audit/reconciliation') {
    const onlyFlagged = params.get('only_flagged') === 'true';
    const items = [
      {
        batch_id: 'BD-1150',
        transfer_event_id: 'ev-149',
        receive_event_id: 'ev-150',
        from_party_id: 'p-pgp-1',
        to_party_id: 'p-du-1',
        from_party_name: 'Pengepul Sumber Rejeki',
        to_party_name: 'PT Daur Nusantara',
        weight_out_kg: 275.0,
        weight_in_kg: 273.2,
        diff_kg: 1.8,
        diff_pct: -0.7,
        tolerance_pct: 5,
        flagged: false,
      },
      {
        batch_id: 'BD-1149',
        transfer_event_id: 'ev-147',
        receive_event_id: 'ev-148',
        from_party_id: 'p-pgp-1',
        to_party_id: 'p-du-1',
        from_party_name: 'Pengepul Sumber Rejeki',
        to_party_name: 'PT Daur Nusantara',
        weight_out_kg: 486.0,
        weight_in_kg: 481.5,
        diff_kg: 4.5,
        diff_pct: -0.9,
        tolerance_pct: 5,
        flagged: false,
      },
      {
        batch_id: 'BD-1148',
        transfer_event_id: 'ev-145',
        receive_event_id: 'ev-146',
        from_party_id: 'p-tps3r-3',
        to_party_id: 'p-pgp-1',
        from_party_name: 'TPS3R Karya Lestari',
        to_party_name: 'Pengepul Sumber Rejeki',
        weight_out_kg: 312.4,
        weight_in_kg: 310.9,
        diff_kg: 1.5,
        diff_pct: -0.5,
        tolerance_pct: 5,
        flagged: false,
      },
      {
        batch_id: 'BD-1144',
        transfer_event_id: 'ev-144t',
        receive_event_id: 'ev-144r',
        from_party_id: 'p-tps3r-1',
        to_party_id: 'p-pgp-1',
        from_party_name: 'TPS3R Harapan Bersih',
        to_party_name: 'Pengepul Sumber Rejeki',
        weight_out_kg: 245.0,
        weight_in_kg: 247.9,
        diff_kg: -2.9,
        diff_pct: 1.2,
        tolerance_pct: 5,
        flagged: false,
      },
      {
        batch_id: 'BD-1142',
        transfer_event_id: 'ev-142t',
        receive_event_id: 'ev-142r',
        from_party_id: 'p-tps3r-2',
        to_party_id: 'p-pgp-2',
        from_party_name: 'Bank Sampah Melati Jaya',
        to_party_name: 'Pengepul Maju Bersama',
        weight_out_kg: 400.0,
        weight_in_kg: 368.0,
        diff_kg: 32.0,
        diff_pct: -8.0,
        tolerance_pct: 5,
        flagged: true,
      },
      {
        batch_id: 'BD-1141',
        transfer_event_id: 'ev-141t',
        receive_event_id: 'ev-141r',
        from_party_id: 'p-tps3r-1',
        to_party_id: 'p-pgp-1',
        from_party_name: 'TPS3R Harapan Bersih',
        to_party_name: 'Pengepul Sumber Rejeki',
        weight_out_kg: 190.0,
        weight_in_kg: 191.5,
        diff_kg: -1.5,
        diff_pct: 0.8,
        tolerance_pct: 5,
        flagged: false,
      },
      {
        batch_id: 'BD-1139',
        transfer_event_id: 'ev-139t',
        receive_event_id: 'ev-139r',
        from_party_id: 'p-tps3r-3',
        to_party_id: 'p-pgp-3',
        from_party_name: 'TPS3R Karya Lestari',
        to_party_name: 'Pengepul Tiga Putra',
        weight_out_kg: 250.0,
        weight_in_kg: 232.5,
        diff_kg: 17.5,
        diff_pct: -7.0,
        tolerance_pct: 5,
        flagged: true,
      },
      {
        batch_id: 'BD-1138',
        transfer_event_id: 'ev-138t',
        receive_event_id: 'ev-138r',
        from_party_id: 'p-pgp-2',
        to_party_id: 'p-du-2',
        from_party_name: 'Pengepul Maju Bersama',
        to_party_name: 'PT Polimer Hijau Abadi',
        weight_out_kg: 310.0,
        weight_in_kg: 303.5,
        diff_kg: 6.5,
        diff_pct: -2.1,
        tolerance_pct: 5,
        flagged: false,
      },
      {
        batch_id: 'BD-1054',
        transfer_event_id: 'ev-1054t',
        receive_event_id: 'ev-1054r',
        from_party_id: 'p-pgp-2',
        to_party_id: 'p-du-2',
        from_party_name: 'Pengepul Maju Bersama',
        to_party_name: 'PT Polimer Hijau Abadi',
        weight_out_kg: 320.0,
        weight_in_kg: 289.6,
        diff_kg: 30.4,
        diff_pct: -9.5,
        tolerance_pct: 5,
        flagged: true,
      },
    ];
    const filtered = onlyFlagged ? items.filter((i) => i.flagged) : items;
    const out: ReconciliationOut = {
      tolerance_pct: 5,
      total_pairs: 150,
      flagged_count: 7,
      items: filtered,
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname === '/audit/mass-balance') {
    const out: MassBalanceOut = {
      tolerance_pct: 5,
      violations_count: 1,
      violations: [
        {
          batch_id: 'BD-1142',
          party_id: 'p-pgp-2',
          party_name: 'Pengepul Maju Bersama',
          inflow_kg: 1390.5,
          outflow_kg: 1680.0,
          excess_kg: 289.5,
          transfers_out: 2,
          double_claim_suspected: false,
        },
      ],
      party_summary: [
        {
          party_id: 'p-pgp-2',
          party_name: 'Pengepul Maju Bersama',
          inflow_kg: 1390.5,
          outflow_kg: 1680.0,
          balance_kg: -289.5,
        },
        {
          party_id: 'p-pgp-1',
          party_name: 'Pengepul Sumber Rejeki',
          inflow_kg: 1425.0,
          outflow_kg: 1320.0,
          balance_kg: 105.0,
        },
        {
          party_id: 'p-pgp-3',
          party_name: 'Pengepul Tiga Putra',
          inflow_kg: 985.0,
          outflow_kg: 890.0,
          balance_kg: 95.0,
        },
      ],
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname === '/audit/cycles') {
    const out: CyclesOut = {
      batch_cycles_count: 1,
      batch_cycles: [
        {
          batch_id: 'BD-1120',
          cycle: ['p-pgp-1', 'p-pgp-2', 'p-pgp-3'],
          cycle_names: ['Pengepul Sumber Rejeki', 'Pengepul Maju Bersama', 'Pengepul Tiga Putra'],
          length: 3,
        },
      ],
      global_party_cycles: [
        {
          cycle: ['p-pgp-1', 'p-pgp-2', 'p-pgp-3'],
          cycle_names: ['Pengepul Sumber Rejeki', 'Pengepul Maju Bersama', 'Pengepul Tiga Putra'],
        },
      ],
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname === '/audit/graph') {
    const out: AuditGraphOut = {
      total_nodes: 8,
      total_edges: 10,
      graph: {
        nodes: [
          { id: 'p-tps3r-1', name: 'TPS3R Harapan Bersih', role: 'TPS3R', region: 'Surabaya' },
          { id: 'p-tps3r-2', name: 'Bank Sampah Melati Jaya', role: 'TPS3R', region: 'Sidoarjo' },
          { id: 'p-tps3r-3', name: 'TPS3R Karya Lestari', role: 'TPS3R', region: 'Gresik' },
          { id: 'p-pgp-1', name: 'Pengepul Sumber Rejeki', role: 'PENGEPUL', region: 'Surabaya' },
          { id: 'p-pgp-2', name: 'Pengepul Maju Bersama', role: 'PENGEPUL', region: 'Surabaya' },
          { id: 'p-pgp-3', name: 'Pengepul Tiga Putra', role: 'PENGEPUL', region: 'Sidoarjo' },
          { id: 'p-du-1', name: 'PT Daur Nusantara', role: 'DAUR_ULANG', region: 'Gresik' },
          { id: 'p-du-2', name: 'PT Polimer Hijau Abadi', role: 'DAUR_ULANG', region: 'Surabaya' },
        ],
        edges: [
          { source: 'p-tps3r-1', target: 'p-pgp-1', sent_kg: 1120, received_kg: 1108, transfers: 8, batch_count: 8 },
          { source: 'p-tps3r-1', target: 'p-pgp-2', sent_kg: 680, received_kg: 672, transfers: 5, batch_count: 5 },
          { source: 'p-tps3r-2', target: 'p-pgp-2', sent_kg: 890, received_kg: 858, transfers: 6, batch_count: 6 },
          { source: 'p-tps3r-3', target: 'p-pgp-2', sent_kg: 520, received_kg: 515, transfers: 4, batch_count: 4 },
          { source: 'p-tps3r-3', target: 'p-pgp-3', sent_kg: 760, received_kg: 742.5, transfers: 5, batch_count: 5 },
          { source: 'p-pgp-1', target: 'p-du-1', sent_kg: 1320, received_kg: 1310, transfers: 9, batch_count: 9 },
          { source: 'p-pgp-2', target: 'p-du-1', sent_kg: 960, received_kg: 952, transfers: 6, batch_count: 6 },
          { source: 'p-pgp-2', target: 'p-du-2', sent_kg: 720, received_kg: 689.6, transfers: 5, batch_count: 5 },
          // Cycle edges A -> B -> C -> A
          { source: 'p-pgp-1', target: 'p-pgp-2', sent_kg: 420, received_kg: 418, transfers: 1, batch_count: 1 },
          { source: 'p-pgp-2', target: 'p-pgp-3', sent_kg: 418, received_kg: 416, transfers: 1, batch_count: 1 },
          { source: 'p-pgp-3', target: 'p-pgp-1', sent_kg: 416, received_kg: 415, transfers: 1, batch_count: 1 },
        ],
      },
      mass_balance_violations_f4: [
        {
          batch_id: 'BD-1142',
          party_id: 'p-pgp-2',
          party_name: 'Pengepul Maju Bersama',
          inflow_kg: 1390.5,
          outflow_kg: 1680.0,
          excess_kg: 289.5,
          transfers_out: 2,
          double_claim_suspected: false,
        },
      ],
      fake_cycles_f5: [
        {
          batch_id: 'BD-1120',
          cycle: ['p-pgp-1', 'p-pgp-2', 'p-pgp-3'],
          cycle_names: ['Pengepul Sumber Rejeki', 'Pengepul Maju Bersama', 'Pengepul Tiga Putra'],
          length: 3,
        },
      ],
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname === '/audit/anomalies') {
    const out: AnomaliesOut = {
      method: 'modified z-score = 0.6745 * (x - median) / MAD',
      threshold: 3.5,
      min_samples: 5,
      weight: [
        {
          kind: 'WEIGHT',
          party_id: 'p-pgp-2',
          party_name: 'Pengepul Maju Bersama',
          plastic_type: 'PET',
          event_id: 'ev-149',
          batch_id: 'BD-1091',
          index: 10,
          value: 1420.0,
          score: 6.4,
          median: 460.0,
          mad: 150.0,
          n: 11,
        },
        {
          kind: 'WEIGHT',
          party_id: 'p-pgp-3',
          party_name: 'Pengepul Tiga Putra',
          plastic_type: 'HDPE',
          event_id: 'ev-146',
          batch_id: 'BD-1073',
          index: 7,
          value: 865.0,
          score: 4.8,
          median: 310.0,
          mad: 115.0,
          n: 9,
        },
        {
          kind: 'WEIGHT',
          party_id: 'p-du-2',
          party_name: 'PT Polimer Hijau Abadi',
          plastic_type: 'PP',
          event_id: 'ev-145',
          batch_id: 'BD-1086',
          index: 6,
          value: 710.0,
          score: 3.9,
          median: 290.0,
          mad: 108.0,
          n: 8,
        },
      ],
      frequency: [],
    };
    return out as unknown as T;
  }

  if (method === 'POST' && pathname === '/audit/run') {
    const out: AuditRunOut = {
      f1_chain: { valid: true, total_events: 150, errors: [] },
      f2_signatures: { checked: 150, invalid: [] },
      f3_reconciliation: { checked: 48, flagged: [] },
      f4_mass_balance: { violations: [] },
      f5_cycles: { cycles: [] },
      f7_anomalies: { weight: [], frequency: [] },
      new_alerts: 0,
      new_alert_items: [],
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname === '/alerts') {
    const ruleCode = params.get('rule_code');
    const severity = params.get('severity');
    const batchId = params.get('batch_id');
    let items = [...mockAlerts];
    if (ruleCode) items = items.filter((a) => a.rule_code === ruleCode.toUpperCase());
    if (severity) items = items.filter((a) => a.severity === severity.toUpperCase());
    if (batchId) {
      items = items.filter(
        (a) =>
          a.batch_id?.toLowerCase() === batchId.toLowerCase() ||
          a.batch_code?.toLowerCase() === batchId.toLowerCase()
      );
    }
    return { total: items.length, items } as unknown as T;
  }

  // Merkle F6
  if (method === 'GET' && pathname === '/merkle/root') {
    const batchId = params.get('batch_id');
    const out: MerkleRootOut = {
      scope_batch_id: batchId,
      leaf_count: 150,
      tree_height: 8,
      merkle_root: MERKLE_ROOT_MOCK,
      first_seq: 1,
      last_seq: 150,
    };
    return out as unknown as T;
  }

  if (method === 'GET' && pathname.startsWith('/merkle/proof/')) {
    const evId = decodeURIComponent(pathname.replace('/merkle/proof/', ''));
    const ev = mockEvents.find((e) => e.id === evId);
    const batch = mockBatches.find(
      (b) => b.code.toLowerCase() === evId.toLowerCase() || b.id.toLowerCase() === evId.toLowerCase()
    );
    if (!ev && !batch) {
      throw new Error('Event tidak ada dalam cakupan Merkle Tree ini');
    }
    const eventHash = ev?.event_hash || batch?.last_event_hash || pseudoHash(evId);
    const out: MerkleProofOut = {
      scope_batch_id: params.get('batch_id'),
      event_id: ev?.id || `ev-${batch?.id}`,
      index: 54,
      event_hash: eventHash,
      leaf_hash: pseudoHash(`leaf-${eventHash}`),
      proof: [
        { position: 'right', hash: '934a81b2c049e52a73f18d60c94b27e81a53f09d46c82b17e90a5b1c718e309f' },
        { position: 'left', hash: '27bb40e19f0341a7c82d650e194a83b72c109d4e68f31a2b904c7d55ec1a0c98' },
        { position: 'right', hash: '995f72e1145a09d387bc55129e4f7c10a83e66b412c09f8e31a4171aa2029b41' },
        { position: 'left', hash: '9a8d54c91a38e20f71b64d92c381a70e54f29b18c630d47e92a1f56b08c38681' },
        { position: 'right', hash: 'c28341a2b07d88f1203c941e77ab09214f6c8a32b10e47f892c11d4a70b21db8' },
        { position: 'left', hash: '5f7258ed4ada84fb98f8038cb57b217bd2ed6f593e5f3b4ac8e9a9cef3ea70c0' },
      ],
      merkle_root: MERKLE_ROOT_MOCK,
      verified: true,
    };
    return out as unknown as T;
  }

  if (method === 'POST' && pathname === '/merkle/verify') {
    const input = body as MerkleVerifyIn;
    const out: MerkleVerifyOut = {
      verified: input.merkle_root === MERKLE_ROOT_MOCK && input.proof.length > 0,
      event_hash: input.event_hash,
      merkle_root: input.merkle_root,
    };
    return out as unknown as T;
  }

  // Simulator F8
  if (method === 'GET' && pathname === '/simulator/scenarios') {
    return SCENARIOS_LIST as unknown as T;
  }

  if (method === 'POST' && pathname.startsWith('/simulator/run/')) {
    const code = pathname.replace('/simulator/run/', '').toUpperCase();
    const sc = SCENARIOS_LIST.find((s) => s.code === code) || SCENARIOS_LIST[0];
    const ruleMap: Record<string, { rule: string; sev: AlertItem['severity']; desc: string }> = {
      S1: {
        rule: 'F1_CHAIN',
        sev: 'HIGH',
        desc: '[SIM S1] Percobaan UPDATE/DELETE pada ledger_events ditolak trigger MySQL (#1644); manipulasi salinan offline terdeteksi rantai SHA-256.',
      },
      S2: {
        rule: 'F2_SIGNATURE',
        sev: 'CRITICAL',
        desc: '[SIM S2] Transaksi dengan kunci privat ECDSA P-256 palsu ditolak di gerbang server sebelum masuk ledger.',
      },
      S3: {
        rule: 'F3_WEIGHT',
        sev: 'HIGH',
        desc: '[SIM S3] Susut berat ekstrem 36,0% (kirim 1.000,0 kg, terima 640,0 kg) melebihi ambang rekonsiliasi 5%.',
      },
      S4: {
        rule: 'F5_CYCLE',
        sev: 'CRITICAL',
        desc: '[SIM S4] Putaran fiktif terdeteksi DFS: TPS3R -> Pengepul -> Pengepul-2 -> TPS3R (500,0 kg PP).',
      },
      S5: {
        rule: 'F4_MASS_BALANCE',
        sev: 'HIGH',
        desc: '[SIM S5] Penggelembungan neraca massa: Pengepul menerima 398,0 kg tetapi mengklaim kirim 900,0 kg.',
      },
      S6: {
        rule: 'F4_MASS_BALANCE',
        sev: 'HIGH',
        desc: '[SIM S6] Klaim ganda (double counting): batch HDPE 300,0 kg dikirim ke dua pembeli berbeda.',
      },
      S7: {
        rule: 'F7_MAD',
        sev: 'MEDIUM',
        desc: '[SIM S7] Lonjakan berat ekstrem 2.500,0 kg HDPE (riwayat normal 90–130 kg, skor MAD > 3,5).',
      },
      S8: {
        rule: 'F7_MAD',
        sev: 'MEDIUM',
        desc: '[SIM S8] Lonjakan frekuensi: 12 transaksi dalam sehari (baseline median 1 transaksi/hari).',
      },
      S9: {
        rule: 'F6_MERKLE',
        sev: 'HIGH',
        desc: '[SIM S9] Bukti Merkle palsu (leaf & sibling hash dimodifikasi) gagal cocok dengan Merkle Root.',
      },
    };
    const info = ruleMap[sc.code] || ruleMap.S1;
    const newAlert: AlertItem = {
      id: `al-sim-${sc.code}-${Date.now()}`,
      batch_id: `SIM-${sc.code}`,
      batch_code: `SIM-${sc.code}-DEMO`,
      event_id: 'ev-150',
      rule_code: info.rule,
      severity: info.sev,
      description: info.desc,
      details: { scenario: sc.code, feature: sc.feature, caught: true },
      created_at: new Date().toISOString(),
    };
    mockAlerts.unshift(newAlert);
    const out: SimulatorRunOut = {
      scenario: sc.code,
      title: sc.title,
      feature: sc.feature,
      expected: sc.expected,
      result: {
        status: 'TERTANGKAP',
        batch_code: `SIM-${sc.code}-DEMO`,
        caught_by_rule: info.rule,
        verified_at: newAlert.created_at,
      },
      alerts_created: [newAlert],
      alerts_created_by_audit: [newAlert],
    };
    return out as unknown as T;
  }

  if (method === 'POST' && pathname === '/simulator/run-all') {
    const results: SimulatorRunAllItem[] = [];
    for (const sc of SCENARIOS_LIST) {
      const single = await handleMockRequest<SimulatorRunOut>('POST', `/simulator/run/${sc.code}`);
      results.push({
        scenario: sc.code,
        title: sc.title,
        feature: sc.feature,
        alerts_created: single.alerts_created.map((a) => a.rule_code),
      });
    }
    return results as unknown as T;
  }

  // Matching F9
  if (method === 'GET' && pathname === '/matching/offers') {
    const user = getActiveMockUser();
    const ptype = params.get('plastic_type') as PlasticType | null;
    const region = params.get('region');
    const minWeight = params.get('min_weight_kg') ? Number(params.get('min_weight_kg')) : null;

    const cleanBatches = mockBatches.filter(
      (b) =>
        (b.holder.role === 'TPS3R' || b.holder.role === 'PENGEPUL') &&
        !b.pending_transfer_event_id &&
        !mockAlerts.some((a) => a.batch_id === b.id || a.batch_code === b.code)
    );

    let offers = cleanBatches.map((b) => {
      const sup = mockParties.find((p) => p.id === b.holder.id) || mockParties[0];
      const orig = mockParties.find((p) => p.id === b.origin_party_id) || sup;
      const avail = b.available_weight_kg || b.initial_weight_kg;
      const sameRegion = sup.region.toLowerCase() === (user.region || 'Surabaya').toLowerCase();
      return {
        batch_id: b.id,
        batch_code: b.code,
        plastic_type: b.plastic_type,
        available_weight_kg: avail,
        initial_weight_kg: b.initial_weight_kg,
        supplier: {
          id: sup.id,
          name: sup.name,
          role: sup.role,
          region: sup.region,
          email: sup.email,
        },
        origin: {
          id: orig.id,
          name: orig.name,
          region: orig.region,
        },
        same_region_as_buyer: sameRegion,
        match_score: Number(((sameRegion ? 50 : 0) + Math.min(avail, 5000) / 100).toFixed(2)),
        verification: {
          status: 'VERIFIED_CLEAN' as const,
          events_count: b.events_count,
          signatures_valid: true,
          chain_intact: true,
          active_alerts: 0,
          last_event_hash: b.last_event_hash || pseudoHash(b.code),
        },
        batch_created_at: b.created_at,
      };
    });

    if (ptype) offers = offers.filter((o) => o.plastic_type === ptype);
    if (region) offers = offers.filter((o) => o.supplier.region.toLowerCase().includes(region.toLowerCase()));
    if (minWeight !== null) offers = offers.filter((o) => o.available_weight_kg >= minWeight);

    offers.sort((a, b) => b.match_score - a.match_score);

    const out: MatchingOffersOut = {
      buyer: { id: user.id, name: user.name, role: user.role, region: user.region },
      filters: { plastic_type: ptype, region: region || null, min_weight_kg: minWeight },
      ledger_chain_valid: true,
      total: offers.length,
      excluded: {
        flagged_alerts: 9,
        in_transit: 2,
        not_supplier: 4,
        signature_or_chain: 0,
      },
      offers,
    };
    return out as unknown as T;
  }

  throw new Error(`Mock endpoint belum dipetakan: ${method} ${pathname}`);
}
