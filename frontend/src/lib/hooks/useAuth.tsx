'use client';

import {
  useState,
  useEffect,
  createContext,
  useContext,
  ReactNode,
  useCallback,
  useRef,
} from 'react';
import { setTokenGetter } from '../api';

interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  getIdToken: () => Promise<string>;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  isDemoMode: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const demoUser: User = {
  uid: 'demo-user',
  email: 'demo@inicet.app',
  displayName: 'Demo User',
  getIdToken: async () => '',
};

function getAuthErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'auth/email-already-in-use':
      return 'This email is already registered. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
      return 'No account found with this email.';
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again.';
    case 'auth/invalid-credential':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please try again later.';
    default:
      return 'An error occurred. Please try again.';
  }
}

function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  );
}

function mapFirebaseUser(firebaseUser: any): User {
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    displayName: firebaseUser.displayName,
    getIdToken: () => firebaseUser.getIdToken(),
  };
}

function loadFirebaseScript(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Firebase can only load in the browser'));
      return;
    }

    if ((window as any).firebase) {
      resolve((window as any).firebase);
      return;
    }

    const existingAppScript = document.querySelector('script[data-firebase-app="true"]');
    const existingAuthScript = document.querySelector('script[data-firebase-auth="true"]');

    if (existingAppScript && existingAuthScript && (window as any).firebase) {
      resolve((window as any).firebase);
      return;
    }

    const authScript = document.createElement('script');
    authScript.src = 'https://www.gstatic.com/firebasejs/10.7.0/firebase-auth-compat.js';
    authScript.async = true;
    authScript.dataset.firebaseAuth = 'true';
    authScript.onload = () => resolve((window as any).firebase);
    authScript.onerror = reject;

    const appScript = document.createElement('script');
    appScript.src = 'https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js';
    appScript.async = true;
    appScript.dataset.firebaseApp = 'true';
    appScript.onload = () => {
      if (!document.querySelector('script[data-firebase-auth="true"]')) {
        document.head.appendChild(authScript);
      } else if ((window as any).firebase) {
        resolve((window as any).firebase);
      }
    };
    appScript.onerror = reject;

    if (!existingAppScript) {
      document.head.appendChild(appScript);
    } else if (!existingAuthScript) {
      document.head.appendChild(authScript);
    }
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const demoMode = !isFirebaseConfigured();
  const authRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window === 'undefined') {
      setLoading(false);
      return;
    }

    if (demoMode) {
      setTokenGetter(() => Promise.resolve(''));
      setUser(demoUser);
      setLoading(false);
      return;
    }

    let unsubscribe: (() => void) | undefined;

    loadFirebaseScript()
      .then((firebase) => {
        if (!firebase.apps.length) {
          firebase.initializeApp({
            apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
            authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
            projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          });
        }

        const auth = firebase.auth();
        authRef.current = auth;

        unsubscribe = auth.onAuthStateChanged((firebaseUser: any) => {
          if (firebaseUser) {
            setTokenGetter(() => firebaseUser.getIdToken());
            setUser(mapFirebaseUser(firebaseUser));
          } else {
            setTokenGetter(() => Promise.resolve(''));
            setUser(null);
          }
          setLoading(false);
        });
      })
      .catch(() => {
        setError('Failed to initialize authentication');
        setLoading(false);
      });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [demoMode]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (demoMode) {
      setUser(demoUser);
      return;
    }

    setError(null);
    try {
      const firebase = await loadFirebaseScript();
      const auth = authRef.current || firebase.auth();
      authRef.current = auth;
      const result = await auth.signInWithEmailAndPassword(email, password);
      setTokenGetter(() => result.user.getIdToken());
      setUser(mapFirebaseUser(result.user));
    } catch (err: any) {
      const message = getAuthErrorMessage(err.code);
      setError(message);
      throw new Error(message);
    }
  }, [demoMode]);

  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    if (demoMode) {
      setUser({
        ...demoUser,
        email,
        displayName: displayName || demoUser.displayName,
      });
      return;
    }

    setError(null);
    try {
      const firebase = await loadFirebaseScript();
      const auth = authRef.current || firebase.auth();
      authRef.current = auth;
      const result = await auth.createUserWithEmailAndPassword(email, password);
      await result.user.updateProfile({ displayName });
      await result.user.reload();

      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('User created but session not available');
      }

      setTokenGetter(() => currentUser.getIdToken());
      setUser(mapFirebaseUser(currentUser));
    } catch (err: any) {
      const message = getAuthErrorMessage(err.code);
      setError(message);
      throw new Error(message);
    }
  }, [demoMode]);

  const signOut = useCallback(async () => {
    if (demoMode) {
      setUser(demoUser);
      return;
    }

    setError(null);
    try {
      const firebase = await loadFirebaseScript();
      const auth = authRef.current || firebase.auth();
      authRef.current = auth;
      await auth.signOut();
      setTokenGetter(() => Promise.resolve(''));
      setUser(null);
    } catch (err: any) {
      setError('Failed to sign out');
      throw err;
    }
  }, [demoMode]);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider
      value={{ user, loading, error, isDemoMode: demoMode, signIn, signUp, signOut, clearError }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default useAuth;
