import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

const AuthContext = createContext(null);

// The role and first name of the last user seen on this browser. Only the
// header uses it, while the session is read: it draws the links of that role
// at once instead of growing when GET /api/users/me answers. It grants
// nothing: pages wait for the real user, and the API checks every request.
const HINT_KEY = 'padelbook.header';

function readHint() {
  try {
    return JSON.parse(localStorage.getItem(HINT_KEY));
  } catch {
    return null;
  }
}

// Knows who is logged in, for the whole app. The JWT itself stays in an
// httpOnly cookie that JavaScript cannot read: the app asks GET /api/users/me.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hint] = useState(readHint);

  useEffect(() => {
    fetch('/api/users/me')
      .then((res) => (res.ok ? res.json() : null))
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (loading) return;
    try {
      if (user) {
        localStorage.setItem(
          HINT_KEY,
          JSON.stringify({ role: user.role, firstName: user.firstName }),
        );
      } else {
        localStorage.removeItem(HINT_KEY);
      }
    } catch {
      // Private browsing without storage: the header simply grows once.
    }
  }, [user, loading]);

  // What the header shows: the user, or while loading the last one seen.
  const headerUser = user ?? (loading ? hint : null);

  // Returns null on success, or the error message sent by the API.
  const login = useCallback(async (email, password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) return data.error.message;
    setUser(data);
    return null;
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  }, []);

  // setUser: the profile page updates the user after a change (FR-05).
  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, login, logout, headerUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
