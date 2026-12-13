import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import { AxiosError } from 'axios';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import TurnstileWidget, { TURNSTILE_SITE_KEY } from './TurnstileWidget';

// Matches the error shapes returned by `validate.middleware.ts` and `auth.controller.ts`
interface ApiErrorPayload {
  error?: string;
  field?: string;
  attemptsLeft?: number;
  details?: Array<{ field: string; message: string }>;
}

// 3-step state machine for the forgot-password OTP flow
type ForgotStep = 'email' | 'otp' | 'password';

/*!
* @brief Unified authentication dialog handling Log In, Sign Up, and 3-step Forgot Password
*
* Rendered once at the root in `App.tsx` and driven by `AuthContext.authModal`.
* Keeping all three modes in one modal avoids extra routes and preserves the user's current page.
*/
export default function AuthModal() {
  const { authModal, openAuthModal, closeAuthModal, login, register } = useAuth();

  // Shared login/register form fields
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot-password step state (`email` -> `otp` -> `password`)
  const [forgotStep, setForgotStep] = useState<ForgotStep>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Submission & feedback state
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Clear stale errors and password inputs whenever the modal switches modes or closes
  useEffect(() => {
    setFormError(null);
    setFieldErrors({});
    setPassword('');
    setShowPassword(false);
    setTurnstileToken(null);

    // Preserve `formSuccess` when transitioning from `forgot` -> `login` so the user sees
    // the "Password updated!" banner on the login screen.
    if (authModal !== 'login') {
      setFormSuccess(null);
    }

    if (authModal === 'forgot') {
      setForgotStep('email');
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      // Convenience: if the user already typed an email into the login box, carry it over
      if (identifier.includes('@')) {
        setResetEmail(identifier.trim());
      }
    }
  }, [authModal]);

  if (!authModal) {
    return null;
  }

  const isLogin = authModal === 'login';
  const isForgot = authModal === 'forgot';

  // Client-side pre-validation mirrors `server/src/validations/auth.validation.ts`
  // so obvious typos are caught immediately without a network round-trip.
  function validateClientSide(): boolean {
    const errors: Record<string, string> = {};

    if (isLogin) {
      if (!identifier.trim()) {
        errors.identifier = 'Please enter your email or username';
      }
      if (!password) {
        errors.password = 'Please enter your password';
      }
    } else {
      if (username.trim().length < 3 || username.trim().length > 20) {
        errors.username = 'Username must be 3–20 characters';
      } else if (!/^[a-zA-Z0-9_-]+$/.test(username.trim())) {
        errors.username = 'Only letters, numbers, underscores, and hyphens allowed';
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = 'Please enter a valid email address';
      }

      if (password.length < 8) {
        errors.password = 'Password must be at least 8 characters';
      } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        errors.password = 'Password must include both a letter and a number';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  // Handle Log In and Sign Up submissions
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!validateClientSide()) {
      return;
    }

    setSubmitting(true);
    try {
      if (isLogin) {
        await login(identifier.trim(), password); // Closes modal automatically on success
      } else {
        if (TURNSTILE_SITE_KEY && !turnstileToken) {
          setFormError('Please complete the verification challenge.');
          setSubmitting(false);
          return;
        }
        await register({
          username: username.trim(),
          email: email.trim(),
          password,
          displayName: displayName.trim() || undefined,
          turnstileToken: turnstileToken ?? undefined,
        });
      }
    } catch (err) {
      if (!isLogin) {
        setTurnstileToken(null);
        setTurnstileResetKey((k) => k + 1); // Turnstile tokens are single-use; force a fresh challenge
      }
      const axiosErr = err as AxiosError<ApiErrorPayload>;
      const data = axiosErr.response?.data;

      // Map structured Zod `details` or single-field conflict errors (`409`) onto individual inputs
      if (data?.details && data.details.length > 0) {
        const nextFieldErrors: Record<string, string> = {};
        for (const item of data.details) {
          nextFieldErrors[item.field] = item.message;
        }
        setFieldErrors(nextFieldErrors);
        setFormError(data.error || 'Please fix the highlighted fields');
      } else if (data?.field && data?.error) {
        setFieldErrors({ [data.field]: data.error });
        setFormError(data.error);
      } else {
        setFormError(data?.error || 'Something went wrong. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  // Forgot-password Step 1: request a 6-digit OTP valid for 5 minutes
  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedEmail = resetEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldErrors({ resetEmail: 'Please enter a valid email address' });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.post('/auth/forgot-password', { email: trimmedEmail });
      setOtp('');
      setForgotStep('otp');
      setFormSuccess(`A 6-digit code was sent to ${trimmedEmail}. It expires in 5 minutes.`);
    } catch (err) {
      const axiosErr = err as AxiosError<ApiErrorPayload>;
      setFormError(axiosErr.response?.data?.error || 'Failed to send code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  // Forgot-password Step 2: verify the 6-digit OTP (server enforces max 3 attempts)
  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedOtp = otp.trim();
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setFieldErrors({ otp: 'Please enter the 6-digit numeric code' });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.post('/auth/verify-otp', {
        email: resetEmail.trim(),
        otp: trimmedOtp,
      });
      setForgotStep('password');
      setFormSuccess('Code verified! Enter your new password below.');
    } catch (err) {
      const axiosErr = err as AxiosError<ApiErrorPayload>;
      const data = axiosErr.response?.data;
      setFormError(data?.error || 'Invalid or expired code.');

      // Once all 3 attempts are burned, the server deletes the OTP — bounce back to Step 1
      if (data?.attemptsLeft === 0) {
        setForgotStep('email');
        setOtp('');
      }
    } finally {
      setSubmitting(false);
    }
  }

  // Forgot-password Step 3: submit the new password and return the user to the Log In view
  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const errors: Record<string, string> = {};
    if (newPassword.length < 8) {
      errors.newPassword = 'Password must be at least 8 characters';
    } else if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      errors.newPassword = 'Password must include both a letter and a number';
    }
    if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', {
        email: resetEmail.trim(),
        newPassword,
      });

      // Pre-fill the login box with their email and take them back to Log In
      setIdentifier(resetEmail.trim());
      setFormSuccess('Password updated! Please log in with your new password.');
      openAuthModal('login');
    } catch (err) {
      const axiosErr = err as AxiosError<ApiErrorPayload>;
      setFormError(axiosErr.response?.data?.error || 'Could not reset password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  // Renders the active step of the 3-step forgot-password flow
  function renderForgotPasswordForm() {
    if (forgotStep === 'email') {
      return (
        <form onSubmit={handleSendOtp} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="reset-email">
              Account Email
            </label>
            <input
              id="reset-email"
              type="email"
              className="form-input"
              placeholder="you@example.com"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              autoComplete="email"
              autoFocus
            />
            {fieldErrors.resetEmail && (
              <div className="form-error">{fieldErrors.resetEmail}</div>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: '100%', padding: '11px 18px', fontSize: '0.95rem', marginTop: '4px' }}
          >
            {submitting ? 'Sending code...' : 'Send 6-Digit Code'}
          </button>
        </form>
      );
    }

    if (forgotStep === 'otp') {
      return (
        <form onSubmit={handleVerifyOtp} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="reset-otp">
              Verification Code
            </label>
            <input
              id="reset-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              className="form-input"
              placeholder="123456"
              value={otp}
              // Strip non-digit characters so pasting `"123 456"` still works cleanly
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{ letterSpacing: '0.3em', fontWeight: 700, textAlign: 'center', fontSize: '1.1rem' }}
              autoFocus
            />
            {fieldErrors.otp && <div className="form-error">{fieldErrors.otp}</div>}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: '100%', padding: '11px 18px', fontSize: '0.95rem', marginTop: '4px' }}
          >
            {submitting ? 'Verifying...' : 'Verify Code'}
          </button>

          <div style={{ marginTop: '12px', textAlign: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setFormSuccess(null);
                setForgotStep('email');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--reddit-blue)',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Use a different email or resend code
            </button>
          </div>
        </form>
      );
    }

    return (
      <form onSubmit={handleResetPassword} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="new-password">
            New Password
          </label>
          <div style={{ position: 'relative' }}>
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              className="form-input"
              placeholder="Min 8 chars, letters & numbers"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              style={{ paddingRight: '42px' }}
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-secondary)',
                display: 'flex',
                padding: '4px',
              }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {fieldErrors.newPassword && (
            <div className="form-error">{fieldErrors.newPassword}</div>
          )}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="confirm-new-password">
            Confirm New Password
          </label>
          <input
            id="confirm-new-password"
            type={showPassword ? 'text' : 'password'}
            className="form-input"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
          />
          {fieldErrors.confirmPassword && (
            <div className="form-error">{fieldErrors.confirmPassword}</div>
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitting}
          style={{ width: '100%', padding: '11px 18px', fontSize: '0.95rem', marginTop: '4px' }}
        >
          {submitting ? 'Updating password...' : 'Change Password'}
        </button>
      </form>
    );
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal(); // Dismiss when clicking outside the card
      }}
    >
      <div className="modal-card">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={closeAuthModal}
          aria-label="Close modal"
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            padding: '6px',
          }}
        >
          <X size={20} />
        </button>

        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <span className="navbar-logo-dot" style={{ width: '28px', height: '28px', fontSize: '0.95rem' }}>
              r
            </span>
            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Reddit Clone
            </span>
          </div>
          <h2 id="auth-modal-title" style={{ margin: '0 0 6px', fontSize: '1.5rem' }}>
            {isForgot ? 'Reset Password' : isLogin ? 'Log In' : 'Sign Up'}
          </h2>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            {isForgot
              ? forgotStep === 'email'
                ? 'Enter your email and we will send a 6-digit code valid for 5 minutes.'
                : forgotStep === 'otp'
                  ? 'Enter the 6-digit code sent to your email (up to 3 tries).'
                  : 'Choose a strong new password for your account.'
              : isLogin
                ? 'Welcome back! Enter your credentials to continue.'
                : 'Create your account to customize your profile and join discussions.'}
          </p>
        </div>

        {formError && <div className="alert alert-error">{formError}</div>}
        {formSuccess && <div className="alert alert-success">{formSuccess}</div>}

        {isForgot ? (
          renderForgotPasswordForm()
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            {isLogin ? (
              <div className="form-group">
                <label className="form-label" htmlFor="login-identifier">
                  Email or Username
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  className="form-input"
                  placeholder="u/username or email@example.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  autoFocus
                />
                {fieldErrors.identifier && (
                  <div className="form-error">{fieldErrors.identifier}</div>
                )}
              </div>
            ) : (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-username">
                    Username
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    className="form-input"
                    placeholder="e.g. alex_dev"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    autoFocus
                  />
                  {fieldErrors.username && (
                    <div className="form-error">{fieldErrors.username}</div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-email">
                    Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    className="form-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                  />
                  {fieldErrors.email && (
                    <div className="form-error">{fieldErrors.email}</div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-display-name">
                    Display Name <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>(optional)</span>
                  </label>
                  <input
                    id="reg-display-name"
                    type="text"
                    className="form-input"
                    placeholder="How your name appears on your profile"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                  {fieldErrors.displayName && (
                    <div className="form-error">{fieldErrors.displayName}</div>
                  )}
                </div>
              </>
            )}

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label className="form-label" htmlFor="auth-password" style={{ marginBottom: 0 }}>
                  Password
                </label>
                {isLogin && (
                  <button
                    type="button"
                    onClick={() => openAuthModal('forgot')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--reddit-blue)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  placeholder={isLogin ? 'Enter password' : 'Min 8 chars, letters & numbers'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  style={{ paddingRight: '42px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-secondary)',
                    display: 'flex',
                    padding: '4px',
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {fieldErrors.password && (
                <div className="form-error">{fieldErrors.password}</div>
              )}
            </div>

            {!isLogin && (
              <TurnstileWidget
                onVerify={(token) => setTurnstileToken(token)}
                onExpire={() => setTurnstileToken(null)}
                resetKey={turnstileResetKey}
              />
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ width: '100%', padding: '11px 18px', fontSize: '0.95rem', marginTop: '4px' }}
            >
              {submitting
                ? isLogin
                  ? 'Logging in...'
                  : 'Creating account...'
                : isLogin
                  ? 'Log In'
                  : 'Create Account'}
            </button>
          </form>
        )}

        <p style={{ marginTop: '18px', marginBottom: 0, fontSize: '0.875rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
          {isForgot ? (
            <>
              Remember your password?{' '}
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--reddit-blue)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Back to Log In
              </button>
            </>
          ) : (
            <>
              {isLogin ? 'New to Reddit Clone? ' : 'Already have an account? '}
              <button
                type="button"
                onClick={() => openAuthModal(isLogin ? 'register' : 'login')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--reddit-blue)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {isLogin ? 'Sign Up' : 'Log In'}
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
