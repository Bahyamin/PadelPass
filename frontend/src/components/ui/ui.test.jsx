import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import PropTypes from 'prop-types';
import {
  Alert,
  Button,
  Checkbox,
  Field,
  Page,
  PageHeader,
  Question,
  Section,
  Segmented,
  Stepper,
  Table,
} from './index.js';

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

describe('Field as a select', () => {
  it('renders a labelled select with its options', () => {
    render(
      <Field as="select" label="Court" value="2" onChange={() => {}}>
        <option value="1">Court 1</option>
        <option value="2">Court 2</option>
      </Field>,
    );

    const select = screen.getByLabelText('Court');
    expect(select.tagName).toBe('SELECT');
    expect(select.value).toBe('2');
  });
});

describe('Stepper', () => {
  it('counts up and down within 0 and the stock', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Stepper name="Racket" value={0} max={2} onChange={onChange} />,
    );

    expect(
      screen.getByRole('button', { name: 'One Racket less' }).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'One more Racket' }));
    expect(onChange).toHaveBeenLastCalledWith(1);

    rerender(<Stepper name="Racket" value={2} max={2} onChange={onChange} />);
    expect(
      screen.getByRole('button', { name: 'One more Racket' }).disabled,
    ).toBe(true);
    // A typed number is kept within the bounds.
    fireEvent.change(screen.getByLabelText('Racket quantity'), {
      target: { value: '9' },
    });
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('can be disabled', () => {
    render(
      <Stepper name="Balls" value={1} max={3} onChange={() => {}} disabled />,
    );

    expect(screen.getByLabelText('Balls quantity').disabled).toBe(true);
    expect(
      screen.getByRole('button', { name: 'One more Balls' }).disabled,
    ).toBe(true);
  });
});

describe('Segmented', () => {
  it('is a group of radios; a disabled option cannot be chosen', () => {
    const onChange = vi.fn();
    render(
      <Segmented
        legend="Duration"
        name="duration"
        value={60}
        onChange={onChange}
        hint="Not free for 90 minutes"
        options={[
          { value: 60, label: '60 minutes' },
          { value: 90, label: '90 minutes', disabled: true },
        ]}
      />,
    );

    expect(screen.getByRole('group', { name: 'Duration' })).toBeTruthy();
    expect(screen.getByLabelText('60 minutes').checked).toBe(true);
    expect(screen.getByLabelText('90 minutes').disabled).toBe(true);
    expect(screen.getByText('Not free for 90 minutes')).toBeTruthy();
  });

  it('gives the value of the chosen option', () => {
    const onChange = vi.fn();
    render(
      <Segmented
        legend="Duration"
        name="duration"
        value={60}
        onChange={onChange}
        plain
        options={[
          { value: 60, label: '60 minutes' },
          { value: 90, label: '90 minutes' },
        ]}
      />,
    );

    fireEvent.click(screen.getByLabelText('90 minutes'));
    expect(onChange).toHaveBeenCalledWith(90);
  });
});

describe('Page, Section and Table', () => {
  it('give the page its h1, the section its h2 and region, the table its caption', () => {
    render(
      <MemoryRouter>
        <Page title="My bookings">
          <Section title="Upcoming bookings">
            <Table caption="Next games">
              <tbody>
                <tr>
                  <td>Court 1</td>
                </tr>
              </tbody>
            </Table>
          </Section>
        </Page>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'My bookings',
    );
    const region = screen.getByRole('region', { name: 'Upcoming bookings' });
    expect(region.querySelector('h2').textContent).toBe('Upcoming bookings');
    expect(screen.getByRole('table', { name: 'Next games' })).toBeTruthy();
    expect(propErrors(Page, {})).toHaveLength(1);
    expect(propErrors(Section, {})).toHaveLength(1);
  });
});

describe('Question', () => {
  it('takes the focus and answers with its two buttons', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <Question
        label="Delete a rule"
        confirm="Yes, delete"
        cancel="Keep it"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        Delete the rule?
      </Question>,
    );

    const region = screen.getByRole('region', { name: 'Delete a rule' });
    expect(document.activeElement).toBe(region);
    expect(region.textContent).toContain('Delete the rule?');
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('cannot be confirmed twice while its request is sent', () => {
    render(
      <Question
        label="Close"
        confirm="Yes, close"
        cancel="Go back"
        onConfirm={() => {}}
        onCancel={() => {}}
        busy
      >
        Close?
      </Question>,
    );
    expect(screen.getByRole('button', { name: 'Yes, close' }).disabled).toBe(
      true,
    );
    expect(propErrors(Question, {})).toHaveLength(6);
  });
});

describe('PageHeader', () => {
  it('names the browser tab after the page', () => {
    render(<PageHeader title="My bookings" />);
    expect(document.title).toBe('My bookings — PadelBook');
  });
});
