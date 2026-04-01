"""API package.

Este paquete no realiza importaciones laterales para evitar ciclos.
Usar routers específicos desde subpaquetes, por ejemplo:
    from app.api.inventory.departments import router
"""

__all__: list[str] = []