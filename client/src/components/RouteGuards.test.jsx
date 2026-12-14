import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../context/authContext.js';
import { GuestRoute, ProtectedRoute } from './RouteGuards.jsx';

function renderAt(entry, user) {
  return render(
    <AuthContext.Provider value={{ user, loading: false }}>
      <MemoryRouter
        initialEntries={[entry]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<p>login page</p>} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<p>dashboard</p>} />
            <Route path="/monitors/:id" element={<p>monitor page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('route guards', () => {
  it('sends a logged-out visitor to the login page', () => {
    renderAt('/monitors/abc', null);
    expect(screen.getByText('login page')).toBeInTheDocument();
  });

  it('after logging in, goes back to the page the user wanted', () => {
    // What ProtectedRoute leaves in the history state when it redirects
    renderAt({ pathname: '/login', state: { from: '/monitors/abc' } }, { name: 'Alice' });
    expect(screen.getByText('monitor page')).toBeInTheDocument();
  });

  it('a logged-in user opening /login directly goes to the dashboard', () => {
    renderAt('/login', { name: 'Alice' });
    expect(screen.getByText('dashboard')).toBeInTheDocument();
  });
});
