-- Migration: replace equipment_state_enum values with Spanish set
-- Old values observed: operativo, mantenimiento, baja, asignado, disponible
-- New values: activo, en_mantenimiento, obsoleto, retirado

BEGIN;

-- 1) Create the new enum type
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
    WHERE t.typname = 'equipment_state_enum_new'
  ) THEN
    CREATE TYPE equipment_state_enum_new AS ENUM ('activo', 'en_mantenimiento', 'obsoleto', 'retirado');
  END IF;
END $$;

-- 2) Drop default to be able to alter the column type
ALTER TABLE equipments ALTER COLUMN estado DROP DEFAULT;

-- 3) Alter column to use the new enum with proper mapping
ALTER TABLE equipments
  ALTER COLUMN estado TYPE equipment_state_enum_new
  USING (
    CASE estado::text
      WHEN 'disponible' THEN 'activo'
      WHEN 'operativo' THEN 'activo'
      WHEN 'asignado' THEN 'activo'
      WHEN 'mantenimiento' THEN 'en_mantenimiento'
      WHEN 'baja' THEN 'retirado'
      ELSE 'activo'
    END
  )::equipment_state_enum_new;

-- 4) Set new default
ALTER TABLE equipments ALTER COLUMN estado SET DEFAULT 'activo'::equipment_state_enum_new;

-- 5) Drop old enum type if exists
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
    WHERE t.typname = 'equipment_state_enum'
  ) THEN
    DROP TYPE equipment_state_enum;
  END IF;
END $$;

-- 6) Rename new enum to the original name expected by SQLAlchemy
ALTER TYPE equipment_state_enum_new RENAME TO equipment_state_enum;

COMMIT;
