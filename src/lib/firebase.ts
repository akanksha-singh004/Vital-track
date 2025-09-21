// src/lib/firebase.ts
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  "projectId": "vital-track-2a19f",
  "appId": "1:396245842695:web:8de4e99f5f6b158521033e",
  "storageBucket": "vital-track-2a19f.appspot.com",
  "apiKey": "AIzaSyAo-6b1U94c_vj1MXu8y89L9o-Yd5kX2oA",
  "authDomain": "vital-track-2a19f.firebaseapp.com",
  "messagingSenderId": "396245842695",
  "measurementId": "G-4J3V6E8J4E"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

export { app, db, auth };
