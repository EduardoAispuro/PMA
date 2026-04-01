-- Adds ultimo_mantenimiento_at column to equipments if it does not exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'equipments'
          AND column_name = 'ultimo_mantenimiento_at'
    ) THEN
        ALTER TABLE public.equipments
        ADD COLUMN ultimo_mantenimiento_at timestamptz NULL;
    END IF;
END $$;
