import React from 'react';
import { Navigate } from 'react-router-dom';

/**
 * Unified authentication is hosted at /login using Kokonut UI CardFlip.
 * Redirect any direct requests for /signin to /login.
 */
export function SignInPage() {
  return <Navigate to="/login" replace />;
}

export default SignInPage;
