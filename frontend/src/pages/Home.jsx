import { Navigate } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { homeOf } from '../auth/roles.js';

// "/" has no page of its own: it opens the page of the user's role (the
// court board for a visitor or a player, the planning for the desk, the
// inventory or the dashboard for the managers). Logging in, the wordmark
// and a page refused to a role all lead here.
export default function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={homeOf(user)} replace />;
}
