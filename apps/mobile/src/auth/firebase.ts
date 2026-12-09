import {
  getAuth,
  getIdToken,
  onAuthStateChanged,
  reload,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "@react-native-firebase/auth";

/**
 * The only file that talks to Firebase Auth. The native SDK keeps the sign-in in the platform's
 * secure storage and refreshes the hourly ID token; the app never stores a password or token.
 */
export interface Identity {
  uid: string;
  email: string;
  displayName: string | null;
  emailVerified: boolean;
}

function identityOf(user: User): Identity {
  return { uid: user.uid, email: user.email ?? "", displayName: user.displayName, emailVerified: user.emailVerified };
}

export const firebaseAuth = {
  subscribe(listener: (identity: Identity | null) => void) {
    return onAuthStateChanged(getAuth(), user => listener(user ? identityOf(user) : null));
  },

  async signIn(email: string, password: string): Promise<Identity> {
    const { user } = await signInWithEmailAndPassword(getAuth(), email, password);
    // Pick up a verification completed since the account was created.
    await reload(user).catch(() => undefined);
    return identityOf(getAuth().currentUser ?? user);
  },

  signOut: () => signOut(getAuth()),

  sendPasswordReset: (email: string) => sendPasswordResetEmail(getAuth(), email),

  async getToken(forceRefresh: boolean): Promise<string | null> {
    const user = getAuth().currentUser;
    return user ? getIdToken(user, forceRefresh) : null;
  },
};
