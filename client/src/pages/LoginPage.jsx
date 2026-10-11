import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';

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

  const quickFillAccounts = [
    { label: 'Admin', email: 'admin@guc.edu.eg' },
    { label: 'Coordinator', email: 'mona.saleh@guc.edu.eg' },
    { label: 'Advisor', email: 'amr.talaat@guc.edu.eg' },
    { label: 'Normal Student', email: 'malak.ashraf@student.guc.edu.eg' },
    { label: 'Advising Student', email: 'omar.khaled@student.guc.edu.eg' },
  ];

  const handleQuickFill = (email) => {
    setLoginEmail(email);
    setLoginPassword('Password123!');
    setResetEmail(email);
    setLoginError('');
  };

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
    <div className="login-container">
      <div className="login-header">
        <h1>
          GUC Schedule <span className="coral-text">Portal</span>
        </h1>
        <p className="handwritten">Log in to manage schedules & options &rarr;</p>
      </div>

      <div className="card login-card">
        {/* Quick Fill Dev Buttons */}
        <div className="quick-fill-section">
          <span className="quick-fill-title">Quick Test Accounts:</span>
          <div className="quick-fill-buttons">
            {quickFillAccounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="btn-quick"
                onClick={() => handleQuickFill(acc.email)}
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="tab-switcher">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'login' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('login');
              setLoginError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'reset' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('reset');
              setResetError('');
              setResetSuccess('');
            }}
          >
            Reset Password (OTP)
          </button>
        </div>

        {/* Tab 1: Sign In Form */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit}>
            {loginError && <div className="alert-error">{loginError}</div>}

            <div className="form-group">
              <label htmlFor="loginEmail" className="form-label">GUC Email Address</label>
              <input
                id="loginEmail"
                type="email"
                className="form-input"
                placeholder="name@guc.edu.eg or name@student.guc.edu.eg"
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
                placeholder="Enter password"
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
              {loginLoading ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}

        {/* Tab 2: Password Reset (OTP) */}
        {activeTab === 'reset' && (
          <div>
            <div className="mailbox-link-row">
              <a
                className="mailbox-icon-link"
                href={`#mailbox/${encodeURIComponent(resetEmail)}`}
                aria-label="Open mailbox to read your OTP"
                title="Open mailbox"
              >
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m3 7 9 6 9-6" />
                </svg>
                <span>Mailbox</span>
              </a>
            </div>
            {resetError && <div className="alert-error">{resetError}</div>}
            {resetSuccess && <div className="alert-success">{resetSuccess}</div>}

            {resetStep === 1 ? (
              <form onSubmit={handleRequestOtpSubmit}>
                <p className="reset-instruction">
                  Enter your registered GUC email address to receive a one-time password (OTP).
                </p>

                <div className="form-group">
                  <label htmlFor="resetEmail" className="form-label">GUC Email Address</label>
                  <input
                    id="resetEmail"
                    type="email"
                    className="form-input"
                    placeholder="name@guc.edu.eg or name@student.guc.edu.eg"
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
                  {resetLoading ? 'Sending OTP...' : 'Send OTP Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPasswordSubmit}>
                <div className="form-group">
                  <label htmlFor="otpCode" className="form-label">6-Digit OTP Code</label>
                  <input
                    id="otpCode"
                    type="text"
                    className="form-input"
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="newPassword" className="form-label">New Password</label>
                  <input
                    id="newPassword"
                    type="password"
                    className="form-input"
                    placeholder="At least 6 characters"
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
                    {resetLoading ? 'Resetting...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      <style>{`
        .login-container {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 40px 20px;
        }

        .login-header {
          text-align: center;
          margin-bottom: 24px;
        }

        .login-header h1 {
          font-size: 42px;
          margin-bottom: 8px;
        }

        .login-card {
          width: 100%;
          max-width: 480px;
        }

        .quick-fill-section {
          background-color: var(--blush);
          border: 1px solid var(--stone);
          border-radius: var(--radius-input);
          padding: 12px;
          margin-bottom: 20px;
        }

        .quick-fill-title {
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.042em;
          color: var(--graphite);
          display: block;
          margin-bottom: 8px;
        }

        .quick-fill-buttons {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }

        .tab-switcher {
          display: flex;
          gap: 8px;
          background-color: var(--cloud);
          padding: 4px;
          border-radius: var(--radius-pill);
          margin-bottom: 20px;
        }

        .tab-btn {
          flex: 1;
          background: transparent;
          border: none;
          padding: 8px 12px;
          font-family: var(--font-ui);
          font-size: 14px;
          font-weight: 500;
          color: var(--slate);
          border-radius: var(--radius-pill);
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .tab-btn.active {
          background-color: var(--snow);
          color: var(--navy);
          box-shadow: var(--shadow-btn);
        }

        .mailbox-link-row {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 12px;
        }

        .mailbox-icon-link {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 10px;
          border: 1px solid var(--line-strong);
          border-radius: var(--radius-btn);
          color: var(--ink);
          font-family: var(--font-mono);
          font-size: 12px;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          text-decoration: none;
        }

        .mailbox-icon-link:hover {
          background-color: var(--butter);
        }

        .w-full {
          width: 100%;
        }

        .reset-instruction {
          font-size: 14px;
          color: var(--slate);
          margin-bottom: 16px;
        }

        .reset-action-buttons {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-top: 16px;
        }
      `}</style>
    </div>
  );
}
