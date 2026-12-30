// Only what Tug of War uses. Rebuild: npm run build:fb (writes tug/vendor/firebase.js, which is committed).
export { initializeApp } from 'firebase/app';
export { getAuth, connectAuthEmulator, signInAnonymously, signInWithPopup, signInWithCredential, signOut, onAuthStateChanged, GoogleAuthProvider } from 'firebase/auth';
export { getFirestore, connectFirestoreEmulator, doc, collection, query, where, orderBy, limit, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, runTransaction, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';
