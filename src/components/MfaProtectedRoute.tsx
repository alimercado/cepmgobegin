export function MfaProtectedRoute({
  children,
  requireAdmin = false,
}: MfaProtectedRouteProps) {
  const { user, loading, isAdmin, needsMfaVerification } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Carregando...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (needsMfaVerification) {
    return <Navigate to="/mfa-verify" state={{ from: location }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
