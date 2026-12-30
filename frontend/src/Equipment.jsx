import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from './api.js';
import EquipmentForm from './EquipmentForm.jsx';
import { CATEGORIES, ErrorMessage, Options, STATUSES, Status } from './labels.jsx';

export default function Equipment({ user }) {
  const [filters, setFilters] = useState({ q: '', category: '', status: '' });
  const [isAdding, setIsAdding] = useState(false);
  const { data: items, error, act } = useData(`/equipment?${new URLSearchParams(filters)}`);
  const change = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });

  return (
    <>
      <div className="heading">
        <h1>Matériel</h1>
        {user.role === 'admin' && (
          <button type="button" className={isAdding ? 'quiet' : ''} onClick={() => setIsAdding(!isAdding)}>
            {isAdding ? 'Fermer' : 'Ajouter un matériel'}
          </button>
        )}
      </div>
      <ErrorMessage text={error} />
      {isAdding && (
        <EquipmentForm
          submitLabel="Ajouter"
          onSubmit={async (values) => { if (await act('/equipment', 'POST', values)) setIsAdding(false); }}
        />
      )}
      <search className="filters">
        <label>Rechercher<input name="q" type="search" placeholder="Nom, série ou lieu" value={filters.q} onChange={change} /></label>
        <label>
          Catégorie
          <select name="category" value={filters.category} onChange={change}>
            <option value="">Toutes</option><Options labels={CATEGORIES} />
          </select>
        </label>
        <label>
          État
          <select name="status" value={filters.status} onChange={change}>
            <option value="">Tous</option><Options labels={STATUSES} />
          </select>
        </label>
      </search>
      {items?.length === 0 && <p>Aucun matériel ne correspond à cette recherche.</p>}
      {items?.length > 0 && (
        <div className="table">
          <table>
            <thead><tr><th>Matériel</th><th>Catégorie</th><th>N° de série</th><th>Emplacement</th><th>État</th></tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td><Link to={`/materiel/${item.id}`}>{item.name}</Link></td>
                  <td>{CATEGORIES[item.category]}</td>
                  <td><code>{item.serial_number}</code></td>
                  <td>{item.location}</td>
                  <td><Status value={item.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
