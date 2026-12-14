import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { GuestRoute, ProtectedRoute } from './components/RouteGuards.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import NewMonitor from './pages/NewMonitor.jsx';
import EditMonitor from './pages/EditMonitor.jsx';
import PublicStatus from './pages/PublicStatus.jsx';
import NotFound from './pages/NotFound.jsx';
import { PageSpinner } from './components/ui.jsx';

// The chart library is large and only this page uses it, so it's downloaded
// when the page is first opened instead of with the rest of the app.
const MonitorDetail = lazy(() => import('./pages/MonitorDetail.jsx'));

export default function App() {
  return (
    <Routes>
      {/* Public status page: its own look, no app navigation */}
      <Route path="/status/:slug" element={<PublicStatus />} />

      <Route element={<Layout />}>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/monitors/new" element={<NewMonitor />} />
          <Route
            path="/monitors/:id"
            element={
              <Suspense fallback={<PageSpinner />}>
                <MonitorDetail />
              </Suspense>
            }
          />
          <Route path="/monitors/:id/edit" element={<EditMonitor />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
