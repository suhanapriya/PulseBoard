import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import AuthForm from '../components/AuthForm.jsx';
import { useAuth } from '../hooks/useAuth.js';

// Same rules as the server (server/src/validators/auth.validators.js),
// so most mistakes are caught before a request is sent.
const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name must be at most 60 characters'),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
});

const fields = [
  { name: 'name', label: 'Name', autoComplete: 'name' },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password' },
];

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const onSubmit = async (values) => {
    await register(values);
    navigate('/', { replace: true });
  };

  return (
    <AuthForm
      title="Create your account"
      subtitle="Start monitoring your APIs and websites in a minute."
      fields={fields}
      schema={schema}
      submitLabel="Sign up"
      onSubmit={onSubmit}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-emerald-700 hover:underline">
            Log in
          </Link>
        </>
      }
    />
  );
}
