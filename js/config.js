export const APP_VERSION = "1.0.0-phase1";

export const WORKER_URL = "https://kinetiks-proxy.fabyalexandre07.workers.dev";

// Configuration publique Web Firebase (la sécurité repose sur Auth + Règles Firestore)
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCWjuxwokKl49qeCkLohqUZBkpg-jPN5b4",
  authDomain: "kinetiks-crew.firebaseapp.com",
  projectId: "kinetiks-crew",
  storageBucket: "kinetiks-crew.firebasestorage.app",
  messagingSenderId: "453499599422",
  appId: "1:453499599422:web:0de316bf9dfbb8fe576f6f",
  measurementId: "G-YN5WHQXNXN",
};

export const CACHE_TTL = {
  gymfitMs: 14 * 24 * 60 * 60 * 1000, // 14 jours
  anatomyMs: 30 * 24 * 60 * 60 * 1000, // 30 jours
};

export const WEEK_DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export const TIME_SLOTS = ["Matin", "Midi", "Soir"];
