import Barcode from './Barcode.jsx';
import { Mark } from './Logo.jsx';

export default function LibraryCard({ card, name }) {
  return (
    <div className="card">
      <span className="card-library">{card.library_name}<Mark /></span>
      <strong>{card.number}</strong>
      <span>{name}</span>
      <Barcode text={card.number} />
    </div>
  );
}
