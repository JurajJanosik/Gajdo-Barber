from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from firebase_admin import firestore

from firebase_service import db, verify_firebase_token

router = APIRouter(prefix="/api/users", tags=["Users"])

security = HTTPBearer(auto_error=False)


class ProfileData(BaseModel):
    name: str | None = None


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Používateľ nie je prihlásený."
        )

    try:
        return verify_firebase_token(credentials.credentials)
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Neplatný alebo expirovaný prihlasovací token."
        )


@router.post("/profile")
async def save_profile(
    profile: ProfileData,
    user=Depends(get_current_user)
):
    try:
        uid = user["uid"]
        email = user.get("email")

        if not email:
            raise HTTPException(
                status_code=400,
                detail="Používateľ nemá priradený e-mail."
            )

        profile_ref = db.collection("users").document(uid)
        existing_profile = profile_ref.get()

        name = (
            profile.name.strip()
            if profile.name and profile.name.strip()
            else user.get("name", "")
        )

        profile_data = {
            "uid": uid,
            "email": email,
            "name": name,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }

        if not existing_profile.exists:
            profile_data["createdAt"] = firestore.SERVER_TIMESTAMP

        profile_ref.set(profile_data, merge=True)

        return {
            "status": "ok",
            "message": "Zákaznícky profil bol uložený.",
            "uid": uid,
        }

    except HTTPException:
        raise
    except Exception as error:
        print("Chyba pri ukladaní profilu:", error)
        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa uložiť zákaznícky profil."
        )


@router.get("/profile")
async def get_profile(user=Depends(get_current_user)):
    try:
        uid = user["uid"]

        profile_ref = db.collection("users").document(uid)
        profile = profile_ref.get()

        if not profile.exists:
            raise HTTPException(
                status_code=404,
                detail="Profil sa nenašiel."
            )

        data = profile.to_dict()

        return {
            "uid": uid,
            "name": data.get("name", ""),
            "email": data.get("email", ""),
        }

    except HTTPException:
        raise
    except Exception as error:
        print("Chyba pri načítaní profilu:", error)
        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa načítať profil."
        )
