
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyAgqGDwK4_6RTRiPAhPk8ZxsXln51mBHwU",
    authDomain: "gajdo-barber.firebaseapp.com",
    projectId: "gajdo-barber",
    storageBucket: "gajdo-barber.firebasestorage.app",
    messagingSenderId: "696593635054",
    appId: "1:696593635054:web:4dd25cda8f511113b6c5ff"
};

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);

export { app, auth };
