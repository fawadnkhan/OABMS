import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button } from './ui'
import type { ReactNode } from 'react'

function Layout({ children }: { children: ReactNode }) {
  const { profile, userId, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/')
  }

  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold text-stone-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-sm font-bold text-white">
              SB
            </span>
            SlotWise
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <NavLink
              to="/"
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? 'bg-stone-100 text-stone-900' : 'text-stone-600 hover:text-stone-900'
                }`
              }
            >
              Find Businesses
            </NavLink>
            {userId && (
              <NavLink
                to="/my-appointments"
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? 'bg-stone-100 text-stone-900' : 'text-stone-600 hover:text-stone-900'
                  }`
                }
              >
                My Appointments
              </NavLink>
            )}
            {profile?.role === 'business_admin' && (
              <NavLink
                to="/business"
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? 'bg-stone-100 text-stone-900' : 'text-stone-600 hover:text-stone-900'
                  }`
                }
              >
                Business Dashboard
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {userId ? (
              <>
                <span className="hidden text-sm text-stone-600 sm:inline">
                  {profile?.full_name || 'Account'}
                </span>
                <Button variant="secondary" size="sm" onClick={handleSignOut}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm">Get started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>

      <footer className="border-t border-stone-200 bg-white py-6 text-center text-sm text-stone-500">
        SlotWise — book appointments with businesses you trust.
      </footer>
    </div>
  )
}

export default Layout
