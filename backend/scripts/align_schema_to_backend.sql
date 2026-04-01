-- align_schema_to_backend.sql
-- Alinea el esquema restaurado con los modelos SQLAlchemy del backend.
-- Seguro para ejecutar múltiples veces (idempotente) y evita fallas cuando algo ya existe.

-- 0) Extensiones útiles (si procede)
-- CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1) Crear enums si no existen
DO $$
BEGIN
    -- priority_enum: 'low' | 'medium' | 'high'
    IF NOT EXISTS (SELECT 1 FROM pg_type t WHERE t.typname = 'priority_enum') THEN
        CREATE TYPE priority_enum AS ENUM ('low', 'medium', 'high');
    END IF;

    -- usage_level_enum: 'low' | 'medium' | 'high'
    IF NOT EXISTS (SELECT 1 FROM pg_type t WHERE t.typname = 'usage_level_enum') THEN
        CREATE TYPE usage_level_enum AS ENUM ('low', 'medium', 'high');
    END IF;
END$$;

-- 2) departments.prioridad (priority_enum, default 'low')
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'departments' AND column_name = 'prioridad'
    ) THEN
        ALTER TABLE departments ADD COLUMN prioridad priority_enum NOT NULL DEFAULT 'low';
    ELSE
        -- Asegurar tipo correcto (si fuera necesario y compatible)
        -- Nota: cambiar tipo de columna enum puede requerir USING ... si difiere.
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'departments' AND column_name = 'prioridad' AND udt_name <> 'priority_enum'
        ) THEN
            ALTER TABLE departments ALTER COLUMN prioridad TYPE priority_enum USING prioridad::text::priority_enum;
        END IF;
        -- Asegurar NOT NULL y DEFAULT
        ALTER TABLE departments ALTER COLUMN prioridad SET DEFAULT 'low';
        -- No forzamos SET NOT NULL si existen nulos; el backend maneja por defecto.
    END IF;
END$$;

-- 3) positions.nivel_uso (usage_level_enum, default 'medium')
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'positions' AND column_name = 'nivel_uso'
    ) THEN
        ALTER TABLE positions ADD COLUMN nivel_uso usage_level_enum NOT NULL DEFAULT 'medium';
    ELSE
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'positions' AND column_name = 'nivel_uso' AND udt_name <> 'usage_level_enum'
        ) THEN
            ALTER TABLE positions ALTER COLUMN nivel_uso TYPE usage_level_enum USING nivel_uso::text::usage_level_enum;
        END IF;
        ALTER TABLE positions ALTER COLUMN nivel_uso SET DEFAULT 'medium';
        -- No forzamos SET NOT NULL si hay datos nulos; puede hacerse después de limpiar.
    END IF;
END$$;

-- 3.a) Índices útiles para positions
CREATE INDEX IF NOT EXISTS idx_positions_department_id ON positions(department_id);
CREATE INDEX IF NOT EXISTS idx_positions_nombre ON positions(nombre);

-- 4) equipments.factor_uso_nivel (usage_level_enum, NULLABLE)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'equipments' AND column_name = 'factor_uso_nivel'
    ) THEN
        ALTER TABLE equipments ADD COLUMN factor_uso_nivel usage_level_enum NULL;
    ELSE
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'equipments' AND column_name = 'factor_uso_nivel' AND udt_name <> 'usage_level_enum'
        ) THEN
            ALTER TABLE equipments ALTER COLUMN factor_uso_nivel TYPE usage_level_enum USING factor_uso_nivel::text::usage_level_enum;
        END IF;
        -- Mantener NULLABLE (el backend lo trata como opcional)
    END IF;
END$$;

-- 5) (Opcional) Defaults de timestamps si faltaran
-- Nota: No cambiamos aquí para evitar sobrescribir lógica de aplicación.
-- Ejemplo si se requiere:
-- ALTER TABLE equipments ALTER COLUMN created_at SET DEFAULT now();
-- ALTER TABLE equipments ALTER COLUMN updated_at SET DEFAULT now();
-- ALTER TABLE positions ALTER COLUMN created_at SET DEFAULT now();
-- ALTER TABLE positions ALTER COLUMN updated_at SET DEFAULT now();
-- ALTER TABLE departments ALTER COLUMN created_at SET DEFAULT now();
-- ALTER TABLE departments ALTER COLUMN updated_at SET DEFAULT now();

-- 6) Validaciones rápidas
-- SELECT column_name, udt_name FROM information_schema.columns WHERE table_name IN ('departments','positions','equipments') ORDER BY table_name, ordinal_position;
