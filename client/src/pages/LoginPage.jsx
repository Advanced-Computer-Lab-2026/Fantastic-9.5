import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { FieldError } from '../components/FieldError.jsx';
import { invalidProps } from '../utils/fieldErrors.js';

const GUC_EMAIL = /^[^\s@]+@(student\.)?guc\.edu\.eg$/i;

function emailError(value) {
  if (!value.trim()) return 'Enter your GUC email.';
  if (!GUC_EMAIL.test(value.trim())) return 'Use your GUC email, ending in @guc.edu.eg or @student.guc.edu.eg.';
  return '';
}

function focusFirstInvalid(event) {
  event.currentTarget.querySelector('[aria-invalid="true"]')?.focus();
}
import { useAuth } from '../hooks/useAuth.js';
import campusPhoto from '../assets/guc-campus-d-building.jpg';
import './LoginPage.css';

export function LoginPage() {
  const { login, requestPasswordReset, resetPassword } = useAuth();

  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'reset'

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

  return (
    <div className="login-page">
      <aside className="login-aside">
        <div className="login-brand">
          <svg className="login-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="2" y="2" width="9" height="12" rx="1.5" />
            <rect x="13" y="2" width="9" height="7" rx="1.5" />
            <rect x="2" y="16" width="9" height="6" rx="1.5" />
            <rect x="13" y="11" width="9" height="11" rx="1.5" />
          </svg>
          <span>GUC Schedule</span>
        </div>
        <div className="login-campus">
          <p className="login-university">German University in Cairo</p>
          <p className="login-intro">GUC Schedule is the university’s scheduling system for term schedules, advising and student requests.</p>
          <figure className="login-campus-photo">
            <img src={campusPhoto} alt="The glass and orange façades of GUC’s D Building" width="684" height="411" loading="lazy" />
            <figcaption>Photo by Marzouk and Atwa, SCIRJ · CC BY 4.0</figcaption>
          </figure>
        </div>
      </aside>

      <main className="login-main">
        <div className="login-card">
          <div className="login-header">
            <h1>{activeTab === 'login' ? 'Sign in' : 'Reset your password'}</h1>
            <p>{activeTab === 'login'
              ? 'Use your existing GUC account. Accounts are issued by the university, so there is no sign-up.'
              : resetStep === 1
                ? 'Enter your GUC email to get a one-time code.'
                : `Enter the code sent to ${resetEmail}.`}</p>
          </div>
          {/* Tab 1: Sign In Form */}
          {activeTab === 'login' && (
            <form onSubmit={handleLoginSubmit} noValidate>
              {loginError && <div className="alert-error" role="alert">{loginError}</div>}

              <div className="form-group">
                <label htmlFor="loginEmail" className="form-label">GUC email</label>
                <input
                  id="loginEmail"
                  type="email"
                  className="form-input"
                  placeholder="name@student.guc.edu.eg"
                  autoComplete="username"
                  value={loginEmail}
                  onChange={(e) => { setLoginEmail(e.target.value); clearField('loginEmail'); }}
                  {...fieldProps('loginEmail')}
                />
                <FieldError id="loginEmail-error">{fieldErrors.loginEmail}</FieldError>
              </div>

              <div className="form-group">
                <label htmlFor="loginPassword" className="form-label">Password</label>
                <input
                  id="loginPassword"
                  type="password"
                  className="form-input"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => { setLoginPassword(e.target.value); clearField('loginPassword'); }}
                  {...fieldProps('loginPassword')}
                />
                <FieldError id="loginPassword-error">{fieldErrors.loginPassword}</FieldError>
              </div>

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={loginLoading}
              >
                {loginLoading ? 'Signing in…' : 'Sign in'}
              </button>

              <button
                type="button"
                className="link-small"
                onClick={() => {
                  setActiveTab('reset');
                  setFieldErrors({});
                  setResetEmail((current) => current || loginEmail);
                  setResetError('');
                  setResetSuccess('');
                }}
              >
                Forgot password?
              </button>
            </form>
          )}

          {/* Tab 2: Password Reset (OTP) */}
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
                    <label htmlFor="resetEmail" className="form-label">GUC email</label>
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

                  <button
                    type="submit"
                    className="btn-primary w-full"
                    disabled={resetLoading}
                  >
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
                    <input
                      id="newPassword"
                      type="password"
                      className="form-input"
                      placeholder="At least 6 characters"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => { setNewPassword(e.target.value); clearField('newPassword'); }}
                      {...fieldProps('newPassword')}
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
                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={resetLoading}
                    >
                      {resetLoading ? 'Resetting…' : 'Reset password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
