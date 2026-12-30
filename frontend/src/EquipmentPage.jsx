import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, formValues, formatDate, formatTime, useData } from './api.js';
import EquipmentForm from './EquipmentForm.jsx';
import { CATEGORIES, ErrorMessage, Status } from './labels.jsx';

function Assign({ item, act }) {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/users').then(setUsers, (failure) => setError(failure.message));
  }, []);

  if (item.assignment_id) {
    return (
      <form className="panel" onSubmit={(event) => act(`/assignments/${item.assignment_id}/return`, 'POST', formValues(event))}>
        <h2>Enregistrer le retour</h2>
        <p>Affecté à {item.holder_name}.</p>
        <label>Remarque<input name="note" maxLength={500} placeholder="Bon état" /></label>
        <button type="submit">Valider le retour</button>
      </form>
    );
  }
  return (
    <form
      className="panel"
      onSubmit={(event) => act('/assignments', 'POST', { equipment_id: item.id, user_id: Number(formValues(event).user_id) })}
    >
      <h2>Affecter à un employé</h2>
      <ErrorMessage text={error} />
      <label>
        Employé
        <select name="user_id">
          {users.filter((user) => user.active).map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
        </select>
      </label>
      <button type="submit" disabled={item.status !== 'disponible'}>Affecter</button>
    </form>
  );
}

function Reserve({ item, act }) {
  // Le champ donne une heure locale, l'API reçoit une heure UTC.
  const toUtc = (value) => (value ? new Date(value).toISOString() : '');
  const submit = (event) => {
    const { starts_at: start, ends_at: end } = formValues(event);
    return act('/reservations', 'POST', { equipment_id: item.id, starts_at: toUtc(start), ends_at: toUtc(end) });
  };
  return (
    <form className="panel" onSubmit={submit}>
      <h2>Réserver</h2>
      <label>Début<input name="starts_at" type="datetime-local" required /></label>
      <label>Fin<input name="ends_at" type="datetime-local" required /></label>
      <button type="submit" disabled={item.status !== 'disponible'}>Réserver</button>
      {item.reservations.length > 0 && (
        <>
          <h3>Périodes déjà réservées</h3>
          <ul>
            {item.reservations.map((row) => <li key={row.id}>{formatTime(row.starts_at)} au {formatTime(row.ends_at)}</li>)}
          </ul>
        </>
      )}
    </form>
  );
}

export default function EquipmentPage({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const { data: item, error, act } = useData(`/equipment/${id}`);
  const isAdmin = user.role === 'admin';
  const isStaff = user.role !== 'utilisateur';

  if (!item) return error ? <ErrorMessage text={error} /> : <p>Chargement…</p>;

  async function remove() {
    if (!window.confirm(`Supprimer « ${item.name} » ? Cette action est définitive.`)) return;
    try {
      await api(`/equipment/${id}`, 'DELETE');
      await navigate('/');
    } catch (failure) {
      setRemoveError(failure.message);
    }
  }
  const setCondition = (condition) => act(`/equipment/${id}/condition`, 'PATCH', { condition });

  return (
    <>
      <p><Link to="/">Retour à la liste</Link></p>
      <div className="heading">
        <h1>{item.name}</h1>
        <Status value={item.status} />
      </div>
      <ErrorMessage text={error || removeError} />
      <dl className="facts">
        <div><dt>N° de série</dt><dd><code>{item.serial_number}</code></dd></div>
        <div><dt>Catégorie</dt><dd>{CATEGORIES[item.category]}</dd></div>
        <div><dt>Emplacement</dt><dd>{item.location}</dd></div>
        <div><dt>Achat</dt><dd>{item.purchase_date ? formatDate(item.purchase_date) : 'Non renseigné'}</dd></div>
      </dl>
      {isStaff && (
        <div className="actions">
          {isAdmin && <button type="button" className="quiet" onClick={() => setIsEditing(!isEditing)}>{isEditing ? 'Fermer' : 'Modifier'}</button>}
          {item.condition === 'operationnel'
            ? (
              <>
                <button type="button" className="quiet" onClick={() => setCondition('en_maintenance')}>Mettre en maintenance</button>
                <button type="button" className="quiet" onClick={() => setCondition('hors_service')}>Mettre hors service</button>
              </>
            )
            : <button type="button" className="quiet" onClick={() => setCondition('operationnel')}>Remettre en service</button>}
          {isAdmin && <button type="button" className="danger" onClick={remove}>Supprimer</button>}
        </div>
      )}
      {isEditing && (
        <EquipmentForm
          item={item}
          submitLabel="Enregistrer"
          onSubmit={async (values) => { if (await act(`/equipment/${id}`, 'PUT', values)) setIsEditing(false); }}
        />
      )}
      <div className="columns">
        {isAdmin && <Assign item={item} act={act} />}
        <Reserve item={item} act={act} />
        <form className="panel" onSubmit={(event) => act('/incidents', 'POST', { equipment_id: item.id, ...formValues(event) })}>
          <h2>Signaler une panne</h2>
          <label>Description<textarea name="description" rows="3" maxLength={500} required /></label>
          <button type="submit">Signaler</button>
        </form>
      </div>
      {isStaff && (
        <section>
          <h2>Historique des affectations</h2>
          {item.assignments.length === 0 && <p>Ce matériel n'a jamais été affecté.</p>}
          <ul className="timeline">
            {item.assignments.map((row) => (
              <li key={row.id}>
                <strong>{row.user_name}</strong>, du {formatDate(row.assigned_at)}{' '}
                {row.returned_at ? `au ${formatDate(row.returned_at)}` : "à aujourd'hui"}
                {row.return_note && <span> ({row.return_note})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
