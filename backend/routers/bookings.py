
from datetime import datetime
from zoneinfo import ZoneInfo
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from firebase_admin import firestore

from firebase_service import db, verify_firebase_token


router = APIRouter(prefix="/api/bookings", tags=["Bookings"])

security = HTTPBearer(auto_error=False)

TIMEZONE = ZoneInfo("Europe/Bratislava")


# ==========================================
# OTVÁRACIE HODINY
# ==========================================

def get_opening_hours(date):
    """
    Pondelok - piatok: 09:00 - 18:00
    Sobota: 09:00 - 13:00
    Nedeľa: zatvorené
    """

    weekday = date.weekday()

    if weekday <= 4:
        return 9, 18

    if weekday == 5:
        return 9, 13

    return None


def get_day_slots(date):
    opening = get_opening_hours(date)

    if opening is None:
        return []

    start, end = opening

    return [
        f"{hour:02d}:00"
        for hour in range(start, end)
    ]


def validate_date_time(date_string, time_string):
    try:
        date = datetime.strptime(
            date_string,
            "%Y-%m-%d"
        ).date()

        time = datetime.strptime(
            time_string,
            "%H:%M"
        ).time()

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Neplatný dátum alebo čas."
        )

    if time.minute != 0:
        raise HTTPException(
            status_code=400,
            detail="Rezervácie sú možné iba na celé hodiny."
        )

    if time_string not in get_day_slots(date):
        raise HTTPException(
            status_code=400,
            detail="Vybraný čas je mimo otváracích hodín."
        )

    booking_datetime = datetime.combine(
        date,
        time,
        tzinfo=TIMEZONE
    )

    if booking_datetime <= datetime.now(TIMEZONE):
        raise HTTPException(
            status_code=400,
            detail="Nie je možné rezervovať termín v minulosti."
        )

    return date


def get_slot_ref(date_string, time_string):
    slot_id = f"{date_string}_{time_string.replace(':', '')}"

    return db.collection("calendar_slots").document(slot_id)


# ==========================================
# OVERENIE POUŽÍVATEĽA
# ==========================================

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Musíš byť prihlásený."
        )

    try:
        return verify_firebase_token(
            credentials.credentials
        )

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Neplatný alebo expirovaný token."
        )


async def get_admin_user(
    user=Depends(get_current_user)
):
    if user.get("admin") is not True:
        raise HTTPException(
            status_code=403,
            detail="Na túto operáciu nemáš administrátorské oprávnenie."
        )

    return user


# ==========================================
# DÁTOVÉ MODELY
# ==========================================

class BookingCreate(BaseModel):
    service_id: str = Field(min_length=1)
    date: str
    time: str


class BlockRequest(BaseModel):
    date: str
    start_time: Optional[str] = None
    hours: Optional[int] = Field(default=None, ge=1, le=9)
    all_day: bool = False
    reason: Optional[str] = None


# ==========================================
# VEREJNÁ DOSTUPNOSŤ TERMÍNOV
# ==========================================

@router.get("/availability")
async def get_availability(
    date: str = Query(...)
):
    try:
        try:
            selected_date = datetime.strptime(
                date,
                "%Y-%m-%d"
            ).date()
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="Neplatný dátum."
            )

        times = get_day_slots(selected_date)

        result = []

        for time in times:
            slot_ref = get_slot_ref(date, time)
            snapshot = slot_ref.get()

            result.append({
                "time": time,
                "available": not snapshot.exists,
            })

        return {
            "date": date,
            "closed": len(times) == 0,
            "slots": result,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Chyba dostupnosti:", error)

        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa načítať dostupnosť."
        )


# ==========================================
# VYTVORENIE REZERVÁCIE
# ==========================================

@router.post("/")
async def create_booking(
    booking: BookingCreate,
    user=Depends(get_current_user)
):
    try:
        uid = user["uid"]
        email = user.get("email")

        if not email:
            raise HTTPException(
                status_code=400,
                detail="Účet nemá priradený e-mail."
            )

        validate_date_time(
            booking.date,
            booking.time
        )

        service_ref = db.collection("services").document(
            booking.service_id
        )

        service_snapshot = service_ref.get()

        if not service_snapshot.exists:
            raise HTTPException(
                status_code=404,
                detail="Vybraná služba neexistuje."
            )

        service = service_snapshot.to_dict()

        if not service.get("active", True):
            raise HTTPException(
                status_code=400,
                detail="Táto služba nie je dostupná."
            )

        slot_ref = get_slot_ref(
            booking.date,
            booking.time
        )

        booking_ref = db.collection("bookings").document()

        booking_data = {
            "uid": uid,
            "email": email,
            "customerName": user.get("name", ""),
            "serviceId": booking.service_id,
            "serviceName": service.get("name"),
            "price": service.get("price"),
            "date": booking.date,
            "time": booking.time,
            "status": "confirmed",
            "createdAt": datetime.now(TIMEZONE).isoformat(),
        }

        transaction = db.transaction()

        @firestore.transactional
        def reserve_slot(transaction):
            slot_snapshot = slot_ref.get(
                transaction=transaction
            )

            if slot_snapshot.exists:
                raise HTTPException(
                    status_code=409,
                    detail="Tento termín už nie je dostupný."
                )

            transaction.set(slot_ref, {
                "date": booking.date,
                "time": booking.time,
                "type": "booking",
                "bookingId": booking_ref.id,
                "uid": uid,
            })

            transaction.set(
                booking_ref,
                booking_data
            )

        reserve_slot(transaction)

        return {
            "status": "ok",
            "message": "Rezervácia bola vytvorená.",
            "booking_id": booking_ref.id,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Chyba vytvárania rezervácie:", error)

        raise HTTPException(
            status_code=500,
            detail="Rezerváciu sa nepodarilo vytvoriť."
        )


# ==========================================
# REZERVÁCIE ZÁKAZNÍKA
# ==========================================

@router.get("/my")
async def get_my_bookings(
    user=Depends(get_current_user)
):
    try:
        uid = user["uid"]

        bookings = (
            db.collection("bookings")
            .where("uid", "==", uid)
            .stream()
        )

        result = []

        for booking in bookings:
            data = booking.to_dict()

            result.append({
                "id": booking.id,
                "serviceName": data.get("serviceName"),
                "price": data.get("price"),
                "date": data.get("date"),
                "time": data.get("time"),
                "status": data.get("status"),
            })

        result.sort(
            key=lambda item: (
                item.get("date") or "",
                item.get("time") or ""
            )
        )

        return result

    except Exception as error:
        print("Chyba načítania rezervácií:", error)

        raise HTTPException(
            status_code=500,
            detail="Nepodarilo sa načítať rezervácie."
        )


# ==========================================
# ZRUŠENIE VLASTNEJ REZERVÁCIE
# ==========================================

@router.delete("/{booking_id}")
async def cancel_booking(
    booking_id: str,
    user=Depends(get_current_user)
):
    try:
        booking_ref = db.collection("bookings").document(
            booking_id
        )

        transaction = db.transaction()

        @firestore.transactional
        def cancel_in_transaction(transaction):
            booking_snapshot = booking_ref.get(
                transaction=transaction
            )

            if not booking_snapshot.exists:
                raise HTTPException(
                    status_code=404,
                    detail="Rezervácia neexistuje."
                )

            data = booking_snapshot.to_dict()

            if data.get("uid") != user["uid"]:
                raise HTTPException(
                    status_code=403,
                    detail="Nemôžeš zrušiť cudziu rezerváciu."
                )

            if data.get("status") == "cancelled":
                raise HTTPException(
                    status_code=400,
                    detail="Rezervácia už bola zrušená."
                )

            slot_ref = get_slot_ref(
                data["date"],
                data["time"]
            )

            slot_snapshot = slot_ref.get(
                transaction=transaction
            )

            transaction.update(
                booking_ref,
                {"status": "cancelled"}
            )

            if (
                slot_snapshot.exists
                and slot_snapshot.to_dict().get("bookingId") == booking_id
            ):
                transaction.delete(slot_ref)

        cancel_in_transaction(transaction)

        return {
            "status": "ok",
            "message": "Rezervácia bola zrušená."
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Chyba rušenia rezervácie:", error)

        raise HTTPException(
            status_code=500,
            detail="Rezerváciu sa nepodarilo zrušiť."
        )


# ==========================================
# BARBER – BLOKOVANIE TERMÍNOV
# ==========================================

def get_requested_slots(request: BlockRequest):
    try:
        selected_date = datetime.strptime(
            request.date,
            "%Y-%m-%d"
        ).date()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Neplatný dátum."
        )

    if request.all_day:
        times = get_day_slots(selected_date)

    else:
        if not request.start_time or not request.hours:
            raise HTTPException(
                status_code=400,
                detail="Zadaj začiatok a počet hodín."
            )

        if request.start_time not in get_day_slots(selected_date):
            raise HTTPException(
                status_code=400,
                detail="Neplatný začiatok blokovania."
            )

        start_hour = int(request.start_time[:2])

        times = [
            f"{hour:02d}:00"
            for hour in range(
                start_hour,
                start_hour + request.hours
            )
        ]

        opening_slots = get_day_slots(selected_date)

        if any(time not in opening_slots for time in times):
            raise HTTPException(
                status_code=400,
                detail="Blokovanie presahuje otváracie hodiny."
            )

    if not times:
        raise HTTPException(
            status_code=400,
            detail="V tento deň nie sú otváracie hodiny."
        )

    return times


@router.post("/admin/block")
async def block_calendar_slots(
    request: BlockRequest,
    user=Depends(get_admin_user)
):
    times = get_requested_slots(request)

    refs = [
        get_slot_ref(request.date, time)
        for time in times
    ]

    transaction = db.transaction()

    @firestore.transactional
    def block_in_transaction(transaction):
        snapshots = [
            ref.get(transaction=transaction)
            for ref in refs
        ]

        if any(snapshot.exists for snapshot in snapshots):
            raise HTTPException(
                status_code=409,
                detail="Niektorý z vybraných termínov je už obsadený."
            )

        for ref, time in zip(refs, times):
            transaction.set(ref, {
                "date": request.date,
                "time": time,
                "type": "blocked",
                "reason": request.reason or "Nedostupný termín",
                "blockedBy": user["uid"],
            })

    try:
        block_in_transaction(transaction)

        return {
            "status": "ok",
            "message": "Termíny boli zablokované.",
            "date": request.date,
            "times": times,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Chyba blokovania:", error)

        raise HTTPException(
            status_code=500,
            detail="Termíny sa nepodarilo zablokovať."
        )


# ==========================================
# BARBER – ODBLOKOVANIE TERMÍNOV
# ==========================================

@router.post("/admin/unblock")
async def unblock_calendar_slots(
    request: BlockRequest,
    user=Depends(get_admin_user)
):
    times = get_requested_slots(request)

    refs = [
        get_slot_ref(request.date, time)
        for time in times
    ]

    transaction = db.transaction()

    @firestore.transactional
    def unblock_in_transaction(transaction):
        snapshots = [
            ref.get(transaction=transaction)
            for ref in refs
        ]

        for ref, snapshot in zip(refs, snapshots):
            if (
                snapshot.exists
                and snapshot.to_dict().get("type") == "blocked"
            ):
                transaction.delete(ref)

    try:
        unblock_in_transaction(transaction)

        return {
            "status": "ok",
            "message": "Manuálne blokovania boli odstránené.",
            "date": request.date,
            "times": times,
        }

    except Exception as error:
        print("Chyba odblokovania:", error)

        raise HTTPException(
            status_code=500,
            detail="Termíny sa nepodarilo odblokovať."
        )

@router.get("/admin/calendar")
async def get_admin_calendar(
    date: str = Query(...),
    admin_user=Depends(get_admin_user)
):
    try:
        datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Neplatný dátum."
        )

    slots = []

    # Načítame obsadené a blokované hodiny.
    slot_docs = db.collection("calendar_slots").stream()

    for slot_doc in slot_docs:
        if not slot_doc.id.startswith(f"{date}_"):
            continue

        slot_data = slot_doc.to_dict() or {}

        # ID má formát YYYY-MM-DD_HH00.
        time_part = slot_doc.id.split("_", 1)[1]
        slot_time = f"{time_part[:2]}:{time_part[2:4]}"

        slot = {
            "time": slot_time,
            "type": slot_data.get("type"),
            "reason": slot_data.get("reason"),
            "bookingId": slot_data.get("bookingId"),
            "customerName": None,
            "email": None,
            "serviceName": None,
            "price": None
        }

        booking_id = slot_data.get("bookingId")

        if booking_id:
            booking_doc = db.collection("bookings").document(
                booking_id
            ).get()

            if booking_doc.exists:
                booking = booking_doc.to_dict() or {}

                slot["customerName"] = booking.get("customerName")
                slot["email"] = booking.get("email")
                slot["serviceName"] = booking.get("serviceName")
                slot["price"] = booking.get("price")

        slots.append(slot)

    slots.sort(key=lambda item: item["time"])

    return {
        "date": date,
        "slots": slots
    }