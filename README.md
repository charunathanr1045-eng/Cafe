# Firebase setup

The café workspace uses Firebase Authentication (email/password) and Cloud Firestore. The web app configuration is in `js/firebaseConfig.js`; Firebase web config is public and is not a service-account credential.

## Enable the Firebase services

1. In the Firebase console for project `cafe-16864`, enable **Authentication → Sign-in method → Email/Password**.
2. Create the Cloud Firestore database.
3. Add `charunathanr1045-eng.github.io` to **Authentication → Settings → Authorized domains** if it is not already listed.
4. From this folder, install or use the Firebase CLI, sign in, and deploy the app and Firestore rules:

   ```text
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest deploy --project cafe-16864 --only firestore:rules,hosting
   ```

The rules restrict each workspace document to its owning authenticated user. Workspace data is stored at `users/{uid}/workspace/current`. The app keeps a local backup/cache and synchronizes updates through Firestore listeners.

## Troubleshooting an invalid Firebase API key

The app's deployed `apiKey` matches the registered web app configuration for project `cafe-16864`. If Firebase still reports `auth/api-key-not-valid`, do not guess or substitute a key:

1. In Google Cloud Console, select `cafe-16864`, then open **APIs & Services → Credentials**. Confirm the API key used by the web app still exists and is enabled.
2. Check that the key's API restrictions have not excluded Firebase Authentication's required APIs. Prefer the Firebase-provisioned key and its Firebase API allowlist; do not use a Gemini API key here.
3. If the key has website/referrer restrictions, allow `https://charunathanr1045-eng.github.io/*` (and the exact localhost origin if developing locally). Separately, add `charunathanr1045-eng.github.io` under **Firebase Authentication → Settings → Authorized domains**; this setting takes only the domain, not the protocol or `/Cafe` path.
4. The GitHub Pages deployment currently serves the same Firebase config as this repository. After changing config or Firebase settings, wait for the Pages deployment to finish and hard-refresh the browser.

You can retrieve the registered web app config with:

```text
npx -y firebase-tools@latest apps:sdkconfig WEB 1:883343319145:web:7b4f7911c438f8e31d02f8 --project cafe-16864
```

Do not add Firebase Admin SDK keys or service-account credentials to this browser app. Firebase configuration values in `js/firebaseConfig.js` are intended for client use; access control is enforced by Authentication and the deployed Firestore rules.
