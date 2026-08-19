import './firebase-config.js';
import { initFirebase } from './firebase-init.js';
import './db.js';
import './auth.js';
import './payments.js';
import './data.js';
import './firestore-sync.js';
import './digital-menu.js';

async function bootstrap() {
  await initFirebase();
  await initDB();

  if (window.FirestoreSync) {
    await window.FirestoreSync.init();
    await window.FirestoreSync.initCache(['products', 'settings']);
  }

  if (typeof dmInit === 'function') dmInit();

  console.log('[Menú Digital] Iniciado con Vite & Firebase v10.');
}

bootstrap();
