import PropTypes from 'prop-types';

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
// keeps an administrator.
export default function StaffRow({
  account,
  isOwn,
  onChangeRole,
  onToggleActive,
}) {
  const name = fullName(account);
  return (
    <tr>
      <td>{name}</td>
      <td>{account.email}</td>
      <td>
        {isOwn ? (
          roleLabel(account.role)
        ) : (
          <select
            aria-label={`Role of ${name}`}
            value={account.role}
            onChange={(e) => onChangeRole(account, e.target.value)}
          >
            {STAFF_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>{account.isActive ? 'Active' : 'Deactivated'}</td>
      <td>
        {isOwn ? (
          'Your account'
        ) : (
          <button type="button" onClick={() => onToggleActive(account)}>
            {account.isActive ? `Deactivate ${name}` : `Reactivate ${name}`}
          </button>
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
