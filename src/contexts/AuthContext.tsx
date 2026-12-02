import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '@/types';
import { StorageService } from '@/services/storageService';
import { auth, isFirebaseConfigured } from '@/firebase/config';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
} from 'firebase/auth';

interface AuthContextType {
  currentUser: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
  changePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_USER_KEY = 'giits_active_user_uid';

function createDefaultPrincipal(uid: string): User {
  return {
    uid,
    employeeId: 'GIITS-DIR-001',
    fullName: 'Dr P.S.N Murthy',
    email: 'pradeep4045t7@gmail.com',
    role: 'principal',
    departmentId: '',
    departmentName: 'GIITS Administration',
    designation: 'Professor',
    qualification: 'M.Tech, Ph.D.',
    mobileNumber: '',
    dateOfJoining: '2026-01-01',
    employmentStatus: 'Regular',
    assignedSubjects: [],
    assignedClasses: [],
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    password: 'Pradeep@2005',
    initialPassword: 'Pradeep@2005',
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Initialize active user session
  useEffect(() => {
    async function initAuth() {
      try {
        if (isFirebaseConfigured && auth) {
          onAuthStateChanged(auth, async (fbUser) => {
            if (fbUser) {
              let user = await StorageService.getUser(fbUser.uid);
              if (!user && fbUser.email?.toLowerCase() === 'pradeep4045t7@gmail.com') {
                const defaultPrin = createDefaultPrincipal(fbUser.uid);
                await StorageService.saveUser(defaultPrin, fbUser.uid);
                user = defaultPrin;
              } else if (user && fbUser.email?.toLowerCase() === 'pradeep4045t7@gmail.com' && user.fullName !== 'Dr P.S.N Murthy') {
                user = { ...user, fullName: 'Dr P.S.N Murthy' };
                await StorageService.saveUser(user, fbUser.uid);
              }
              if (user && user.isActive) {
                setCurrentUser(user);
              } else {
                setCurrentUser(null);
              }
            } else {
              const savedUid = localStorage.getItem(AUTH_USER_KEY);
              if (savedUid) {
                let user = await StorageService.getUser(savedUid);
                if (user && user.role === 'principal' && user.fullName !== 'Dr P.S.N Murthy') {
                  user = { ...user, fullName: 'Dr P.S.N Murthy' };
                  await StorageService.saveUser(user, user.uid);
                }
                setCurrentUser(user && user.isActive ? user : null);
              } else {
                setCurrentUser(null);
              }
            }
            setIsLoading(false);
          });
        } else {
          const savedUid = localStorage.getItem(AUTH_USER_KEY);
          if (savedUid) {
            let user = await StorageService.getUser(savedUid);
            if (user && user.role === 'principal' && user.fullName !== 'Dr P.S.N Murthy') {
              user = { ...user, fullName: 'Dr P.S.N Murthy' };
              await StorageService.saveUser(user, user.uid);
            }
            setCurrentUser(user && user.isActive ? user : null);
          } else {
            setCurrentUser(null);
          }
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
        setIsLoading(false);
      }
    }
    initAuth();
  }, []);

  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    const isPrincipal = cleanEmail === 'pradeep4045t7@gmail.com';
    const isPrincipalCorrectPass = password === 'Pradeep@2005';

    try {
      // 1. Firebase Authentication attempt
      if (isFirebaseConfigured && auth && password) {
        let fbAuthSuccess = false;
        let fbUid = '';

        try {
          const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
          fbUid = userCredential.user.uid;
          fbAuthSuccess = true;
        } catch (signInErr: any) {
          // If this is the designated Principal and they don't exist in Firebase Auth yet, auto-register them
          if (
            isPrincipal &&
            isPrincipalCorrectPass &&
            (signInErr.code === 'auth/user-not-found' ||
             signInErr.code === 'auth/invalid-credential' ||
             signInErr.code === 'auth/invalid-login-credentials')
          ) {
            try {
              const createdCred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
              fbUid = createdCred.user.uid;
              fbAuthSuccess = true;
            } catch (createErr) {
              console.warn('Could not auto-create Principal in Firebase Auth:', createErr);
            }
          } else {
            // For Faculty / HOD: if they exist in Firestore/storage with this password, auto-create in Firebase Auth
            const allUsers = await StorageService.getUsers();
            const matchedUser = allUsers.find((u) => u.email.toLowerCase() === cleanEmail);
            const expectedPass = matchedUser?.password || matchedUser?.initialPassword || 'Giits@2026';
            if (matchedUser && matchedUser.isActive && password === expectedPass) {
              try {
                const createdCred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
                fbUid = createdCred.user.uid;
                fbAuthSuccess = true;
              } catch (createErr) {
                console.warn('Could not auto-create Faculty in Firebase Auth:', createErr);
              }
            }
          }
        }

        if (fbAuthSuccess && fbUid) {
          let user = await StorageService.getUser(fbUid);
          if (!user) {
            const allUsers = await StorageService.getUsers();
            user = allUsers.find((u) => u.email.toLowerCase() === cleanEmail) || null;
            if (user && user.uid !== fbUid) {
              // Update user record with the active Firebase uid
              const updated = { ...user, uid: fbUid };
              await StorageService.saveUser(updated, fbUid);
              user = updated;
            }
          }
          if (!user && isPrincipal) {
            const defaultPrin = createDefaultPrincipal(fbUid);
            await StorageService.saveUser(defaultPrin, fbUid);
            user = defaultPrin;
          } else if (user && isPrincipal && user.fullName !== 'Dr P.S.N Murthy') {
            user = { ...user, fullName: 'Dr P.S.N Murthy' };
            await StorageService.saveUser(user, fbUid);
          }

          if (user) {
            if (!user.isActive) {
              await fbSignOut(auth);
              setIsLoading(false);
              return { success: false, error: 'Account is deactivated. Contact Institutional Administration.' };
            }
            setCurrentUser(user);
            localStorage.setItem(AUTH_USER_KEY, user.uid);
            setIsLoading(false);
            return { success: true };
          }
        }
      }

      // 2. Direct Principal credentials validation
      if (isPrincipal) {
        if (!isPrincipalCorrectPass) {
          setIsLoading(false);
          return { success: false, error: 'Invalid password for Principal credentials.' };
        }

        const usersList = await StorageService.getUsers();
        let principalUser = usersList.find(
          (u) => u.email.toLowerCase() === 'pradeep4045t7@gmail.com'
        );

        if (!principalUser) {
          const defaultPrin = createDefaultPrincipal('user_principal_pradeep');
          await StorageService.saveUser(defaultPrin, 'user_principal_pradeep');
          principalUser = defaultPrin;
        } else if (principalUser.fullName !== 'Dr P.S.N Murthy') {
          principalUser = { ...principalUser, fullName: 'Dr P.S.N Murthy' };
          await StorageService.saveUser(principalUser, principalUser.uid);
        }

        setCurrentUser(principalUser);
        localStorage.setItem(AUTH_USER_KEY, principalUser.uid);
        setIsLoading(false);
        return { success: true };
      }

      // 3. Faculty / HOD registered accounts validation
      const users = await StorageService.getUsers();
      const matched = users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (!matched) {
        setIsLoading(false);
        return { success: false, error: 'No account registered with this email address.' };
      }
      if (!matched.isActive) {
        setIsLoading(false);
        return { success: false, error: 'Account is deactivated. Please contact the Principal.' };
      }

      // Verify the password given by administrator or default initial password
      const expectedPassword = matched.password || matched.initialPassword || 'Giits@2026';
      if (password !== expectedPassword) {
        setIsLoading(false);
        return {
          success: false,
          error: 'Incorrect password. Please enter the initial password provided by your Department HOD or Administrator.',
        };
      }

      // If user document didn't have password saved, persist it now
      let userSession = matched;
      if (!matched.password) {
        userSession = { ...matched, password: expectedPassword, initialPassword: expectedPassword };
        await StorageService.saveUser(userSession, matched.uid);
      }

      setCurrentUser(userSession);
      localStorage.setItem(AUTH_USER_KEY, userSession.uid);
      setIsLoading(false);
      return { success: true };
    } catch (err: any) {
      setIsLoading(false);
      return { success: false, error: err.message || 'Login failed. Please verify your credentials.' };
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      if (isFirebaseConfigured && auth) {
        await fbSignOut(auth);
      }
      localStorage.removeItem(AUTH_USER_KEY);
      sessionStorage.clear();
      setCurrentUser(null);
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const updateProfile = async (data: Partial<User>) => {
    if (!currentUser) return;
    const sanitized = { ...data };
    // Prevent tampering with immutable identity or privilege fields
    delete sanitized.uid;
    delete sanitized.email;
    delete sanitized.password;
    delete sanitized.initialPassword;
    if (currentUser.role !== 'principal') {
      delete sanitized.role;
      delete sanitized.departmentId;
      delete sanitized.isActive;
    }
    const updated = { ...currentUser, ...sanitized, updatedAt: new Date().toISOString() };
    await StorageService.saveUser(updated, currentUser.uid);
    setCurrentUser(updated);
  };

  const changePassword = async (newPassword: string): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser) return { success: false, error: 'Not authenticated.' };
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    try {
      const updated = {
        ...currentUser,
        password: newPassword,
        updatedAt: new Date().toISOString(),
      };
      await StorageService.saveUser(updated, currentUser.uid);
      setCurrentUser(updated);

      // Also attempt to update password in Firebase Auth if signed in
      if (isFirebaseConfigured && auth && auth.currentUser) {
        try {
          const { updatePassword: fbUpdatePassword } = await import('firebase/auth');
          await fbUpdatePassword(auth.currentUser, newPassword);
        } catch (fbErr) {
          console.warn('Firebase Auth password update note:', fbErr);
        }
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update password.' };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        role: currentUser?.role || null,
        isAuthenticated: Boolean(currentUser),
        isLoading,
        login,
        logout,
        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
