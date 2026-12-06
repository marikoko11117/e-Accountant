import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBRJzTQsfXSW4Q8vjiAiH36G6xzydatw5w",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "e-accountantforyou.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "e-accountantforyou",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "e-accountantforyou.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "6732559027",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:6732559027:web:d52cc098a8fe61466af6c6",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-TSTF0LQKR4"
};

export const firebaseApp: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth: Auth = getAuth(firebaseApp);
export const db: Firestore = getFirestore(firebaseApp);

export let firebaseAnalytics: Analytics | null = null;
if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
  isSupported()
    .then((supported) => {
      if (supported) firebaseAnalytics = getAnalytics(firebaseApp);
    })
    .catch(() => undefined);
}
