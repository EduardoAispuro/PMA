-- Add departments.nivel_uso as usage_level_enum if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'departments' AND column_name = 'nivel_uso'
  ) THEN
    ALTER TABLE departments
      ADD COLUMN nivel_uso usage_level_enum DEFAULT 'medium'::usage_level_enum NOT NULL;
  END IF;
END $$;

-- Index (optional) to speed up joins/filters by nivel_uso
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind='i' AND c.relname='ix_departments_nivel_uso'
  ) THEN
    CREATE INDEX ix_departments_nivel_uso ON departments (nivel_uso);
  END IF;
END $$;
