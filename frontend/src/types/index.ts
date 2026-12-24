export type Role = 'TPS3R' | 'PENGEPUL' | 'DAUR_ULANG' | 'BRAND' | 'REGULATOR';

export type PlasticType = 'PET' | 'HDPE' | 'PVC' | 'LDPE' | 'PP' | 'PS' | 'OTHER';

export type EventType = 'CREATE' | 'TRANSFER' | 'RECEIVE' | 'PROCESS';

export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Party {
  id: string;
  name: string;
  role: Role;
  region: string;
  email: string;
  public_key_pem?: string;
  created_at: string;
}

export interface TokenOut {
  access_token: string;
  token_type: string;
  expires_in: number;
  party: Party & { public_key_pem: string };
}

export interface RegisterIn {
  name: string;
  email: string;
  password: string;
  role: Role;
  region: string;
}

export interface LoginIn {
  email: string;
  password: string;
}

export interface AppendOnlyTriggers {
  installed: boolean;
  triggers: Record<string, boolean>;
}

export interface LedgerEvent {
  seq: number;
  id: string;
  batch_id: string | null;
  event_type: EventType;
  from_party_id: string | null;
  to_party_id: string | null;
  weight_in_kg: number | null;
  weight_out_kg: number | null;
  payload: Record<string, unknown>;
  signature_b64: string;
  prev_hash: string;
  event_hash: string;
  created_at: string;
}

export interface BatchHolder {
  id: string | null;
  name: string | null;
  role: Role | null;
  region: string | null;
}

export interface BatchSummary {
  id: string;
  code: string;
  plastic_type: PlasticType;
  origin_party_id: string;
  initial_weight_kg: number;
  created_at: string;
  holder: BatchHolder;
  available_weight_kg: number | null;
  pending_transfer_event_id: string | null;
  events_count: number;
  last_event_hash: string | null;
}

export interface AlertItem {
  id: string;
  batch_id: string | null;
  batch_code?: string | null;
  event_id: string | null;
  rule_code: string;
  severity: AlertSeverity;
  description: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface BatchDetail extends BatchSummary {
  events: LedgerEvent[];
  alerts: AlertItem[];
}

export interface BatchCreateIn {
  plastic_type: PlasticType;
  weight_kg: number;
  code?: string;
}

export interface BatchCreateOut {
  batch: BatchSummary;
  event: LedgerEvent;
}

export interface TransferCreateIn {
  batch_id: string;
  to_party_id: string;
  weight_out_kg: number;
  photo_hash?: string;
  note?: string;
}

export interface F7RealtimeCheck {
  is_anomaly: boolean;
  score: number;
  median?: number;
  reason?: string;
  n: number;
}

export interface TransferCreateOut {
  event: LedgerEvent;
  f7_realtime_check: F7RealtimeCheck;
  alerts_created: AlertItem[];
}

export interface ReceiveCreateIn {
  weight_in_kg: number;
  note?: string;
}

export interface ReceiveCreateOut {
  event: LedgerEvent;
  f3_reconciliation: {
    weight_out_kg: number;
    weight_in_kg: number;
    diff_pct: number;
  };
  alerts_created: AlertItem[];
}

export interface ChainError {
  seq: number;
  event_id: string;
  error: 'BROKEN_LINK' | 'HASH_MISMATCH';
  expected_prev_hash?: string;
  actual_prev_hash?: string;
  stored_hash?: string;
  recomputed_hash?: string;
}

export interface LedgerVerifyOut {
  valid: boolean;
  total_events: number;
  head_hash: string;
  errors: ChainError[];
  append_only_triggers: AppendOnlyTriggers;
}

export interface SignatureVerifyItem {
  event_id: string;
  seq: number;
  signer_party_id: string | null;
  signer_name: string | null;
  signature_valid: boolean;
  payload_matches_columns: boolean;
  verified: boolean;
}

export interface SignatureVerifyDetailOut extends SignatureVerifyItem {
  algorithm: string;
  signed_payload: Record<string, unknown>;
  signature_b64: string;
  public_key_pem: string | null;
}

export interface SignaturesVerifyAllOut {
  checked: number;
  valid: number;
  invalid: SignatureVerifyItem[];
}

export interface ReconciliationItem {
  batch_id: string;
  transfer_event_id: string;
  receive_event_id: string;
  from_party_id: string;
  to_party_id: string;
  from_party_name: string;
  to_party_name: string;
  weight_out_kg: number;
  weight_in_kg: number;
  diff_kg: number;
  diff_pct: number;
  tolerance_pct: number;
  flagged: boolean;
}

export interface ReconciliationOut {
  tolerance_pct: number;
  total_pairs: number;
  flagged_count: number;
  items: ReconciliationItem[];
}

export interface MassBalanceViolation {
  batch_id: string;
  party_id: string;
  party_name?: string;
  inflow_kg: number;
  outflow_kg: number;
  excess_kg: number;
  transfers_out: number;
  double_claim_suspected: boolean;
}

export interface PartyMassSummary {
  party_id: string;
  party_name: string;
  inflow_kg: number;
  outflow_kg: number;
  balance_kg: number;
}

export interface MassBalanceOut {
  tolerance_pct: number;
  violations_count: number;
  violations: MassBalanceViolation[];
  party_summary: PartyMassSummary[];
}

export interface BatchCycleItem {
  batch_id: string;
  cycle: string[];
  cycle_names?: string[];
  length: number;
}

export interface GlobalPartyCycle {
  cycle: string[];
  cycle_names: string[];
}

export interface CyclesOut {
  batch_cycles_count: number;
  batch_cycles: BatchCycleItem[];
  global_party_cycles: GlobalPartyCycle[];
}

export interface FlowGraphNode {
  id: string;
  name?: string;
  role?: Role;
  region?: string;
}

export interface FlowGraphEdge {
  source: string;
  target: string;
  sent_kg: number;
  received_kg: number;
  transfers: number;
  batch_count: number;
}

export interface AuditGraphOut {
  total_nodes: number;
  total_edges: number;
  graph: {
    nodes: FlowGraphNode[];
    edges: FlowGraphEdge[];
  };
  mass_balance_violations_f4: MassBalanceViolation[];
  fake_cycles_f5: BatchCycleItem[];
}

export interface WeightAnomalyHit {
  kind: 'WEIGHT';
  party_id: string;
  party_name: string;
  plastic_type: PlasticType;
  event_id: string;
  batch_id: string;
  index: number;
  value: number;
  score: number;
  median: number;
  mad: number;
  n: number;
}

export interface FrequencyAnomalyHit {
  kind: 'FREQUENCY';
  party_id: string;
  party_name: string;
  date: string;
  index: number;
  value: number;
  score: number;
  median: number;
  mad: number;
  n: number;
}

export interface AnomaliesOut {
  method: string;
  threshold: number;
  min_samples: number;
  weight: WeightAnomalyHit[];
  frequency: FrequencyAnomalyHit[];
}

export interface AuditRunOut {
  f1_chain: { valid: boolean; total_events: number; errors: ChainError[] };
  f2_signatures: { checked: number; invalid: SignatureVerifyItem[] };
  f3_reconciliation: { checked: number; flagged: ReconciliationItem[] };
  f4_mass_balance: { violations: MassBalanceViolation[] };
  f5_cycles: { cycles: BatchCycleItem[] };
  f7_anomalies: { weight: WeightAnomalyHit[]; frequency: FrequencyAnomalyHit[] };
  new_alerts: number;
  new_alert_items: AlertItem[];
}

export interface MerkleRootOut {
  scope_batch_id: string | null;
  leaf_count: number;
  tree_height: number;
  merkle_root: string;
  first_seq: number;
  last_seq: number;
}

export interface MerkleProofStep {
  position: 'left' | 'right';
  hash: string;
}

export interface MerkleProofOut {
  scope_batch_id: string | null;
  event_id: string;
  index: number;
  event_hash: string;
  leaf_hash: string;
  proof: MerkleProofStep[];
  merkle_root: string;
  verified: boolean;
}

export interface MerkleVerifyIn {
  event_hash: string;
  proof: MerkleProofStep[];
  merkle_root: string;
}

export interface MerkleVerifyOut {
  verified: boolean;
  event_hash: string;
  merkle_root: string;
}

export interface SimulatorScenario {
  code: string;
  title: string;
  feature: string;
  expected: string;
}

export interface SimulatorRunOut {
  scenario: string;
  title: string;
  feature: string;
  expected: string;
  result: Record<string, unknown>;
  alerts_created: AlertItem[];
  alerts_created_by_audit: AlertItem[];
}

export interface SimulatorRunAllItem {
  scenario: string;
  title: string;
  feature: string;
  alerts_created: string[];
}

export interface MatchingOffer {
  batch_id: string;
  batch_code: string;
  plastic_type: PlasticType;
  available_weight_kg: number;
  initial_weight_kg: number;
  supplier: {
    id: string;
    name: string;
    role: Role;
    region: string;
    email: string;
  };
  origin: {
    id: string | null;
    name: string | null;
    region: string | null;
  };
  same_region_as_buyer: boolean;
  match_score: number;
  verification: {
    status: 'VERIFIED_CLEAN';
    events_count: number;
    signatures_valid: boolean;
    chain_intact: boolean;
    active_alerts: number;
    last_event_hash: string;
  };
  batch_created_at: string;
}

export interface MatchingOffersOut {
  buyer: {
    id: string;
    name: string;
    role: Role;
    region: string;
  };
  filters: {
    plastic_type: PlasticType | null;
    region: string | null;
    min_weight_kg: number | null;
  };
  ledger_chain_valid: boolean;
  total: number;
  excluded: {
    flagged_alerts: number;
    in_transit: number;
    not_supplier: number;
    signature_or_chain: number;
  };
  offers: MatchingOffer[];
}

export interface DashboardSummaryOut {
  parties_by_role: Record<string, number>;
  batches_by_plastic_type: Record<string, { count: number; initial_weight_kg: number }>;
  total_batches: number;
  flagged_batches: number;
  ledger: {
    events_by_type: Record<string, number>;
    total_events: number;
    chain_valid: boolean;
    head_hash: string;
    merkle_root: string | null;
    append_only_triggers: AppendOnlyTriggers;
  };
  total_received_kg: number;
  alerts_by_rule: Record<string, Record<string, number>>;
  total_alerts: number;
}

export interface RegionalBaseline {
  id: number;
  region: string;
  year: number;
  waste_generation_ton_year: number | null;
  waste_managed_ton_year: number | null;
  plastic_share_pct: number | null;
  source: string;
  source_url: string | null;
  created_at: string;
}
