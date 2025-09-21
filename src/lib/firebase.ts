
// src/lib/firebase.ts
// Import the functions you need from the SDKs you need
import { initializeApp, getApp, getApps } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  "projectId": "studio-3868877156-a9fd9",
  "appId": "1:667604722706:web:a0d701dcc36d03f56164cb",
  "apiKey": "AIzaSyDyU_KTvRZQT6xPPc1dSDMZkPAKbuxJgrc",
  "authDomain": "studio-3868877156-a9fd9.firebaseapp.com",
  "databaseURL": "https://studio-3868877156-a9fd9-default-rtdb.firebaseio.com",
  "storageBucket": "studio-3868877156-a9fd9.appspot.com",
  "messagingSenderId": "667604722706",
};

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);
const auth = getAuth(app);

export { app, db, auth };
