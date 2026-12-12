
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-storage.js";
import { getFunctions } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-functions.js";

export const firebaseConfig = {
  apiKey: "AIzaSyAWfRxbbRrjM_yHk-vY6Xdqc3rB-ZHqvmQ",
  authDomain: "dead-zone-guild.firebaseapp.com",
  projectId: "dead-zone-guild",
  storageBucket: "dead-zone-guild.firebasestorage.app",
  messagingSenderId: "975320662228",
  appId: "1:975320662228:web:9b02d28fb718a702f07b41",
  measurementId: "G-8H9LDV5ZCK"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, "asia-south1");
