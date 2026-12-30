import { formValues, formatDate, useData } from './api.js';
import { ErrorMessage, INCIDENTS, Status } from './labels.jsx';

export default function Incidents({ user }) {
  const { data: incidents, error, act } = useData('/incidents');
  const isStaff = user.role !== 'utilisateur';
  const setStatus = (id, status) => act(`/incidents/${id}/status`, 'PATCH', { status });

  async function addNote(event, id) {
    const form = event.currentTarget;
    if (await act(`/incidents/${id}/interventions`, 'POST', formValues(event))) form.reset();
  }

  // Une intervention écrite mais pas encore ajoutée serait perdue : elle est enregistrée avant.
  async function resolve(form, id) {
    const note = new FormData(form).get('note').trim();
    if (note && !await act(`/incidents/${id}/interventions`, 'POST', { note })) return;
    form.reset();
    await setStatus(id, 'resolu');
  }

  return (
    <>
      <h1>Pannes et maintenance</h1>
      <ErrorMessage text={error} />
      {incidents?.length === 0 && <p>Aucune panne. Pour en signaler une, ouvrez le matériel concerné.</p>}
      <ul className="incidents">
        {incidents?.map((incident) => (
          <li key={incident.id} className="panel">
            <div className="heading">
              <h2>{incident.equipment_name}</h2>
              <Status value={incident.status} labels={INCIDENTS} />
            </div>
            <p>{incident.description}</p>
            <p className="muted">
              Signalée par {incident.reporter_name} le {formatDate(incident.created_at)}
              {incident.technician_name && `, suivie par ${incident.technician_name}`}
              {incident.resolved_at && `, résolue le ${formatDate(incident.resolved_at)}`}
            </p>
            {incident.interventions.length > 0 && (
              <ul className="timeline">
                {incident.interventions.map((row) => <li key={row.id}>{formatDate(row.created_at)} : {row.note}</li>)}
              </ul>
            )}
            {isStaff && incident.status === 'ouvert' && (
              <button type="button" onClick={() => setStatus(incident.id, 'en_cours')}>Prendre en charge</button>
            )}
            {isStaff && incident.status === 'en_cours' && (
              <form className="inline" onSubmit={(event) => addNote(event, incident.id)}>
                <label>Intervention<input name="note" maxLength={500} required /></label>
                <button type="submit" className="quiet">Ajouter</button>
                <button type="button" onClick={(event) => resolve(event.currentTarget.form, incident.id)}>Marquer comme résolue</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
