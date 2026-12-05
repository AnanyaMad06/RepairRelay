import { useState, useEffect } from 'react'
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { Phone as PhoneIcon } from 'lucide-react'

import Chat from './components/Chat'
import CustomerDashboard from './components/CustomerDashboard'
import RepairmanDashboard from './components/RepairmanDashboard'
import AdminDashboard from './components/AdminDashboard'
import Login from './components/Login'
import Register from './components/Register'

// Role-gate wrapper
function RoleGate({ children, allowedRoles }: { children: JSX.Element; allowedRoles: string[] }) {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isLoading && user && !allowedRoles.includes(user.role)) {
      navigate('/unauthorized')
    }
  }, [user, isLoading, allowedRoles, navigate])

  if (isLoading) return null
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

function CustomerRoute({ children }: { children: JSX.Element }) {
  return <RoleGate allowedRoles={['CUSTOMER']}>{children}</RoleGate>
}

function RepairmanRoute({ children }: { children: JSX.Element }) {
  return <RoleGate allowedRoles={['REPAIRMAN']}>{children}</RoleGate>
}

function AdminRoute({ children }: { children: JSX.Element }) {
  return <RoleGate allowedRoles={['ADMIN']}>{children}</RoleGate>
}

// Simple link component
function NavLink({ to, children }: { to: string; children: React.ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const active = location.pathname === to || location.pathname.startsWith(to + '/')
  return (
    <button
      onClick={() => navigate(to)}
      className={`text-sm font-medium px-3 py-1.5 rounded-md transition-colors ${
        active
          ? 'bg-brand-50 text-brand-700'
          : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {children}
    </button>
  )
}

export default function App() {
  const { user, logout, isLoading } = useAuth()

  const defaultRoute =
    user.role === 'ADMIN' ? '/admin' : user.role === 'REPAIRMAN' ? '/repairman' : '/customer'
  const nav = useNavigate()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
      </div>
    )
  }

  if (!user) {
    return (
      <Router>
        <Routes>
          <Route path="/login" element={<Login onRegister={() => nav('/register')} />} />
          <Route path="/register" element={<Register onLogin={() => nav('/login')} />} />
          <Route path="/" element={
            <Navigate to={(() => {
              const stored = localStorage.getItem('rr_user')
              if (!stored) return '/login'
              try {
                const u = JSON.parse(stored)
                return u.role === 'ADMIN' ? '/admin' : u.role === 'REPAIRMAN' ? '/repairman' : '/customer'
              } catch {
                return '/login'
              }
            })()} replace />
          } />
        </Routes>
      </Router>
    )
  }

  return (
    <Router>
      <nav className="border-b border-slate-200 bg-white sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PhoneIcon className="w-5 h-5 text-brand-600" />
            <span className="font-bold text-xl tracking-tight text-slate-900">RepairRelay</span>
          </div>
          <div className="flex items-center gap-4">
            <NavLink to="/customer">Customer</NavLink>
            <NavLink to="/repairman">Repairman</NavLink>
            <NavLink to="/admin">Admin</NavLink>
            <span className="text-xs font-medium text-slate-400">{user.role}</span>
            <button
              onClick={logout}
              className="text-sm text-red-600 hover:text-red-800 underline"
            >
              Sign out
            </button>
          </div>
        </div>
      </nav>

      <div className="p-4">
        <Routes>
          <Route
            path="/customer"
            element={<CustomerRoute><CustomerDashboard /></CustomerRoute>}
          />
          <Route
            path="/repairman"
            element={<RepairmanRoute><RepairmanDashboard /></RepairmanRoute>}
          />
          <Route
            path="/admin"
            element={<AdminRoute><AdminDashboard /></AdminRoute>}
          />
          <Route path="/" element={<Navigate to={defaultRoute} replace />} />
          <Route path="/unauthorized" element={
            <div className="card p-8 text-center">
              <h2 className="text-lg font-bold text-slate-900">Not authorized</h2>
              <p className="text-slate-600">Your role does not have access to this page.</p>
              <button
                onClick={() => nav(defaultRoute)}
                className="btn-primary mt-4"
              >
                Go to dashboard
              </button>
            </div>
          } />
        </Routes>
      </div>
    </Router>
  )
}
