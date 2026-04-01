-- Backfill positions.nivel_uso from equipments.factor_uso_nivel using current assignments
-- Strategy:
-- 1) For each position with at least one equipment that has factor_uso_nivel not null,
--    compute the most representative nivel (by count). In ties, prefer 'high' > 'medium' > 'low'.
-- 2) Update positions.nivel_uso to that representative nivel.
-- 3) Leave positions without evidence unchanged.
--
-- Requirements:
-- - Enum type usage_level_enum with values ('low','medium','high') must exist.
-- - positions.nivel_uso is of type usage_level_enum.
-- - equipments.factor_uso_nivel is of type usage_level_enum or text compatible with cast.
--
-- Safe to run multiple times.

WITH evidence AS (
  SELECT 
    e.position_id,
    e.factor_uso_nivel::text AS nivel_text,
    COUNT(*) AS cnt
  FROM equipments e
  WHERE e.position_id IS NOT NULL
    AND e.factor_uso_nivel IS NOT NULL
  GROUP BY e.position_id, e.factor_uso_nivel
), ranked AS (
  SELECT 
    position_id,
    nivel_text,
    cnt,
    ROW_NUMBER() OVER (
      PARTITION BY position_id
      ORDER BY cnt DESC,
               CASE nivel_text
                 WHEN 'high' THEN 1
                 WHEN 'medium' THEN 2
                 WHEN 'low' THEN 3
                 ELSE 4
               END
    ) AS rn
  FROM evidence
), chosen AS (
  SELECT position_id, nivel_text
  FROM ranked
  WHERE rn = 1
)
UPDATE positions p
SET nivel_uso = chosen.nivel_text::usage_level_enum
FROM chosen
WHERE p.id = chosen.position_id
  AND (p.nivel_uso IS DISTINCT FROM chosen.nivel_text::usage_level_enum);

-- Report summary (self-contained; rebuilds evidence)
WITH evidence AS (
  SELECT 
    e.position_id,
    e.factor_uso_nivel::text AS nivel_text,
    COUNT(*) AS cnt
  FROM equipments e
  WHERE e.position_id IS NOT NULL
    AND e.factor_uso_nivel IS NOT NULL
  GROUP BY e.position_id, e.factor_uso_nivel
), ranked AS (
  SELECT 
    position_id,
    nivel_text,
    cnt,
    ROW_NUMBER() OVER (
      PARTITION BY position_id
      ORDER BY cnt DESC,
               CASE nivel_text
                 WHEN 'high' THEN 1
                 WHEN 'medium' THEN 2
                 WHEN 'low' THEN 3
                 ELSE 4
               END
    ) AS rn
  FROM evidence
), chosen AS (
  SELECT position_id, nivel_text
  FROM ranked
  WHERE rn = 1
), before AS (
  SELECT COUNT(*) AS total FROM positions
), affected AS (
  SELECT COUNT(*) AS updated
  FROM positions p
  JOIN chosen c ON p.id = c.position_id
  WHERE (p.nivel_uso IS DISTINCT FROM c.nivel_text::usage_level_enum)
)
SELECT 'positions_total' AS metric, total::text FROM before
UNION ALL
SELECT 'positions_with_evidence' AS metric, (SELECT COUNT(*) FROM chosen)::text
UNION ALL
SELECT 'positions_updated', updated::text FROM affected;
