import {
    observeAuthState,
    logoutUser
} from "./auth.js";

const API_URL = "http://127.0.0.1:8000";

const calendarDate = document.getElementById("calendarDate");
const calendarContainer = document.getElementById("calendarContainer");
const calendarMessage = document.getElementById("calendarMessage");
const reservationsContainer = document.getElementById("reservationsContainer");

const todayBookingsElement = document.getElementById("todayBookings");
const freeSlotsElement = document.getElementById("freeSlots");
const blockedSlotsElement = document.getElementById("blockedSlots");

const serviceForm = document.getElementById("serviceForm");
const serviceIdInput = document.getElementById("serviceId");
const serviceNameInput = document.getElementById("serviceName");
const servicePriceInput = document.getElementById("servicePrice");
const serviceDurationInput = document.getElementById("serviceDuration");
const serviceDescriptionInput = document.getElementById("serviceDescription");
const servicesContainer = document.getElementById("servicesContainer");
const serviceMessage = document.getElementById("serviceMessage");
const serviceFormTitle = document.getElementById("serviceFormTitle");
const saveServiceButton = document.getElementById("saveServiceButton");
const cancelServiceEditButton = document.getElementById("cancelServiceEdit");
const servicesCount = document.getElementById("servicesCount");

let currentUser = null;
let currentToken = null;
let services = [];

function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function showMessage(message, isError = false) {
    calendarMessage.textContent = message;
    calendarMessage.style.color = isError ? "#d7837d" : "#929087";
}

function showServiceMessage(message, isError = false) {
    serviceMessage.textContent = message;
    serviceMessage.style.color = isError ? "#d7837d" : "#83b99a";
}

async function getApiData(url, token = null) {
    const headers = {};

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${url}`, { headers });

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.detail || "Nepodarilo sa načítať údaje.");
    }

    return response.json();
}

async function sendAdminRequest(endpoint, method, data) {
    if (!currentUser) {
        throw new Error("Nie ste prihlásený.");
    }

    currentToken = await currentUser.getIdToken();

    const options = {
        method,
        headers: {
            "Authorization": `Bearer ${currentToken}`
        }
    };

    if (data !== undefined) {
        options.headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(data);
    }

    const response = await fetch(`${API_URL}${endpoint}`, options);
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(result.detail || "Operácia sa nepodarila.");
    }

    return result;
}

async function postAdminAction(endpoint, data) {
    return sendAdminRequest(endpoint, "POST", data);
}

/* ==============================
   KALENDÁR
============================== */

async function loadCalendar() {
    const date = calendarDate.value;

    if (!date || !currentToken) return;

    calendarContainer.innerHTML = `
        <div class="calendar-empty">Načítavam kalendár...</div>
    `;

    try {
        const [availability, adminCalendar] = await Promise.all([
            getApiData(
                `/api/bookings/availability?date=${encodeURIComponent(date)}`
            ),
            getApiData(
                `/api/bookings/admin/calendar?date=${encodeURIComponent(date)}`,
                currentToken
            )
        ]);

        renderCalendar(availability, adminCalendar);
        showMessage("Kalendár bol úspešne aktualizovaný.");

    } catch (error) {
        console.error(error);

        calendarContainer.innerHTML = `
            <div class="calendar-empty">
                Nepodarilo sa načítať kalendár.
            </div>
        `;

        showMessage(error.message, true);
    }
}

function renderCalendar(availability, adminCalendar) {
    if (availability.closed) {
        calendarContainer.innerHTML = `
            <div class="calendar-empty">
                V tento deň má barber zatvorené.
            </div>
        `;

        reservationsContainer.innerHTML = `
            <div class="calendar-empty">
                Na tento deň nie sú dostupné žiadne rezervácie.
            </div>
        `;

        updateStatistics(0, 0, 0);
        return;
    }

    const occupiedSlots = new Map(
        adminCalendar.slots.map(slot => [slot.time, slot])
    );

    let freeCount = 0;
    let bookedCount = 0;
    let blockedCount = 0;

    const calendarHTML = availability.slots.map(slot => {
        const occupied = occupiedSlots.get(slot.time);

        let type = "available";
        let status = "Voľný termín";
        let details = "Termín je dostupný.";
        let action = "";

        if (occupied?.type === "booking") {
            type = "booked";
            status = "Rezervované";
            details = occupied.customerName || "Zákazník";
            bookedCount++;

        } else if (occupied?.type === "blocked") {
            type = "blocked";
            status = "Blokované";
            details = occupied.reason || "Nedostupnosť barbera";
            blockedCount++;

            action = `
                <button
                    class="slot-action unblock-action"
                    data-action="unblock"
                    data-time="${escapeHTML(slot.time)}">
                    Uvoľniť hodinu
                </button>
            `;

        } else if (slot.available) {
            freeCount++;

            action = `
                <button
                    class="slot-action block-action"
                    data-action="block"
                    data-time="${escapeHTML(slot.time)}">
                    Zablokovať hodinu
                </button>
            `;

        } else {
            type = "booked";
            status = "Obsadené";
            details = "Termín nie je dostupný.";
            bookedCount++;
        }

        return `
            <article class="calendar-slot ${type}">
                <div>
                    <div class="slot-time">${escapeHTML(slot.time)}</div>
                    <div class="slot-status">${escapeHTML(status)}</div>
                </div>

                <div class="slot-status">${escapeHTML(details)}</div>

                ${action}
            </article>
        `;
    }).join("");

    calendarContainer.innerHTML = calendarHTML || `
        <div class="calendar-empty">
            Na tento deň nie sú dostupné žiadne termíny.
        </div>
    `;

    updateStatistics(bookedCount, freeCount, blockedCount);
    renderReservations(adminCalendar.slots);
}

function updateStatistics(booked, free, blocked) {
    todayBookingsElement.textContent = booked;
    freeSlotsElement.textContent = free;
    blockedSlotsElement.textContent = blocked;

    const label = todayBookingsElement
        .closest(".stat-card")
        ?.querySelector("span");

    if (label) {
        label.textContent = "Rezervácie vybraný deň";
    }
}

function renderReservations(slots) {
    const bookings = slots
        .filter(slot => slot.type === "booking")
        .sort((a, b) => a.time.localeCompare(b.time));

    if (!bookings.length) {
        reservationsContainer.innerHTML = `
            <div class="calendar-empty">
                Na vybraný deň zatiaľ nie sú žiadne rezervácie.
            </div>
        `;
        return;
    }

    reservationsContainer.innerHTML = bookings.map(booking => `
        <article class="reservation-item">
            <div class="reservation-info">
                <strong>${escapeHTML(booking.customerName || "Zákazník")}</strong>
                <span>${escapeHTML(booking.email || "")}</span>
                <br>
                <span>${escapeHTML(booking.serviceName || "Služba")}</span>
                ${booking.price != null
                    ? `<br><span>${escapeHTML(booking.price)} €</span>`
                    : ""}
            </div>

            <div class="reservation-time">
                ${escapeHTML(booking.time)}
            </div>
        </article>
    `).join("");
}

/* ==============================
   BLOKOVANIE HODÍN
============================== */

async function blockHours(startTime, hours, reason = "Nedostupnosť barbera") {
    const result = await postAdminAction("/api/bookings/admin/block", {
        date: calendarDate.value,
        start_time: startTime,
        hours: Number(hours),
        all_day: false,
        reason
    });

    showMessage(result.message || "Termíny boli zablokované.");
    await loadCalendar();
}

async function unblockHours(startTime, hours) {
    const result = await postAdminAction("/api/bookings/admin/unblock", {
        date: calendarDate.value,
        start_time: startTime,
        hours: Number(hours),
        all_day: false
    });

    showMessage(result.message || "Termíny boli uvoľnené.");
    await loadCalendar();
}

async function blockWholeDay() {
    const confirmed = confirm(
        "Naozaj chceš zablokovať celý deň? Existujúce rezervácie sa nevymažú."
    );

    if (!confirmed) return;

    const result = await postAdminAction("/api/bookings/admin/block", {
        date: calendarDate.value,
        all_day: true,
        reason: "Celý deň nedostupný"
    });

    showMessage(result.message || "Celý deň bol zablokovaný.");
    await loadCalendar();
}

async function unblockWholeDay() {
    const confirmed = confirm(
        "Naozaj chceš uvoľniť všetky manuálne blokované hodiny tohto dňa?"
    );

    if (!confirmed) return;

    const result = await postAdminAction("/api/bookings/admin/unblock", {
        date: calendarDate.value,
        all_day: true
    });

    showMessage(result.message || "Manuálne blokovania boli uvoľnené.");
    await loadCalendar();
}

async function blockRange() {
    const startTime = prompt(
        "Zadaj začiatočnú hodinu (napr. 13:00):"
    );

    if (startTime === null) return;

    if (!/^([01]\d|2[0-3]):00$/.test(startTime)) {
        showMessage("Zadaj čas v tvare HH:00.", true);
        return;
    }

    const hoursInput = prompt(
        "Koľko po sebe idúcich hodín chceš zablokovať?"
    );

    if (hoursInput === null) return;

    const hours = Number(hoursInput);

    if (!Number.isInteger(hours) || hours < 1 || hours > 9) {
        showMessage("Počet hodín musí byť od 1 do 9.", true);
        return;
    }

    const reason = prompt(
        "Dôvod blokovania (nepovinné):",
        "Nedostupnosť barbera"
    );

    if (reason === null) return;

    await blockHours(startTime, hours, reason);
}

function createCalendarControls() {
    const toolbar = document.querySelector(".calendar-toolbar");

    if (document.querySelector(".calendar-actions")) return;

    const controls = document.createElement("div");
    controls.className = "calendar-actions";

    controls.innerHTML = `
        <button id="blockRangeButton" class="admin-action-button">
            + Blokovať hodiny
        </button>

        <button id="blockDayButton" class="admin-action-button danger">
            Blokovať celý deň
        </button>

        <button id="unblockDayButton" class="admin-action-button success">
            Uvoľniť celý deň
        </button>
    `;

    toolbar.after(controls);

    document.getElementById("blockRangeButton")
        .addEventListener("click", async () => {
            try {
                await blockRange();
            } catch (error) {
                showMessage(error.message, true);
            }
        });

    document.getElementById("blockDayButton")
        .addEventListener("click", async () => {
            try {
                await blockWholeDay();
            } catch (error) {
                showMessage(error.message, true);
            }
        });

    document.getElementById("unblockDayButton")
        .addEventListener("click", async () => {
            try {
                await unblockWholeDay();
            } catch (error) {
                showMessage(error.message, true);
            }
        });
}

calendarContainer.addEventListener("click", async event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const time = button.dataset.time;
    const action = button.dataset.action;

    try {
        button.disabled = true;

        if (action === "block") {
            await blockHours(time, 1);
        }

        if (action === "unblock") {
            await unblockHours(time, 1);
        }

    } catch (error) {
        showMessage(error.message, true);
        button.disabled = false;
    }
});

/* ==============================
   SLUŽBY A CENNÍK
============================== */

async function loadServices() {
    if (!currentToken) return;

    servicesContainer.innerHTML = `
        <div class="calendar-empty">Načítavam služby...</div>
    `;

    try {
        const result = await getApiData(
            "/api/services/admin/all",
            currentToken
        );

        services = Array.isArray(result) ? result : result.services || [];

        renderServices();

    } catch (error) {
        console.error("Načítanie služieb:", error);

        servicesContainer.innerHTML = `
            <div class="calendar-empty">
                Nepodarilo sa načítať služby: ${escapeHTML(error.message)}
            </div>
        `;
    }
}

function renderServices() {
    servicesCount.textContent =
        `${services.length} ${services.length === 1 ? "služba" : services.length >= 2 && services.length <= 4 ? "služby" : "služieb"}`;

    if (!services.length) {
        servicesContainer.innerHTML = `
            <div class="calendar-empty">
                Zatiaľ nemáš vytvorenú žiadnu službu.
                Pridaj svoju prvú službu pomocou formulára vyššie.
            </div>
        `;
        return;
    }

    servicesContainer.innerHTML = services.map(service => {
        const active = service.active !== false;

        return `
            <article class="service-card ${active ? "" : "inactive"}">
                <div class="service-card-top">
                    <div>
                        <h4>${escapeHTML(service.name)}</h4>
                    </div>

                    <div class="service-price">
                        ${Number(service.price).toFixed(2).replace(".", ",")} €
                    </div>
                </div>

                <p class="service-card-description">
                    ${escapeHTML(service.description || "Bez popisu služby.")}
                </p>

                <div class="service-meta">
                    <span>◷ ${escapeHTML(service.duration)} minút</span>
                    <span>Poradie: ${escapeHTML(service.position ?? 0)}</span>
                </div>

                <div class="service-status ${active ? "active" : "inactive"}">
                    ${active ? "Aktívna služba" : "Neaktívna služba"}
                </div>

                <div class="service-card-actions">
                    <button
                        type="button"
                        class="edit-service-button"
                        data-service-edit="${escapeHTML(service.id)}">
                        Upraviť
                    </button>

                    <button
                        type="button"
                        class="toggle-service-button ${active ? "deactivate" : "activate"}"
                        data-service-toggle="${escapeHTML(service.id)}">
                        ${active ? "Deaktivovať" : "Aktivovať"}
                    </button>

                    ${!active ? `
                        <button
                            type="button"
                            class="delete-service-button"
                            data-service-delete="${escapeHTML(service.id)}">
                            Odstrániť
                        </button>
                    ` : ""}
                </div>
            </article>
        `;
    }).join("");
}

function resetServiceForm() {
    serviceForm.reset();
    serviceIdInput.value = "";
    serviceDurationInput.value = "60";
    serviceFormTitle.textContent = "Pridať novú službu";
    saveServiceButton.textContent = "Uložiť službu";
    cancelServiceEditButton.hidden = true;
    showServiceMessage("");
}

function editService(serviceId) {
    const service = services.find(item => item.id === serviceId);

    if (!service) {
        showServiceMessage("Službu sa nepodarilo nájsť.", true);
        return;
    }

    serviceIdInput.value = service.id;
    serviceNameInput.value = service.name || "";
    servicePriceInput.value = service.price ?? "";
    serviceDurationInput.value = service.duration ?? 60;
    serviceDescriptionInput.value = service.description || "";

    serviceFormTitle.textContent = "Upraviť službu";
    saveServiceButton.textContent = "Uložiť zmeny";
    cancelServiceEditButton.hidden = false;

    document.getElementById("services").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    serviceNameInput.focus();
}

async function saveService(event) {
    event.preventDefault();

    const serviceId = serviceIdInput.value.trim();

    const serviceData = {
        name: serviceNameInput.value.trim(),
        description: serviceDescriptionInput.value.trim(),
        price: Number(servicePriceInput.value),
        duration: Number(serviceDurationInput.value),
        position: serviceId
            ? Number(services.find(item => item.id === serviceId)?.position ?? 0)
            : services.length,
        active: serviceId
            ? services.find(item => item.id === serviceId)?.active !== false
            : true
    };

    if (!serviceData.name) {
        showServiceMessage("Zadaj názov služby.", true);
        return;
    }

    if (!Number.isFinite(serviceData.price) || serviceData.price < 0) {
        showServiceMessage("Zadaj platnú cenu.", true);
        return;
    }

    if (
        !Number.isInteger(serviceData.duration) ||
        serviceData.duration < 5 ||
        serviceData.duration > 480
    ) {
        showServiceMessage("Trvanie musí byť od 5 do 480 minút.", true);
        return;
    }

    try {
        saveServiceButton.disabled = true;
        saveServiceButton.textContent = "Ukladám...";

        if (serviceId) {
            await sendAdminRequest(
                `/api/services/${encodeURIComponent(serviceId)}`,
                "PUT",
                serviceData
            );

            showServiceMessage("Služba bola úspešne upravená.");

        } else {
            await sendAdminRequest(
                "/api/services/",
                "POST",
                serviceData
            );

            showServiceMessage("Nová služba bola úspešne pridaná.");
        }

        resetServiceForm();
        await loadServices();

    } catch (error) {
        console.error(error);
        showServiceMessage(error.message, true);

    } finally {
        saveServiceButton.disabled = false;
        saveServiceButton.textContent = serviceIdInput.value
            ? "Uložiť zmeny"
            : "Uložiť službu";
    }
}

async function toggleService(serviceId) {
    const service = services.find(item => item.id === serviceId);

    if (!service) return;

    const newActiveState = service.active === false;

    const confirmed = confirm(
        newActiveState
            ? `Naozaj chceš aktivovať službu "${service.name}"?`
            : `Naozaj chceš deaktivovať službu "${service.name}"?`
    );

    if (!confirmed) return;

    const serviceData = {
        name: service.name,
        description: service.description || "",
        price: Number(service.price),
        duration: Number(service.duration),
        position: Number(service.position ?? 0),
        active: newActiveState
    };

    try {
        await sendAdminRequest(
            `/api/services/${encodeURIComponent(serviceId)}`,
            "PUT",
            serviceData
        );

        showServiceMessage(
            newActiveState
                ? "Služba bola aktivovaná."
                : "Služba bola deaktivovaná."
        );

        await loadServices();

    } catch (error) {
        console.error(error);
        showServiceMessage(error.message, true);
    }
}

async function deleteService(serviceId) {
    const service = services.find(item => item.id === serviceId);

    if (!service) return;

    if (service.active !== false) {
        showServiceMessage(
            "Najskôr musíš službu deaktivovať.",
            true
        );
        return;
    }

    const confirmed = confirm(
        `Naozaj chceš definitívne odstrániť službu "${service.name}"?\n\nTáto akcia sa nedá vrátiť späť.`
    );

    if (!confirmed) return;

    try {
        await sendAdminRequest(
            `/api/services/${encodeURIComponent(serviceId)}`,
            "DELETE"
        );

        const wasEditingDeletedService = serviceIdInput.value === serviceId;

        if (wasEditingDeletedService) {
            serviceForm.reset();
            serviceIdInput.value = "";
            serviceDurationInput.value = "60";
            serviceFormTitle.textContent = "Pridať novú službu";
            saveServiceButton.textContent = "Uložiť službu";
            cancelServiceEditButton.hidden = true;
        }

        await loadServices();

        showServiceMessage(
            `Služba "${service.name}" bola definitívne odstránená.`
        );

    } catch (error) {
        console.error("Odstránenie služby:", error);
        showServiceMessage(error.message, true);
    }
}

serviceForm.addEventListener("submit", saveService);

cancelServiceEditButton.addEventListener("click", resetServiceForm);

servicesContainer.addEventListener("click", async event => {
    const editButton = event.target.closest("[data-service-edit]");
    const toggleButton = event.target.closest("[data-service-toggle]");
    const deleteButton = event.target.closest("[data-service-delete]");

    if (editButton) {
        editService(editButton.dataset.serviceEdit);
        return;
    }

    if (toggleButton) {
        toggleButton.disabled = true;

        try {
            await toggleService(toggleButton.dataset.serviceToggle);
        } finally {
            toggleButton.disabled = false;
        }

        return;
    }

    if (deleteButton) {
        deleteButton.disabled = true;

        try {
            await deleteService(deleteButton.dataset.serviceDelete);
        } finally {
            deleteButton.disabled = false;
        }
    }
});

/* ==============================
   PREPÍNANIE DÁTUMOV
============================== */

function changeDate(days) {
    const date = new Date(`${calendarDate.value}T12:00:00`);
    date.setDate(date.getDate() + days);

    calendarDate.value = getLocalDateString(date);
    loadCalendar();
}

document.getElementById("previousDay").addEventListener("click", () => {
    changeDate(-1);
});

document.getElementById("nextDay").addEventListener("click", () => {
    changeDate(1);
});

document.getElementById("todayButton").addEventListener("click", () => {
    calendarDate.value = getLocalDateString();
    loadCalendar();
});

calendarDate.addEventListener("change", loadCalendar);

/* ==============================
   ODHLÁSENIE
============================== */

document.getElementById("logoutButton").addEventListener("click", async () => {
    try {
        await logoutUser();
        window.location.href = "../login.html";
    } catch (error) {
        showMessage("Odhlásenie sa nepodarilo.", true);
    }
});

/* ==============================
   NAVIGÁCIA
============================== */

document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", () => {
        document.querySelectorAll(".nav-link").forEach(item => {
            item.classList.remove("active");
        });

        link.classList.add("active");
    });
});

/* ==============================
   PRIHLÁSENIE A KONTROLA ADMINA
============================== */

observeAuthState(async user => {
    if (!user) {
        window.location.href = "../login.html";
        return;
    }

    try {
        const tokenResult = await user.getIdTokenResult(true);

        if (tokenResult.claims.admin !== true) {
            showMessage("Tento účet nemá administrátorské oprávnenie.", true);

            calendarContainer.innerHTML = `
                <div class="calendar-empty">
                    Prístup zamietnutý.
                </div>
            `;

            servicesContainer.innerHTML = `
                <div class="calendar-empty">
                    Prístup zamietnutý.
                </div>
            `;

            return;
        }

        currentUser = user;
        currentToken = tokenResult.token;

        createCalendarControls();

        calendarDate.value = getLocalDateString();

        await Promise.all([
            loadCalendar(),
            loadServices()
        ]);

    } catch (error) {
        console.error(error);
        showMessage("Nepodarilo sa overiť účet: " + error.message, true);
        showServiceMessage(error.message, true);
    }
});
