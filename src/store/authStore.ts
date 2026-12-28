import { create } from 'zustand';
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import toast from 'react-hot-toast';

export interface UserData {
  uid: string;
  email: string | null;
  role: string;
  fullName: string;
  department?: string;
  permissions: string[];
  status?: string;
  isActive?: boolean;
}

interface AuthState {
  user: User | null;
  userData: UserData | null;
  isTeamLeader: boolean;
  roleLoading: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User | null) => void;
  setUserData: (userData: UserData | null) => void;
}

const INACTIVE_STATUSES = new Set(['inactive', 'disabled', 'deleted', 'suspended']);

async function loadActiveUserProfile(uid: string): Promise<
  | { ok: true; userData: UserData; isTeamLeader: boolean }
  | { ok: false; reason: string }
> {
  let userData: UserData | null = null;

  const directSnap = await getDoc(doc(db, 'users', uid));
  if (directSnap.exists()) {
    userData = directSnap.data() as UserData;
  } else {
    const q = query(collection(db, 'users'), where('uid', '==', uid));
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      userData = querySnapshot.docs[0].data() as UserData;
    }
  }

  if (!userData) {
    return { ok: false, reason: 'Account profile not found. Please contact your administrator.' };
  }

  const normalizedStatus = (userData.status || '').toLowerCase();
  if (userData.isActive === false || INACTIVE_STATUSES.has(normalizedStatus)) {
    return { ok: false, reason: 'This account is inactive. Please contact your administrator.' };
  }

  let isTeamLeader = false;
  try {
    const tlSnap = await getDoc(doc(db, 'teamLeaders', uid));
    isTeamLeader = tlSnap.exists();
  } catch {
    isTeamLeader = false;
  }

  return { ok: true, userData, isTeamLeader };
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  userData: null,
  isTeamLeader: false,
  roleLoading: true,
  loading: true,
  signIn: async (email: string, password: string) => {
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const profile = await loadActiveUserProfile(userCredential.user.uid);

      if (!profile.ok) {
        await firebaseSignOut(auth);
        set({
          user: null,
          userData: null,
          isTeamLeader: false,
          roleLoading: false,
          loading: false,
        });
        throw new Error(profile.reason);
      }

      set({
        user: userCredential.user,
        userData: profile.userData,
        isTeamLeader: profile.isTeamLeader,
        roleLoading: false,
        loading: false,
      });

      toast.success('Successfully signed in!');
    } catch (error: any) {
      console.error('Sign in error:', error);
      const code = error?.code || '';
      if (
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/user-disabled'
      ) {
        toast.error('Invalid email or password. Please try again.');
      } else if (code === 'auth/invalid-email') {
        toast.error('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        toast.error('Too many failed attempts. Please try again later.');
      } else {
        toast.error(error?.message || 'Failed to sign in');
      }
      throw error;
    }
  },
  signOut: async () => {
    try {
      await firebaseSignOut(auth);
      set({
        user: null,
        userData: null,
        isTeamLeader: false,
        roleLoading: false,
        loading: false,
      });
      toast.success('Successfully signed out!');
    } catch (error: any) {
      console.error('Sign out error:', error);
      toast.error(error.message || 'Failed to sign out');
      throw error;
    }
  },
  setUser: (user) => set({ user, loading: false }),
  setUserData: (userData) => set({ userData }),
}));

// Initialize auth state listener
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    useAuthStore.setState({
      user: null,
      userData: null,
      isTeamLeader: false,
      roleLoading: false,
      loading: false,
    });
    return;
  }

  useAuthStore.setState({ roleLoading: true });
  try {
    const profile = await loadActiveUserProfile(user.uid);
    if (!profile.ok) {
      await firebaseSignOut(auth);
      useAuthStore.setState({
        user: null,
        userData: null,
        isTeamLeader: false,
        roleLoading: false,
        loading: false,
      });
      return;
    }

    useAuthStore.setState({
      user,
      userData: profile.userData,
      isTeamLeader: profile.isTeamLeader,
      roleLoading: false,
      loading: false,
    });
  } catch (error) {
    console.error('Auth state verification error:', error);
    await firebaseSignOut(auth);
    useAuthStore.setState({
      user: null,
      userData: null,
      isTeamLeader: false,
      roleLoading: false,
      loading: false,
    });
  }
});
