-- Adds position_id to equipments and creates FK to positions.id
-- Safe to re-run: checks for column existence first

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'equipments' AND column_name = 'position_id'
    ) THEN
        ALTER TABLE public.equipments
            ADD COLUMN position_id uuid NULL;
    END IF;
END $$;

-- Create FK if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
        WHERE tc.table_name = 'equipments'
          AND tc.constraint_type = 'FOREIGN KEY'
          AND kcu.column_name = 'position_id'
    ) THEN
        ALTER TABLE public.equipments
            ADD CONSTRAINT fk_equipments_position
            FOREIGN KEY (position_id) REFERENCES public.positions (id)
            ON DELETE SET NULL;
    END IF;
END $$;

-- Optional index for faster lookups
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'equipments' AND indexname = 'ix_equipments_position_id'
    ) THEN
        CREATE INDEX ix_equipments_position_id ON public.equipments (position_id);
    END IF;
END $$;
