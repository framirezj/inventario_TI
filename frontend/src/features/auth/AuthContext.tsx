import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  api,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '@/shared/api/client'
import type { TokenResponse, UsuarioRead } from '@/shared/api/types'

interface AuthContextValue {
  user: UsuarioRead | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  isAdmin: boolean
  login: (username: string, pin: string) => Promise<UsuarioRead>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(() => getStoredToken())
  const [user, setUser] = useState<UsuarioRead | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()))

  const clearSession = useCallback(() => {
    setStoredToken(null)
    setToken(null)
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    setUnauthorizedHandler(clearSession)
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  useEffect(() => {
    if (!token) {
      setIsLoading(false)
      return
    }
    let active = true
    setIsLoading(true)
    api
      .get<UsuarioRead>('/auth/me')
      .then((me) => {
        if (active) setUser(me)
      })
      .catch(() => {
        if (active) clearSession()
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [token, clearSession])

  const login = useCallback(async (username: string, pin: string) => {
    const res = await api.postForm<TokenResponse>(
      '/auth/login',
      { username: username.trim(), password: pin },
      { skipAuth: true, skipUnauthorizedRedirect: true },
    )
    setStoredToken(res.access_token)
    setToken(res.access_token)
    setUser(res.usuario)
    return res.usuario
  }, [])

  const logout = useCallback(() => {
    clearSession()
  }, [clearSession])

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.rol === 'admin',
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
