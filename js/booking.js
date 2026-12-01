import {
    registerUser,
    loginUser,
    loginWithGoogle,
    observeAuthState,
    getUserToken,
    getCurrentUser
} from "./auth.js";

// ==========================================
// KONFIGURÁCIA
// ==========================================

const API_URL = "http://127.0.0.1:8000";

let selectedService = null;
let selectedDate = "";
let selectedTime = "";
let currentUser = null;
let bookingCompleted = false;

const servicesList = document.querySelector("#servicesList");
const bookingDate = document.querySelector("#bookingDate");
const timeSlots = document.querySelector("#timeSlots");

const summaryService = document.querySelector("#summaryService");
const summaryDate = document.querySelector("#summaryDate");
const summaryTime = document.querySelector("#summaryTime");
const summaryPrice = document.querySelector("#summaryPrice");

const authForms = document.querySelector("#authForms");
const authUser = document.querySelector("#authUser");
const bookingMessage = document.querySelector("#bookingMessage");
const confirmBooking = document.querySelector("#confirmBooking");

// ==========================================
// POMOCNÉ FUNKCIE
// ==========================================

function getLocalDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatDate(dateString) {
    if (!dateString) return "Nevybraný";

    const [year, month, day] = dateString.split("-");

    return `${day}.${month}.${year}`;
}

function showMessage(message, type = "error") {
    bookingMessage.textContent = message;
    bookingMessage.className = `booking-message show ${type}`;
}

function hideMessage() {
    bookingMessage.textContent = "";
    bookingMessage.className = "booking-message";
}

async function apiRequest(url, options = {}) {
    const response = await fetch(`${API_URL}${url}`, options);

    let data;

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.detail || "Nastala chyba pri komunikácii so serverom."
        );
    }

    return data;
}

// ==========================================
// NAČÍTANIE SLUŽIEB
// ==========================================

async function loadServices() {
    servicesList.innerHTML = `
        <div class="loading-message">Načítavam služby...</div>
    `;

    try {
        const services = await apiRequest("/api/services/");

        if (!services.length) {
            servicesList.innerHTML = `
                <p class="empty-message">Momentálne nie sú dostupné žiadne služby.</p>
            `;
            return;
        }

        servicesList.innerHTML = "";

        services.forEach((service) => {
            const button = document.createElement("button");

            button.type = "button";
            button.className = "service-option";

            button.innerHTML = `
                <span>
                    <strong>${escapeHTML(service.name)}</strong>
                    <small>${Number(service.duration) || 0} minút</small>
                </span>
                <span class="service-price">${Number(service.price)} €</span>
            `;

            button.addEventListener("click", () => {
                selectService(service, button);
            });

            servicesList.appendChild(button);
        });

    } catch (error) {
        servicesList.innerHTML = `
            <p class="empty-message">
                ${escapeHTML(error.message)}
                <br>Skontrolujte, či je spustený backend.
            </p>
        `;
    }
}

function selectService(service, button) {
    selectedService = service;

    document.querySelectorAll(".service-option").forEach((item) => {
        item.classList.remove("active");
    });

    button.classList.add("active");

    summaryService.textContent = service.name;
    summaryPrice.textContent = `${Number(service.price)} €`;

    updateConfirmButton();
}

// ==========================================
// BEZPEČNÉ VYPISOVANIE TEXTU
// ==========================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

// ==========================================
// DÁTUM
// ==========================================

function initializeDatePicker() {
    const today = getLocalDate();

    bookingDate.min = today;
    bookingDate.value = today;

    selectedDate = today;
    summaryDate.textContent = formatDate(today);

    loadAvailability(today);
}

bookingDate.addEventListener("change", () => {
    selectedDate = bookingDate.value;
    selectedTime = "";

    summaryDate.textContent = formatDate(selectedDate);
    summaryTime.textContent = "Nevybraný";

    hideMessage();
    updateConfirmButton();

    if (selectedDate) {
        loadAvailability(selectedDate);
    }
});

// ==========================================
// DOSTUPNOSŤ TERMÍNOV
// ==========================================

async function loadAvailability(date) {
    timeSlots.innerHTML = `
        <p class="loading-message">Načítavam dostupné termíny...</p>
    `;

    try {
        const data = await apiRequest(
            `/api/bookings/availability?date=${encodeURIComponent(date)}`
        );

        timeSlots.innerHTML = "";

        if (data.closed || !data.slots.length) {
            timeSlots.innerHTML = `
                <p class="empty-message">
                    V tento deň je barber zatvorený.
                </p>
            `;
            return;
        }

        data.slots.forEach((slot) => {
            const button = document.createElement("button");

            button.type = "button";
            button.className = "time-slot";
            button.textContent = slot.time;

            const isPast = isPastTime(date, slot.time);

            if (!slot.available || isPast) {
                button.disabled = true;
                button.title = "Tento termín nie je dostupný.";
            } else {
                button.addEventListener("click", () => {
                    selectTime(slot.time, button);
                });
            }

            timeSlots.appendChild(button);
        });

    } catch (error) {
        timeSlots.innerHTML = `
            <p class="empty-message">
                ${escapeHTML(error.message)}
                <br>Nepodarilo sa načítať termíny.
            </p>
        `;
    }
}

function isPastTime(date, time) {
    const selectedDateTime = new Date(`${date}T${time}:00`);
    return selectedDateTime <= new Date();
}

function selectTime(time, button) {
    selectedTime = time;

    document.querySelectorAll(".time-slot").forEach((item) => {
        item.classList.remove("active");
    });

    button.classList.add("active");

    summaryTime.textContent = time;

    hideMessage();
    updateConfirmButton();
}

// ==========================================
// PRIHLÁSENIE A REGISTRÁCIA
// ==========================================

document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
        const selectedTab = tab.dataset.authTab;

        document.querySelectorAll(".auth-tab").forEach((item) => {
            item.classList.remove("active");
        });

        tab.classList.add("active");

        document.querySelector("#loginForm").hidden =
            selectedTab !== "login";

        document.querySelector("#registerForm").hidden =
            selectedTab !== "register";

        hideMessage();
    });
});

// PRIHLÁSENIE E-MAILOM

document.querySelector("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.querySelector("#loginEmail").value.trim();
    const password = document.querySelector("#loginPassword").value;

    const button = event.currentTarget.querySelector("button");

    button.disabled = true;
    button.textContent = "PRIHLASUJEM...";

    try {
        await loginUser(email, password);
        showMessage("Prihlásenie bolo úspešné.", "success");
    } catch (error) {
        showMessage(error.message || "Nepodarilo sa prihlásiť.");
    } finally {
        button.disabled = false;
        button.textContent = "PRIHLÁSIŤ SA";
    }
});

// REGISTRÁCIA

document.querySelector("#registerForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.querySelector("#registerName").value.trim();
    const email = document.querySelector("#registerEmail").value.trim();
    const password = document.querySelector("#registerPassword").value;

    const button = event.currentTarget.querySelector("button");

    button.disabled = true;
    button.textContent = "VYTVÁRAM ÚČET...";

    try {
        await registerUser(name, email, password);
        showMessage("Účet bol úspešne vytvorený.", "success");
    } catch (error) {
        showMessage(error.message || "Registrácia sa nepodarila.");
    } finally {
        button.disabled = false;
        button.textContent = "VYTVORIŤ ÚČET";
    }
});

// PRIHLÁSENIE CEZ GOOGLE

document.querySelector("#googleLogin").addEventListener("click", async () => {
    const button = document.querySelector("#googleLogin");

    button.disabled = true;
    button.textContent = "OTVÁRAM GOOGLE...";

    try {
        await loginWithGoogle();
        showMessage("Prihlásenie cez Google bolo úspešné.", "success");
    } catch (error) {
        showMessage(error.message || "Google prihlásenie sa nepodarilo.");
    } finally {
        button.disabled = false;
        button.innerHTML = `
            <span class="google-icon">G</span>
            Pokračovať cez Google
        `;
    }
});

// ==========================================
// SLEDOVANIE PRIHLÁSENÉHO POUŽÍVATEĽA
// ==========================================

observeAuthState((user) => {
    currentUser = user;

    if (user) {
        const displayName = user.displayName || user.email;

        authUser.hidden = false;
        authUser.textContent = `Prihlásený používateľ: ${displayName}`;

        authForms.hidden = true;
    } else {
        authUser.hidden = true;
        authForms.hidden = false;
    }

    updateConfirmButton();
});

// ==========================================
// AKTIVÁCIA TLAČIDLA REZERVÁCIE
// ==========================================

function updateConfirmButton() {
    const user = getCurrentUser();

    confirmBooking.disabled = !(
        selectedService &&
        selectedDate &&
        selectedTime &&
        user &&
        !bookingCompleted
    );
}

// ==========================================
// POTVRDENIE REZERVÁCIE
// ==========================================

confirmBooking.addEventListener("click", async () => {
    const user = getCurrentUser();

    if (!user) {
        showMessage("Pred rezerváciou sa musíš prihlásiť.");
        return;
    }

    if (!selectedService || !selectedDate || !selectedTime) {
        showMessage("Najskôr vyber službu, dátum a čas.");
        return;
    }

    confirmBooking.disabled = true;
    confirmBooking.innerHTML = "SPRACÚVAM REZERVÁCIU...";

    hideMessage();

    try {
        const token = await getUserToken();

        const result = await apiRequest("/api/bookings/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({
                service_id: selectedService.id,
                date: selectedDate,
                time: selectedTime
            })
        });

        bookingCompleted = true;

        showMessage(
            "Rezervácia bola úspešne vytvorená! Tešíme sa na tvoju návštevu.",
            "success"
        );

        confirmBooking.innerHTML = "REZERVÁCIA POTVRDENÁ ✓";

        await loadAvailability(selectedDate);

    } catch (error) {
        showMessage(error.message || "Rezerváciu sa nepodarilo vytvoriť.");

        confirmBooking.innerHTML = `
            POTVRDIŤ REZERVÁCIU
            <span>↗</span>
        `;

        updateConfirmButton();
    }
});

// ==========================================
// SPUSTENIE STRÁNKY
// ==========================================

loadServices();
initializeDatePicker();
updateConfirmButton();
