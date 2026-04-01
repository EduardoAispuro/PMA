from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer
from app.core.security import verify_access_token

# Usar el esquema estándar de OAuth2 para obtener el token del header Authorization
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/usuarios/login")

# Obtiene el usuario actual
def get_current_user(request: Request):
    # Intentar primero en header
    auth_header = request.headers.get('authorization')
    token = None
    if auth_header and auth_header.lower().startswith('bearer '):
        token = auth_header[7:]
    if token:
        payload = verify_access_token(token)
        if payload:
            return payload
    # Si no hay token válido en header, intenta en cookie
    token_cookie = request.cookies.get('access_token')
    if not token_cookie:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido o ausente",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = verify_access_token(token_cookie)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido o ausente",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return payload
