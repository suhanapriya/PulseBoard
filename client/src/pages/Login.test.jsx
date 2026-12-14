import { fireEvent, screen, waitFor } from '@testing-library/react';
import Login from './Login.jsx';
import { renderPage } from '../test/render.jsx';

const fill = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

describe('Login page', () => {
  it('validates before calling the API', async () => {
    const login = vi.fn();
    renderPage(<Login />, { path: '/login', auth: { user: null, login } });

    fill('Email', 'not-an-email');
    submit();

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('logs in and leaves the page', async () => {
    const login = vi.fn().mockResolvedValue({ name: 'Alice' });
    renderPage(<Login />, { path: '/login', auth: { user: null, login } });

    fill('Email', 'alice@example.com');
    fill('Password', 'correct-horse');
    submit();

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith({ email: 'alice@example.com', password: 'correct-horse' }),
    );
    expect(await screen.findByText('navigated')).toBeInTheDocument();
  });

  it("shows the server's error for wrong credentials", async () => {
    const login = vi.fn().mockRejectedValue(new Error('Invalid email or password'));
    renderPage(<Login />, { path: '/login', auth: { user: null, login } });

    fill('Email', 'alice@example.com');
    fill('Password', 'wrong-password');
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.queryByText('navigated')).not.toBeInTheDocument();
  });
});
