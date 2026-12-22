-- ============================================================================
-- VOYANTRA MASTER DATABASE SCHEMA & SEED SCRIPT
-- Target: Aiven MySQL / MySQL 8.x (Database: defaultdb)
-- Compatible with MySQL Workbench (including Safe Update Mode)
-- Non-destructive, idempotent, and independently executable
-- ============================================================================

-- STEP 1: Select defaultdb
USE defaultdb;

-- ============================================================================
-- STEP 2: Users & Authentication Tables
-- ============================================================================

-- 1. Users (supports all 5 roles: super_admin, user, hotel_partner, guide, travel_agency)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  first_name VARCHAR(60) NOT NULL,
  last_name VARCHAR(60) DEFAULT NULL,
  username VARCHAR(40) DEFAULT NULL UNIQUE,
  email VARCHAR(160) NOT NULL UNIQUE,
  mobile VARCHAR(30) DEFAULT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  password_hash VARCHAR(255) DEFAULT NULL,
  google_id VARCHAR(128) DEFAULT NULL UNIQUE,
  avatar_url VARCHAR(500) DEFAULT NULL,
  profile_image VARCHAR(500) DEFAULT NULL,
  role ENUM('super_admin', 'user', 'hotel_partner', 'guide', 'travel_agency') NOT NULL DEFAULT 'user',
  status ENUM('active', 'inactive', 'blocked') NOT NULL DEFAULT 'active',
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  email_verified_at DATETIME DEFAULT NULL,
  mobile_verified_at DATETIME DEFAULT NULL,
  terms_accepted_at DATETIME DEFAULT NULL,
  last_login_at DATETIME DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_status (status),
  INDEX idx_users_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Safely upgrade an existing users table if it was created by an older schema
DROP PROCEDURE IF EXISTS voyantra_upgrade_users_table;
DELIMITER //
CREATE PROCEDURE voyantra_upgrade_users_table()
BEGIN
  DECLARE current_role_type TEXT DEFAULT '';

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'first_name'
  ) THEN
    ALTER TABLE users ADD COLUMN first_name VARCHAR(60) NOT NULL DEFAULT '' AFTER full_name;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_name'
  ) THEN
    ALTER TABLE users ADD COLUMN last_name VARCHAR(60) DEFAULT NULL AFTER first_name;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'username'
  ) THEN
    ALTER TABLE users ADD COLUMN username VARCHAR(40) DEFAULT NULL UNIQUE AFTER last_name;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'mobile'
  ) THEN
    ALTER TABLE users ADD COLUMN mobile VARCHAR(30) DEFAULT NULL AFTER email;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'phone'
  ) THEN
    ALTER TABLE users ADD COLUMN phone VARCHAR(30) DEFAULT NULL AFTER mobile;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'google_id'
  ) THEN
    ALTER TABLE users ADD COLUMN google_id VARCHAR(128) DEFAULT NULL UNIQUE AFTER password_hash;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url'
  ) THEN
    ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500) DEFAULT NULL AFTER google_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'profile_image'
  ) THEN
    ALTER TABLE users ADD COLUMN profile_image VARCHAR(500) DEFAULT NULL AFTER avatar_url;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'status'
  ) THEN
    ALTER TABLE users ADD COLUMN status ENUM('active', 'inactive', 'blocked') NOT NULL DEFAULT 'active' AFTER role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'is_verified'
  ) THEN
    ALTER TABLE users ADD COLUMN is_verified TINYINT(1) NOT NULL DEFAULT 0 AFTER status;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email_verified_at'
  ) THEN
    ALTER TABLE users ADD COLUMN email_verified_at DATETIME DEFAULT NULL AFTER is_verified;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'mobile_verified_at'
  ) THEN
    ALTER TABLE users ADD COLUMN mobile_verified_at DATETIME DEFAULT NULL AFTER email_verified_at;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'terms_accepted_at'
  ) THEN
    ALTER TABLE users ADD COLUMN terms_accepted_at DATETIME DEFAULT NULL AFTER mobile_verified_at;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_login_at'
  ) THEN
    ALTER TABLE users ADD COLUMN last_login_at DATETIME DEFAULT NULL AFTER terms_accepted_at;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'is_active'
  ) THEN
    ALTER TABLE users ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER last_login_at;
  END IF;

  -- Safely migrate legacy role ENUM values ('traveller', 'admin', 'local_guide') -> final 5 roles
  SELECT COLUMN_TYPE INTO current_role_type
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'
  LIMIT 1;

  IF current_role_type LIKE '%traveller%'
     OR current_role_type LIKE '%''admin''%'
     OR current_role_type LIKE '%local_guide%'
     OR current_role_type NOT LIKE '%''user''%' THEN
    ALTER TABLE users
      MODIFY COLUMN role ENUM(
        'super_admin',
        'admin',
        'traveller',
        'user',
        'hotel_partner',
        'guide',
        'local_guide',
        'travel_agency'
      ) NOT NULL DEFAULT 'user';

    UPDATE users SET role = 'user' WHERE id > 0 AND role = 'traveller';
    UPDATE users SET role = 'super_admin' WHERE id > 0 AND role = 'admin';
    UPDATE users SET role = 'guide' WHERE id > 0 AND role = 'local_guide';

    ALTER TABLE users
      MODIFY COLUMN role ENUM(
        'super_admin',
        'user',
        'hotel_partner',
        'guide',
        'travel_agency'
      ) NOT NULL DEFAULT 'user';
  END IF;

  -- Backfill email_verified_at and mobile safely (compatible with SQL_SAFE_UPDATES)
  UPDATE users
  SET email_verified_at = COALESCE(email_verified_at, created_at)
  WHERE id > 0 AND is_verified = 1 AND email_verified_at IS NULL;

  UPDATE users
  SET mobile = phone
  WHERE id > 0 AND mobile IS NULL AND phone IS NOT NULL;
END //
DELIMITER ;

CALL voyantra_upgrade_users_table();
DROP PROCEDURE IF EXISTS voyantra_upgrade_users_table;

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

-- ============================================================================
-- STEP 3: Destination & Travel Category Tables
-- ============================================================================

-- 8. Destinations
CREATE TABLE IF NOT EXISTS destinations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL UNIQUE,
  country VARCHAR(100) NOT NULL,
  region ENUM('india', 'international') NOT NULL DEFAULT 'india',
  state_or_province VARCHAR(100) DEFAULT NULL,
  short_tagline VARCHAR(255) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  image_url VARCHAR(500) DEFAULT NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_destinations_region (region),
  INDEX idx_destinations_featured (is_featured, is_active, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Travel Categories
CREATE TABLE IF NOT EXISTS travel_categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  icon_key VARCHAR(60) NOT NULL,
  bg_color VARCHAR(20) NOT NULL DEFAULT '#FCEEE6',
  description VARCHAR(255) DEFAULT NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_categories_active_order (is_active, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- STEP 4: Agency, Hotel & Local Guide Tables
-- ============================================================================

-- 10. Travel Agencies
CREATE TABLE IF NOT EXISTS travel_agencies (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  agency_name VARCHAR(160) NOT NULL,
  slug VARCHAR(180) NOT NULL UNIQUE,
  description TEXT DEFAULT NULL,
  city VARCHAR(100) DEFAULT NULL,
  country VARCHAR(100) DEFAULT 'India',
  rating DECIMAL(3,2) NOT NULL DEFAULT 4.50,
  is_verified TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_agency_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_agencies_active (is_active, is_verified)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Hotels
CREATE TABLE IF NOT EXISTS hotels (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  partner_user_id BIGINT UNSIGNED DEFAULT NULL,
  destination_id BIGINT UNSIGNED DEFAULT NULL,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL UNIQUE,
  star_rating DECIMAL(2,1) NOT NULL DEFAULT 4.0,
  address VARCHAR(255) DEFAULT NULL,
  image_url VARCHAR(500) DEFAULT NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_hotel_partner FOREIGN KEY (partner_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_hotel_dest FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Hotel Rooms
CREATE TABLE IF NOT EXISTS hotel_rooms (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  hotel_id BIGINT UNSIGNED NOT NULL,
  room_type VARCHAR(120) NOT NULL,
  max_guests INT NOT NULL DEFAULT 2,
  price_per_night DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_room_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Local Guides
CREATE TABLE IF NOT EXISTS local_guides (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  destination_id BIGINT UNSIGNED DEFAULT NULL,
  full_name VARCHAR(120) NOT NULL,
  languages VARCHAR(200) DEFAULT 'English, Hindi',
  specialties VARCHAR(255) DEFAULT NULL,
  experience_years INT NOT NULL DEFAULT 3,
  daily_rate DECIMAL(10,2) NOT NULL DEFAULT 2500.00,
  rating DECIMAL(3,2) NOT NULL DEFAULT 4.80,
  avatar_url VARCHAR(500) DEFAULT NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_guide_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_guide_dest FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- STEP 5: Tour Package & Dependent Relationship Tables
-- ============================================================================

-- 14. Tour Packages
CREATE TABLE IF NOT EXISTS tour_packages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  agency_id BIGINT UNSIGNED DEFAULT NULL,
  destination_id BIGINT UNSIGNED DEFAULT NULL,
  category_id BIGINT UNSIGNED DEFAULT NULL,
  title VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL UNIQUE,
  subtitle VARCHAR(255) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  region ENUM('india', 'international') NOT NULL DEFAULT 'india',
  trip_style VARCHAR(60) NOT NULL DEFAULT 'Adventure',
  duration_days INT NOT NULL,
  duration_nights INT NOT NULL,
  duration_label VARCHAR(60) NOT NULL,
  base_price DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  hero_image_url VARCHAR(500) DEFAULT NULL,
  cancellation_policy TEXT DEFAULT NULL,
  is_trending TINYINT(1) NOT NULL DEFAULT 0,
  trending_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_package_agency FOREIGN KEY (agency_id) REFERENCES travel_agencies(id) ON DELETE SET NULL,
  CONSTRAINT fk_package_destination FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE SET NULL,
  CONSTRAINT fk_package_category FOREIGN KEY (category_id) REFERENCES travel_categories(id) ON DELETE SET NULL,
  INDEX idx_packages_trending (is_trending, is_active, region, trending_order),
  INDEX idx_packages_style (trip_style, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Package Images
CREATE TABLE IF NOT EXISTS package_images (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id BIGINT UNSIGNED NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  caption VARCHAR(255) DEFAULT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pkg_images_pkg FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Package Destinations
CREATE TABLE IF NOT EXISTS package_destinations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id BIGINT UNSIGNED NOT NULL,
  destination_id BIGINT UNSIGNED NOT NULL,
  day_order INT NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pkg_dest (package_id, destination_id),
  CONSTRAINT fk_pkg_dest_pkg FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE,
  CONSTRAINT fk_pkg_dest_dest FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Package Inclusions
CREATE TABLE IF NOT EXISTS package_inclusions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id BIGINT UNSIGNED NOT NULL,
  inclusion_type ENUM('stay', 'meals', 'transfers', 'activities', 'guide', 'flights', 'other') NOT NULL,
  label VARCHAR(120) NOT NULL,
  details VARCHAR(255) DEFAULT NULL,
  is_included TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pkg_inc_pkg FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE,
  INDEX idx_pkg_inc_pkg (package_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Package Itinerary
CREATE TABLE IF NOT EXISTS package_itinerary (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id BIGINT UNSIGNED NOT NULL,
  day_number INT NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT NULL,
  meals_included VARCHAR(120) DEFAULT NULL,
  stay_info VARCHAR(160) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pkg_itin_pkg FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE,
  INDEX idx_pkg_itin_day (package_id, day_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. Package Agency Offers
CREATE TABLE IF NOT EXISTS package_agency_offers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id BIGINT UNSIGNED NOT NULL,
  agency_id BIGINT UNSIGNED NOT NULL,
  price DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  available_slots INT NOT NULL DEFAULT 20,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pkg_agency (package_id, agency_id),
  CONSTRAINT fk_pao_pkg FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE,
  CONSTRAINT fk_pao_agency FOREIGN KEY (agency_id) REFERENCES travel_agencies(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- STEP 6: Offers, Bookings, Payments, Refunds, Wishlists & Reviews
-- ============================================================================

-- 20. Offers
CREATE TABLE IF NOT EXISTS offers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL UNIQUE,
  promo_code VARCHAR(40) NOT NULL UNIQUE,
  discount_type ENUM('percentage', 'flat') NOT NULL DEFAULT 'percentage',
  discount_value DECIMAL(10,2) NOT NULL,
  max_discount DECIMAL(10,2) DEFAULT NULL,
  min_booking_amount DECIMAL(12,2) DEFAULT 0.00,
  subtitle VARCHAR(255) DEFAULT NULL,
  valid_from DATETIME NOT NULL,
  valid_until DATETIME NOT NULL,
  is_featured_home TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_offers_active (is_active, valid_from, valid_until, is_featured_home)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_code VARCHAR(32) NOT NULL UNIQUE,
  user_id BIGINT UNSIGNED NOT NULL,
  package_id BIGINT UNSIGNED DEFAULT NULL,
  agency_id BIGINT UNSIGNED DEFAULT NULL,
  hotel_id BIGINT UNSIGNED DEFAULT NULL,
  package_title_snapshot VARCHAR(180) NOT NULL,
  package_slug_snapshot VARCHAR(200) DEFAULT NULL,
  package_image_snapshot VARCHAR(500) DEFAULT NULL,
  destination_snapshot VARCHAR(140) DEFAULT NULL,
  agency_name_snapshot VARCHAR(160) DEFAULT NULL,
  inclusions_snapshot JSON DEFAULT NULL,
  itinerary_snapshot JSON DEFAULT NULL,
  hotel_snapshot JSON DEFAULT NULL,
  room_type_snapshot VARCHAR(120) DEFAULT NULL,
  transfers_snapshot VARCHAR(255) DEFAULT NULL,
  cancellation_policy_snapshot TEXT DEFAULT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  duration_days INT NOT NULL,
  duration_nights INT NOT NULL,
  adults_count INT NOT NULL DEFAULT 2,
  children_count INT NOT NULL DEFAULT 0,
  infants_count INT NOT NULL DEFAULT 0,
  base_amount DECIMAL(12,2) NOT NULL,
  taxes_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  status ENUM('pending_payment', 'confirmed', 'ongoing', 'completed', 'cancelled', 'refunded') NOT NULL DEFAULT 'pending_payment',
  payment_status ENUM('pending', 'paid', 'failed', 'refund_initiated', 'refunded') NOT NULL DEFAULT 'pending',
  cancellation_reason VARCHAR(500) DEFAULT NULL,
  cancelled_at DATETIME DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_booking_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_package FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE SET NULL,
  CONSTRAINT fk_booking_agency FOREIGN KEY (agency_id) REFERENCES travel_agencies(id) ON DELETE SET NULL,
  CONSTRAINT fk_booking_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(id) ON DELETE SET NULL,
  INDEX idx_bookings_user_status (user_id, status, start_date),
  INDEX idx_bookings_code (booking_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 22. Booking Travellers (passenger details per booking)
CREATE TABLE IF NOT EXISTS booking_travellers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  age INT DEFAULT NULL,
  gender ENUM('male', 'female', 'other') DEFAULT NULL,
  traveller_type ENUM('adult', 'child', 'infant') NOT NULL DEFAULT 'adult',
  is_lead TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bt_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 23. Booking Items
CREATE TABLE IF NOT EXISTS booking_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED NOT NULL,
  item_type ENUM('package', 'activity', 'hotel_upgrade', 'guide', 'transfer', 'tax', 'discount') NOT NULL,
  title VARCHAR(180) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(12,2) NOT NULL,
  total_price DECIMAL(12,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bi_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 24. Payments
CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  razorpay_order_id VARCHAR(100) DEFAULT NULL,
  razorpay_payment_id VARCHAR(100) DEFAULT NULL UNIQUE,
  razorpay_signature VARCHAR(255) DEFAULT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  payment_method VARCHAR(60) DEFAULT NULL,
  status ENUM('created', 'authorized', 'captured', 'failed', 'refunded') NOT NULL DEFAULT 'created',
  paid_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_payment_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_payments_order (razorpay_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 25. Refunds
CREATE TABLE IF NOT EXISTS refunds (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED NOT NULL,
  payment_id BIGINT UNSIGNED DEFAULT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  razorpay_refund_id VARCHAR(100) DEFAULT NULL UNIQUE,
  original_amount DECIMAL(12,2) NOT NULL,
  cancellation_fee DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  refund_amount DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  status ENUM('pending', 'processing', 'processed', 'failed') NOT NULL DEFAULT 'pending',
  reason VARCHAR(255) DEFAULT NULL,
  processed_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_refund_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_refund_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
  CONSTRAINT fk_refund_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 26. Wishlists
CREATE TABLE IF NOT EXISTS wishlists (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  package_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_wishlist_user_pkg (user_id, package_id),
  CONSTRAINT fk_wishlist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_wishlist_pkg FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 27. Reviews
CREATE TABLE IF NOT EXISTS reviews (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED DEFAULT NULL,
  package_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  title VARCHAR(160) DEFAULT NULL,
  comment TEXT DEFAULT NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_booking_user (booking_id, user_id),
  CONSTRAINT fk_review_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
  CONSTRAINT fk_review_package FOREIGN KEY (package_id) REFERENCES tour_packages(id) ON DELETE CASCADE,
  CONSTRAINT fk_review_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- STEP 7: Idempotent Sample Travel Catalog Seed Data
-- ============================================================================

INSERT INTO travel_categories (name, slug, icon_key, bg_color, description, display_order, is_active)
VALUES
  ('Beaches', 'beaches', 'beaches', '#FCEEE6', 'Sunlit shores, coastal retreats, and island escapes', 1, 1),
  ('Mountains', 'mountains', 'mountains', '#E7F3EA', 'Alpine passes, misty valleys, and Himalayan trails', 2, 1),
  ('Heritage', 'heritage', 'heritage', '#F8F2E4', 'Royal palaces, ancient forts, and living culture', 3, 1),
  ('Honeymoon', 'honeymoon', 'honeymoon', '#FCEAF0', 'Romantic hideaways curated for two', 4, 1),
  ('Wildlife', 'wildlife', 'wildlife', '#E8F4EB', 'Guided safaris and pristine national parks', 5, 1),
  ('Adventure', 'adventure', 'adventure', '#E8F1FA', 'High-altitude road trips, treks, and expeditions', 6, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  icon_key = VALUES(icon_key),
  bg_color = VALUES(bg_color),
  display_order = VALUES(display_order),
  is_active = VALUES(is_active);

INSERT INTO destinations (name, slug, country, region, state_or_province, short_tagline, description, image_url, is_featured, display_order, is_active)
VALUES
  ('Kashmir', 'kashmir', 'India', 'india', 'Jammu & Kashmir', 'Dal Lake houseboats & snow-dusted valleys', 'Experience shikara rides on Dal Lake, saffron fields in Pampore, and alpine meadows in Gulmarg and Pahalgam.', '/images/destinations/kashmir.jpg', 1, 1, 1),
  ('Goa', 'goa', 'India', 'india', 'Goa', 'Golden beaches & Portuguese heritage', 'Sun-drenched coastlines, boutique heritage villas, and vibrant coastal cuisine.', '/images/destinations/goa.jpg', 1, 2, 1),
  ('Dubai', 'dubai', 'United Arab Emirates', 'international', 'Dubai', 'Futuristic skyline & golden desert dunes', 'Luxury desert safaris, architectural wonders, and world-class waterfront dining.', '/images/destinations/dubai.jpg', 1, 3, 1),
  ('Switzerland', 'switzerland', 'Switzerland', 'international', 'Bernese Oberland', 'Glacier railways & emerald alpine lakes', 'Scenic panoramic trains, lakeside promenades, and timeless Swiss mountain villages.', '/images/destinations/switzerland.jpg', 1, 4, 1),
  ('Maldives', 'maldives', 'Maldives', 'international', 'Malé Atoll', 'Overwater villas & turquoise lagoons', 'Crystal-clear coral reefs, private sandbanks, and serene island luxury.', '/images/destinations/maldives.jpg', 1, 5, 1),
  ('Alleppey', 'alleppey', 'India', 'india', 'Kerala', 'Backwaters, wooden houseboats & coconut palms', 'Glide through tranquil palm-fringed canals aboard a traditional Kettuvallam houseboat.', '/images/destinations/alleppey.jpg', 0, 6, 1),
  ('Ladakh', 'ladakh', 'India', 'india', 'Ladakh', 'Pangong Lake & high-altitude mountain passes', 'Dramatic Himalayan landscapes, ancient monasteries, and starlit high-altitude lakes.', '/images/destinations/ladakh.jpg', 0, 7, 1),
  ('Bali', 'bali', 'Indonesia', 'international', 'Bali', 'Water temples, terraced rice paddies & tropical blooms', 'Sacred water temples, lush Ubud jungles, and tranquil coastal sanctuaries.', '/images/destinations/bali.jpg', 0, 8, 1),
  ('Jaipur', 'jaipur', 'India', 'india', 'Rajasthan', 'Pink City palaces & royal hospitality', 'Hawa Mahal, Amber Fort, and vibrant bazaars steeped in Rajputana grandeur.', '/images/destinations/jaipur.jpg', 0, 9, 1),
  ('Manali', 'manali', 'India', 'india', 'Himachal Pradesh', 'Solang Valley peaks & cedar forests', 'Crisp mountain air, riverside cafes, and panoramic Himalayan viewpoints.', '/images/destinations/manali.jpg', 0, 10, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  country = VALUES(country),
  region = VALUES(region),
  is_featured = VALUES(is_featured),
  display_order = VALUES(display_order),
  is_active = VALUES(is_active);

INSERT INTO travel_agencies (agency_name, slug, description, city, country, rating, is_verified, is_active)
VALUES
  ('Voyantra Signature Curations', 'voyantra-signature', 'Handcrafted boutique journeys across India and iconic international destinations.', 'New Delhi', 'India', 4.90, 1, 1),
  ('Himalayan Trails & Co.', 'himalayan-trails', 'Specialists in Ladakh, Kashmir, and Himachal road expeditions.', 'Manali', 'India', 4.85, 1, 1),
  ('Archipelago Escapes', 'archipelago-escapes', 'Curated island and tropical luxury experiences across Bali and Maldives.', 'Mumbai', 'India', 4.80, 1, 1)
ON DUPLICATE KEY UPDATE
  agency_name = VALUES(agency_name),
  is_verified = VALUES(is_verified),
  is_active = VALUES(is_active);

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'himalayan-trails' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'ladakh' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'adventure' LIMIT 1),
  'Ladakh by road',
  'ladakh-by-road',
  'Pangong Lake, Nubra Valley & Khardung La',
  'An unforgettable high-altitude road expedition across Leh, Nubra Valley, and the shimmering blue waters of Pangong Lake.',
  'india', 'Adventure', 6, 5, '6 Days / 5 Nights', 24999.00, 'INR',
  '/images/packages/ladakh-by-road.jpg',
  'Free cancellation up to 14 days before departure. 50% refund between 7-13 days. Non-refundable within 7 days.',
  1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'ladakh-by-road');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'archipelago-escapes' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'bali' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'honeymoon' LIMIT 1),
  'Bali in bloom',
  'bali-in-bloom',
  'Ubud water temples, rice terraces & Nusa Penida',
  'Immerse yourself in Balinese water temples, tropical blooms, private pool villas, and sunset coastal cliffs.',
  'international', 'Honeymoon', 5, 4, '5 Days / 4 Nights', 42500.00, 'INR',
  '/images/packages/bali-in-bloom.jpg',
  'Free cancellation up to 15 days before departure. 50% refund between 7-14 days.',
  1, 2, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'bali-in-bloom');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'voyantra-signature' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'jaipur' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'heritage' LIMIT 1),
  'Jaipur weekend',
  'jaipur-weekend',
  'Hawa Mahal, Amber Fort & royal heritage stays',
  'A refined 3-day royal getaway exploring Jaipur''s iconic pink sandstone palaces, craft bazaars, and heritage courtyards.',
  'india', 'Heritage', 3, 2, '3 Days / 2 Nights', 9998.00, 'INR',
  '/images/packages/jaipur-weekend.jpg',
  'Free cancellation up to 7 days before check-in. 50% refund up to 48 hours prior.',
  1, 3, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'jaipur-weekend');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'himalayan-trails' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'manali' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'mountains' LIMIT 1),
  'Manali & Solang Escape',
  'manali-solang-escape',
  'Snow peaks, cedar trails & riverside boutique stays',
  'Crisp mountain mornings in Old Manali paired with private excursions to Solang Valley and Atal Tunnel.',
  'india', 'Nature', 4, 3, '4 Days / 3 Nights', 12998.00, 'INR',
  '/images/packages/manali-solang.jpg',
  'Free cancellation up to 10 days before departure.',
  1, 4, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'manali-solang-escape');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'voyantra-signature' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'alleppey' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'beaches' LIMIT 1),
  'Kerala Backwaters',
  'kerala-backwaters',
  'Alleppey houseboat cruise & Munnar tea hills',
  'Drift along palm-lined lagoons in a private wooden houseboat and wake up to misty tea estates.',
  'india', 'Relaxation', 5, 4, '5 Days / 4 Nights', 18600.00, 'INR',
  '/images/packages/kerala-backwaters.jpg',
  'Free cancellation up to 10 days before departure.',
  1, 5, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'kerala-backwaters');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'voyantra-signature' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'switzerland' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'mountains' LIMIT 1),
  'Swiss Alpine Grandeur',
  'swiss-alpine-grandeur',
  'Lucerne, Interlaken & Jungfraujoch scenic rail',
  'Traverse Switzerland by panoramic train with lakeside boutique stays and glacier excursions.',
  'international', 'Luxury', 7, 6, '7 Days / 6 Nights', 148000.00, 'INR',
  '/images/destinations/switzerland.jpg',
  'Free cancellation up to 21 days before departure.',
  1, 6, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'swiss-alpine-grandeur');

INSERT INTO tour_packages (agency_id, destination_id, category_id, title, slug, subtitle, description, region, trip_style, duration_days, duration_nights, duration_label, base_price, currency, hero_image_url, cancellation_policy, is_trending, trending_order, is_active)
SELECT
  (SELECT id FROM travel_agencies WHERE slug = 'archipelago-escapes' LIMIT 1),
  (SELECT id FROM destinations WHERE slug = 'maldives' LIMIT 1),
  (SELECT id FROM travel_categories WHERE slug = 'beaches' LIMIT 1),
  'Maldives Lagoon Retreat',
  'maldives-lagoon-retreat',
  'Overwater villa, coral snorkelling & sunset cruise',
  'Unwind in an overwater sanctuary surrounded by turquoise lagoons and private dining.',
  'international', 'Luxury', 8, 7, '8 Days / 7 Nights', 165000.00, 'INR',
  '/images/destinations/maldives.jpg',
  'Free cancellation up to 21 days before departure.',
  1, 7, 1
WHERE NOT EXISTS (SELECT 1 FROM tour_packages WHERE slug = 'maldives-lagoon-retreat');

INSERT INTO package_inclusions (package_id, inclusion_type, label, details, is_included)
SELECT id, 'stay', 'Stay', 'Boutique & verified stays', 1 FROM tour_packages
WHERE slug IN ('ladakh-by-road', 'bali-in-bloom', 'jaipur-weekend', 'manali-solang-escape', 'kerala-backwaters', 'swiss-alpine-grandeur', 'maldives-lagoon-retreat')
  AND NOT EXISTS (SELECT 1 FROM package_inclusions pi WHERE pi.package_id = tour_packages.id AND pi.inclusion_type = 'stay');

INSERT INTO package_inclusions (package_id, inclusion_type, label, details, is_included)
SELECT id, 'meals', 'Meals', 'Daily breakfast & curated dinners', 1 FROM tour_packages
WHERE slug IN ('ladakh-by-road', 'bali-in-bloom', 'jaipur-weekend', 'manali-solang-escape', 'kerala-backwaters', 'swiss-alpine-grandeur', 'maldives-lagoon-retreat')
  AND NOT EXISTS (SELECT 1 FROM package_inclusions pi WHERE pi.package_id = tour_packages.id AND pi.inclusion_type = 'meals');

INSERT INTO package_inclusions (package_id, inclusion_type, label, details, is_included)
SELECT id, 'transfers', 'Transfers', 'Private airport & sightseeing transfers', 1 FROM tour_packages
WHERE slug IN ('ladakh-by-road', 'bali-in-bloom', 'jaipur-weekend', 'manali-solang-escape', 'kerala-backwaters', 'swiss-alpine-grandeur', 'maldives-lagoon-retreat')
  AND NOT EXISTS (SELECT 1 FROM package_inclusions pi WHERE pi.package_id = tour_packages.id AND pi.inclusion_type = 'transfers');

INSERT INTO offers (title, slug, promo_code, discount_type, discount_value, max_discount, min_booking_amount, subtitle, valid_from, valid_until, is_featured_home, is_active)
VALUES (
  'Save 10% on your next escape',
  'save-10-next-escape',
  'VOYANTRA10',
  'percentage',
  10.00,
  5000.00,
  8000.00,
  'Use code VOYANTRA10 on verified domestic and international escapes.',
  '2026-01-01 00:00:00',
  '2027-12-31 23:59:59',
  1,
  1
)
ON DUPLICATE KEY UPDATE
  title = VALUES(title),
  discount_value = VALUES(discount_value),
  valid_until = VALUES(valid_until),
  is_featured_home = VALUES(is_featured_home),
  is_active = VALUES(is_active);

-- ============================================================================
-- STEP 8: Final Database Verification Queries (Non-sensitive)
-- ============================================================================

SELECT DATABASE() AS current_database;

SHOW TABLES;

DESCRIBE users;

SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'defaultdb'
ORDER BY table_name;

SELECT COUNT(*) AS total_tables
FROM information_schema.tables
WHERE table_schema = 'defaultdb'
  AND table_type = 'BASE TABLE';

SELECT table_name, constraint_name, referenced_table_name
FROM information_schema.KEY_COLUMN_USAGE
WHERE table_schema = 'defaultdb'
  AND referenced_table_name IS NOT NULL
ORDER BY table_name, constraint_name;
