import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import PropTypes from 'prop-types';
import { Alert, Button, Checkbox, Field, PageHeader } from './index.js';

afterEach(cleanup);

// React 19 no longer checks propTypes: the tests do (see StaffRow.test.jsx).
const propErrors = (Component, props) => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  PropTypes.checkPropTypes(
    Component.propTypes,
    props,
    'prop',
    `${Component.name}-${Math.random()}`,
  );
  const messages = spy.mock.calls.map((call) => call.join(' '));
  spy.mockRestore();
  return messages;
};

describe('Button', () => {
  it('is a button of type "button" by default, primary', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Confirm</Button>);

    const button = screen.getByRole('button', { name: 'Confirm' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.className).toMatch(/primary/);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('can submit a form and be disabled', () => {
    render(
      <Button type="submit" variant="secondary" disabled>
        Save
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button.getAttribute('type')).toBe('submit');
    expect(button.disabled).toBe(true);
    expect(button.className).toMatch(/secondary/);
  });

  it('is a link with `to`, keeping its look', () => {
    render(
      <MemoryRouter>
        <Button to="/login" variant="quiet">
          Log in
        </Button>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Log in' });
    expect(link.getAttribute('href')).toBe('/login');
    expect(link.className).toMatch(/quiet/);
  });

  it('declares its props', () => {
    expect(propErrors(Button, { children: 'Go' })).toEqual([]);
    expect(propErrors(Button, {}).join()).toMatch(/children/);
    expect(
      propErrors(Button, { children: 'Go', variant: 'danger' }).join(),
    ).toMatch(/variant/);
  });
});

describe('Alert', () => {
  it('reads an error at once and a success politely', () => {
    const { rerender } = render(<Alert>Refused</Alert>);
    expect(screen.getByRole('alert').textContent).toBe('Refused');

    rerender(<Alert tone="success">Saved</Alert>);
    expect(screen.getByRole('status').textContent).toBe('Saved');
    expect(screen.queryByRole('alert')).toBe(null);
  });

  it('declares its props', () => {
    expect(propErrors(Alert, { children: 'x', tone: 'info' }).join()).toMatch(
      /tone/,
    );
  });
});

describe('PageHeader', () => {
  it('holds the h1 of the page', () => {
    render(<PageHeader title="Court availability" />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Court availability' }),
    ).toBeTruthy();
    expect(propErrors(PageHeader, {}).join()).toMatch(/title/);
  });
});

describe('Field', () => {
  it('ties the label, the hint and the input together', () => {
    const onChange = vi.fn();
    render(
      <Field
        label="Password"
        name="password"
        type="password"
        value=""
        onChange={onChange}
        hint="At least 8 characters"
      />,
    );

    const input = screen.getByLabelText('Password');
    expect(input.getAttribute('type')).toBe('password');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    const hint = screen.getByText('At least 8 characters');
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);
    fireEvent.change(input, { target: { value: 'padel' } });
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('marks the input invalid and reads the error at once', () => {
    render(
      <Field label="Email" value="" onChange={() => {}} error="Not valid" />,
    );

    const input = screen.getByLabelText('Email');
    const error = screen.getByRole('alert');
    expect(error.textContent).toBe('Not valid');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);
  });

  it('needs a label', () => {
    expect(propErrors(Field, {})).toHaveLength(1);
    expect(propErrors(Field, { label: 'Email' })).toEqual([]);
  });
});

describe('Checkbox', () => {
  it('is a checkbox named by its sentence', () => {
    const onChange = vi.fn();
    render(<Checkbox label="I accept" checked={false} onChange={onChange} />);

    fireEvent.click(screen.getByRole('checkbox', { name: 'I accept' }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(propErrors(Checkbox, {})).toHaveLength(1);
  });
});
