
from firebase_service import db


SERVICES = [
    {
        "id": "pansky-strih",
        "name": "Pánsky strih",
        "description": "Klasika aj moderné strihy podľa tvojho štýlu.",
        "price": 18,
        "duration": 30,
        "active": True,
        "position": 1,
    },
    {
        "id": "uprava-brady",
        "name": "Úprava brady",
        "description": "Tvarovanie, kontúry a finálna úprava.",
        "price": 12,
        "duration": 20,
        "active": True,
        "position": 2,
    },
    {
        "id": "strih-brada",
        "name": "Strih + brada",
        "description": "Kompletný refresh od hlavy až po bradu.",
        "price": 27,
        "duration": 50,
        "active": True,
        "position": 3,
    },
]


def seed_services():
    for service in SERVICES:
        service_id = service["id"]

        db.collection("services").document(service_id).set(
            {
                key: value
                for key, value in service.items()
                if key != "id"
            },
            merge=True,
        )

        print(f"Uložená služba: {service['name']}")

    print("Všetky služby boli úspešne uložené.")


if __name__ == "__main__":
    seed_services()
