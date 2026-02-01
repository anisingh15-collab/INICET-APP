'use client';

import { useState, useEffect, createContext, useContext, ReactNode, useCallback, useRef } from 'react';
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
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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

// Load Firebase from CDN script
function loadFirebaseScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    // Check if already loaded
    if ((window as any).firebase) {
      resolve();
      return;
    }

    // Firebase App script
    const appScript = document.createElement('script');
    appScript.src = 'https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js';
    appScript.async = true;

    appScript.onload = () => {
      // Firebase Auth script
      const authScript = document.createElement('script');
      authScript.src = 'https://www.gstatic.com/firebasejs/10.7.0/firebase-auth-compat.js';
      authScript.async = true;
      authScript.onload = () => resolve();
      authScript.onerror = reject;
      document.head.appendChild(authScript);
    };

    appScript.onerror = reject;
    document.head.appendChild(appScript);
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const authRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      setLoading(false);
      return;
    }

    let unsubscribe: (() => void) | undefined;

    loadFirebaseScript()
      .then(() => {
        const firebase = (window as any).firebase;

        // Initialize Firebase
        if (!firebase.apps.length) {
          firebase.initializeApp({
            apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
            authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
            projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          });
        }

        const auth = firebase.auth();
        authRef.current = auth;
        setIsReady(true);

        // Listen to auth state
        unsubscribe = auth.onAuthStateChanged((firebaseUser: any) => {
          if (firebaseUser) {
            // IMPORTANT: Set token getter BEFORE setting user to ensure
            // API calls triggered by user state change have the token ready
            setTokenGetter(() => firebaseUser.getIdToken());
            setUser({
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName,
              getIdToken: () => firebaseUser.getIdToken(),
            });
          } else {
            setTokenGetter(() => Promise.resolve(''));
            setUser(null);
          }
          setLoading(false);
        });
      })
      .catch((err) => {
        console.error('Failed to load Firebase:', err);
        setLoading(false);
      });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!authRef.current) throw new Error('Auth not initialized');
    setError(null);
    try {
      const result = await authRef.current.signInWithEmailAndPassword(email, password);
      // Set token getter for API calls immediately
      setTokenGetter(() => result.user.getIdToken());
      setUser({
        uid: result.user.uid,
        email: result.user.email,
        displayName: result.user.displayName,
        getIdToken: () => result.user.getIdToken(),
      });
    } catch (err: any) {
      const message = getAuthErrorMessage(err.code);
      setError(message);
      throw new Error(message);
    }
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    if (!authRef.current) throw new Error('Auth not initialized');
    setError(null);
    try {
      const result = await authRef.current.createUserWithEmailAndPassword(email, password);
      await result.user.updateProfile({ displayName });
      // Set token getter for API calls immediately
      setTokenGetter(() => result.user.getIdToken());
      setUser({
        uid: result.user.uid,
        email: result.user.email,
        displayName: displayName,
        getIdToken: () => result.user.getIdToken(),
      });
    } catch (err: any) {
      const message = getAuthErrorMessage(err.code);
      setError(message);
      throw new Error(message);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!authRef.current) throw new Error('Auth not initialized');
    setError(null);
    try {
      await authRef.current.signOut();
      setUser(null);
    } catch (err: any) {
      setError('Failed to sign out');
      throw err;
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider value={{ user, loading, error, signIn, signUp, signOut, clearError }}>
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
