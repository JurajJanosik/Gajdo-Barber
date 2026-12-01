
import { observeAuthState, logoutUser } from "./auth.js";

const API_URL = "http://127.0.0.1:8000";

const customerName = document.getElementById("customerName");
const profileName = document.getElementById("profileName");
const profileEmail = document.getElementById("profileEmail");
const profileAvatar = document.getElementById("profileAvatar");
const messageElement = document.getElementById("accountMessage");
const logoutButton = document.getElementById("logoutButton");

function showMessage(message) {
    if (!messageElement) return;

    messageElement.textContent = message;
    messageElement.classList.add("visible");
}

function hideMessage() {
    if (!messageElement) return;

    messageElement.textContent = "";
    messageElement.classList.remove("visible");
}

async function loadCustomerProfile(user) {
    hideMessage();

    // Najskôr zobrazíme údaje priamo z Firebase účtu.
    const name = user.displayName || "Zákazník";
    const email = user.email || "E-mail nie je dostupný";

    if (customerName) {
        customerName.textContent = name;
    }

    if (profileName) {
        profileName.textContent = name;
    }

    if (profileEmail) {
        profileEmail.textContent = email;
    }

    if (profileAvatar) {
        profileAvatar.textContent = name.charAt(0).toUpperCase();
    }

    // Následne načítame aktuálne údaje z Firestore.
    try {
        const token = await user.getIdToken();

        const response = await fetch(`${API_URL}/api/users/profile`, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error(`Chyba servera: ${response.status}`);
        }

        const profile = await response.json();

        const savedName = profile.name || name;
        const savedEmail = profile.email || email;

        if (customerName) {
            customerName.textContent = savedName;
        }

        if (profileName) {
            profileName.textContent = savedName;
        }

        if (profileEmail) {
            profileEmail.textContent = savedEmail;
        }

        if (profileAvatar) {
            profileAvatar.textContent = savedName.charAt(0).toUpperCase();
        }

    } catch (error) {
        console.error("Chyba načítania profilu:", error);
        showMessage("Nepodarilo sa načítať údaje z Firestore. Zobrazujú sa údaje z Firebase účtu.");
    }
}

// Kontrola prihlásenia.
observeAuthState(async (user) => {
    if (!user) {
        window.location.href = "login.html";
        return;
    }

    await loadCustomerProfile(user);
});

// Odhlásenie.
if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        try {
            await logoutUser();
            window.location.href = "login.html";
        } catch (error) {
            console.error("Chyba odhlasovania:", error);
            showMessage("Odhlásenie sa nepodarilo. Skús to znova.");
        }
    });
}
