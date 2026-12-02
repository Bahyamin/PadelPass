import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { ADMIN, EQUIPMENT_MANAGER, STAFF, hasRole } from '../auth/roles.js';

export default function Home() {
  const { user, logout } = useAuth();
  const [health, setHealth] = useState('...');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setHealth(data.status))
      .catch(() => setHealth('unreachable'));
  }, []);

  return (
    <main>
      <h1>PadelPassTeam</h1>
      <p>
        API status: <span>{health}</span>
      </p>
      {user ? (
        <>
          <p>Hello {user.firstName}</p>
          {hasRole(user, STAFF) && (
            <p>
              <Link to="/staff/planning">Daily planning</Link>
            </p>
          )}
          {hasRole(user, STAFF) && (
            <p>
              <Link to="/staff/book">Book for a player</Link>
            </p>
          )}
          {hasRole(user, ADMIN) && (
            <p>
              <Link to="/admin/settings">Club settings</Link>
            </p>
          )}
          {hasRole(user, EQUIPMENT_MANAGER) && (
            <p>
              <Link to="/admin/equipment">Equipment inventory</Link>
            </p>
          )}
          {hasRole(user, ADMIN) && (
            <p>
              <Link to="/admin/courts">Courts and closures</Link>
            </p>
          )}
          {hasRole(user, ADMIN) && (
            <p>
              <Link to="/admin/staff">Staff accounts</Link>
            </p>
          )}
          {hasRole(user, ADMIN) && (
            <p>
              <Link to="/admin/dashboard">Dashboard</Link>
            </p>
          )}
          <p>
            <Link to="/my-bookings">My bookings</Link>
          </p>
          <p>
            <Link to="/profile">My profile</Link>{' '}
            <button type="button" onClick={logout}>
              Log out
            </button>
          </p>
        </>
      ) : (
        <p>
          <Link to="/login">Log in</Link> or{' '}
          <Link to="/register">Create an account</Link>
        </p>
      )}
      <p>
        <Link to="/book">Book a court</Link>
      </p>
      <p>
        <Link to="/equipment">Equipment for rent</Link>
      </p>
    </main>
  );
}
