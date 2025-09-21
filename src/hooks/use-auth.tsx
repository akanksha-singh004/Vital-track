
'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
} from 'react';
import {
  onAuthStateChanged,
  signOut,
  User,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useRouter } from 'next/navigation';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  sendSignInLink: (email: string) => Promise<void>;
  logout: () => void;
  isSignInLink: (url: string) => boolean;
  signInWithLink: (email: string, url: string) => Promise<any>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  sendSignInLink: async () => {},
  logout: () => {},
  isSignInLink: () => false,
  signInWithLink: async () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const sendSignInLink = useCallback(async (email: string) => {
    const actionCodeSettings = {
      url: `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:9002'}/verify-email`,
      handleCodeInApp: true,
    };
    await sendSignInLinkToEmail(auth, email, actionCodeSettings);
  }, []);
  
  const isSignInLink = useCallback((url: string) => {
    return isSignInWithEmailLink(auth, url);
  }, []);

  const signInWithLink = useCallback((email: string, url: string) => {
    return signInWithEmailLink(auth, email, url);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    window.localStorage.removeItem('emailForSignIn');
    router.push('/login');
  }, [router]);

  const value = {
    user,
    loading,
    sendSignInLink,
    logout,
    isSignInLink,
    signInWithLink,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  return useContext(AuthContext);
};
