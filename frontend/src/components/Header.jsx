import { Fragment } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { ADMIN, EQUIPMENT_MANAGER, STAFF, hasRole } from '../auth/roles.js';

// The links of the navigation, in this order. roles: who sees the link
// ('all': everybody; 'user': any logged-in user; or a list of roles of
// src/auth/roles.js). The API checks the role again on every request.
export const NAV_LINKS = [
  { to: '/book', label: 'Book a court', roles: 'all' },
  { to: '/equipment', label: 'Equipment for rent', roles: 'all' },
  { to: '/my-bookings', label: 'My bookings', roles: 'user' },
  { to: '/staff/planning', label: 'Daily planning', roles: STAFF },
  { to: '/staff/book', label: 'Book for a player', roles: STAFF },
  {
    to: '/admin/equipment',
    label: 'Equipment inventory',
    roles: EQUIPMENT_MANAGER,
  },
  { to: '/admin/settings', label: 'Club settings', roles: ADMIN },
  { to: '/admin/courts', label: 'Courts and closures', roles: ADMIN },
  { to: '/admin/staff', label: 'Staff accounts', roles: ADMIN },
  { to: '/admin/dashboard', label: 'Dashboard', roles: ADMIN },
  { to: '/profile', label: 'My profile', roles: 'user' },
];

// The links a user may see (user: null for a visitor).
export function linksFor(user) {
  return NAV_LINKS.filter(
    ({ roles }) =>
      roles === 'all' || (user && (roles === 'user' || hasRole(user, roles))),
  );
}

// Header of every page (FR-07): the name of the app, the pages of the role
// of the logged-in user, and Log out; a visitor gets Log in and Create an
// account instead. While the session is being read, only the public links.
export default function Header() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header>
      <nav aria-label="Main">
        <Link to="/">PadelBook</Link>
        {linksFor(user).map((link) => (
          <Fragment key={link.to}>
            {' | '}
            <Link to={link.to}>{link.label}</Link>
          </Fragment>
        ))}
        {!loading && user && (
          <>
            {' | '}
            <button type="button" onClick={handleLogout}>
              Log out
            </button>
          </>
        )}
        {!loading && !user && (
          <>
            {' | '}
            <Link to="/login">Log in</Link>
            {' | '}
            <Link to="/register">Create an account</Link>
          </>
        )}
      </nav>
    </header>
  );
}
