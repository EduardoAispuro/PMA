import sys
from pathlib import Path
from types import SimpleNamespace

# Ensure we can import 'app' package from backend/
sys.path.append(str(Path(__file__).resolve().parents[1]))  # adds 'backend/' to sys.path

import app.utils.turnos as turnos_util


class DummyDB:
    pass

def test_case(servicio_nombre: str, ultimo_numero: str | None, expected: str):
    # Patch/stub CRUD functions used inside generar_numero_turno
    turnos_util.crud_servicios.get_servicio = lambda db, sid: SimpleNamespace(nombre=servicio_nombre, activo=True)
    if ultimo_numero is None:
        turnos_util.crud_turnos.get_ultimo_turno_por_servicio = lambda db, sid: None
    else:
        turnos_util.crud_turnos.get_ultimo_turno_por_servicio = lambda db, sid: SimpleNamespace(numero=ultimo_numero)

    got = turnos_util.generar_numero_turno(servicio_id=1, db=DummyDB())
    status = "OK" if got == expected else f"FAIL (got {got!r})"
    print(f"{servicio_nombre!r} con último={ultimo_numero!r} -> esperado {expected!r}: {status}")
    assert got == expected, f"Esperado {expected}, obtenido {got}"


def main():
    # Multi-palabra: iniciales
    test_case("Servicio Social", None, "SS-001")
    test_case("Servicio Social", "SS-001", "SS-002")
    test_case("Servicio Comunitario", None, "SC-001")
    test_case("Servicio Comunitario", "SC-002", "SC-003")

    # Una sola palabra: primera letra
    test_case("Social", None, "S-001")

    print("\n✅ Todas las pruebas de prefijos pasaron correctamente.")


if __name__ == "__main__":
    main()
