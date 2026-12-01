from firebase_admin import auth
from firebase_service import db

USER_UID = "6dLfdrvQNkSd1UhJrNZRkgwjaYt1"


def set_admin():
    user = auth.get_user(USER_UID)

    # Zachováme prípadné existujúce oprávnenia.
    claims = user.custom_claims or {}
    claims["admin"] = True

    auth.set_custom_user_claims(USER_UID, claims)

    print("Administrátorské oprávnenie bolo úspešne nastavené.")
    print(f"Účet: {user.email}")


if __name__ == "__main__":
    set_admin()