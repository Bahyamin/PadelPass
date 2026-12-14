import { useState } from 'react';
import PropTypes from 'prop-types';
import clsx from 'clsx';
import { Button } from './ui';
import s from './StaffRow.module.css';

// The roles a staff account can have (FR-06), with their label.
export const STAFF_ROLES = [
  { value: 'STAFF', label: 'Front desk' },
  { value: 'EQUIPMENT_MANAGER', label: 'Equipment manager' },
  { value: 'ADMIN', label: 'Administrator' },
];

export const roleLabel = (role) =>
  STAFF_ROLES.find((r) => r.value === role)?.label;

export const fullName = (account) => `${account.firstName} ${account.lastName}`;

// One staff account in the table of the administrator (FR-06, UC-16): name,
// email, role and status, and the actions on the account. The component only
// shows; the page decides what the actions do (onChangeRole, onToggleActive).
// The administrator's own account (isOwn) has no action, so the club always
// keeps an administrator. A new role waits in the select until "Save", so a
// slip of the mouse or an arrow key does not change anyone's rights.
export default function StaffRow({
  account,
  isOwn,
  onChangeRole,
  onToggleActive,
}) {
  const name = fullName(account);
  const [role, setRole] = useState(account.role);
  return (
    <tr className={clsx(!account.isActive && s.off)}>
      <td className={s.name}>{name}</td>
      <td data-label="Email" className={s.email}>
        {account.email}
      </td>
      <td data-label="Role">
        {isOwn ? (
          roleLabel(account.role)
        ) : (
          <div className={s.role}>
            <select
              className={s.select}
              aria-label={`Role of ${name}`}
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              {STAFF_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            {role !== account.role && (
              <Button
                variant="secondary"
                size="small"
                aria-label={`Save the role of ${name}`}
                onClick={() => onChangeRole(account, role)}
              >
                Save
              </Button>
            )}
          </div>
        )}
      </td>
      <td
        data-label="Status"
        className={account.isActive ? s.active : s.inactive}
      >
        {account.isActive ? 'Active' : 'Deactivated'}
      </td>
      <td data-label="Action">
        {isOwn ? (
          <span className={s.own}>Your account</span>
        ) : (
          <Button
            variant={account.isActive ? 'quiet' : 'secondary'}
            size="small"
            aria-label={
              account.isActive ? `Deactivate ${name}` : `Reactivate ${name}`
            }
            onClick={() => onToggleActive(account)}
          >
            {account.isActive ? 'Deactivate' : 'Reactivate'}
          </Button>
        )}
      </td>
    </tr>
  );
}

// The props StaffRow expects (Lab 8). React 19 no longer checks propTypes
// when it renders: StaffRow.test.jsx checks them with
// PropTypes.checkPropTypes. They also document the component.
StaffRow.propTypes = {
  account: PropTypes.shape({
    id: PropTypes.number.isRequired,
    firstName: PropTypes.string.isRequired,
    lastName: PropTypes.string.isRequired,
    email: PropTypes.string.isRequired,
    role: PropTypes.oneOf(STAFF_ROLES.map((r) => r.value)).isRequired,
    isActive: PropTypes.bool.isRequired,
  }).isRequired,
  isOwn: PropTypes.bool,
  onChangeRole: PropTypes.func.isRequired,
  onToggleActive: PropTypes.func.isRequired,
};
