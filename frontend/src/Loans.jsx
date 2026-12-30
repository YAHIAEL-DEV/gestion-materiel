import { formatDate, formatTime, useData } from './api.js';
import { ErrorMessage } from './labels.jsx';

function reservationState(row) {
  if (row.cancelled) return 'Annulée';
  return new Date(row.ends_at) < new Date() ? 'Terminée' : 'Active';
}

export default function Loans({ user }) {
  const assignments = useData('/assignments');
  const reservations = useData('/reservations');

  return (
    <>
      <h1>Affectations et réservations</h1>
      <ErrorMessage text={assignments.error || reservations.error} />
      <section>
        <h2>Affectations</h2>
        {assignments.data?.length === 0 && <p>Aucune affectation pour le moment.</p>}
        {assignments.data?.length > 0 && (
          <div className="table">
            <table>
              <thead><tr><th>Matériel</th><th>Employé</th><th>Depuis</th><th>Retour</th><th>Remarque</th></tr></thead>
              <tbody>
                {assignments.data.map((row) => (
                  <tr key={row.id}>
                    <td>{row.equipment_name} <code>{row.serial_number}</code></td>
                    <td>{row.user_name}</td>
                    <td>{formatDate(row.assigned_at)}</td>
                    <td>{row.returned_at ? formatDate(row.returned_at) : 'En cours'}</td>
                    <td>{row.return_note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section>
        <h2>Réservations</h2>
        {reservations.data?.length === 0 && <p>Aucune réservation. Ouvrez un matériel disponible pour le réserver.</p>}
        {reservations.data?.length > 0 && (
          <div className="table">
            <table>
              <thead><tr><th>Matériel</th><th>Personne</th><th>Début</th><th>Fin</th><th>État</th><th>Action</th></tr></thead>
              <tbody>
                {reservations.data.map((row) => {
                  const state = reservationState(row);
                  const canCancel = state === 'Active' && (user.role === 'admin' || row.user_id === user.id);
                  return (
                    <tr key={row.id}>
                      <td>{row.equipment_name}</td>
                      <td>{row.user_name}</td>
                      <td>{formatTime(row.starts_at)}</td>
                      <td>{formatTime(row.ends_at)}</td>
                      <td>{state}</td>
                      <td>
                        {canCancel && (
                          <button type="button" className="quiet" onClick={() => reservations.act(`/reservations/${row.id}`, 'DELETE')}>Annuler</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
