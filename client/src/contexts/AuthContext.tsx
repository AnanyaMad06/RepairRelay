import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

interface AuthUser {
  id: string
  email: string
  name: string
  role: string
  phone?: string
  customer?: any
  repairman?: any
}

interface AuthContextType {
  user: AuthUser | null
  token: string | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (data: any) => Promise<void>
  logout: () => void
  setUser: (user: AuthUser | null, token: string | null) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null)
  const [token, setTokenState] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const t = localStorage.getItem('rr_token')
    const u = localStorage.getItem('rr_user')
    if (t && u) {
      try {
        setTokenState(t)
        setUserState(JSON.parse(u))
      } catch {
        localStorage.removeItem('rr_token')
        localStorage.removeItem('rr_user')
      }
    }
    setIsLoading(false)
  }, [])

  const login = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!res.ok) throw new Error(await res.text())
    const data = await res.json()
    setTokenState(data.token)
    setUserState(data.user)
    localStorage.setItem('rr_token', data.token)
    localStorage.setItem('rr_user', JSON.stringify(data.user))
  }

  const register = async (data: any) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    if (!res.ok) throw new Error(await res.text())
    const result = await res.json()
    setTokenState(result.token)
    setUserState(result.user)
    localStorage.setItem('rr_token', result.token)
    localStorage.setItem('rr_user', JSON.stringify(result.user))
  }

  const logout = () => {
    setUserState(null)
    setTokenState(null)
    localStorage.removeItem('rr_token')
    localStorage.removeItem('rr_user')
  }

  const setUser = (u: AuthUser | null, t: string | null) => {
    setUserState(u)
    setTokenState(t)
    if (u && t) {
      localStorage.setItem('rr_token', t)
      localStorage.setItem('rr_user', JSON.stringify(u))
    } else {
      localStorage.removeItem('rr_token')
      localStorage.removeItem('rr_user')
    }
  }

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
