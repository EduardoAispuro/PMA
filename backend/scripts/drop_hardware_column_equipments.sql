-- Drop 'hardware' column from 'equipments' table (PostgreSQL)
-- Safe to run multiple times due to IF EXISTS

BEGIN;

ALTER TABLE IF EXISTS equipments
  DROP COLUMN IF EXISTS hardware;

COMMIT;
