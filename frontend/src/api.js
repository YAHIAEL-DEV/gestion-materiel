import { useCallback, useEffect, useState } from 'react';

export async function api(path, method = 'GET', body = undefined) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? 'Le serveur ne répond pas. Réessayez.');
  return data;
}

// Charge une adresse, et donne de quoi envoyer une action puis recharger.
export function useData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => api(path).then(setData), [path]);
  useEffect(() => {
    // Une réponse arrivée après un changement de filtre est ignorée.
    let current = true;
    api(path).then(
      (result) => { if (current) { setData(result); setError(''); } },
      (failure) => { if (current) setError(failure.message); },
    );
    return () => { current = false; };
  }, [path]);

  async function act(actionPath, method, body) {
    setError('');
    try {
      await api(actionPath, method, body);
      await load();
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    }
  }
  return { data, error, act };
}

export const formValues = (event) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
};

// Une date sans heure se lit en heure locale, sinon elle peut reculer d'un jour.
export const formatDate = (value) =>
  new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString('fr-FR');
export const formatTime = (value) =>
  new Date(value).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
