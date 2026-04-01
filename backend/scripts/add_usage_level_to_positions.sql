-- Add usage_level_enum type and nivel_uso column to positions
-- Safe-guarded creation for Postgres
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_type WHERE typname = 'usage_level_enum'
    ) THEN
        CREATE TYPE usage_level_enum AS ENUM ('low', 'medium', 'high');
    END IF;
END$$;

-- Add column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name='positions' AND column_name='nivel_uso'
    ) THEN
        ALTER TABLE positions
        ADD COLUMN nivel_uso usage_level_enum NOT NULL DEFAULT 'medium';
    END IF;
END$$;

-- Ensure default is set to 'medium'
ALTER TABLE positions ALTER COLUMN nivel_uso SET DEFAULT 'medium';

-- Optional: backfill NULLs to 'medium' if any existed before constraint
UPDATE positions SET nivel_uso = 'medium' WHERE nivel_uso IS NULL;
