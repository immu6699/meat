import React, { useState } from 'react';
import { Loader2, Mail, Smartphone, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { TokenResponse } from '../types/api';

export const AuthModal: React.FC = () => {
  const { authModalOpen, closeAuthModal, loginWithTokens } = useAuth();
  const [mode, setMode] = useState<'otp' | 'email' | 'register'>('otp');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [debugOtp, setDebugOtp] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!authModalOpen) return null;

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<{ message: string; debug_otp?: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone, channel: 'sms' }),
      });
      setOtpSent(true);
      setDebugOtp(res.debug_otp || null);
      if (res.debug_otp) setOtpCode(res.debug_otp);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest<TokenResponse>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          code: otpCode,
          full_name: fullName || undefined,
          device_name: 'Customer Web',
        }),
      });
      loginWithTokens(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const endpoint = mode === 'register' ? '/auth/register' : '/auth/login';
      const body =
        mode === 'register'
          ? { full_name: fullName, email, phone: phone || undefined, password }
          : { email, password, device_name: 'Customer Web' };
      const res = await apiRequest<TokenResponse>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      loginWithTokens(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-stone-border bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={closeAuthModal}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-espresso/50 hover:bg-parchment hover:text-espresso"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="font-display text-2xl font-semibold text-espresso">Welcome to PrimeCut</h2>
        <p className="mt-1 text-sm text-espresso/60">
          Sign in to reserve festival slots, manage addresses, and track orders.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-parchment p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setMode('otp'); setError(''); }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${mode === 'otp' ? 'bg-white text-espresso shadow-sm' : 'text-espresso/60'}`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Mobile OTP
          </button>
          <button
            type="button"
            onClick={() => { setMode('email'); setError(''); }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${mode === 'email' ? 'bg-white text-espresso shadow-sm' : 'text-espresso/60'}`}
          >
            <Mail className="h-3.5 w-3.5" /> Email Login
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`rounded-lg py-2 transition ${mode === 'register' ? 'bg-white text-espresso shadow-sm' : 'text-espresso/60'}`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {mode === 'otp' ? (
          !otpSent ? (
            <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-espresso/75">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 12345"
                  className="mt-1.5 w-full rounded-lg border border-stone-border px-3.5 py-2.5 text-sm focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy/15"
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Verification OTP
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              {debugOtp && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                  Development OTP (SMS provider set to console): <strong className="tracking-widest">{debugOtp}</strong>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-espresso/75">6-Digit OTP</label>
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter OTP"
                  className="mt-1.5 w-full rounded-lg border border-stone-border px-3.5 py-2.5 text-sm tracking-widest focus:border-burgundy focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-espresso/75">Your Name (for new accounts)</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ayesha Khan"
                  className="mt-1.5 w-full rounded-lg border border-stone-border px-3.5 py-2.5 text-sm focus:border-burgundy focus:outline-none"
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify & Sign In
              </button>
              <button type="button" onClick={() => setOtpSent(false)} className="w-full text-xs font-semibold text-espresso/60 hover:text-espresso">
                Change mobile number
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleEmailAuth} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-espresso/75">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Priya Sharma"
                    className="mt-1 w-full rounded-lg border border-stone-border px-3.5 py-2 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-espresso/75">Mobile Number (optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 12345"
                    className="mt-1 w-full rounded-lg border border-stone-border px-3.5 py-2 text-sm focus:border-burgundy focus:outline-none"
                  />
                </div>
              </>
            )}
            <div>
              <label className="block text-xs font-semibold text-espresso/75">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                className="mt-1 w-full rounded-lg border border-stone-border px-3.5 py-2 text-sm focus:border-burgundy focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-espresso/75">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-stone-border px-3.5 py-2 text-sm focus:border-burgundy focus:outline-none"
              />
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'register' ? 'Create Account' : 'Sign In'}
            </button>
            {mode === 'email' && (
              <p className="text-center text-[11px] text-espresso/50">
                Demo customer: <code>customer@example.com</code> / <code>Customer@123</code>
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
