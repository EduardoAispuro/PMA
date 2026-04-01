-- Add factor_uso_nivel enum column to equipments using existing type usage_level_enum
-- Safe to run multiple times: checks column existence
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'equipments'
          AND column_name = 'factor_uso_nivel'
    ) THEN
        ALTER TABLE equipments
        ADD COLUMN factor_uso_nivel usage_level_enum NULL;
    END IF;
END$$;
