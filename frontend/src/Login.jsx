import { useState } from 'react';
import { api, formValues } from './api.js';
import { ErrorMessage } from './labels.jsx';

export default function Login({ onLogin }) {
  const [error, setError] = useState('');

  async function submit(event) {
    const form = formValues(event);
    setError('');
    try {
      onLogin(await api('/auth/login', 'POST', form));
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <main className="login">
      <form className="panel" onSubmit={submit}>
        <h1>Gestion du matériel informatique</h1>
        <label>E-mail<input name="email" type="email" autoComplete="username" required /></label>
        <label>Mot de passe<input name="password" type="password" autoComplete="current-password" required /></label>
        <ErrorMessage text={error} />
        <button type="submit">Se connecter</button>
      </form>
    </main>
  );
}
