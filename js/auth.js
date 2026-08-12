// ═══════════════════════════════════════════════════
//   QuickBite – Authentication Module v2.0
//   Email/Password + Google OAuth 2.0
// ═══════════════════════════════════════════════════
'use strict';

const Auth = (() => {
  const SESSION_KEY = 'qb_session';

  // ── PASSWORD HASHING ──────────────────────────
  const hashPwd = async (str) => {
    if (window.crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256',
        new TextEncoder().encode(str + 'qb_salt_2026'));
      return Array.from(new Uint8Array(buf))
        .map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Fallback non-crypto hash
    let h = 5381;
    for (let i = 0; i < str.length; i++)
      h = ((h << 5) + h) ^ str.charCodeAt(i);
    return (h >>> 0).toString(16);
  };

  // ── SESSION ───────────────────────────────────
  const _saveSession = (user) => {
    const session = {
      userId: user.id,
      role: user.role,
      expires: Date.now() + 30 * 24 * 3600 * 1000, // 30 days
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

  // ── REGISTER ─────────────────────────────────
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

    const existing = DB.findOne('users', u =>
      u.email.toLowerCase() === email);
    if (existing) throw new Error('Este correo ya tiene una cuenta registrada');

    const passwordHash = await hashPwd(password);
    const user = DB.insert('users', {
      name, email, phone, passwordHash,
      role: 'customer',
      points: 150,
      tier: 'Bronce',
      addresses: [],
      avatar: null,
      googleId: null,
      active: true,
      referredBy: referredBy || null,
    });

    DB.insert('loyalty', {
      userId: user.id, type: 'earn', icon: '⭐',
      desc: 'Bono de bienvenida', pts: 150, date: new Date().toLocaleDateString('es-VE'),
    });

    _saveSession(user);
    return user;
  };

  // ── LOGIN ─────────────────────────────────────
  const login = async ({ email, password }) => {
    email = (email || '').toLowerCase().trim();
    if (!email || !password) throw new Error('Ingresa tu correo y contraseña');

    const user = DB.findOne('users', u =>
      u.email.toLowerCase() === email);
    if (!user) throw new Error('No existe cuenta con ese correo');
    if (user.active === false)
      throw new Error('Cuenta suspendida. Contacta al administrador.');

    const passwordHash = await hashPwd(password);
    if (user.passwordHash !== passwordHash)
      throw new Error('Contraseña incorrecta');

    _saveSession(user);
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
    const addresses = [...(u.addresses || []),
      { id: DB.uid(), ...addr }];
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
    handleGoogleCredential, initGoogle, renderGoogleButton,
    updateProfile, addAddress, removeAddress,
    addPoints, spendPoints,
    hashPwd,
  };
})();
