import { initializeApp } from 'firebase/app';
import { getFirestore, enableMultiTabIndexedDbPersistence, collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, where, getDocs, writeBatch } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';

const firebaseConfig = {
  // We'll map window.FirebaseConfig here or hardcode the config if available
  // To avoid breaking the existing dynamic config, we can load it from window
  ...window.FirebaseConfig
};

let app, db, auth;
let initialized = false;

export async function initFirebase() {
  if (initialized) return { app, db, auth };
  
  if (!firebaseConfig.apiKey) {
    console.warn('[Firebase] No credentials found in window.FirebaseConfig');
    return null;
  }

  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
  
  // Attach to window so legacy scripts can use it
  window.FirebaseApp = app;
  window.FirestoreDB = db;
  window.FirebaseAuth = auth;
  
  try {
    await enableMultiTabIndexedDbPersistence(db);
    console.log('[Firebase] Persistencia offline habilitada.');
  } catch (err) {
    console.warn('[Firebase] Error al habilitar persistencia:', err.message);
  }
  
  initialized = true;
  return { app, db, auth };
}

export { app, db, auth };
