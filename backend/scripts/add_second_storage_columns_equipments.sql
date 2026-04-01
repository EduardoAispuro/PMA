-- Migration: Add optional second storage device columns to equipments
-- Adds three nullable columns: almacenamiento2_marca, almacenamiento2_tipo, almacenamiento2_capacidad_gb

BEGIN;

ALTER TABLE IF EXISTS equipments
  ADD COLUMN IF NOT EXISTS almacenamiento2_marca VARCHAR(80) NULL,
  ADD COLUMN IF NOT EXISTS almacenamiento2_tipo VARCHAR(20) NULL,
  ADD COLUMN IF NOT EXISTS almacenamiento2_capacidad_gb INTEGER NULL;

COMMIT;
