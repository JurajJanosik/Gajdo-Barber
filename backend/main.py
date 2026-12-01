
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from firebase_service import db, verify_firebase_token
from routers.services import router as services_router
from routers.profiles import router as profiles_router
from routers.bookings import router as bookings_router

app = FastAPI(
    title="GAJDO BARBER API",
    description="Backend rezervačného systému GAJDO BARBER",
    version="1.0.0",
)
app.include_router(services_router)
app.include_router(profiles_router)
app.include_router(bookings_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "http://127.0.0.1:5501",
        "http://localhost:5501",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer(auto_error=False)


@app.get("/")
async def home():
    return {
        "message": "GAJDO BARBER API funguje."
    }


@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "service": "GAJDO BARBER API",
        "version": "1.0.0",
    }


@app.get("/api/firebase-check")
async def firebase_check():
    try:
        # Overíme spojenie s Firestore
        db.collection("_system").limit(1).get()

        return {
            "status": "connected",
            "database": "Firestore",
            "project": "gajdo-barber",
        }

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail="Nepodarilo sa pripojiť k Firestore."
        )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Používateľ nie je prihlásený."
        )

    try:
        user = verify_firebase_token(credentials.credentials)
        return user

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Neplatný alebo expirovaný prihlasovací token."
        )


@app.get("/api/me")
async def current_user(user=Depends(get_current_user)):
    return {
        "uid": user["uid"],
        "email": user.get("email"),
        "email_verified": user.get("email_verified", False),
    }
