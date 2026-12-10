MY GYM - Setup (Firebase-only, no server, no billing)
=====================================================
1) Upload every file from this zip to the root of your GitHub repo MY-GYM-1 (replace the old ones; no subfolders).
2) Firebase Console (project my-gym-14f9c):
   - Build > Authentication > Get started > Sign-in method > enable "Email/Password".
   - Authentication > Users > Add user: e-mail mygymwebapp@gmail.com + a password of your choice (this is the Admin password).
   - Build > Firestore Database > Create database.
   - Firestore > Rules tab: paste the contents of firestore.rules and press Publish.
3) Open https://mygymwebapp-ui.github.io/MY-GYM-1/ (refresh once after GitHub finishes deploying).
4) Admin login: username "admin" (or mygymwebapp@gmail.com) + the password from step 2.
   Student login: registered phone number + password set by the admin.
