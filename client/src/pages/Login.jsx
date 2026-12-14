import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import AuthForm from '../components/AuthForm.jsx';
import { useAuth } from '../hooks/useAuth.js';

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const fields = [
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const onSubmit = async (values) => {
    await login(values);
    // Back to the page that sent us here, or the dashboard.
    navigate(location.state?.from ?? '/', { replace: true });
  };

  return (
    <AuthForm
      title="Log in"
      subtitle="Welcome back. See how your services are doing."
      fields={fields}
      schema={schema}
      submitLabel="Log in"
      onSubmit={onSubmit}
      footer={
        <>
          No account yet?{' '}
          <Link to="/register" className="font-medium text-emerald-700 hover:underline">
            Sign up
          </Link>
        </>
      }
    />
  );
}
