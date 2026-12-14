import { Component, useEffect } from 'react'
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'

// App-level error boundary so a single screen error never blanks the app.
class ErrBoundary extends Component {
  state = { err: null }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (this.state.err) {
      return (
        <div className="grid min-h-screen place-items-center bg-app p-6 text-center">
          <div className="max-w-sm">
            <div className="text-lg font-semibold text-ink">Something went wrong</div>
            <p className="mt-1 text-sm text-ink-secondary">
              This screen hit an unexpected error. Try reloading the page.
            </p>
            <button
              onClick={() => { this.setState({ err: null }); window.location.assign('/') }}
              className="mt-4 rounded-control bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Back to home
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
import Login from './routes/Login'
import Dashboard from './routes/Dashboard'
import AllTasks from './routes/AllTasks'
import Alerts from './routes/Alerts'
import Workload from './routes/Workload'
import SalesDashboard from './routes/SalesDashboard'
import Approvals from './routes/Approvals'
import DesignerQueue from './routes/DesignerQueue'
import ItTickets from './routes/ItTickets'
import TaskWorkView from './routes/TaskWorkView'
import Reports from './routes/Reports'
import Users from './routes/Users'
import Departments from './routes/Departments'
import TaskTemplates from './routes/TaskTemplates'
import Settings from './routes/Settings'

function RoleRoutes() {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // Phones open on Task Management for every role, once per sign-in or app start (admins are already
  // there; "Home" in the bottom bar still reaches the other roles' dashboards).
  useEffect(() => {
    if (user && user.role !== 'ADMIN' && pathname === '/' && window.matchMedia('(max-width: 767px)').matches) {
      navigate('/all-tasks', { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-app text-sm text-ink-tertiary">Loading…</div>
  }
  if (!user) return <Login />

  const home = {
    ADMIN: <AllTasks />,
    SALES: <SalesDashboard />,
    DESIGNER: <DesignerQueue />,
    IT: <ItTickets />,
  }[user.role]

  return (
    <Routes>
      <Route path="/" element={home} />
      <Route path="/task/:id" element={<TaskWorkView />} />
      {/* Task Management — all roles (admin's home); the page limits non-admins to their own tasks */}
      <Route path="/all-tasks" element={<AllTasks />} />
      <Route path="/alerts" element={<Alerts />} />

      {user.role === 'ADMIN' && (
        <>
          <Route path="/overview" element={<Dashboard />} />
          <Route path="/workload" element={<Workload />} />
          <Route path="/approvals" element={<Approvals />} />
          <Route path="/templates" element={<TaskTemplates />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/departments" element={<Departments />} />
          <Route path="/users" element={<Users />} />
          <Route path="/settings" element={<Settings />} />
        </>
      )}
      {user.role === 'SALES' && <Route path="/approvals" element={<Approvals />} />}
      {user.role === 'DESIGNER' && (
        <Route path="/submitted" element={<DesignerQueue filter="submitted" title="Submitted & Completed" />} />
      )}

      <Route path="*" element={home} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ErrBoundary>
        <RoleRoutes />
      </ErrBoundary>
    </AuthProvider>
  )
}
