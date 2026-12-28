import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import s from './PageHeader.module.css';

// Whether the app has already shown a page: the first page of a visit keeps
// the browser's own focus, the next ones move it to their title.
let shownBefore = false;

// The brick section band under the top bar, holding the page's h1, like the
// coloured strip over a sports paper's section. One per page. It also names
// the browser tab after the page, and after a move inside the app it takes
// the focus, so a screen reader announces the new page and the next Tab
// starts from its top instead of from the link that was clicked.
export default function PageHeader({ title }) {
  const ref = useRef(null);

  useEffect(() => {
    document.title = `${title} — PadelBook`;
  }, [title]);

  useEffect(() => {
    if (shownBefore) ref.current?.focus();
    shownBefore = true;
  }, []);

  return (
    <div className={s.band}>
      <h1 ref={ref} tabIndex={-1} className={s.title}>
        {title}
      </h1>
    </div>
  );
}

PageHeader.propTypes = {
  title: PropTypes.string.isRequired,
};
