// Access levels of the SDD (section 5.1), the same lists as the backend
// middleware requireRole. The front end only uses them to hide pages and
// links: the API checks the role again on every request (NFR-08).
export const STAFF = ['STAFF', 'EQUIPMENT_MANAGER', 'ADMIN'];
export const EQUIPMENT_MANAGER = ['EQUIPMENT_MANAGER', 'ADMIN'];
export const ADMIN = ['ADMIN'];

// True when the logged-in user has one of the allowed roles.
export function hasRole(user, allowedRoles) {
  return Boolean(user) && allowedRoles.includes(user.role);
}

// The page each role starts on, after logging in or on "/": a visitor and a
// player on the court board, the desk on the day's planning, the equipment
// manager on the inventory, the administrator on the dashboard.
const HOME_BY_ROLE = {
  PLAYER: '/book',
  STAFF: '/staff/planning',
  EQUIPMENT_MANAGER: '/admin/equipment',
  ADMIN: '/admin/dashboard',
};

export function homeOf(user) {
  return (user && HOME_BY_ROLE[user.role]) ?? '/book';
}
