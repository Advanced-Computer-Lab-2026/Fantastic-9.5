import { useState, useEffect, useCallback } from "react";
import { AuthContext } from "./authContextInstance.js";
import * as authApi from "../api/authApi.js";
import { replaceUrl, resetBackHistory } from "../utils/navigation.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const checkAuth = useCallback(async () => {
    try {
      setLoading(true);
      const data = await authApi.getMeApi();
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    authApi
      .getMeApi()
      .then((data) => {
        if (isMounted) setUser(data.user);
      })
      .catch(() => {
        if (isMounted) setUser(null);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email, password) => {
    try {
      setError(null);
      const data = await authApi.loginApi({ email, password });
      // Fetch the same identity/profile payload used when restoring a session.
      // A profile request failure should not turn a successful login into a failure.
      const current = await authApi.getMeApi().catch(() => data);
      setUser(current.user);
      return current.user;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const logout = async () => {
    try {
      setLoading(true);
      await authApi.logoutApi();
      // Drop the page hash so the next login starts at the default page.
      replaceUrl(window.location.pathname + window.location.search);
      resetBackHistory();
      setUser(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const requestPasswordReset = async (email) => {
    try {
      setError(null);
      return await authApi.forgotPasswordApi({ email });
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const resetPassword = async (email, otp, newPassword) => {
    try {
      setError(null);
      return await authApi.resetPasswordApi({ email, otp, newPassword });
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const clearError = () => setError(null);

  const value = {
    user,
    loading,
    error,
    login,
    logout,
    requestPasswordReset,
    resetPassword,
    clearError,
    checkAuth,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
