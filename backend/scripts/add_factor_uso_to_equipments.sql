-- Agrega la columna factor_uso a la tabla equipments
ALTER TABLE IF EXISTS equipments
ADD COLUMN IF NOT EXISTS factor_uso DOUBLE PRECISION NULL;
