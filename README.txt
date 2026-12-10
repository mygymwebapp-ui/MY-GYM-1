MY GYM - সেটআপ (Firebase-only, কোনো সার্ভার/বিল লাগে না)
=====================================================
1) GitHub repo (MY-GYM-1) এর সব পুরনো ফাইল মুছে এই জিপের সব ফাইল upload করুন (root-এ, কোনো subfolder ছাড়া)।
2) Firebase Console (project: my-gym-14f9c):
   - Build > Authentication > Get started > Sign-in method > "Email/Password" চালু করুন
   - Authentication > Users > Add user: Email = mygymwebapp@gmail.com, নিজের পছন্দের পাসওয়ার্ড (এটাই Admin login)
   - Build > Firestore Database > Create database (production mode)
   - Firestore > Rules ট্যাবে firestore.rules ফাইলের লেখা paste করে Publish করুন
   - Project settings > General > Your apps > Web app (</>) > Config copy করুন
3) https://mygymwebapp-ui.github.io/MY-GYM-1/ খুলুন -> "One-time Setup" স্ক্রিনে Config paste করে Save.
   (প্রতিটি ফোন/ব্রাউজারে একবার করতে হবে। চাইলে firebase-config.js-এ PASTE_... তিনটি মান বসিয়ে GitHub-এ দিলে আর setup স্ক্রিন আসবে না।)
4) Admin login: Username "admin" (বা mygymwebapp@gmail.com) + আপনার পাসওয়ার্ড।
Student login: নিবন্ধিত ফোন নম্বর + পাসওয়ার্ড।

Cloud Run server ব্যবহার করলে: deploy.sh চালান, তারপর setup স্ক্রিনের নিচের ঘরে Cloud Run URL দিন।
