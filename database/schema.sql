-- =====================================================================
-- BuktiDaur - Skema Database (MySQL 8.0+)
-- Jalankan di MySQL Workbench (File > Run SQL Script) atau otomatis via:
--   python seed_dataset.py --reset        (dari folder backend/)
--
-- Membuat user aplikasi (jalankan sekali sebagai root jika belum ada):
--   CREATE USER 'buktidaur_user'@'localhost' IDENTIFIED BY '<ganti_password_kuat>';
--   GRANT ALL PRIVILEGES ON buktidaur.* TO 'buktidaur_user'@'localhost';
--   FLUSH PRIVILEGES;
-- Jika binary logging aktif dan user aplikasi tidak punya SUPER, trigger
-- butuh (sebagai root):  SET GLOBAL log_bin_trust_function_creators = 1;
-- =====================================================================

CREATE DATABASE IF NOT EXISTS buktidaur CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE buktidaur;

-- ---------------------------------------------------------------------
-- 1. parties : profil aktor + kredensial (bcrypt) + kunci publik ECDSA P-256
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS parties (
  id              CHAR(36)      NOT NULL,
  name            VARCHAR(150)  NOT NULL,
  role            ENUM('TPS3R','PENGEPUL','DAUR_ULANG','BRAND','REGULATOR') NOT NULL,
  region          VARCHAR(100)  NOT NULL,
  email           VARCHAR(190)  NOT NULL,
  password_hash   VARCHAR(255)  NOT NULL,
  public_key_pem  TEXT          NOT NULL,
  created_at      DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_parties_email (email),
  KEY idx_parties_role (role),
  KEY idx_parties_region (region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- 2. batches : identitas batch plastik
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS batches (
  id                 CHAR(36)       NOT NULL,
  code               VARCHAR(50)    NOT NULL,
  plastic_type       ENUM('PET','HDPE','PVC','LDPE','PP','PS','OTHER') NOT NULL,
  origin_party_id    CHAR(36)       NOT NULL,
  initial_weight_kg  DECIMAL(12,3)  NOT NULL,
  created_at         DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_batches_code (code),
  KEY idx_batches_plastic (plastic_type),
  KEY idx_batches_origin (origin_party_id),
  CONSTRAINT fk_batches_origin FOREIGN KEY (origin_party_id) REFERENCES parties (id),
  CONSTRAINT chk_batches_weight CHECK (initial_weight_kg > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- 3. ledger_events : ledger append-only berantai SHA-256 (F1) + ECDSA (F2)
--    event_type: CREATE (batch dibuat), TRANSFER (dikirim, weight_out_kg),
--                RECEIVE (diterima, weight_in_kg), PROCESS (diolah)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ledger_events (
  seq            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id             CHAR(36)        NOT NULL,
  batch_id       CHAR(36)        NULL,
  event_type     ENUM('CREATE','TRANSFER','RECEIVE','PROCESS') NOT NULL,
  from_party_id  CHAR(36)        NULL,
  to_party_id    CHAR(36)        NULL,
  weight_in_kg   DECIMAL(12,3)   NULL,
  weight_out_kg  DECIMAL(12,3)   NULL,
  payload_json   JSON            NOT NULL,
  signature_b64  TEXT            NOT NULL,
  prev_hash      CHAR(64)        NOT NULL,
  event_hash     CHAR(64)        NOT NULL,
  created_at     DATETIME(6)     NOT NULL,
  PRIMARY KEY (seq),
  UNIQUE KEY uq_ledger_events_id (id),
  UNIQUE KEY uq_ledger_events_hash (event_hash),
  KEY idx_ledger_events_batch (batch_id, seq),
  KEY idx_ledger_events_from (from_party_id),
  KEY idx_ledger_events_to (to_party_id),
  KEY idx_ledger_events_type (event_type),
  CONSTRAINT fk_ledger_events_batch FOREIGN KEY (batch_id) REFERENCES batches (id),
  CONSTRAINT fk_ledger_events_from FOREIGN KEY (from_party_id) REFERENCES parties (id),
  CONSTRAINT fk_ledger_events_to FOREIGN KEY (to_party_id) REFERENCES parties (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- 4. alerts : temuan anomali & fraud (F1-F8)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
  id            CHAR(36)      NOT NULL,
  batch_id      CHAR(36)      NULL,
  event_id      CHAR(36)      NULL,
  rule_code     VARCHAR(40)   NOT NULL,
  severity      ENUM('LOW','MEDIUM','HIGH','CRITICAL') NOT NULL,
  description   VARCHAR(500)  NOT NULL,
  details_json  JSON          NULL,
  created_at    DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_alerts_batch (batch_id),
  KEY idx_alerts_event (event_id),
  KEY idx_alerts_rule (rule_code),
  CONSTRAINT fk_alerts_batch FOREIGN KEY (batch_id) REFERENCES batches (id),
  CONSTRAINT fk_alerts_event FOREIGN KEY (event_id) REFERENCES ledger_events (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- 5. regional_baselines (opsional) : agregat resmi wilayah (Satu Data Indonesia / SIPSN)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS regional_baselines (
  id                         INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  region                     VARCHAR(100)   NOT NULL,
  year                       SMALLINT       NOT NULL,
  waste_generation_ton_year  DECIMAL(14,2)  NULL,
  waste_managed_ton_year     DECIMAL(14,2)  NULL,
  plastic_share_pct          DECIMAL(5,2)   NULL,
  source                     VARCHAR(255)   NOT NULL,
  source_url                 VARCHAR(500)   NULL,
  created_at                 DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_regional_baselines (region, year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- Trigger append-only untuk ledger_events (F1)
-- ---------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_ledger_events_no_update;
DROP TRIGGER IF EXISTS trg_ledger_events_no_delete;

DELIMITER $$
CREATE TRIGGER trg_ledger_events_no_update
BEFORE UPDATE ON ledger_events
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'ledger_events bersifat append-only: UPDATE ditolak (F1)';
END$$

CREATE TRIGGER trg_ledger_events_no_delete
BEFORE DELETE ON ledger_events
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'ledger_events bersifat append-only: DELETE ditolak (F1)';
END$$
DELIMITER ;
