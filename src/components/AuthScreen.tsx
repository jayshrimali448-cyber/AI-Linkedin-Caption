import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { AuthResponse } from '../types';

interface AuthScreenProps {
  onAuthenticated: (auth: AuthResponse) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setGoogleNotice(null);
    setLoading(true);
    try {
      const response =
        mode === 'register'
          ? await api.register({ name: name.trim(), email: email.trim(), password })
          : await api.login({ email: email.trim(), password });
      onAuthenticated(response);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to authenticate. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleClick() {
    setError(null);
    setGoogleLoading(true);
    try {
      const status = await api.getGoogleStatus();
      setGoogleNotice(status.message);
    } catch {
      setGoogleNotice(
        'Google Sign-In requires Firebase Authentication or Google OAuth credentials. Please use Email and Password to continue.',
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white grid grid-cols-1 lg:grid-cols-12">
      {/* Left editorial panel */}
      <div className="relative hidden lg:flex lg:col-span-6 bg-[#111111] overflow-hidden flex-col justify-between border-r border-[#262626]">
        {!heroImgFailed ? (
          <img
            src="/src/assets/images/aspireya_auth_hero_1798557063180.jpg"
            alt="Executive consulting desk workspace"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#171717] via-[#0F172A] to-[#0A0A0A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/65 to-[#0A0A0A]/55" />

        <div className="relative z-10 p-10">
          <div className="font-display text-lg font-bold tracking-tight text-white">
            Aspireya Consulting
          </div>
          <p className="mt-1 text-sm text-[#A3A3A3]">
            AI LinkedIn Caption Studio
          </p>
        </div>

        <div className="relative z-10 p-10 max-w-xl">
          <h1 className="font-display text-[36px] font-bold tracking-tight text-white leading-[1.18] text-balance">
            Thoughtful LinkedIn storytelling, ready in seconds.
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-[#D4D4D4]">
            Craft polished career updates, project reflections, and milestone posts in English,
            Marathi, and Hindi—paired with smart hashtags and visual context from your uploaded
            photos.
          </p>

          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-3 gap-6 text-white">
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums">30 days</div>
              <div className="mt-1 text-sm text-[#A3A3A3]">Free trial access</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums">3</div>
              <div className="mt-1 text-sm text-[#A3A3A3]">Languages supported</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums">₹99/mo</div>
              <div className="mt-1 text-sm text-[#A3A3A3]">Premium after trial</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right authentication panel */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 bg-[#0A0A0A]">
        <div className="flex items-center justify-between lg:hidden pb-6 border-b border-[#262626]">
          <span className="font-display text-base font-bold tracking-tight text-white">
            Aspireya Consulting
          </span>
          <span className="text-sm text-[#A3A3A3]">Caption Studio</span>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8">
          <div className="p-7 sm:p-8 rounded-2xl bg-[#171717] border border-[#262626]">
            <div className="mb-7">
              <h2 className="font-display text-[36px] font-bold tracking-tight text-white leading-[1.16] text-balance lg:text-3xl">
                {mode === 'register' ? 'Create your account' : 'Welcome back'}
              </h2>
              <p className="mt-2.5 text-[16px] text-[#A3A3A3]">
                {mode === 'register'
                  ? 'Start your 30-day free trial for AI LinkedIn Caption Studio.'
                  : 'Sign in to continue writing and managing your saved captions.'}
              </p>
            </div>

            {/* Mode switch */}
            <div className="grid grid-cols-2 p-1 bg-[#0A0A0A] border border-[#262626] rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-[#171717] text-white border border-[#333333]'
                    : 'text-[#A3A3A3] hover:text-white border border-transparent'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-[#171717] text-white border border-[#333333]'
                    : 'text-[#A3A3A3] hover:text-white border border-transparent'
                }`}
              >
                Sign In
              </button>
            </div>

            {/* Google Sign-In button */}
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={googleLoading}
              className="w-full h-12 px-4 flex items-center justify-center gap-3 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:bg-[#1F1F1F] hover:border-[#3A3A3A] text-sm font-medium text-white transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
              )}
              <span>Continue with Google</span>
            </button>

            {googleNotice && (
              <div className="mt-3 p-3.5 rounded-xl bg-[#0A0A0A] border border-[#262626] text-xs leading-relaxed text-[#D4D4D4]">
                {googleNotice}
              </div>
            )}

            <div className="relative my-6 flex items-center">
              <div className="flex-grow border-t border-[#262626]" />
              <span className="px-3 text-xs text-[#A3A3A3] whitespace-nowrap">or with email</span>
              <div className="flex-grow border-t border-[#262626]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-sm font-medium text-white mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Deshmukh"
                    className="w-full h-12 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] text-[16px] text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25 transition-colors"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-medium text-white mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-12 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] text-[16px] text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-white mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full h-12 pl-4 pr-12 rounded-xl border border-[#262626] bg-[#0A0A0A] text-[16px] text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 h-12 w-12 flex items-center justify-center text-[#A3A3A3] hover:text-white transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#2A1215] border border-[#7F1D1D] text-sm leading-relaxed text-[#FCA5A5]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-blue-gradient w-full h-12 px-5 rounded-xl text-[16px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{mode === 'register' ? 'Creating account...' : 'Signing in...'}</span>
                  </>
                ) : (
                  <>
                    <span>{mode === 'register' ? 'Start 30-Day Free Trial' : 'Sign In to Studio'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {mode === 'register' && (
              <div className="mt-6 pt-5 border-t border-[#262626] space-y-2.5 text-sm text-[#A3A3A3]">
                <div className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <span>No payment required during your first 30 days.</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <span>₹99 per month via Razorpay only after your trial ends.</span>
                </div>
              </div>
            )}
          </div>
        </div>

        <footer className="text-sm text-[#A3A3A3] flex items-center justify-between pt-6 border-t border-[#262626]">
          <span>© {new Date().getFullYear()} Aspireya Consulting</span>
          <span>AI LinkedIn Caption Studio</span>
        </footer>
      </div>
    </div>
  );
}
