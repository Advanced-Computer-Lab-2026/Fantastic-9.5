import { useState } from 'react';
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

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!loginEmail || !loginPassword) {
      setLoginError('Please enter both email and password.');
      return;
    }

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

    if (!resetEmail) {
      setResetError('Please enter your GUC email address.');
      return;
    }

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

    if (!otpCode || !newPassword) {
      setResetError('Please enter the OTP code and your new password.');
      return;
    }

    try {
      setResetLoading(true);
      const res = await resetPassword(resetEmail, otpCode, newPassword);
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
          <figure className="login-campus-photo">
            <img src={campusPhoto} alt="The glass and orange façades of GUC’s D Building" width="684" height="411" loading="lazy" />
            <figcaption>
              <a href="https://www.scirj.org/papers-0820/scirj-P0820796.pdf#page=3" target="_blank" rel="noreferrer">Photo by Marzouk and Atwa, SCIRJ</a>
              {' · '}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
            </figcaption>
          </figure>
        </div>
      </aside>

      <main className="login-main">
        <div className="login-card">
          <div className="login-header">
            <h1>{activeTab === 'login' ? 'Sign in' : 'Reset your password'}</h1>
            <p>{activeTab === 'login'
              ? 'Use the account issued by GUC.'
              : resetStep === 1
                ? 'Enter your GUC email to get a one-time code.'
                : `Enter the code sent to ${resetEmail}.`}</p>
          </div>
          {/* Tab 1: Sign In Form */}
          {activeTab === 'login' && (
            <form onSubmit={handleLoginSubmit}>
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
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="loginPassword" className="form-label">Password</label>
                <input
                  id="loginPassword"
                  type="password"
                  className="form-input"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                />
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
              <button
                type="button"
                className="link-small link-small-back"
                onClick={() => {
                  setActiveTab('login');
                  setLoginError('');
                  setResetStep(1);
                }}
              >
                &larr; Back to sign in
              </button>
              {resetSuccess && <div className="alert-success" role="status">{resetSuccess}</div>}

              {resetStep === 1 ? (
                <form onSubmit={handleRequestOtpSubmit}>
                  <div className="form-group">
                    <label htmlFor="resetEmail" className="form-label">GUC email</label>
                    <input
                      id="resetEmail"
                      type="email"
                      className="form-input"
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      required
                    />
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
                <form onSubmit={handleResetPasswordSubmit}>
                  <div className="form-group">
                    <label htmlFor="otpCode" className="form-label">6-digit code</label>
                    <input
                      id="otpCode"
                      type="text"
                      className="form-input"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      required
                    />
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
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                  </div>

                  <div className="reset-action-buttons">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setResetStep(1)}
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
