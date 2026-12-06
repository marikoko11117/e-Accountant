import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

// Google redirect sign-in only survives the round trip if authDomain is the same site the app is
// served from (browsers block third-party storage otherwise). Firebase Hosting serves the auth
// handler on both *.web.app and *.firebaseapp.com, so follow whichever one the page is opened on.
const FIREBASE_HOSTING_HOST = /\.(web\.app|firebaseapp\.com)$/;
const pageHost = typeof window !== 'undefined' ? window.location.hostname : '';
const authDomain =
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
  (FIREBASE_HOSTING_HOST.test(pageHost) ? pageHost : 'e-accountantforyou.firebaseapp.com');

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBRJzTQsfXSW4Q8vjiAiH36G6xzydatw5w",
  authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "e-accountantforyou",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "e-accountantforyou.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "6732559027",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:6732559027:web:d52cc098a8fe61466af6c6",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-TSTF0LQKR4"
};

export const firebaseApp: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth: Auth = getAuth(firebaseApp);

// Persistent offline cache so writes queue while offline and multi-tab stays consistent.
export const db: Firestore = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

export let firebaseAnalytics: Analytics | null = null;
if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
  isSupported()
    .then((supported) => {
      if (supported) firebaseAnalytics = getAnalytics(firebaseApp);
    })
    .catch(() => undefined);
}
