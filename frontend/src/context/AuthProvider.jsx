import { useState } from 'react';
import AuthContext from './AuthContext';

function getStoredUser() {
  const id = sessionStorage.getItem('userId');

  if (!id) {
    return null;
  }

  return {
    id: id,
    name: sessionStorage.getItem('userName'),
    email: sessionStorage.getItem('userEmail')
  };
}

function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('token'));
  const [user, setUser] = useState(getStoredUser);

  function login(authData) {
    sessionStorage.setItem('token', authData.token);
    sessionStorage.setItem('userId', authData.user.id);
    sessionStorage.setItem('userName', authData.user.name);
    sessionStorage.setItem('userEmail', authData.user.email);
    setToken(authData.token);
    setUser(authData.user);
  }

  function logout() {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('userId');
    sessionStorage.removeItem('userName');
    sessionStorage.removeItem('userEmail');
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ token: token, user: user, login: login, logout: logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
