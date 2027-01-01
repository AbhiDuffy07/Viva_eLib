import { Mark } from './Logo.jsx';

export default function Loading({ children }) {
  return <p className="loading" role="status"><Mark />{children}</p>;
}
