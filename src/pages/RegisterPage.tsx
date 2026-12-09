import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/FormFields';

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [role, setRole] = useState<'customer' | 'owner'>(
    searchParams.get('role') === 'owner' ? 'owner' : 'customer'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const user = await register({ name, email, phone, password, role });
      showToast(`Account created for ${user.name}`, 'success');
      navigate(user.role === 'owner' ? '/owner' : '/');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Registration failed'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white border border-[#E5E5E5] rounded-xl p-8">
        <h1 className="font-display text-2xl font-bold text-[#252525]">Create your account</h1>
        <p className="mt-1.5 text-sm text-[#777777]">
          Join Bon Appétit to order from local kitchens or manage your own restaurant.
        </p>

        <div className="mt-6 mb-6 flex items-center gap-1 p-1 bg-[#F5F5F5] rounded-lg">
          <button
            type="button"
            onClick={() => setRole('customer')}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              role === 'customer' ? 'bg-white text-[#252525] shadow-sm' : 'text-[#777777]'
            }`}
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => setRole('owner')}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              role === 'owner' ? 'bg-white text-[#252525] shadow-sm' : 'text-[#777777]'
            }`}
          >
            Restaurant Owner
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label={role === 'owner' ? 'Owner / Hospitality Name' : 'Full Name'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Priya Nair"
            required
          />
          <Input
            label="Email Address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
          <Input
            label="Phone Number"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            required
          />
          <Button type="submit" loading={submitting} className="w-full">
            {role === 'owner' ? 'Register as Kitchen Partner' : 'Create Customer Account'}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-[#777777]">
          Already registered?{' '}
          <Link to="/login" className="text-[#252525] font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
