
import { auth } from "./firebase.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged,
    sendEmailVerification,
    updateProfile
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";


// Google prihlasovanie
const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
    prompt: "select_account"
});


// REGISTRÁCIA E-MAILOM A HESLOM
export async function registerUser(name, email, password) {
    try {
        const result = await createUserWithEmailAndPassword(
            auth,
            email,
            password
        );

        await updateProfile(result.user, {
            displayName: name
        });

        await sendEmailVerification(result.user);

        return result.user;

    } catch (error) {
        console.error("Chyba registrácie:", error);
        throw error;
    }
}


// PRIHLÁSENIE E-MAILOM A HESLOM
export async function loginUser(email, password) {
    try {
        const result = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        return result.user;

    } catch (error) {
        console.error("Chyba prihlasovania:", error);
        throw error;
    }
}


// PRIHLÁSENIE CEZ GOOGLE
export async function loginWithGoogle() {
    try {
        const result = await signInWithPopup(
            auth,
            googleProvider
        );

        return result.user;

    } catch (error) {
        console.error("Google prihlasovanie:", error);
        throw error;
    }
}


// ODHLÁSENIE
export async function logoutUser() {
    try {
        await signOut(auth);

    } catch (error) {
        console.error("Chyba odhlasovania:", error);
        throw error;
    }
}


// SLEDOVANIE STAVU PRIHLÁSENIA
export function observeAuthState(callback) {
    return onAuthStateChanged(auth, callback);
}


// ZÍSKANIE FIREBASE TOKENU PRE FASTAPI
export async function getUserToken() {
    const user = auth.currentUser;

    if (!user) {
        throw new Error("Používateľ nie je prihlásený.");
    }

    return await user.getIdToken();
}


// ZÍSKANIE AKTUÁLNEHO POUŽÍVATEĽA
export function getCurrentUser() {
    return auth.currentUser;
}
