import { initializeApp, getApps, getApp }
  from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getFirestore, collection, query, where, orderBy,
  getDocs, addDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db   = getFirestore(app);

/* ---------------- AUTH ---------------- */
export function onAuthChange(cb) {
  return onAuthStateChanged(auth, cb);
}
export function signIn(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}
export function signUp(email, password) {
  return createUserWithEmailAndPassword(auth, email, password);
}
export function signOutUser() {
  return signOut(auth);
}

export async function loadApprovedProducts() {
  try {
    const q = query(
      collection(db, 'products'),
      where('approved', '==', true)   // ← CHANGE IF NEEDED
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error('[ABI] product query failed:', err);
    return [];
  }
}

/* ---------------- ORDERS ---------------- */
export async function placeOrder(order) {
  const ref = await addDoc(collection(db, 'orders'), {
    ...order,
    status: 'pending',
    createdAt: serverTimestamp()
  });
  return ref.id;
}
