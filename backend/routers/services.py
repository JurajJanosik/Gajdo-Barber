from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

from firebase_service import db, verify_firebase_token

router = APIRouter(
    prefix="/api/services",
    tags=["Services"]
)

security = HTTPBearer(auto_error=False)


# -----------------------------------------
# ADMINISTRÁTORSKÉ OVERENIE
# -----------------------------------------

async def get_admin_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Používateľ nie je prihlásený."
        )

    try:
        user = verify_firebase_token(credentials.credentials)

        if user.get("admin") is not True:
            raise HTTPException(
                status_code=403,
                detail="Nemáte administrátorské oprávnenie."
            )

        return user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Neplatný alebo expirovaný prihlasovací token."
        )


# -----------------------------------------
# MODEL SLUŽBY
# -----------------------------------------

class ServiceData(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    price: float = Field(ge=0)
    duration: int = Field(ge=5, le=480)
    position: int = Field(default=0, ge=0)
    active: bool = True


# -----------------------------------------
# VEREJNÝ CENNÍK
# -----------------------------------------

@router.get("/")
async def get_services():
    try:
        services = db.collection("services").stream()

        result = []

        for service in services:
            data = service.to_dict()

            if not data.get("active", True):
                continue

            result.append({
                "id": service.id,
                "name": data.get("name"),
                "description": data.get("description"),
                "price": data.get("price"),
                "duration": data.get("duration"),
                "active": data.get("active", True),
                "position": data.get("position", 0),
            })

        result.sort(key=lambda item: item["position"])

        return result

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa načítať služby."
        )


# -----------------------------------------
# ADMINISTRÁCIA – VŠETKY SLUŽBY
# -----------------------------------------

@router.get("/admin/all")
async def get_all_services(
    user=Depends(get_admin_user)
):
    try:
        services = db.collection("services").stream()

        result = []

        for service in services:
            data = service.to_dict()

            result.append({
                "id": service.id,
                "name": data.get("name"),
                "description": data.get("description", ""),
                "price": data.get("price", 0),
                "duration": data.get("duration", 60),
                "active": data.get("active", True),
                "position": data.get("position", 0),
            })

        result.sort(key=lambda item: item["position"])

        return result

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa načítať služby."
        )


# -----------------------------------------
# ADMINISTRÁCIA – PRIDANIE SLUŽBY
# -----------------------------------------

@router.post("/")
async def create_service(
    service: ServiceData,
    user=Depends(get_admin_user)
):
    try:
        service_ref = db.collection("services").document()

        service_ref.set(service.model_dump())

        return {
            "status": "ok",
            "message": "Služba bola úspešne vytvorená.",
            "id": service_ref.id
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa vytvoriť službu."
        )


# -----------------------------------------
# ADMINISTRÁCIA – ÚPRAVA SLUŽBY
# -----------------------------------------

@router.put("/{service_id}")
async def update_service(
    service_id: str,
    service: ServiceData,
    user=Depends(get_admin_user)
):
    try:
        service_ref = db.collection("services").document(service_id)

        if not service_ref.get().exists:
            raise HTTPException(
                status_code=404,
                detail="Služba nebola nájdená."
            )

        service_ref.update(service.model_dump())

        return {
            "status": "ok",
            "message": "Služba bola úspešne upravená."
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa upraviť službu."
        )


# -----------------------------------------
# ADMINISTRÁCIA – DEFINITÍVNE ODSTRÁNENIE
# -----------------------------------------

@router.delete("/{service_id}")
async def delete_service(
    service_id: str,
    user=Depends(get_admin_user)
):
    try:
        service_ref = db.collection("services").document(service_id)
        service_snapshot = service_ref.get()

        if not service_snapshot.exists:
            raise HTTPException(
                status_code=404,
                detail="Služba nebola nájdená."
            )

        service_data = service_snapshot.to_dict()

        if service_data.get("active", True):
            raise HTTPException(
                status_code=400,
                detail="Aktívnu službu nie je možné odstrániť. Najskôr ju deaktivujte."
            )

        service_ref.delete()

        return {
            "status": "ok",
            "message": "Služba bola definitívne odstránená."
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa odstrániť službu."
        )
