import PropTypes from 'prop-types';
import clsx from 'clsx';
import s from './Section.module.css';

// A part of a page under its h2, in the condensed headline voice. The
// section is a landmark named by its title (aria-label), so screen readers
// can jump to it.
export default function Section({ title, className, children }) {
  return (
    <section aria-label={title} className={clsx(s.section, className)}>
      <h2 className={s.title}>{title}</h2>
      {children}
    </section>
  );
}

Section.propTypes = {
  title: PropTypes.string.isRequired,
  className: PropTypes.string,
  children: PropTypes.node,
};
