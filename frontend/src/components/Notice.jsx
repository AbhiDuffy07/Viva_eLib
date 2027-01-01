// One place for "it worked" and "it did not work" messages.
export default function Notice({ good, bad }) {
  if (!good && !bad) return null;
  return (
    <p className={bad ? 'notice bad' : 'notice'} role={bad ? 'alert' : 'status'}>
      {bad || good}
    </p>
  );
}
