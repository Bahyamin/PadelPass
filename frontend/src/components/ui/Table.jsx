import PropTypes from 'prop-types';
import clsx from 'clsx';
import s from './Table.module.css';

// A table of figures in the paper's results style: small capital headings
// over a 2px ink rule, one soft rule per row, tabular numerals. It scrolls
// sideways on its own when the screen is too narrow. A cell with
// data-align="end" is right-aligned (prices, counts). With `stacked`, each
// row becomes a block on a narrow screen: the first cell as its title, the
// others under it with their data-label in front.
export default function Table({
  caption,
  stacked = false,
  className,
  children,
  ...rest
}) {
  return (
    <div className={s.scroll}>
      <table
        className={clsx(s.table, stacked && s.stacked, className)}
        {...rest}
      >
        {caption && <caption className={s.caption}>{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

Table.propTypes = {
  caption: PropTypes.node,
  stacked: PropTypes.bool,
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};
