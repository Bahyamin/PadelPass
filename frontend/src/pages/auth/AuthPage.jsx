import PropTypes from 'prop-types';
import clsx from 'clsx';
import { PageHeader } from '../../components/ui';
import s from './AuthPage.module.css';

// The frame of the account pages (log in, create an account, passwords,
// email verification): the brick band with the title, one narrow column
// for the form, and the other ways out under a rule.
export default function AuthPage({
  title,
  intro,
  wide = false,
  links,
  children,
}) {
  return (
    <main id="main" tabIndex={-1}>
      <PageHeader title={title} />
      <div className={clsx(s.column, wide && s.wide)}>
        {intro && <p className={s.intro}>{intro}</p>}
        {children}
        {links && <div className={s.links}>{links}</div>}
      </div>
    </main>
  );
}

AuthPage.propTypes = {
  title: PropTypes.string.isRequired,
  intro: PropTypes.node,
  wide: PropTypes.bool,
  links: PropTypes.node,
  children: PropTypes.node,
};

// The form of an account page: fields stacked, then the main button.
export function AuthForm({ children, ...form }) {
  return (
    <form className={s.form} {...form}>
      {children}
    </form>
  );
}

AuthForm.propTypes = {
  children: PropTypes.node.isRequired,
};
