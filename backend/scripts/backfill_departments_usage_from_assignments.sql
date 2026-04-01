-- Backfill departments.nivel_uso from current assignments
-- Priority of evidence sources (per department):
--   1) Equipments with factor_uso_nivel joined through their assigned position -> department
--   2) If no equipment evidence, use positions.nivel_uso of positions in that department
-- Choose the most representative (mode) by count; on ties prefer 'high' > 'medium' > 'low'
-- Safe and idempotent: updates only when the chosen value differs

-- 1) Evidence from equipments.factor_uso_nivel
WITH equip_evidence AS (
  SELECT 
    p.department_id AS dept_id,
    e.factor_uso_nivel::text AS nivel_text,
    COUNT(*) AS cnt
  FROM equipments e
  JOIN positions p ON p.id = e.position_id
  WHERE e.position_id IS NOT NULL
    AND e.factor_uso_nivel IS NOT NULL
  GROUP BY p.department_id, e.factor_uso_nivel
), equip_ranked AS (
  SELECT 
    dept_id,
    nivel_text,
    cnt,
    ROW_NUMBER() OVER (
      PARTITION BY dept_id
      ORDER BY cnt DESC,
               CASE nivel_text WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END
    ) AS rn
  FROM equip_evidence
), equip_chosen AS (
  SELECT dept_id, nivel_text
  FROM equip_ranked
  WHERE rn = 1
),
-- 2) Evidence from positions.nivel_uso only for departments without equipment evidence
pos_evidence AS (
  SELECT 
    p.department_id AS dept_id,
    p.nivel_uso::text AS nivel_text,
    COUNT(*) AS cnt
  FROM positions p
  WHERE p.department_id IS NOT NULL
    AND p.nivel_uso IS NOT NULL
  GROUP BY p.department_id, p.nivel_uso
), pos_ranked AS (
  SELECT 
    dept_id,
    nivel_text,
    cnt,
    ROW_NUMBER() OVER (
      PARTITION BY dept_id
      ORDER BY cnt DESC,
               CASE nivel_text WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END
    ) AS rn
  FROM pos_evidence
), pos_chosen AS (
  SELECT pr.dept_id, pr.nivel_text
  FROM pos_ranked pr
  LEFT JOIN equip_chosen ec ON ec.dept_id = pr.dept_id
  WHERE pr.rn = 1 AND ec.dept_id IS NULL
),
chosen AS (
  SELECT * FROM equip_chosen
  UNION ALL
  SELECT * FROM pos_chosen
)
UPDATE departments d
SET nivel_uso = c.nivel_text::usage_level_enum
FROM chosen c
WHERE d.id = c.dept_id
  AND (d.nivel_uso IS DISTINCT FROM c.nivel_text::usage_level_enum);

-- Summary (self-contained; rebuilds evidence to avoid CTE scope issues)
WITH equip_evidence AS (
  SELECT 
    p.department_id AS dept_id,
    e.factor_uso_nivel::text AS nivel_text,
    COUNT(*) AS cnt
  FROM equipments e
  JOIN positions p ON p.id = e.position_id
  WHERE e.position_id IS NOT NULL
    AND e.factor_uso_nivel IS NOT NULL
  GROUP BY p.department_id, e.factor_uso_nivel
), equip_ranked AS (
  SELECT 
    dept_id,
    nivel_text,
    cnt,
    ROW_NUMBER() OVER (
      PARTITION BY dept_id
      ORDER BY cnt DESC,
               CASE nivel_text WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END
    ) AS rn
  FROM equip_evidence
), equip_chosen AS (
  SELECT dept_id, nivel_text
  FROM equip_ranked
  WHERE rn = 1
), pos_evidence AS (
  SELECT 
    p.department_id AS dept_id,
    p.nivel_uso::text AS nivel_text,
    COUNT(*) AS cnt
  FROM positions p
  WHERE p.department_id IS NOT NULL
    AND p.nivel_uso IS NOT NULL
  GROUP BY p.department_id, p.nivel_uso
), pos_ranked AS (
  SELECT 
    dept_id,
    nivel_text,
    cnt,
    ROW_NUMBER() OVER (
      PARTITION BY dept_id
      ORDER BY cnt DESC,
               CASE nivel_text WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END
    ) AS rn
  FROM pos_evidence
), pos_chosen AS (
  SELECT pr.dept_id, pr.nivel_text
  FROM pos_ranked pr
  LEFT JOIN equip_chosen ec ON ec.dept_id = pr.dept_id
  WHERE pr.rn = 1 AND ec.dept_id IS NULL
), chosen AS (
  SELECT * FROM equip_chosen
  UNION ALL
  SELECT * FROM pos_chosen
), t AS (SELECT COUNT(*)::int AS total FROM departments),
   a AS (
     SELECT COUNT(*)::int AS updated
     FROM departments d
     JOIN chosen c ON c.dept_id = d.id
     WHERE (d.nivel_uso IS DISTINCT FROM c.nivel_text::usage_level_enum)
   )
SELECT 'departments_total' AS metric, total::text FROM t
UNION ALL
SELECT 'departments_with_evidence' AS metric, (SELECT COUNT(*) FROM chosen)::text
UNION ALL
SELECT 'departments_updated' AS metric, updated::text FROM a;
