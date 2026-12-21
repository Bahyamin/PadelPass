import { useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';
import { Link, NavLink, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext.jsx';
import { ADMIN, EQUIPMENT_MANAGER, STAFF, hasRole } from '../auth/roles.js';
import s from './Header.module.css';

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

const linkClass = ({ isActive }) => clsx(s.link, isActive && s.active);

// Header of every page (FR-07): the name of the app, the pages of the role
// of the logged-in user, and Log out; a visitor gets Log in and Create an
// account instead. While the session is being read, the links of the last
// user seen on this browser (headerUser), so the bar does not grow when the
// session answers.
// Its height is published as --header-height, so full-height pages such as
// the availability board fit under it whatever the number of links.
export default function Header() {
  const { headerUser: user, logout } = useAuth();
  const navigate = useNavigate();
  const bar = useRef(null);

  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty(
        '--header-height',
        `${el.offsetHeight}px`,
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header className={s.bar} ref={bar}>
      <a
        href="#main"
        className={s.skip}
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <nav aria-label="Main" className={s.nav}>
        <Link to="/" className={s.brand}>
          Padel<span>Book</span>
        </Link>
        <span className={s.links}>
          {linksFor(user).map((link) => (
            <NavLink key={link.to} to={link.to} className={linkClass}>
              {link.label}
            </NavLink>
          ))}
        </span>
        <span className={s.account}>
          {user && (
            <>
              <span className={s.who}>{user.firstName}</span>
              <button type="button" className={s.out} onClick={handleLogout}>
                Log out
              </button>
            </>
          )}
          {!user && (
            <>
              <NavLink to="/login" className={linkClass}>
                Log in
              </NavLink>
              <NavLink to="/register" className={s.join}>
                Create an account
              </NavLink>
            </>
          )}
        </span>
      </nav>
    </header>
  );
}
