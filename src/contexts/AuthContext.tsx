import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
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
const PRINCIPAL_EMAIL = 'principal@giits.in';
const PRINCIPAL_PASSWORD = 'Principal@6E';

function createDefaultPrincipal(uid: string): User {
  return {
    uid,
    employeeId: 'GIITS-DIR-001',
    fullName: 'Dr P.S.N Murthy',
    email: PRINCIPAL_EMAIL,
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
    password: PRINCIPAL_PASSWORD,
    initialPassword: PRINCIPAL_PASSWORD,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  // Prevents onAuthStateChanged from racing with an active login() or logout() call
  const isAuthTransitionRef = useRef<boolean>(false);

  // Initialize active user session and subscribe cleanly
  useEffect(() => {
    let isMounted = true;
    let unsubscribe: (() => void) | undefined;

    async function resolveSessionFromLocalStorage() {
      const savedUid = localStorage.getItem(AUTH_USER_KEY);
      if (!savedUid) {
        if (isMounted) setCurrentUser(null);
        return;
      }
      let user = await StorageService.getUser(savedUid);
      if (user && user.role === 'principal' && user.fullName !== 'Dr P.S.N Murthy') {
        user = { ...user, fullName: 'Dr P.S.N Murthy' };
        await StorageService.saveUser(user, user.uid);
      }
      if (isMounted) {
        if (user && user.isActive) {
          setCurrentUser(user);
        } else {
          localStorage.removeItem(AUTH_USER_KEY);
          setCurrentUser(null);
        }
      }
    }

    async function initAuth() {
      try {
        if (isFirebaseConfigured && auth) {
          unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
            if (!isMounted) return;
            // Ignore transient auth events triggered while login() or logout() is executing
            if (isAuthTransitionRef.current) {
              return;
            }

            try {
              if (fbUser) {
                let user = await StorageService.getUser(fbUser.uid);
                if (!user && fbUser.email) {
                  user = await StorageService.getUserByEmail(fbUser.email);
                  if (user && user.uid !== fbUser.uid) {
                    const migrated = { ...user, uid: fbUser.uid };
                    await StorageService.saveUser(migrated, fbUser.uid);
                    user = migrated;
                  }
                }
                if (!user && fbUser.email?.toLowerCase() === PRINCIPAL_EMAIL) {
                  const defaultPrin = createDefaultPrincipal(fbUser.uid);
                  await StorageService.saveUser(defaultPrin, fbUser.uid);
                  user = defaultPrin;
                } else if (
                  user &&
                  fbUser.email?.toLowerCase() === PRINCIPAL_EMAIL &&
                  user.fullName !== 'Dr P.S.N Murthy'
                ) {
                  user = { ...user, fullName: 'Dr P.S.N Murthy' };
                  await StorageService.saveUser(user, fbUser.uid);
                }

                if (isMounted) {
                  if (user && user.isActive) {
                    localStorage.setItem(AUTH_USER_KEY, user.uid);
                    setCurrentUser(user);
                  } else {
                    localStorage.removeItem(AUTH_USER_KEY);
                    setCurrentUser(null);
                  }
                }
              } else {
                await resolveSessionFromLocalStorage();
              }
            } catch (err) {
              console.error('Auth state resolution error:', err);
            } finally {
              if (isMounted) setIsLoading(false);
            }
          });
        } else {
          await resolveSessionFromLocalStorage();
          if (isMounted) setIsLoading(false);
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
        if (isMounted) setIsLoading(false);
      }
    }

    initAuth();
    return () => {
      isMounted = false;
      unsubscribe?.();
    };
  }, []);

  const login = async (
    email: string,
    password?: string
  ): Promise<{ success: boolean; error?: string }> => {
    isAuthTransitionRef.current = true;
    const cleanEmail = email.trim().toLowerCase();
    const isPrincipal = cleanEmail === PRINCIPAL_EMAIL;
    const isPrincipalCorrectPass = password === PRINCIPAL_PASSWORD;

    try {
      // Clear any stale Firebase user from a different account before signing in
      if (isFirebaseConfigured && auth && auth.currentUser) {
        const curEmail = auth.currentUser.email?.toLowerCase();
        if (curEmail !== cleanEmail) {
          await fbSignOut(auth).catch(() => {});
        }
      }

      // 1. Firebase Authentication attempt
      if (isFirebaseConfigured && auth && password) {
        let fbAuthSuccess = false;
        let fbUid = '';

        try {
          const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
          fbUid = userCredential.user.uid;
          fbAuthSuccess = true;
        } catch (signInErr: any) {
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
            } catch (createErr: any) {
              if (createErr?.code === 'auth/email-already-in-use') {
                try {
                  const legacyCred = await signInWithEmailAndPassword(auth, cleanEmail, 'Principal@giits');
                  const { updatePassword: fbUpdatePassword } = await import('firebase/auth');
                  await fbUpdatePassword(legacyCred.user, PRINCIPAL_PASSWORD);
                  fbUid = legacyCred.user.uid;
                  fbAuthSuccess = true;
                } catch (syncErr) {
                  console.warn('Could not sync existing Principal password in Firebase Auth:', syncErr);
                }
              } else {
                console.warn('Could not auto-create Principal in Firebase Auth:', createErr);
              }
            }
          } else {
            const matchedUser = await StorageService.getUserByEmail(cleanEmail);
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
            user = await StorageService.getUserByEmail(cleanEmail);
            if (user && user.uid !== fbUid) {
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
              localStorage.removeItem(AUTH_USER_KEY);
              setCurrentUser(null);
              return {
                success: false,
                error: 'Account is deactivated. Contact Institutional Administration.',
              };
            }
            localStorage.setItem(AUTH_USER_KEY, user.uid);
            setCurrentUser(user);
            return { success: true };
          }
        }
      }

      // 2. Direct Principal credentials validation (local / fallback mode)
      if (isPrincipal) {
        if (!isPrincipalCorrectPass) {
          return { success: false, error: 'Invalid password for Principal credentials.' };
        }

        let principalUser = await StorageService.getUserByEmail(PRINCIPAL_EMAIL);
        if (!principalUser) {
          const defaultPrin = createDefaultPrincipal('user_principal_pradeep');
          await StorageService.saveUser(defaultPrin, 'user_principal_pradeep');
          principalUser = defaultPrin;
        } else if (
          principalUser.fullName !== 'Dr P.S.N Murthy' ||
          principalUser.password !== PRINCIPAL_PASSWORD
        ) {
          principalUser = {
            ...principalUser,
            email: PRINCIPAL_EMAIL,
            fullName: 'Dr P.S.N Murthy',
            password: PRINCIPAL_PASSWORD,
            initialPassword: PRINCIPAL_PASSWORD,
          };
          await StorageService.saveUser(principalUser, principalUser.uid);
        }

        localStorage.setItem(AUTH_USER_KEY, principalUser.uid);
        setCurrentUser(principalUser);
        return { success: true };
      }

      // 3. Faculty / HOD registered accounts validation
      const matched = await StorageService.getUserByEmail(cleanEmail);
      if (!matched) {
        return { success: false, error: 'No account registered with this email address.' };
      }
      if (!matched.isActive) {
        return {
          success: false,
          error: 'Account is deactivated. Please contact the Principal.',
        };
      }

      const expectedPassword = matched.password || matched.initialPassword || 'Giits@2026';
      if (password !== expectedPassword) {
        return {
          success: false,
          error:
            'Incorrect password. Please enter the initial password provided by your Department HOD or Administrator.',
        };
      }

      let userSession = matched;
      if (!matched.password) {
        userSession = { ...matched, password: expectedPassword, initialPassword: expectedPassword };
        await StorageService.saveUser(userSession, matched.uid);
      }

      localStorage.setItem(AUTH_USER_KEY, userSession.uid);
      setCurrentUser(userSession);
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Login failed. Please verify your credentials.',
      };
    } finally {
      isAuthTransitionRef.current = false;
    }
  };

  const logout = async () => {
    isAuthTransitionRef.current = true;
    try {
      // Clear local session BEFORE signing out of Firebase so onAuthStateChanged(null)
      // never reads a stale savedUid and logs the user back in.
      localStorage.removeItem(AUTH_USER_KEY);
      sessionStorage.clear();
      setCurrentUser(null);

      if (isFirebaseConfigured && auth) {
        await fbSignOut(auth);
      }
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      isAuthTransitionRef.current = false;
    }
  };

  const updateProfile = async (data: Partial<User>) => {
    if (!currentUser) return;
    const sanitized = { ...data };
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

  const changePassword = async (
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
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
