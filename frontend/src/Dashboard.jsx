import { useData } from './api.js';
import { CATEGORIES, ErrorMessage, STATUSES } from './labels.jsx';

function Bars({ title, rows, total }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <ul className="bars">
        {rows.map(([label, count]) => (
          <li key={label}>
            <span>{label}</span>
            <meter min="0" max={Math.max(total, 1)} value={count} aria-label={label} />
            <strong>{count}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Dashboard() {
  const { data: stats, error } = useData('/reports/stats');
  if (!stats) return error ? <ErrorMessage text={error} /> : <p>Chargement…</p>;

  const cards = [
    ['Matériels', stats.equipment],
    ['Pannes à traiter', stats.open_incidents],
    ['Réservations à venir', stats.reservations],
    ['Durée moyenne de réparation', stats.repair_hours === null ? 'Aucune' : `${String(stats.repair_hours).replace('.', ',')} h`],
  ];
  return (
    <>
      <div className="heading">
        <h1>Tableau de bord</h1>
        <div className="actions">
          <a className="button quiet" href="/api/reports/equipment.pdf">Exporter en PDF</a>
          <a className="button quiet" href="/api/reports/equipment.xlsx">Exporter en Excel</a>
        </div>
      </div>
      <dl className="cards">
        {cards.map(([label, value]) => <div key={label} className="panel"><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="columns">
        <Bars
          title="Par état"
          total={stats.equipment}
          rows={Object.entries(STATUSES).map(([key, label]) => [label, stats.by_status[key] ?? 0])}
        />
        <Bars
          title="Par catégorie"
          total={stats.equipment}
          rows={stats.by_category.map((row) => [CATEGORIES[row.category], row.count])}
        />
      </div>
    </>
  );
}
