import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut as fbSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  getDocs,
  deleteDoc,
  collection,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import { EffectPreset, Project } from '../types/editor';
import { migrateAndParseProjectFile, serializeProjectFile } from '../engine/projectMigration';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface RemoteBannerFlags {
  bannerEnabled: boolean;
  bannerText: string;
  enableMagicTouch: boolean;
}

export const DEFAULT_REMOTE_FLAGS: RemoteBannerFlags = {
  bannerEnabled: false,
  bannerText: '',
  enableMagicTouch: true,
};

const resolvedConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID || firebaseAppletConfig.firestoreDatabaseId,
};

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

function ensureInitialized() {
  if (!app && resolvedConfig.apiKey && resolvedConfig.projectId) {
    app = initializeApp(resolvedConfig);
    authInstance = getAuth(app);
    dbInstance = resolvedConfig.firestoreDatabaseId
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app);
  }
  return { app, auth: authInstance, db: dbInstance };
}

export function isFirebaseConfigured(): boolean {
  return Boolean(resolvedConfig.apiKey && resolvedConfig.projectId);
}

export function getFirebaseServices() {
  return ensureInitialized();
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const { auth } = ensureInitialized();
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  const { db } = ensureInitialized();
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase connection offline or unconfigured.');
    }
    return false;
  }
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  const { auth } = ensureInitialized();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const { auth } = ensureInitialized();
  if (!auth) throw new Error('Firebase Auth is not configured.');
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  await upsertUserProfile(cred.user);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const { auth } = ensureInitialized();
  if (!auth) throw new Error('Firebase Auth is not configured.');
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await upsertUserProfile(cred.user);
  return cred.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  const { auth } = ensureInitialized();
  if (!auth) throw new Error('Firebase Auth is not configured.');
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
  }
  await upsertUserProfile(cred.user, displayName.trim());
  return cred.user;
}

export async function resetPassword(email: string): Promise<void> {
  const { auth } = ensureInitialized();
  if (!auth) throw new Error('Firebase Auth is not configured.');
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  const { auth } = ensureInitialized();
  if (!auth) return;
  await fbSignOut(auth);
}

export async function upsertUserProfile(user: User, customName?: string): Promise<void> {
  const { db } = ensureInitialized();
  if (!db) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(ref);
    const displayName = (customName || user.displayName || user.email?.split('@')[0] || 'Creator').slice(
      0,
      80
    );
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        ...(user.email ? { email: user.email.slice(0, 200) } : {}),
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        autoSync: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          uid: user.uid,
          displayName,
          ...(user.email ? { email: user.email.slice(0, 200) } : {}),
          ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
          autoSync: existing.data()?.autoSync ?? false,
          createdAt: existing.data()?.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function uploadProjectToCloud(userId: string, project: Project): Promise<void> {
  const { db } = ensureInitialized();
  if (!db) throw new Error('Cloud database unavailable offline.');
  const path = `users/${userId}/projects/${project.id}`;
  const ref = doc(db, 'users', userId, 'projects', project.id);
  const comp = project.compositions[0];
  const payloadJson = serializeProjectFile(project);
  if (payloadJson.length > 740000) {
    throw new Error('Project payload exceeds 750KB cloud document budget. Export as file instead.');
  }

  try {
    const existing = await getDoc(ref);
    const baseData = {
      id: project.id,
      ownerId: userId,
      name: project.name.slice(0, 120),
      width: comp?.width ?? 1080,
      height: comp?.height ?? 1920,
      fps: comp?.fps ?? 30,
      duration: comp?.duration ?? 6,
      ...(project.thumbnailDataUrl && project.thumbnailDataUrl.length <= 195000
        ? { thumbnailDataUrl: project.thumbnailDataUrl }
        : {}),
      payloadJson,
      schemaVersion: project.schemaVersion,
      createdAt: existing.exists() ? existing.data()?.createdAt ?? serverTimestamp() : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, baseData);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface CloudProjectMeta {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  thumbnailDataUrl?: string;
  payloadJson: string;
}

export async function listCloudProjects(userId: string): Promise<CloudProjectMeta[]> {
  const { db } = ensureInitialized();
  if (!db) return [];
  const path = `users/${userId}/projects`;
  try {
    const q = query(collection(db, 'users', userId, 'projects'), where('ownerId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudProjectMeta);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function restoreProjectFromCloud(userId: string, projectId: string): Promise<Project> {
  const { db } = ensureInitialized();
  if (!db) throw new Error('Cloud database unavailable.');
  const path = `users/${userId}/projects/${projectId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'projects', projectId));
    if (!snap.exists()) throw new Error('Cloud backup not found.');
    const data = snap.data() as CloudProjectMeta;
    return migrateAndParseProjectFile(data.payloadJson);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteCloudProject(userId: string, projectId: string): Promise<void> {
  const { db } = ensureInitialized();
  if (!db) return;
  const path = `users/${userId}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'projects', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function savePresetToCloud(userId: string, preset: EffectPreset): Promise<void> {
  const { db } = ensureInitialized();
  if (!db) return;
  const path = `users/${userId}/presets/${preset.id}`;
  const ref = doc(db, 'users', userId, 'presets', preset.id);
  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      id: preset.id,
      ownerId: userId,
      name: preset.name.slice(0, 80),
      category: preset.category.slice(0, 40),
      baseEffectId: preset.baseEffectId.slice(0, 64),
      paramsJson: JSON.stringify(preset.params).slice(0, 32000),
      createdAt: existing.exists() ? existing.data()?.createdAt ?? serverTimestamp() : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchRemoteBannerConfig(): Promise<RemoteBannerFlags> {
  const { db } = ensureInitialized();
  if (!db) return DEFAULT_REMOTE_FLAGS;
  try {
    const snap = await getDoc(doc(db, 'remoteConfig', 'studio'));
    if (!snap.exists()) return DEFAULT_REMOTE_FLAGS;
    const d = snap.data();
    return {
      bannerEnabled: Boolean(d.bannerEnabled),
      bannerText: String(d.bannerText ?? ''),
      enableMagicTouch: d.enableMagicTouch ?? true,
    };
  } catch {
    return DEFAULT_REMOTE_FLAGS;
  }
}
