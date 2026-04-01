-- Create a "General" position per department (if missing) and assign equipments with
-- department_id but NULL position_id to that position.
-- Idempotent and safe to re-run.

BEGIN;

-- Ensure UUID generator is available for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Ensure usage_level_enum exists (low, medium, high)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'usage_level_enum') THEN
        CREATE TYPE usage_level_enum AS ENUM ('low', 'medium', 'high');
    END IF;
END $$;

-- Ensure positions.nivel_uso column exists with default 'medium'
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='positions' AND column_name='nivel_uso'
    ) THEN
        ALTER TABLE public.positions ADD COLUMN nivel_uso usage_level_enum NOT NULL DEFAULT 'medium';
    END IF;
    -- enforce default
    ALTER TABLE public.positions ALTER COLUMN nivel_uso SET DEFAULT 'medium';
    -- backfill any NULLs defensively
    UPDATE public.positions SET nivel_uso = 'medium' WHERE nivel_uso IS NULL;
END $$;

-- Create one "General" position per department if it doesn't exist (case-insensitive name match)
INSERT INTO public.positions (id, nombre, department_id, nivel_uso, created_at, updated_at)
SELECT gen_random_uuid(), 'General', d.id, 'medium', NOW(), NOW()
FROM public.departments d
WHERE NOT EXISTS (
    SELECT 1 FROM public.positions p
    WHERE p.department_id = d.id AND lower(p.nombre) = 'general'
);

-- Assign equipments that have department_id but no position_id to their department's "General" position
-- Only affects rows where a matching "General" position exists (created above if missing)
WITH general_positions AS (
    SELECT p.department_id, p.id AS position_id
    FROM public.positions p
    WHERE lower(p.nombre) = 'general'
)
UPDATE public.equipments e
SET position_id = gp.position_id
FROM general_positions gp
WHERE e.position_id IS NULL
  AND e.department_id IS NOT NULL
  AND gp.department_id = e.department_id;

COMMIT;
