import { createContext } from 'react';

// Holds { user, loading, login, register, logout }. Filled by AuthProvider,
// read with the useAuth() hook.
export const AuthContext = createContext(null);
