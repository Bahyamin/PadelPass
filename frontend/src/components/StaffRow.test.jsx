import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PropTypes from 'prop-types';
import StaffRow from './StaffRow.jsx';

const sam = {
  id: 2,
  firstName: 'Sam',
  lastName: 'Desk',
  email: 'sam@padelbook.local',
  role: 'STAFF',
  isActive: true,
};

const renderRow = (props) =>
  render(
    <table>
      <tbody>
        <StaffRow
          account={sam}
          onChangeRole={() => {}}
          onToggleActive={() => {}}
          {...props}
        />
      </tbody>
    </table>,
  );

// The warnings PropTypes.checkPropTypes writes for these props (it reports
// with console.error and does not throw).
let consoleError;
const check = (props) => {
  PropTypes.checkPropTypes(StaffRow.propTypes, props, 'prop', 'StaffRow');
  return consoleError.mock.calls.map((args) => args.join(' '));
};
const valid = {
  account: sam,
  isOwn: false,
  onChangeRole: () => {},
  onToggleActive: () => {},
};

beforeEach(() => {
  // checkPropTypes reports each problem only once: forget the earlier ones.
  PropTypes.resetWarningCache();
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('StaffRow', () => {
  it('shows the account and sends the actions to the page', () => {
    const onChangeRole = vi.fn();
    const onToggleActive = vi.fn();
    renderRow({ onChangeRole, onToggleActive });

    const row = screen.getByRole('row');
    expect(row.textContent).toContain('Sam Desk');
    expect(row.textContent).toContain('sam@padelbook.local');
    expect(row.textContent).toContain('Active');

    fireEvent.change(screen.getByLabelText('Role of Sam Desk'), {
      target: { value: 'ADMIN' },
    });
    expect(onChangeRole).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Save the role of Sam Desk' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Deactivate Sam Desk' }),
    );

    expect(onChangeRole).toHaveBeenCalledWith(sam, 'ADMIN');
    expect(onToggleActive).toHaveBeenCalledWith(sam);
  });

  it('has no action on the own account of the administrator', () => {
    renderRow({ account: { ...sam, role: 'ADMIN' }, isOwn: true });

    expect(screen.getByRole('row').textContent).toContain('Administrator');
    expect(screen.getByText('Your account')).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('StaffRow.propTypes (checked with PropTypes.checkPropTypes)', () => {
  it('accepts valid props', () => {
    expect(check(valid)).toEqual([]);
  });

  it('reports a missing account or action', () => {
    expect(check({ ...valid, account: undefined }).join()).toMatch(
      /The prop `account` is marked as required in `StaffRow`/,
    );

    expect(check({ ...valid, onToggleActive: undefined }).join()).toMatch(
      /`onToggleActive` is marked as required/,
    );
  });

  it('reports a wrong type or an unknown role', () => {
    expect(
      check({ ...valid, account: { ...sam, isActive: 'yes' } }).join(),
    ).toMatch(/`account.isActive` of type `string`.*expected `boolean`/);

    expect(
      check({ ...valid, account: { ...sam, role: 'PLAYER' } }).join(),
    ).toMatch(/`account.role` of value `PLAYER`/);
  });
});
