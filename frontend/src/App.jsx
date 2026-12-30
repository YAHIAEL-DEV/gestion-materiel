import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import Dashboard from './Dashboard.jsx';
import Equipment from './Equipment.jsx';
import EquipmentPage from './EquipmentPage.jsx';
import Incidents from './Incidents.jsx';
import { ErrorMessage, ROLES } from './labels.jsx';
import Loans from './Loans.jsx';
import Login from './Login.jsx';
import Users from './Users.jsx';

export default function App() {
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api('/auth/me').then(setUser, () => setUser(null));
  }, []);

  if (user === undefined) return <p className="loading">Chargement…</p>;
  if (!user) return <Login onLogin={setUser} />;

  async function logout() {
    try {
      await api('/auth/logout', 'POST');
      await navigate('/');
      setUser(null);
    } catch (failure) {
      setError(failure.message);
    }
  }

  const isStaff = user.role !== 'utilisateur';
  const isAdmin = user.role === 'admin';

  return (
    <div className="layout">
      <header className="side">
        <p className="brand">Gestion du matériel informatique</p>
        <nav aria-label="Menu principal">
          <NavLink to="/" end>Matériel</NavLink>
          <NavLink to="/affectations">Affectations</NavLink>
          <NavLink to="/pannes">Pannes</NavLink>
          {isStaff && <NavLink to="/tableau-de-bord">Tableau de bord</NavLink>}
          {isAdmin && <NavLink to="/comptes">Comptes</NavLink>}
        </nav>
        <div className="who">
          <p>{user.name}<small>{ROLES[user.role]}</small></p>
          <button type="button" className="quiet" onClick={logout}>Se déconnecter</button>
          <ErrorMessage text={error} />
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Equipment user={user} />} />
          <Route path="/materiel/:id" element={<EquipmentPage user={user} />} />
          <Route path="/affectations" element={<Loans user={user} />} />
          <Route path="/pannes" element={<Incidents user={user} />} />
          {isStaff && <Route path="/tableau-de-bord" element={<Dashboard />} />}
          {isAdmin && <Route path="/comptes" element={<Users user={user} />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
