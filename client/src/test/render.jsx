import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthContext } from '../context/authContext.js';

export const testUser = {
  id: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  statusSlug: 'alice-1a2b',
};

// Renders a page inside a router and a fake auth context.
//   renderPage(<Login />, { path: '/login', auth: { login: vi.fn() } })
// Other routes render a marker, so tests can check where the page navigated.
export function renderPage(ui, { path = '/', route = path, auth = {} } = {}) {
  const authValue = {
    user: testUser,
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    ...auth,
  };

  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter
        initialEntries={[route]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path={path} element={ui} />
          <Route path="*" element={<p>navigated</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}
