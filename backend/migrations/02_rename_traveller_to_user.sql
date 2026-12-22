-- Voyantra Migration 02: Rename account role 'traveller' -> 'user'
-- Safe, non-destructive migration for MySQL Workbench / Aiven MySQL (defaultdb).
-- Preserves all existing user IDs, accounts, bookings, payments, and booking_travellers records.

USE defaultdb;

-- Step 1: Temporarily allow both 'traveller' and 'user' (plus legacy aliases) in users.role ENUM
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

-- Step 2: Migrate existing account role values non-destructively
UPDATE users SET role = 'user' WHERE role = 'traveller';
UPDATE users SET role = 'super_admin' WHERE role = 'admin';
UPDATE users SET role = 'guide' WHERE role = 'local_guide';

-- Step 3: Narrow users.role ENUM to the final 5 roles with default 'user'
ALTER TABLE users
  MODIFY COLUMN role ENUM(
    'super_admin',
    'user',
    'hotel_partner',
    'guide',
    'travel_agency'
  ) NOT NULL DEFAULT 'user';
