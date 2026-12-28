import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const STORAGE_KEY = 'mesapulso_state_v1';
const DOC_PATH = ['mesapulso', 'state_v1'];
const clientId = 'zero-' + Math.random().toString(36).slice(2, 10);

const firebaseConfig = {
  apiKey: 'AIzaSyB_bH_SwNgq_P78iXBraQjDbUiRz7un98M',
  authDomain: 'nameless-c6475.firebaseapp.com',
  projectId: 'nameless-c6475',
  storageBucket: 'nameless-c6475.firebasestorage.app',
  messagingSenderId: '213008089973',
  appId: '1:213008089973:web:9ff0695d39b4c58cc5893c',
  measurementId: 'G-Q6SZ4717D2'
};

let db = null;
let isApplyingRemote = false;
let syncTimer = null;
const listeners = new Set();

function sanitizeState(rawObj) {
  const parsed = rawObj && typeof rawObj === 'object' ? { ...rawObj } : {};
  delete parsed.adminSwitchCode;
  delete parsed.techSwitchCode;
  delete parsed.techMasterCode;
  if (Array.isArray(parsed.users)) {
    parsed.users = parsed.users.map(({ pinHash, ...rest }) => rest);
  }
  return parsed;
}

function notifyStatus(statusText, isOnline) {
  window.__zeroCloudStatus = { statusText, isOnline };
  for (const fn of listeners) {
    try { fn({ type: 'status', statusText, isOnline }); } catch {}
  }
}

async function pushCloudState(rawJson) {
  if (!db || isApplyingRemote) return;
  try {
    const parsed = JSON.parse(rawJson || '{}');
    const cloudPayload = {
      ...parsed,
      adminSwitchCode: window.__cloudAdminSwitchCode || '1234',
      users: Array.isArray(parsed.users)
        ? parsed.users.map(u => ({
            ...u,
            pinHash: (window.__cloudUserPinHashes && window.__cloudUserPinHashes[u.id]) || u.pinHash || ''
          }))
        : []
    };
    delete cloudPayload.techSwitchCode;
    delete cloudPayload.techMasterCode;
    await setDoc(doc(db, ...DOC_PATH), {
      payload: cloudPayload,
      updatedAt: Date.now(),
      sourceClient: clientId
    }, { merge: true });
  } catch (err) {
    console.warn('Cloud push omitido:', err?.message || err);
  }
}

const origSetItem = localStorage.setItem.bind(localStorage);
localStorage.setItem = function (key, value) {
  if (key === STORAGE_KEY) {
    try {
      const sanitized = sanitizeState(JSON.parse(value));
      const cleanStr = JSON.stringify(sanitized);
      origSetItem(key, cleanStr);
      if (!isApplyingRemote) {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => pushCloudState(cleanStr), 300);
      }
      return;
    } catch {}
  }
  origSetItem(key, value);
};

function applyRemotePayload(remote) {
  if (!remote || typeof remote !== 'object') return;
  window.__cloudAdminSwitchCode = String(remote.adminSwitchCode || '1234').trim();
  window.__cloudUserPinHashes = {};
  if (Array.isArray(remote.users)) {
    for (const u of remote.users) {
      if (u.id && u.pinHash) window.__cloudUserPinHashes[u.id] = u.pinHash;
    }
  }
  const cleanStr = JSON.stringify(sanitizeState(remote));
  if (localStorage.getItem(STORAGE_KEY) === cleanStr) return;

  isApplyingRemote = true;
  origSetItem(STORAGE_KEY, cleanStr);
  for (const fn of listeners) {
    try { fn({ type: 'state', state: JSON.parse(cleanStr) }); } catch {}
  }
  isApplyingRemote = false;
}

window.ZeroCloud = {
  storageKey: STORAGE_KEY,
  onChange(fn) {
    listeners.add(fn);
    if (window.__zeroCloudStatus) {
      try { fn({ type: 'status', ...window.__zeroCloudStatus }); } catch {}
    }
    return () => listeners.delete(fn);
  },
  syncNow() {
    return pushCloudState(localStorage.getItem(STORAGE_KEY) || '{}');
  },
  goTo(view) {
    const target = view === 'caja' ? 'Sistema caja.html?view=caja' : 'Sistema.html?view=sistema';
    window.location.href = target;
  }
};

async function initCloud() {
  try {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    db = getFirestore(app);
    await signInAnonymously(auth);
    onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      notifyStatus('Nube: Conectado', true);

      const ref = doc(db, ...DOC_PATH);
      const snap = await getDoc(ref);
      if (snap.exists() && snap.data()?.payload) {
        applyRemotePayload(snap.data().payload);
      }

      onSnapshot(ref, (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        if (!data?.payload || data.sourceClient === clientId) return;
        applyRemotePayload(data.payload);
      }, () => {
        notifyStatus('Nube: Local (revisar reglas)', false);
      });
    });
  } catch {
    notifyStatus('Nube: Modo Local', false);
  }
}

initCloud();
