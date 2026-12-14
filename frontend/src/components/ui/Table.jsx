import PropTypes from 'prop-types';
import clsx from 'clsx';
import s from './Table.module.css';

// A table of figures in the paper's results style: small capital headings
// over a 2px ink rule, one soft rule per row, tabular numerals. It scrolls
// sideways on its own when the screen is too narrow. A cell with
// data-align="end" is right-aligned (prices, counts).
export default function Table({ caption, className, children, ...rest }) {
  return (
    <div className={s.scroll}>
      <table className={clsx(s.table, className)} {...rest}>
        {caption && <caption className={s.caption}>{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

Table.propTypes = {
  caption: PropTypes.node,
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};
