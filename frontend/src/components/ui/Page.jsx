import PropTypes from 'prop-types';
import clsx from 'clsx';
import PageHeader from './PageHeader.jsx';
import s from './Page.module.css';

// A page of the app: the brick band with its h1, then the content on the
// paper, with the page padding. `width` caps the content: "narrow" for a
// single form, "medium" for a form with a side part, "full" for tables.
export default function Page({ title, width = 'full', className, children }) {
  return (
    <main id="main" tabIndex={-1}>
      <PageHeader title={title} />
      <div className={clsx(s.body, s[width], className)}>{children}</div>
    </main>
  );
}

Page.propTypes = {
  title: PropTypes.string.isRequired,
  width: PropTypes.oneOf(['narrow', 'medium', 'full']),
  className: PropTypes.string,
  children: PropTypes.node,
};
