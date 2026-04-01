# Fórmulas de Cálculo

Este documento define las tres fórmulas usadas para calcular la prioridad: Actual, Hardware y Hardware + Negocio, junto con parámetros y definiciones clave.

## Parámetros (desde `.env`)

- PRIORIDAD_VIDA_UTIL_MAX_ANIOS = Vₐ (años)
- PRIORIDAD_PESO_CPU = α
- PRIORIDAD_PESO_DISCO = β
- PRIORIDAD_W_EDAD = wₑ
- PRIORIDAD_W_CPU = w_cpu
- PRIORIDAD_W_RAM = w_ram
- PRIORIDAD_W_STORAGE = w_sto
- PRIORIDAD_FACTOR_DEPARTAMENTO_LOW = F_depto_low
- PRIORIDAD_FACTOR_DEPARTAMENTO_MEDIUM = F_depto_med
- PRIORIDAD_FACTOR_DEPARTAMENTO_HIGH = F_depto_high
- PRIORIDAD_FACTOR_USO_LOW = F_uso_low
- PRIORIDAD_FACTOR_USO_MEDIUM = F_uso_med
- PRIORIDAD_FACTOR_USO_HIGH = F_uso_high
- PRIORIDAD_UMBRAL_REEMPLAZO = U
- ULTIMO_MANT_MAX_SEM = M_max (semanas)
- ULTIMO_MANT_FACTOR_MAX = M_fac_max

Valores vigentes sugeridos (a la fecha de edición):
- Vₐ = 6 → V = 72 meses
- α = 0.6, β = 0.4
- wₑ = 0.15, w_cpu = 0.25, w_ram = 0.30, w_sto = 0.20
- F_depto_high = 1.3, F_uso_high = 1.3
- U = 85

## Definiciones

- E = meses transcurridos desde la fecha de compra
- V = Vₐ × 12 = vida útil máxima en meses
- Base de edad normalizada (0–100):

  BC = min(100, 100 × E / V)

- Factores de negocio:

  F_depto ∈ {0.5, 1.0, 1.3},  F_uso ∈ {0.5, 1.0, 1.3}

- Factor por último mantenimiento (si existe un último mantenimiento válido):

  F_mant = 1 + min( Δsem / M_max, M_fac_max )

  Si no hay dato válido, se toma F_mant = 1.

- Riesgos de hardware (0–100, mayor es peor):
  - CPU_risk = _cpu_score_from_string(procesador)
  - RAM_risk = _ram_score_from_gb(ram_GB)
  - ST_risk = _storage_score(tipo_almacenamiento_primario, tipo_almacenamiento_secundario)

  Calibración actual relevante:
  - 16 GB → RAM_risk = 45
  - SSD → 45, NVMe → 25, HDD → 90

- Función clamp:

  clamp(x) = min(100, max(0, x))

- Mapeo de categoría:

  categoría(x) =
    Obsoleto si x ≥ U
    Por cambiar pronto si 50 ≤ x < U
    Óptimo si x < 50

## 1) Fórmula “Actual”

Usa edad como proxy para CPU y Disco, ponderado por α y β, y multiplicado por factores de negocio y mantenimiento.

- Puntuación base:

  S_base = α × BC + β × BC = (α + β) × BC

- Puntuación final:

  S_actual = clamp( S_base × F_depto × F_uso × F_mant )

- Categoría:

  cat_actual = categoría( S_actual )

## 2) Fórmula “Hardware”

Combina edad, CPU, RAM y almacenamiento con pesos específicos.

- Puntuación hardware pura:

  S_hw = clamp( wₑ × BC + w_cpu × CPU_risk + w_ram × RAM_risk + w_sto × ST_risk )

- Categoría:

  cat_hw = categoría( S_hw )

## 3) Fórmula “Hardware + Negocio”

Aplica los multiplicadores de negocio sobre la puntuación de hardware.

- Puntuación con negocio:

  S_hw_biz = clamp( S_hw × F_depto × F_uso )

- Categoría:

  cat_hw_biz = categoría( S_hw_biz )

## Notas

- Todos los puntajes se limitan al rango [0, 100] mediante clamp.
- En la vista "Actual", también se aplica (si hay dato) F_mant por último mantenimiento. En las vistas de "Hardware" y "Hardware + Negocio" no se aplica F_mant a S_hw; en Hardware + Negocio, sólo se multiplican F_depto y F_uso.
