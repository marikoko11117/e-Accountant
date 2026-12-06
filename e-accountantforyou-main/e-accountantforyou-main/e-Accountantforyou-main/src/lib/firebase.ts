import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

// Firebase web config. These values identify your project; they are not secrets.
// Access is controlled by Firebase Authentication settings and security rules in the console.
const firebaseConfig = {
  apiKey: 'AIzaSyAnkWTFXBmmmC0bZNm_8Sybq4eR0RtJIjQ',
  authDomain: 'e-accountant-7d96c.firebaseapp.com',
  projectId: 'e-accountant-7d96c',
  storageBucket: 'e-accountant-7d96c.firebasestorage.app',
  messagingSenderId: '280578210210',
  appId: '1:280578210210:web:5b953351f311040c189afb',
  measurementId: 'G-ZZ31JCBXK5',
};

export const firebaseApp: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Authentication is the only Firebase product used for now (no Firestore / Storage yet).
export const firebaseAuth: Auth = getAuth(firebaseApp);

// Analytics only works in a normal browser page, so it is started lazily and safely.
export let firebaseAnalytics: Analytics | null = null;
if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
  isSupported()
    .then((supported) => {
      if (supported) firebaseAnalytics = getAnalytics(firebaseApp);
    })
    .catch(() => undefined);
}
