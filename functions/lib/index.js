"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteMyAccountData = void 0;
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const FIRESTORE_DATABASE_ID = process.env.FIRESTORE_DATABASE_ID ||
    'ai-studio-eaccountant-d739b84f-a02e-46b2-b749-8d4832d7d3ea';
const RECENT_LOGIN_MAX_AGE_SECONDS = 5 * 60;
function getAdminApp() {
    const existing = (0, app_1.getApps)();
    return existing.length > 0 ? existing[0] : (0, app_1.initializeApp)();
}
/**
 * Permanently deletes all Firestore data under users/{uid} (including subcollections)
 * and then deletes the Firebase Authentication user record.
 *
 * Requires a recent authentication session (auth_time within 5 minutes) so stale
 * browser sessions prompt the user to re-authenticate before irreversible deletion.
 */
exports.deleteMyAccountData = (0, https_1.onCall)(async (request) => {
    if (!request.auth || !request.auth.uid) {
        throw new https_1.HttpsError('unauthenticated', 'You must be signed in to delete your account.');
    }
    const uid = request.auth.uid;
    const authTime = typeof request.auth.token?.auth_time === 'number'
        ? request.auth.token.auth_time
        : 0;
    const ageSeconds = Math.floor(Date.now() / 1000) - authTime;
    if (!authTime || ageSeconds > RECENT_LOGIN_MAX_AGE_SECONDS) {
        throw new https_1.HttpsError('failed-precondition', 'requires-recent-login');
    }
    const app = getAdminApp();
    const db = (0, firestore_1.getFirestore)(app, FIRESTORE_DATABASE_ID);
    const auth = (0, auth_1.getAuth)(app);
    // 1. Recursively delete users/{uid} and all subcollections (client rules block deletes)
    await db.recursiveDelete(db.collection('users').doc(uid));
    // 2. Delete the Firebase Authentication user record
    try {
        await auth.deleteUser(uid);
    }
    catch (err) {
        const code = err?.code;
        if (code !== 'auth/user-not-found') {
            throw new https_1.HttpsError('internal', err instanceof Error ? err.message : 'Failed to delete authentication user.');
        }
    }
    return {
        deleted: true,
        uid,
    };
});
//# sourceMappingURL=index.js.map