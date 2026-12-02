import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';

// Home page. The links to the pages of each role are in the header
// (components/Header.jsx), shown on every page.
export default function Home() {
  const { user } = useAuth();
  const [health, setHealth] = useState('...');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setHealth(data.status))
      .catch(() => setHealth('unreachable'));
  }, []);

  return (
    <main>
      <h1>PadelPassTeam</h1>
      <p>
        API status: <span>{health}</span>
      </p>
      {user ? (
        <p>Hello {user.firstName}</p>
      ) : (
        <p>Log in or create an account to book a court and rent equipment.</p>
      )}
    </main>
  );
}
