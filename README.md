# Firebase setup

The café workspace uses Firebase Authentication (email/password) and Cloud Firestore. The web app configuration is in `js/firebaseConfig.js`; Firebase web config is public and is not a service-account credential.

## Enable the Firebase services

1. In the Firebase console for project `cafe-16864`, enable **Authentication → Sign-in method → Email/Password**.
2. Create the Cloud Firestore database.
3. Add the website host to **Authentication → Settings → Authorized domains** if it is not already listed.
4. From this folder, install or use the Firebase CLI, sign in, and deploy the app and Firestore rules:

   ```text
   firebase login
   firebase deploy --project cafe-16864 --only firestore:rules,hosting
   ```

The rules restrict each workspace document to its owning authenticated user. Workspace data is stored at `users/{uid}/workspace/current`. The app keeps a local backup/cache and synchronizes updates through Firestore listeners.

Do not add Firebase Admin SDK keys or service-account credentials to this browser app. Firebase configuration values in `js/firebaseConfig.js` are intended for client use; access control is enforced by Authentication and the deployed Firestore rules.
