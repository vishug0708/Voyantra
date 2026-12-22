-- Voyantra Authentication System Migration (01_authentication.sql)
-- Non-destructive migration for Aiven MySQL (defaultdb)
-- Preserves all existing users, bookings, and catalog records.

USE defaultdb;

-- 1. Safely extend existing users table with authentication columns
DROP PROCEDURE IF EXISTS voyantra_migrate_users_auth;
DELIMITER //
CREATE PROCEDURE voyantra_migrate_users_auth()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'username'
  ) THEN
    ALTER TABLE users ADD COLUMN username VARCHAR(40) NULL UNIQUE AFTER full_name;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'mobile'
  ) THEN
    ALTER TABLE users ADD COLUMN mobile VARCHAR(30) NULL AFTER email;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'profile_image'
  ) THEN
    ALTER TABLE users ADD COLUMN profile_image VARCHAR(500) NULL AFTER avatar_url;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'status'
  ) THEN
    ALTER TABLE users ADD COLUMN status ENUM('active', 'inactive', 'blocked') NOT NULL DEFAULT 'active' AFTER role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verified_at'
  ) THEN
    ALTER TABLE users ADD COLUMN email_verified_at DATETIME NULL AFTER is_verified;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'mobile_verified_at'
  ) THEN
    ALTER TABLE users ADD COLUMN mobile_verified_at DATETIME NULL AFTER email_verified_at;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'terms_accepted_at'
  ) THEN
    ALTER TABLE users ADD COLUMN terms_accepted_at DATETIME NULL AFTER mobile_verified_at;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_login_at'
  ) THEN
    ALTER TABLE users ADD COLUMN last_login_at DATETIME NULL AFTER terms_accepted_at;
  END IF;

  -- Expand role enum non-destructively to support all 5 portal roles + legacy aliases
  ALTER TABLE users
    MODIFY COLUMN role ENUM(
      'super_admin',
      'admin',
      'traveller',
      'hotel_partner',
      'guide',
      'local_guide',
      'travel_agency'
    ) NOT NULL DEFAULT 'traveller';
END //
DELIMITER ;

CALL voyantra_migrate_users_auth();
DROP PROCEDURE IF EXISTS voyantra_migrate_users_auth;

-- Backfill email_verified_at for existing verified accounts without overwriting existing values
UPDATE users
SET email_verified_at = COALESCE(email_verified_at, created_at)
WHERE is_verified = 1 AND email_verified_at IS NULL;

-- Backfill mobile from phone if mobile is null
UPDATE users
SET mobile = phone
WHERE mobile IS NULL AND phone IS NOT NULL;

-- 2. Pending Registrations (account created only after email OTP verification)
CREATE TABLE IF NOT EXISTS pending_registrations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  username VARCHAR(40) NOT NULL,
  email VARCHAR(160) NOT NULL,
  mobile VARCHAR(30) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  terms_accepted_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pending_reg_email (email),
  INDEX idx_pending_reg_username (username),
  INDEX idx_pending_reg_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Email OTP Verifications (keyed HMAC digest, single-use, purpose-bound)
CREATE TABLE IF NOT EXISTS email_otp_verifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  challenge_id VARCHAR(64) NOT NULL UNIQUE,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  pending_registration_id BIGINT UNSIGNED DEFAULT NULL,
  email VARCHAR(160) NOT NULL,
  otp_digest VARCHAR(128) NOT NULL,
  purpose ENUM('login', 'registration', 'forgot_password') NOT NULL,
  expires_at DATETIME NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  resend_available_at DATETIME NOT NULL,
  consumed_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_otp_pending_reg FOREIGN KEY (pending_registration_id) REFERENCES pending_registrations(id) ON DELETE CASCADE,
  INDEX idx_otp_email_purpose (email, purpose, consumed_at),
  INDEX idx_otp_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. User Sessions (revocable JWT sessions)
CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL UNIQUE,
  user_id BIGINT UNSIGNED NOT NULL,
  user_agent VARCHAR(500) DEFAULT NULL,
  ip_address VARCHAR(64) DEFAULT NULL,
  remember_me TINYINT(1) NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sessions_user (user_id, revoked_at, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Auth Identities (explicit Google / OAuth subject linking)
CREATE TABLE IF NOT EXISTS auth_identities (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  provider ENUM('google', 'password') NOT NULL,
  provider_subject VARCHAR(255) NOT NULL,
  email VARCHAR(160) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_provider_subject (provider, provider_subject),
  CONSTRAINT fk_identity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_identity_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Login History (audit trail)
CREATE TABLE IF NOT EXISTS login_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  identifier VARCHAR(160) NOT NULL,
  auth_method ENUM('password', 'email_otp', 'google') NOT NULL,
  status ENUM('success', 'failed', 'blocked') NOT NULL,
  ip_address VARCHAR(64) DEFAULT NULL,
  user_agent VARCHAR(500) DEFAULT NULL,
  failure_reason VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_login_history_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_login_history_user (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Password Reset Tokens (short-lived, single-use authorization after OTP)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reset_token_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_reset_user (user_id, used_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
