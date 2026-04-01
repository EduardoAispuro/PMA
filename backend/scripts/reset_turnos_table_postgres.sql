-- Reinicializa la tabla turnos para PostgreSQL
-- ADVERTENCIA: esto BORRA la tabla y todos sus datos.

BEGIN;

-- Eliminar la tabla si existe (incluye FKs dependientes)
DROP TABLE IF EXISTS public.turnos CASCADE;

-- Crear tabla con el nuevo esquema
CREATE TABLE public.turnos (
    id                 SERIAL PRIMARY KEY,
    numero             VARCHAR NOT NULL,
    nombre             VARCHAR NOT NULL,
    email              VARCHAR NOT NULL,
    servicio_id        INTEGER NOT NULL REFERENCES public.servicios(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    estado             VARCHAR NOT NULL DEFAULT 'en_espera',
    fecha_creacion     TIMESTAMPTZ DEFAULT NOW(),
    casilla_id         INTEGER NULL REFERENCES public.casillas(id) ON UPDATE CASCADE ON DELETE SET NULL,
    descripcion        VARCHAR NULL,
    usuario_atendio_id INTEGER NULL REFERENCES public.usuarios(id) ON UPDATE CASCADE ON DELETE SET NULL,
    fecha_atencion     TIMESTAMP NULL,

    -- Nuevos campos
    cuatrimestre       INTEGER NOT NULL,
    modalidad          VARCHAR NOT NULL,
    matricula          VARCHAR(12) NULL,

    -- Reglas de negocio como constraints
    CONSTRAINT turno_cuatrimestre_chk CHECK (cuatrimestre BETWEEN 1 AND 12),
    CONSTRAINT turno_modalidad_chk CHECK (
        modalidad IN (
            'Escolarizado',
            'Semi-presencial',
            'Ejecutiva Miércoles',
            'Ejecutiva Jueves',
            'Ejecutiva Viernes',
            'Ejecutiva Sabatina',
            'Ejecutiva Dominical'
        )
    ),
    CONSTRAINT turno_matricula_chk CHECK (
        matricula IS NULL OR matricula ~ '^[A-Za-z0-9]{1,12}$'
    )
);

-- Índices útiles
CREATE INDEX IF NOT EXISTS ix_turnos_estado ON public.turnos(estado);
CREATE INDEX IF NOT EXISTS ix_turnos_servicio_id ON public.turnos(servicio_id);
CREATE INDEX IF NOT EXISTS ix_turnos_fecha_creacion ON public.turnos(fecha_creacion);

COMMIT;
