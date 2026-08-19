import './firebase-config.js';
import { initFirebase } from './firebase-init.js';
import './db.js';
import './bcv.js';
import './auth.js';
import './payments.js';
import './data.js';
import './firestore-sync.js';
import './index-app.js';

async function bootstrap() {
  await initFirebase();
  await initDB();

  if (window.FirestoreSync) {
    try {
      await window.FirestoreSync.init();
      await window.FirestoreSync.initCache(['products', 'settings']);
    } catch (e) {
      console.warn('[FirestoreSync] Modo local activo:', e);
    }
  }

  if (typeof initApp === 'function') {
    initApp();
  }

  console.log('🍕 Pizza House Club App inicializada con éxito.');
}

bootstrap();
