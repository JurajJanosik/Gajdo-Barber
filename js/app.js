
import {
    registerUser,
    loginUser,
    loginWithGoogle,
    logoutUser,
    observeAuthState
} from "./auth.js";

import {
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import { auth } from "./firebase.js";

const API_URL = "http://127.0.0.1:8000";

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");

const googleButton = document.getElementById("googleLogin");
const forgotPassword = document.getElementById("forgotPassword");
const message = document.getElementById("authMessage");

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "#8fbd83" : "#d98c7e";
}

function setLoading(form, loading) {
    const button = form.querySelector(".submit-button");

    button.disabled = loading;
    button.style.opacity = loading ? "0.6" : "1";
    button.style.cursor = loading ? "wait" : "pointer";
}

// ZISTENIE ROLY A PRESMEROVANIE
async function redirectUser(user) {
    const tokenResult = await user.getIdTokenResult(true);

    if (tokenResult.claims.admin === true) {
        window.location.href = "admin/index.html";
        return;
    }

    window.location.href = "booking.html";
}

// ULOŽENIE ZÁKAZNÍCKEHO PROFILU DO FIRESTORE
async function saveCustomerProfile(user) {
    const token = await user.getIdToken();

    const response = await fetch(`${API_URL}/api/users/profile`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
            name: user.displayName || ""
        })
    });

    if (!response.ok) {
        const error = await response.json();

        throw new Error(
            error.detail || "Nepodarilo sa uložiť zákaznícky profil."
        );
    }

    return await response.json();
}

function showLogin() {
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");

    loginTab.classList.add("active");
    registerTab.classList.remove("active");

    showMessage("");
}

function showRegister() {
    registerForm.classList.remove("hidden");
    loginForm.classList.add("hidden");

    registerTab.classList.add("active");
    loginTab.classList.remove("active");

    showMessage("");
}

loginTab.addEventListener("click", showLogin);
registerTab.addEventListener("click", showRegister);

// REGISTRÁCIA
registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;

    setLoading(registerForm, true);

    try {
        const user = await registerUser(name, email, password);

        await saveCustomerProfile(user);

        showMessage(
            "Účet bol vytvorený a profil uložený. Potvrdzovací e-mail sme ti odoslali.",
            true
        );

        registerForm.reset();

        await logoutUser();

    } catch (error) {
        console.error("Chyba registrácie alebo ukladania profilu:", error);

        const errors = {
            "auth/email-already-in-use": "Tento e-mail už má vytvorený účet.",
            "auth/invalid-email": "Zadaj platnú e-mailovú adresu.",
            "auth/weak-password": "Heslo musí mať minimálne 6 znakov.",
            "auth/network-request-failed": "Skontroluj internetové pripojenie."
        };

        showMessage(
            errors[error.code] || error.message || "Registrácia sa nepodarila."
        );

    } finally {
        setLoading(registerForm, false);
    }
});

// PRIHLÁSENIE E-MAILOM
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    setLoading(loginForm, true);

    try {
        const user = await loginUser(email, password);

        if (!user.emailVerified && user.providerData.some(
            provider => provider.providerId === "password"
        )) {
            showMessage("Najskôr potvrď svoj e-mail. Potom sa môžeš prihlásiť.");
            await logoutUser();
            return;
        }

        // Administrátora presmerujeme priamo do administrácie.
        const tokenResult = await user.getIdTokenResult(true);

        if (tokenResult.claims.admin === true) {
            await redirectUser(user);
            return;
        }

        await saveCustomerProfile(user);

        await redirectUser(user);

    } catch (error) {
        console.error("Chyba prihlasovania:", error);

        const errors = {
            "auth/invalid-credential": "Nesprávny e-mail alebo heslo.",
            "auth/user-not-found": "Účet s týmto e-mailom neexistuje.",
            "auth/wrong-password": "Nesprávne heslo.",
            "auth/invalid-email": "Zadaj platnú e-mailovú adresu."
        };

        showMessage(
            errors[error.code] || error.message || "Prihlásenie sa nepodarilo."
        );

    } finally {
        setLoading(loginForm, false);
    }
});

// GOOGLE PRIHLÁSENIE
googleButton.addEventListener("click", async () => {
    googleButton.disabled = true;

    try {
        const user = await loginWithGoogle();

        const tokenResult = await user.getIdTokenResult(true);

        if (tokenResult.claims.admin !== true) {
            await saveCustomerProfile(user);
        }

        await redirectUser(user);

    } catch (error) {
        console.error("Chyba Google prihlasovania:", error);

        showMessage(
            error.message || "Google prihlásenie sa nepodarilo."
        );

    } finally {
        googleButton.disabled = false;
    }
});

// ZABUDNUTÉ HESLO
forgotPassword.addEventListener("click", async () => {
    const email = document.getElementById("loginEmail").value.trim();

    if (!email) {
        showMessage("Najskôr zadaj svoj e-mail.");
        document.getElementById("loginEmail").focus();
        return;
    }

    try {
        await sendPasswordResetEmail(auth, email);

        showMessage(
            "Ak účet existuje, pokyny na obnovenie hesla boli odoslané.",
            true
        );

    } catch (error) {
        console.error("Chyba obnovenia hesla:", error);

        showMessage("E-mail na obnovenie hesla sa nepodarilo odoslať.");
    }
});

// KONTROLA UŽ PRIHLÁSENÉHO POUŽÍVATEĽA
observeAuthState(async (user) => {
    if (!user) return;

    try {
        await redirectUser(user);
    } catch (error) {
        console.error("Chyba pri kontrole používateľa:", error);
    }
});
