from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.orm import Session
from typing import List, Optional
import tempfile
import os
import pandas as pd
from uuid import UUID
import unicodedata
import re

from app.db.session import get_db
from app.models.user import User as UserModel
from app.schemas.user import User as UserSchema, UserCreate, UserUpdate

router = APIRouter(prefix="/usuarios", tags=["Usuarios"])


@router.get("/", response_model=List[UserSchema])
def list_users(db: Session = Depends(get_db)):
    return db.query(UserModel).order_by(UserModel.created_at.desc()).all()


@router.get("/{user_id}", response_model=UserSchema)
def get_user(user_id: UUID, db: Session = Depends(get_db)):
    u = db.query(UserModel).get(user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return u


@router.post("/", response_model=UserSchema, status_code=status.HTTP_201_CREATED)
def create_user(payload: UserCreate, db: Session = Depends(get_db)):
    u = UserModel(**payload.model_dump(exclude_none=True))
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


@router.put("/{user_id}", response_model=UserSchema)
def update_user(user_id: UUID, payload: UserUpdate, db: Session = Depends(get_db)):
    u = db.query(UserModel).get(user_id)
    if not u:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(u, field, value)
    db.commit()
    db.refresh(u)
    return u


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: UUID, db: Session = Depends(get_db)):
    u = db.query(UserModel).get(user_id)
    if not u:
        return
    db.delete(u)
    db.commit()


@router.post("/import", status_code=status.HTTP_200_OK)
async def import_users(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Importa usuarios desde un archivo Excel.

    Requisitos mínimos de columnas:
    - usuario_nombre (obligatoria). Alias aceptados: 'usuario', 'nombre', 'user'.
    - usuario_id (opcional, se ignora si viene vacía).

    Evita duplicados por nombre (case-insensitive).
    """
    if not file.filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Solo se permiten archivos Excel (.xlsx, .xls)")

    with tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx") as tmp_file:
        content = await file.read()
        tmp_file.write(content)
        tmp_path = tmp_file.name

    total_rows = 0
    created_count = 0
    skipped_existing = 0
    failed_count = 0
    errors: List[dict] = []

    def _normalize_name(s: str) -> str:
        if s is None:
            return ""
        s = str(s).strip().lower()
        # quitar acentos
        s = ''.join(ch for ch in unicodedata.normalize('NFD', s) if unicodedata.category(ch) != 'Mn')
        # colapsar espacios
        s = re.sub(r"\s+", " ", s)
        return s

    try:
        df = pd.read_excel(tmp_path, sheet_name=0)
        if df is None:
            raise HTTPException(status_code=400, detail="No se pudo leer el Excel")
        # Normalizar headers
        df.columns = df.columns.str.strip().str.lower()
        total_rows = len(df)

        # Resolver columnas
        name_col: Optional[str] = None
        for c in ["usuario_nombre", "usuario", "nombre", "user"]:
            if c in df.columns:
                name_col = c
                break
        if not name_col:
            raise HTTPException(status_code=400, detail="Falta columna 'usuario_nombre' (o alias: usuario, nombre, user)")

        # Construir set de nombres normalizados existentes en BD (para dedupe robusto)
        existing_names_norm = set(
            _normalize_name(row[0])
            for row in db.query(UserModel.nombre).all()
            if row and row[0]
        )

        # Iterar filas
        for idx, row in df.iterrows():
            try:
                raw_name = row.get(name_col)
                nombre = str(raw_name).strip() if pd.notna(raw_name) else ""
                if not nombre:
                    failed_count += 1
                    errors.append({"row": int(idx) + 2, "error": "usuario_nombre vacío"})
                    continue

                name_norm = _normalize_name(nombre)

                # Dedupe por nombre normalizado, primero contra set (BD + ya agregados en esta corrida)
                if name_norm in existing_names_norm:
                    skipped_existing += 1
                    continue

                u = UserModel(nombre=nombre, activo=True)
                db.add(u)
                # mantener set actualizado para evitar duplicados dentro del mismo Excel
                existing_names_norm.add(name_norm)
                created_count += 1
            except Exception as e:
                failed_count += 1
                errors.append({"row": int(idx) + 2, "error": str(e)})

        db.commit()

        return {
            "success": failed_count == 0,
            "total_rows": int(total_rows),
            "created": int(created_count),
            "skipped_existing": int(skipped_existing),
            "failed": int(failed_count),
            "errors": errors,
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
