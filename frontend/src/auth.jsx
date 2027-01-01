import { createContext, useContext, useEffect, useState } from 'react';

import { api, token } from './api.js';

const Auth = createContext(null);
export const useAuth = () => useContext(Auth);

// Keeps the signed-in user for the whole site. `ready` is false until we know who it is.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!token.get());

  useEffect(() => {
    if (!token.get()) return;
    api('auth/me')
      .then(setUser)
      .catch(problem => problem.status === 401 && token.clear())
      .finally(() => setReady(true));
  }, []);

  async function signIn(username, password) {
    token.clear();
    const { access } = await api('auth/login', { method: 'POST', body: { username, password } });
    token.set(access);
    setUser(await api('auth/me'));
  }

  const refresh = async () => setUser(await api('auth/me'));

  function signOut() {
    token.clear();
    setUser(null);
  }

  return <Auth value={{ user, ready, signIn, signOut, refresh }}>{children}</Auth>;
}
