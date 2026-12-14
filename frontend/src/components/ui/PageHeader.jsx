import PropTypes from 'prop-types';
import s from './PageHeader.module.css';

// The brick section band under the top bar, holding the page's h1, like the
// coloured strip over a sports paper's section. One per page.
export default function PageHeader({ title }) {
  return (
    <div className={s.band}>
      <h1 className={s.title}>{title}</h1>
    </div>
  );
}

PageHeader.propTypes = {
  title: PropTypes.string.isRequired,
};
