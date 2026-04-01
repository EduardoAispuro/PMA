import unicodedata
import re
from typing import Dict, List

from sqlalchemy.orm import Session
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.models.user import User
from app.models.equipment import Equipment


def _normalize_name(s: str) -> str:
    if s is None:
        return ""
    s = str(s).strip().lower()
    s = "".join(ch for ch in unicodedata.normalize("NFD", s) if unicodedata.category(ch) != "Mn")
    s = re.sub(r"\s+", " ", s)
    return s


def main():
    engine = create_engine(settings.DATABASE_URL)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db: Session = SessionLocal()

    try:
        users: List[User] = db.query(User).order_by(User.created_at.asc()).all()
        groups: Dict[str, List[User]] = {}
        for u in users:
            key = _normalize_name(u.nombre)
            groups.setdefault(key, []).append(u)

        total_groups = len(groups)
        affected_groups = 0
        reassigned = 0
        deleted = 0

        for key, arr in groups.items():
            if len(arr) <= 1:
                continue
            affected_groups += 1
            # Keep the oldest (first) as canonical
            canonical = arr[0]
            duplicates = arr[1:]
            dup_ids = [d.id for d in duplicates]

            # Reassign equipments to canonical user
            eqs = db.query(Equipment).filter(Equipment.usuario_id.in_(dup_ids)).all()
            for e in eqs:
                e.usuario_id = canonical.id
                reassigned += 1

            # Delete duplicate users
            for d in duplicates:
                db.delete(d)
                deleted += 1

        db.commit()
        print({
            "total_groups": total_groups,
            "affected_groups": affected_groups,
            "equipments_reassigned": reassigned,
            "duplicate_users_deleted": deleted,
        })
    except Exception as e:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
