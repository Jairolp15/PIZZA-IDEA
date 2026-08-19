// ═══════════════════════════════════════════════════
//   Gran Muralla – Authentication Module v3.0
//   Email/Password + Google OAuth + PIN de personal
//   Salt único por usuario (PBKDF2) + bloqueo por intentos
// ═══════════════════════════════════════════════════
'use strict';

const Auth = (() => {
  const SESSION_KEY = 'qb_session';
  const MAX_ATTEMPTS = 5;
  const LOCK_MS = 5 * 60 * 1000; // 5 minutos

  // ── HASHING SEGURO (PBKDF2, salt único por usuario) ──
  const _bufToHex = (buf) => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');

  const genSalt = () => {
    if (window.crypto?.getRandomValues) {
      const arr = new Uint8Array(16);
      crypto.getRandomValues(arr);
      return _bufToHex(arr.buffer);
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  };

  // Deriva un hash con PBKDF2-SHA256 (100,000 iteraciones) + salt propio del usuario.
  const hashSecure = async (secret, salt) => {
    try {
      if (window.crypto?.subtle) {
        const enc = new TextEncoder();
        const keyMaterial = await crypto.subtle.importKey(
          'raw', enc.encode(secret), { name: 'PBKDF2' }, false, ['deriveBits']
        );
        const bits = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
          keyMaterial, 256
        );
        return _bufToHex(bits);
      }
    } catch (e) {
      console.warn('[Auth] PBKDF2 no disponible, usando fallback:', e);
    }
    // Fallback (dispositivos sin Web Crypto) — sigue siendo mejor que un salt fijo global.
    let h = 5381;
    const s = secret + salt;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return (h >>> 0).toString(16);
  };

  // Hash legado (salt global fijo) — solo para verificar cuentas creadas antes de v3.0.
  const hashPwdLegacy = async (str) => {
    if (window.crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str + 'qb_salt_2026'));
      return _bufToHex(buf);
    }
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
    return (h >>> 0).toString(16);
  };

  // Mantiene el nombre `hashPwd` por compatibilidad con código que ya lo importaba.
  const hashPwd = hashPwdLegacy;

  // ── BLOQUEO POR INTENTOS FALLIDOS ─────────────────
  const _isLocked = (user) => !!(user.lockUntil && user.lockUntil > Date.now());
  const _lockRemainingMin = (user) => Math.ceil((user.lockUntil - Date.now()) / 60000);

  const _registerFailedAttempt = (user) => {
    const attempts = (user.failedAttempts || 0) + 1;
    if (attempts >= MAX_ATTEMPTS) {
      DB.update('users', user.id, { failedAttempts: 0, lockUntil: Date.now() + LOCK_MS });
      throw new Error(`Demasiados intentos fallidos. Cuenta bloqueada ${LOCK_MS / 60000} minutos.`);
    }
    DB.update('users', user.id, { failedAttempts: attempts });
  };

  const _clearAttempts = (user) => {
    if (user.failedAttempts || user.lockUntil) {
      DB.update('users', user.id, { failedAttempts: 0, lockUntil: null });
    }
  };

  // Verifica un secreto (password o PIN) contra el registro del usuario, migrando
  // automáticamente de hash legado a PBKDF2 con salt propio si aplica.
  const _verifySecret = async (user, secret, field) => {
    const hashField = field === 'pin' ? 'pinHash' : 'passwordHash';
    const saltField = field === 'pin' ? 'pinSalt' : 'pwdSalt';

    if (user[saltField] && user.hashVersion === 2) {
      const computed = await hashSecure(secret, user[saltField]);
      return computed === user[hashField];
    }
    // Cuenta con hash legado (sin salt propio) — verificar y migrar si coincide.
    if (field !== 'pin') {
      const legacy = await hashPwdLegacy(secret);
      if (legacy === user[hashField]) {
        const salt = genSalt();
        const upgraded = await hashSecure(secret, salt);
        DB.update('users', user.id, { passwordHash: upgraded, pwdSalt: salt, hashVersion: 2 });
        return true;
      }
      return false;
    }
    return false;
  };

  // ── SESSION ───────────────────────────────────
  const _saveSession = (user, hours) => {
    const session = {
      userId: user.id,
      role: user.role,
      expires: Date.now() + (hours ? hours * 3600 * 1000 : 30 * 24 * 3600 * 1000),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  };

  const current = () => {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (!s) return null;
      if (s.expires < Date.now()) { logout(); return null; }
      const user = DB.byId('users', s.userId);
      if (!user || user.active === false) { logout(); return null; }
      return user;
    } catch { return null; }
  };

  const isAdmin = () => { const u = current(); return u?.role === 'admin'; };
  const isLoggedIn = () => !!current();

  // ── REGISTER (clientes) ───────────────────────
  const register = async ({ name, email, phone, password, referredBy }) => {
    name = (name || '').trim();
    email = (email || '').toLowerCase().trim();
    phone = (phone || '').trim();
    password = (password || '');

    if (!name) throw new Error('El nombre es requerido');
    if (!email || !/\S+@\S+\.\S+/.test(email))
      throw new Error('Correo electrónico inválido');
    if (!password || password.length < 6)
      throw new Error('La contraseña debe tener al menos 6 caracteres');

    const existing = DB.findOne('users', u => (u.email || '').toLowerCase() === email);
    if (existing) throw new Error('Este correo ya tiene una cuenta registrada');

    const salt = genSalt();
    const passwordHash = await hashSecure(password, salt);
    const user = DB.insert('users', {
      name, email, phone, passwordHash, pwdSalt: salt, hashVersion: 2,
      role: 'customer',
      points: 150,
      tier: 'Bronce',
      addresses: [],
      avatar: null,
      googleId: null,
      active: true,
      failedAttempts: 0, lockUntil: null,
      referredBy: referredBy || null,
    });

    DB.insert('loyalty', {
      userId: user.id, type: 'earn', icon: '⭐',
      desc: 'Bono de bienvenida', pts: 150, date: new Date().toLocaleDateString('es-VE'),
    });

    _saveSession(user);
    return user;
  };

  // ── LOGIN (email + password: clientes y admin) ────
  const login = async ({ email, password }) => {
    email = (email || '').toLowerCase().trim();
    if (!email || !password) throw new Error('Ingresa tu correo y contraseña');

    let user = DB.findOne('users', u => (u.email || '').toLowerCase() === email);

    // Si intenta iniciar sesión como admin pero no se ha inicializado en la colección
    if (!user && (email === 'admin' || email === 'admin@pizzahouseclub.com' || email === 'admin@granmuralla.com')) {
      const h = async (s) => {
        try {
          if (window.crypto?.subtle) {
            const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s + 'qb_salt_2026'));
            return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2,'0')).join('');
          }
        } catch (e) {}
        let n = 5381;
        for (let i = 0; i < s.length; i++) n = ((n << 5) + n) ^ s.charCodeAt(i);
        return (n >>> 0).toString(16);
      };
      const adminHash = await h('123456');
      user = DB.insert('users', {
        id: 'admin-001', name: 'Administrador', email: 'admin',
        phone: '0424-0000000', passwordHash: adminHash,
        role: 'admin', points: 0, tier: 'Admin',
        addresses: [], avatar: null, googleId: null, active: true,
      }, false);
    }

    if (!user) throw new Error('No existe cuenta con ese correo');
    if (user.active === false)
      throw new Error('Cuenta suspendida. Contacta al administrador.');
    if (_isLocked(user))
      throw new Error(`Cuenta bloqueada temporalmente. Intenta de nuevo en ${_lockRemainingMin(user)} min.`);

    const ok = await _verifySecret(user, password, 'password');
    if (!ok) {
      _registerFailedAttempt(user);
      throw new Error('Contraseña incorrecta');
    }

    _clearAttempts(user);
    _saveSession(user);
    return user;
  };

  // ── PERSONAL (meseros / cocina): login por PIN ────
  // El mesero elige su nombre en una lista y escribe su PIN — no necesita correo.
  const registerStaffPin = async ({ name, pin, role = 'waiter' }) => {
    name = (name || '').trim();
    pin = (pin || '').trim();
    if (!name) throw new Error('El nombre es requerido');
    if (!/^\d{4,6}$/.test(pin)) throw new Error('El PIN debe tener entre 4 y 6 dígitos');

    const salt = genSalt();
    const pinHash = await hashSecure(pin, salt);
    return DB.insert('users', {
      name, email: `${role}_${DB.uid()}@staff.local`, phone: '', role,
      pinHash, pinSalt: salt, hashVersion: 2,
      points: 0, tier: 'Staff', addresses: [], avatar: null, googleId: null,
      active: true, failedAttempts: 0, lockUntil: null,
    });
  };

  const resetStaffPin = async (userId, newPin) => {
    if (!/^\d{4,6}$/.test(newPin || '')) throw new Error('El PIN debe tener entre 4 y 6 dígitos');
    const salt = genSalt();
    const pinHash = await hashSecure(newPin, salt);
    DB.update('users', userId, { pinHash, pinSalt: salt, hashVersion: 2, failedAttempts: 0, lockUntil: null });
  };

  const loginWithPin = async (userId, pin) => {
    const user = DB.byId('users', userId);
    if (!user) throw new Error('Usuario no encontrado');
    if (user.active === false) throw new Error('Cuenta desactivada. Contacta al administrador.');
    if (_isLocked(user)) throw new Error(`Bloqueado temporalmente. Intenta en ${_lockRemainingMin(user)} min.`);

    const ok = await _verifySecret(user, pin, 'pin');
    if (!ok) {
      _registerFailedAttempt(user);
      throw new Error('PIN incorrecto');
    }
    _clearAttempts(user);
    _saveSession(user, 14); // sesión de turno: 14 horas
    return user;
  };

  // ── GOOGLE OAUTH ─────────────────────────────
  const handleGoogleCredential = (credentialResponse) => {
    try {
      const parts = credentialResponse.credential.split('.');
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      const { sub: googleId, name, email, picture } = payload;

      let user = DB.findOne('users', u =>
        u.googleId === googleId || u.email === email.toLowerCase());

      if (!user) {
        user = DB.insert('users', {
          name, email: email.toLowerCase(), phone: '', passwordHash: '',
          role: 'customer', points: 150, tier: 'Bronce',
          addresses: [], avatar: picture, googleId, active: true,
        });
        DB.insert('loyalty', {
          userId: user.id, type: 'earn', icon: '⭐',
          desc: 'Bono de bienvenida', pts: 150,
          date: new Date().toLocaleDateString('es-VE'),
        });
      } else {
        if (!user.googleId)
          DB.update('users', user.id, { googleId, avatar: user.avatar || picture });
        user = DB.byId('users', user.id);
      }

      _saveSession(user);
      return user;
    } catch (e) {
      throw new Error('Error con Google: ' + e.message);
    }
  };

  const initGoogle = (clientId, onSuccess, onError) => {
    if (!clientId || !window.google?.accounts) return;
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (resp) => {
        try {
          const user = handleGoogleCredential(resp);
          onSuccess && onSuccess(user);
        } catch (e) { onError && onError(e); }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    });
  };

  const renderGoogleButton = (elementId, clientId) => {
    if (!clientId || !window.google?.accounts) {
      const el = document.getElementById(elementId);
      if (el) el.style.display = 'none';
      return;
    }
    google.accounts.id.renderButton(document.getElementById(elementId), {
      theme: 'filled_black', size: 'large', width: '100%',
      text: 'signin_with', shape: 'pill',
    });
  };

  // ── LOGOUT ────────────────────────────────────
  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    try { window.google?.accounts?.id?.disableAutoSelect(); } catch {}
  };

  // ── PROFILE ──────────────────────────────────
  const updateProfile = (data) => {
    const u = current();
    if (!u) return null;
    return DB.update('users', u.id, data);
  };

  const addAddress = (addr) => {
    const u = current();
    if (!u) return null;
    const addresses = [...(u.addresses || []), { id: DB.uid(), ...addr }];
    return DB.update('users', u.id, { addresses });
  };

  const removeAddress = (addrId) => {
    const u = current();
    if (!u) return null;
    const addresses = (u.addresses || []).filter(a => a.id !== addrId);
    return DB.update('users', u.id, { addresses });
  };

  // ── POINTS ───────────────────────────────────
  const addPoints = (userId, pts, desc) => {
    const u = DB.byId('users', userId);
    if (!u) return;
    DB.update('users', userId, { points: (u.points || 0) + pts });
    DB.insert('loyalty', {
      userId, type: 'earn', icon: '🍔',
      desc, pts, date: new Date().toLocaleDateString('es-VE'),
    });
    updateTier(userId);
  };

  const spendPoints = (userId, pts, desc) => {
    const u = DB.byId('users', userId);
    if (!u || (u.points || 0) < pts) return false;
    DB.update('users', userId, { points: (u.points || 0) - pts });
    DB.insert('loyalty', {
      userId, type: 'spend', icon: '🎁',
      desc, pts: -pts, date: new Date().toLocaleDateString('es-VE'),
    });
    return true;
  };

  const updateTier = (userId) => {
    const u = DB.byId('users', userId);
    if (!u) return;
    const pts = u.points || 0;
    let tier = 'Bronce';
    if (pts >= 5000) tier = 'Diamante';
    else if (pts >= 2000) tier = 'Oro';
    else if (pts >= 800) tier = 'Plata';
    DB.update('users', userId, { tier });
  };

  return {
    current, isAdmin, isLoggedIn,
    register, login, logout,
    registerStaffPin, resetStaffPin, loginWithPin,
    handleGoogleCredential, initGoogle, renderGoogleButton,
    updateProfile, addAddress, removeAddress,
    addPoints, spendPoints,
    hashPwd, hashSecure, genSalt,
  };
})();


// --- AUTO-ATTACH TO WINDOW FOR MODULE SUPPORT ---
if(typeof Auth !== 'undefined') window.Auth = Auth;
if(typeof hashPwd !== 'undefined') window.hashPwd = hashPwd;
