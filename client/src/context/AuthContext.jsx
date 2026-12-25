import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { authApi } from '../api/auth.js';
import { TOKEN_KEY } from '../api/http.js';

const ACTIVE_COMPANY_KEY = 'rms_active_company_id';
const AuthContext = createContext(null);

function resolveInitialCompanyId(user) {
  const memberships = user?.memberships ?? [];
  if (memberships.length === 0) return null;
  const saved = Number(localStorage.getItem(ACTIVE_COMPANY_KEY));
  if (saved && memberships.some((m) => m.company_id === saved)) return saved;
  return memberships[0].company_id;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [activeCompanyId, setActiveCompanyIdState] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  const syncUser = useCallback((u) => {
    setUser(u);
    const nextCompanyId = resolveInitialCompanyId(u);
    setActiveCompanyIdState(nextCompanyId);
    if (nextCompanyId) localStorage.setItem(ACTIVE_COMPANY_KEY, String(nextCompanyId));
    else localStorage.removeItem(ACTIVE_COMPANY_KEY);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    authApi
      .me()
      .then(syncUser)
      .catch((err) => {
        if (err.response?.status === 401) localStorage.removeItem(TOKEN_KEY);
      })
      .finally(() => setLoading(false));
  }, [syncUser]);

  const accept = useCallback(
    ({ user: u, token }) => {
      localStorage.setItem(TOKEN_KEY, token);
      syncUser(u);
    },
    [syncUser],
  );

  const login = useCallback(async (input) => accept(await authApi.login(input)), [accept]);
  const register = useCallback(async (input) => accept(await authApi.register(input)), [accept]);
  const refreshUser = useCallback(async () => syncUser(await authApi.me()), [syncUser]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ACTIVE_COMPANY_KEY);
    setUser(null);
    setActiveCompanyIdState(null);
  }, []);

  const setActiveCompanyId = useCallback((id) => {
    const num = Number(id);
    setActiveCompanyIdState(num);
    localStorage.setItem(ACTIVE_COMPANY_KEY, String(num));
  }, []);

  const activeMembership = useMemo(
    () => (user?.memberships ?? []).find((m) => m.company_id === activeCompanyId) ?? null,
    [user, activeCompanyId],
  );

  const hasGlobalRole = useCallback((...roles) => {
    const mine = user?.roles ?? [];
    return roles.some((r) => mine.includes(r));
  }, [user]);

  const hasCompanyRole = useCallback(
    (...roles) => {
      const mine = activeMembership?.roles ?? [];
      return roles.some((r) => mine.includes(r));
    },
    [activeMembership],
  );

  const hasAnyInterviewerRole = useMemo(
    () => (user?.memberships ?? []).some((m) => m.roles.includes('interviewer')),
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshUser,
        activeCompanyId,
        setActiveCompanyId,
        activeMembership,
        hasGlobalRole,
        hasCompanyRole,
        hasAnyInterviewerRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong <AuthProvider>');
  return ctx;
}
