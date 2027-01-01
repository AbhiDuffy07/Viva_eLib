export default function LibraryCard({ card, name }) {
  return (
    <div className="card">
      <span>{card.library_name}</span>
      <strong>{card.number}</strong>
      <span>{name}</span>
    </div>
  );
}
