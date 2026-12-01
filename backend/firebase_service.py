
import os
import firebase_admin
from firebase_admin import credentials, firestore, auth

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SERVICE_ACCOUNT_PATH = os.path.join(BASE_DIR, "serviceAccountKey.json")

if not firebase_admin._apps:
    credentials_certificate = credentials.Certificate(SERVICE_ACCOUNT_PATH)

    firebase_admin.initialize_app(
        credentials_certificate,
        {
            "projectId": "gajdo-barber"
        }
    )

db = firestore.client()


def verify_firebase_token(token: str):
    """
    Overí Firebase ID token používateľa.
    Vráti údaje o používateľovi alebo vyvolá chybu.
    """
    return auth.verify_id_token(token)
