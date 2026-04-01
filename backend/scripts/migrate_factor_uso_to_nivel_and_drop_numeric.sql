-- Mapear valores numéricos existentes a nivel y eliminar columna factor_uso

DO $$
BEGIN
    -- Asegurar que la columna factor_uso_nivel existe (si ya corriste el script previo, esto no hará nada)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'equipments' AND column_name = 'factor_uso_nivel'
    ) THEN
        ALTER TABLE equipments
        ADD COLUMN factor_uso_nivel usage_level_enum NULL;
    END IF;

    -- Si existe la columna factor_uso, migrar sus valores a factor_uso_nivel cuando aplique
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'equipments' AND column_name = 'factor_uso'
    ) THEN
        -- HIGH -> 1.5
        UPDATE equipments
        SET factor_uso_nivel = 'high'
        WHERE factor_uso_nivel IS NULL
          AND factor_uso IS NOT NULL
          AND ABS(factor_uso - 1.5) < 0.00001;

        -- MEDIUM -> 1.0
        UPDATE equipments
        SET factor_uso_nivel = 'medium'
        WHERE factor_uso_nivel IS NULL
          AND factor_uso IS NOT NULL
          AND ABS(factor_uso - 1.0) < 0.00001;

        -- LOW -> 0.5
        UPDATE equipments
        SET factor_uso_nivel = 'low'
        WHERE factor_uso_nivel IS NULL
          AND factor_uso IS NOT NULL
          AND ABS(factor_uso - 0.5) < 0.00001;

        -- Eliminar la columna numérica
        ALTER TABLE equipments
        DROP COLUMN factor_uso;
    END IF;
END$$;