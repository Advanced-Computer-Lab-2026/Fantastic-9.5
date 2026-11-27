import { useEffect, useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { FieldError } from '../components/FieldError.jsx';
import { Icon } from '../components/Icon.jsx';
import { LoginPreview } from '../components/LoginPreview.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { invalidProps } from '../utils/fieldErrors.js';
import './LoginPage.css';

// Temporary product name until the app has its own.
const PRODUCT_NAME = 'Forma';
// Optional address for the "Contact support" link; without it the footer points people to their administrator.
const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL;

// Sign-in is limited to the domains the server accepts (see auth.service), so catch other addresses early.
const ACCOUNT_EMAIL = /^[^\s@]+@(student\.)?guc\.edu\.eg$/i;

function emailError(value) {
  if (!value.trim()) return 'Enter your email address.';
  if (!ACCOUNT_EMAIL.test(value.trim())) return 'Use the email address linked to your account.';
  return '';
}

function focusFirstInvalid(event) {
  event.currentTarget.querySelector('[aria-invalid="true"]')?.focus();
}

function Wordmark() {
  return (
    <div className="login-wordmark">
      <svg className="login-wordmark-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <rect width="32" height="32" rx="9" />
        <path d="M10 9.5h12M10 16h8M10 9.5v13" />
      </svg>
      <span>{PRODUCT_NAME}</span>
    </div>
  );
}

// A password input with a show/hide toggle. The toggle sits inside the field so the layout never shifts.
function PasswordInput({ id, value, onChange, autoComplete, placeholder, fieldProps }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-field">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        className="form-input"
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        {...fieldProps}
      />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        aria-controls={id}
        onClick={() => setVisible((v) => !v)}
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
      </button>
    </div>
  );
}

export function LoginPage() {
  const { login, requestPasswordReset, resetPassword } = useAuth();

  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'reset'

  useEffect(() => {
    const previous = document.title;
    document.title = `Sign in · ${PRODUCT_NAME}`;
    return () => { document.title = previous; };
  }, []);


  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Password reset state
  const [resetStep, setResetStep] = useState(1); // 1: request OTP, 2: submit OTP & new password
  const [resetEmail, setResetEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const clearField = (name) => setFieldErrors((current) => (current[name] ? { ...current, [name]: '' } : current));
  const fieldProps = (name) => invalidProps(`${name}-error`, fieldErrors[name]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (loginLoading) return;
    setLoginError('');
    const found = { loginEmail: emailError(loginEmail), loginPassword: loginPassword ? '' : 'Enter your password.' };
    setFieldErrors(found);
    if (found.loginEmail || found.loginPassword) { const form = e.currentTarget; setTimeout(() => focusFirstInvalid({ currentTarget: form })); return; }

    try {
      setLoginLoading(true);
      await login(loginEmail, loginPassword);
    } catch (err) {
      setLoginError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRequestOtpSubmit = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');
    if (resetLoading) return;
    const found = { resetEmail: emailError(resetEmail) };
    setFieldErrors(found);
    if (found.resetEmail) { const form = e.currentTarget; setTimeout(() => focusFirstInvalid({ currentTarget: form })); return; }

    try {
      setResetLoading(true);
      const res = await requestPasswordReset(resetEmail);
      setResetSuccess(res.message);
      setResetStep(2);
    } catch (err) {
      setResetError(err.message || 'Failed to request OTP code.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');
    if (resetLoading) return;
    const found = {
      otpCode: /^\d{6}$/.test(otpCode.trim()) ? '' : 'Enter the 6-digit code from the email.',
      newPassword: newPassword.length >= 6 ? '' : 'Use at least 6 characters.',
    };
    setFieldErrors(found);
    if (found.otpCode || found.newPassword) { const form = e.currentTarget; setTimeout(() => focusFirstInvalid({ currentTarget: form })); return; }

    try {
      setResetLoading(true);
      const res = await resetPassword(resetEmail, otpCode.trim(), newPassword);
      setResetSuccess(res.message);
      setTimeout(() => {
        setActiveTab('login');
        setLoginEmail(resetEmail);
        setLoginPassword(newPassword);
        setResetStep(1);
        setResetSuccess('');
      }, 2000);
    } catch (err) {
      setResetError(err.message || 'Failed to reset password.');
    } finally {
      setResetLoading(false);
    }
  };


  const openReset = () => {
    setActiveTab('reset');
    setFieldErrors({});
    setResetEmail((current) => current || loginEmail);
    setResetError('');
    setResetSuccess('');
  };

  return (
    <div className="login-page">
      <aside className="login-aside">
        <Wordmark />
        <div className="login-story">
          <p className="login-headline"><span>A little less chaos.</span> <span>A little more clarity.</span></p>
          <p className="login-lede">Bring your schedule, meetings and everyday plans together in one calm place.</p>
        </div>
        <LoginPreview />
      </aside>

      <main className="login-main">
        <div className="login-card">
          <div className="login-header">
            <h1>{activeTab === 'login' ? 'Welcome back' : 'Reset your password'}</h1>
            <p>{activeTab === 'login'
              ? 'Sign in to pick up where you left off.'
              : resetStep === 1
                ? 'Enter your email address and we’ll send you a one-time code.'
                : `Enter the code we sent to ${resetEmail}.`}</p>
          </div>

          {activeTab === 'login' && (
            <form onSubmit={handleLoginSubmit} noValidate>
              {loginError && <div className="alert-error" role="alert">{loginError}</div>}

              <div className="form-group">
                <label htmlFor="loginEmail" className="form-label">Email address</label>
                <input
                  id="loginEmail"
                  type="email"
                  className="form-input"
                  autoComplete="username"
                  value={loginEmail}
                  onChange={(e) => { setLoginEmail(e.target.value); clearField('loginEmail'); }}
                  {...fieldProps('loginEmail')}
                />
                <FieldError id="loginEmail-error">{fieldErrors.loginEmail}</FieldError>
              </div>

              <div className="form-group">
                <div className="login-label-row">
                  <label htmlFor="loginPassword" className="form-label">Password</label>
                  <button type="button" className="login-text-link" onClick={openReset}>Forgot password?</button>
                </div>
                <PasswordInput
                  id="loginPassword"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => { setLoginPassword(e.target.value); clearField('loginPassword'); }}
                  fieldProps={fieldProps('loginPassword')}
                />
                <FieldError id="loginPassword-error">{fieldErrors.loginPassword}</FieldError>
              </div>

              <button type="submit" className="btn-primary login-submit" disabled={loginLoading}>
                {loginLoading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          )}

          {activeTab === 'reset' && (
            <div>
              {resetError && <div className="alert-error" role="alert">{resetError}</div>}
              <BackLink label="sign in" onClick={() => {
                setActiveTab('login');
                setLoginError('');
                setFieldErrors({});
                setResetStep(1);
              }} />
              {resetSuccess && <div className="alert-success" role="status">{resetSuccess}</div>}

              {resetStep === 1 ? (
                <form onSubmit={handleRequestOtpSubmit} noValidate>
                  <div className="form-group">
                    <label htmlFor="resetEmail" className="form-label">Email address</label>
                    <input
                      id="resetEmail"
                      type="email"
                      className="form-input"
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => { setResetEmail(e.target.value); clearField('resetEmail'); }}
                      {...fieldProps('resetEmail')}
                    />
                    <FieldError id="resetEmail-error">{fieldErrors.resetEmail}</FieldError>
                  </div>

                  <button type="submit" className="btn-primary login-submit" disabled={resetLoading}>
                    {resetLoading ? 'Sending code…' : 'Send code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPasswordSubmit} noValidate>
                  <div className="form-group">
                    <label htmlFor="otpCode" className="form-label">6-digit code</label>
                    <input
                      id="otpCode"
                      type="text"
                      className="form-input"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => { setOtpCode(e.target.value); clearField('otpCode'); }}
                      {...fieldProps('otpCode')}
                    />
                    <FieldError id="otpCode-error">{fieldErrors.otpCode}</FieldError>
                  </div>

                  <div className="form-group">
                    <label htmlFor="newPassword" className="form-label">New password</label>
                    <PasswordInput
                      id="newPassword"
                      placeholder="At least 6 characters"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => { setNewPassword(e.target.value); clearField('newPassword'); }}
                      fieldProps={fieldProps('newPassword')}
                    />
                    <FieldError id="newPassword-error">{fieldErrors.newPassword}</FieldError>
                  </div>

                  <div className="reset-action-buttons">
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={resetLoading}
                      onClick={() => { setResetStep(1); setFieldErrors({}); }}
                    >
                      Back
                    </button>
                    <button type="submit" className="btn-primary" disabled={resetLoading}>
                      {resetLoading ? 'Resetting…' : 'Reset password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <p className="login-support">
            Trouble signing in?{' '}
            {SUPPORT_EMAIL
              ? <a href={`mailto:${SUPPORT_EMAIL}`}>Contact support</a>
              : 'Contact your administrator.'}
          </p>
        </div>
      </main>
    </div>
  );
}
