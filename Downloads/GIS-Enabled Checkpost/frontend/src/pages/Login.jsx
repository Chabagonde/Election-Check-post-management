import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Lock,
  User,
  ShieldCheck,
  BadgeCheck,
  UserPlus,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import AuthLayout from '../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { getRoleHomePath } from '../utils/constants';
import { extractApiError } from '../utils/formatters';

const ROLE_SEGMENTS = [
  {
    key: 'senior',
    role: 'SENIOR_ADMIN',
    segmentLabel: 'Login As Senior',
    cardTitle: 'Senior Officer Login',
    registerTitle: 'Register Senior Officer',
    cardSubtitle: 'Access your Check Post Account',
    identifier: 'senior@checkpost.gov.in',
    password: 'password123',
    icon: ShieldCheck,
  },
  {
    key: 'officer',
    role: 'CHECK_POST_OFFICER',
    segmentLabel: 'Login As Check Post Officer',
    cardTitle: 'Check Post Officer Login',
    registerTitle: 'Register Check Post Officer',
    cardSubtitle: 'Access your Check Post Account',
    identifier: 'officer@checkpost.gov.in',
    password: 'password123',
    icon: BadgeCheck,
  },
];

export default function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [activeKey, setActiveKey] = useState(null);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const activeIndex = ROLE_SEGMENTS.findIndex((s) => s.key === activeKey);
  const activeSegment = activeIndex >= 0 ? ROLE_SEGMENTS[activeIndex] : null;
  const ActiveIcon = activeSegment?.icon || ShieldCheck;

  const handleSelectSegment = (segment) => {
    setActiveKey(segment.key);
    setAuthMode('login');
    setUsername(segment.identifier);
    setPassword(segment.password);
    setError('');
  };

  const handleToggleAuthMode = () => {
    setError('');
    if (authMode === 'login') {
      setAuthMode('register');
      setFullName('');
      setUsername('');
      setPassword('');
    } else {
      setAuthMode('login');
      if (activeSegment) {
        setUsername(activeSegment.identifier);
        setPassword(activeSegment.password);
      }
    }
  };

  const handleCloseCard = () => {
    setActiveKey(null);
    setError('');
  };

  const handleForgotPassword = (e) => {
    e.preventDefault();
    toast('Please contact the Shivamogga District Police IT Administrator to reset your password.', {
      icon: 'ℹ️',
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedUser = username.trim();
    if (authMode === 'register' && fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!trimmedUser || trimmedUser.length < 3) {
      setError('Please enter a valid username or email (at least 3 characters).');
      return;
    }
    if (!password || password.length < 6) {
      setError('Please enter your password (at least 6 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const user =
        authMode === 'register'
          ? await register({
              fullName: fullName.trim(),
              username: trimmedUser,
              password,
              role: activeSegment?.role || 'CHECK_POST_OFFICER',
            })
          : await login(trimmedUser, password);
      if (rememberMe) {
        localStorage.setItem('ecp_remembered_user', trimmedUser);
      } else {
        localStorage.removeItem('ecp_remembered_user');
      }
      toast.success(
        authMode === 'register'
          ? `Account created! Welcome, ${user.fullName || user.username}`
          : `Welcome, ${user.fullName || user.username}`
      );
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      const msg = extractApiError(
        err,
        authMode === 'register'
          ? 'Could not register account.'
          : 'Invalid username/email or password.'
      );
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-10 lg:min-h-[540px] lg:flex-row lg:items-center">
        {/* LEFT CORNER: Vertical Rectangular Sliding Segment Selector */}
        <div className="flex w-full flex-col items-center lg:w-auto lg:items-start lg:self-start lg:pt-6">
          <div className="w-full max-w-[300px] rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-2.5 shadow-card backdrop-blur-sm">
            <p className="px-2 pb-2 pt-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#5D4037]">
              Select Login Role
            </p>

            {/* Sliding Track (Rectangular) */}
            <div className="relative grid grid-rows-2 rounded-sm border border-[#D7C9BA] bg-[#EFE6D8] p-1">
              {/* Smooth Sliding Dark Brown Rectangular Highlight */}
              <div
                className={`pointer-events-none absolute left-1 right-1 top-1 h-[calc(50%-4px)] rounded-sm bg-[#4E342E] shadow-sm transition-all duration-300 ease-out ${
                  activeIndex === -1
                    ? 'scale-95 opacity-0'
                    : activeIndex === 0
                    ? 'translate-y-0 opacity-100'
                    : 'translate-y-full opacity-100'
                }`}
              />

              {ROLE_SEGMENTS.map((segment) => {
                const Icon = segment.icon;
                const isActive = activeKey === segment.key;
                return (
                  <button
                    key={segment.key}
                    type="button"
                    onClick={() => handleSelectSegment(segment)}
                    className={`relative z-10 flex min-h-[44px] items-center gap-3 rounded-sm px-3 py-3 text-left text-sm font-semibold transition-colors duration-300 ${
                      isActive ? 'text-white' : 'text-[#3E2723] hover:text-[#2B180D]'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border transition-colors duration-300 ${
                        isActive
                          ? 'border-[#C8B29A]/50 bg-[#5D4037] text-white'
                          : 'border-[#D7C9BA] bg-white text-[#4E342E]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="leading-tight">{segment.segmentLabel}</span>
                  </button>
                );
              })}
            </div>

            {!activeSegment && (
              <p className="px-2 pb-1 pt-2.5 text-center text-[11px] font-medium text-[#5D4037]">
                Choose a role to open the login box
              </p>
            )}
          </div>
        </div>

        {/* RIGHT SIDE: Vertically Centered Crisp Rectangular Login Pop-Up Card */}
        <div className="flex w-full max-w-[400px] justify-center lg:mr-6 lg:justify-end">
          <div
            className={`w-full transition-all duration-300 ease-out ${
              activeSegment
                ? 'pointer-events-auto translate-y-0 scale-100 opacity-100 lg:translate-x-0'
                : 'pointer-events-none translate-y-4 scale-95 opacity-0 lg:translate-x-6 lg:translate-y-0'
            }`}
            aria-hidden={!activeSegment}
          >
            <div className="relative rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/92 px-5 py-7 shadow-[0_18px_45px_rgba(62,39,35,0.18)] backdrop-blur-md sm:px-8 sm:py-8">
              <button
                type="button"
                onClick={handleCloseCard}
                className="absolute right-3 top-3 rounded-sm border border-transparent p-1.5 text-[#8D6E63] transition-colors hover:border-[#D7C9BA] hover:bg-[#EFE6D8] hover:text-[#3E2723]"
                aria-label="Hide login card"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Centered Rectangular Top Icon Box */}
              <div className="mb-5 flex flex-col items-center text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-sm border border-[#3E2723] bg-[#4E342E] text-white shadow-sm">
                  <ActiveIcon className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-bold tracking-tight text-[#3E2723]">
                  {authMode === 'register'
                    ? activeSegment?.registerTitle || 'Register Account'
                    : activeSegment?.cardTitle || 'Log in'}
                </h2>
                <p className="mt-1 text-xs font-medium text-[#5D4037]">
                  {authMode === 'register'
                    ? 'Create a new officer account with this role'
                    : activeSegment?.cardSubtitle || 'Access your Check Post Account'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 rounded-sm border border-[#B91C1C] bg-red-50 px-3 py-2 text-xs font-medium text-[#991B1B]"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
                {authMode === 'register' && (
                  <div className="relative">
                    <UserPlus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
                    <input
                      id="fullName"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Officer Full Name"
                      aria-label="Officer Full Name"
                      className="block min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white py-2.5 pl-9 pr-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] shadow-sm focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E] disabled:bg-[#EFE6D8]"
                      disabled={submitting}
                      required
                    />
                  </div>
                )}

                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username or Email"
                    aria-label="Username or Email"
                    className="block min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white py-2.5 pl-9 pr-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] shadow-sm focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E] disabled:bg-[#EFE6D8]"
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    aria-label="Password"
                    className="block min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white py-2.5 pl-9 pr-10 text-sm text-[#3E2723] placeholder-[#A1887F] shadow-sm focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E] disabled:bg-[#EFE6D8]"
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-[#5D4037] transition-colors hover:bg-[#EFE6D8] hover:text-[#3E2723]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-0.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-3.5 w-3.5 rounded-none border-[#C8B29A] text-[#4E342E] focus:ring-[#4E342E]"
                    />
                    Remember Me
                  </label>
                  <a
                    href="#forgot-password"
                    onClick={handleForgotPassword}
                    className="font-medium text-[#5D4037] hover:text-[#3E2723] hover:underline"
                  >
                    Forgot Password?
                  </a>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-4 py-2.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#3E2723] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/40 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {authMode === 'register' ? 'Creating account...' : 'Logging in...'}
                    </>
                  ) : authMode === 'register' ? (
                    <>
                      <UserPlus className="h-4 w-4" />
                      Register &amp; Log in
                    </>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" />
                      Log in
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleToggleAuthMode}
                  disabled={submitting}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] px-3 text-xs font-bold text-[#3E2723] transition-colors hover:bg-[#EFE6D8]"
                >
                  {authMode === 'register' ? (
                    <>Back to Existing Account Login</>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      New Officer? Register / Add Account
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
}
