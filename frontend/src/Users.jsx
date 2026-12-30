import { useState } from 'react';
import { formValues, useData } from './api.js';
import { ErrorMessage, Options, ROLES } from './labels.jsx';

export default function Users({ user: me }) {
  const [isAdding, setIsAdding] = useState(false);
  const { data: users, error, act } = useData('/users');
  const update = (user, changes) => act(`/users/${user.id}`, 'PATCH', { role: user.role, active: user.active, ...changes });

  async function create(event) {
    if (await act('/users', 'POST', formValues(event))) setIsAdding(false);
  }

  return (
    <>
      <div className="heading">
        <h1>Comptes</h1>
        <button type="button" className={isAdding ? 'quiet' : ''} onClick={() => setIsAdding(!isAdding)}>
          {isAdding ? 'Fermer' : 'Créer un compte'}
        </button>
      </div>
      <ErrorMessage text={error} />
      {isAdding && (
        <form className="panel grid" onSubmit={create}>
          <label>Nom<input name="name" maxLength={100} required /></label>
          <label>E-mail<input name="email" type="email" required /></label>
          <label>Mot de passe<input name="password" type="password" minLength={8} autoComplete="new-password" required /></label>
          <label>Rôle<select name="role" defaultValue="utilisateur"><Options labels={ROLES} /></select></label>
          <button type="submit">Créer</button>
        </form>
      )}
      <div className="table">
        <table>
          <thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>Accès</th></tr></thead>
          <tbody>
            {users?.map((user) => (
              <tr key={user.id}>
                <td>{user.name}</td>
                <td>{user.email}</td>
                <td>
                  <select
                    aria-label={`Rôle de ${user.name}`}
                    value={user.role}
                    disabled={user.id === me.id}
                    onChange={(event) => update(user, { role: event.target.value })}
                  >
                    <Options labels={ROLES} />
                  </select>
                </td>
                <td>
                  {user.id === me.id ? 'Votre compte' : (
                    <button type="button" className="quiet" onClick={() => update(user, { active: !user.active })}>
                      {user.active ? 'Désactiver' : 'Réactiver'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
