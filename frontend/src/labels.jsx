export const CATEGORIES = {
  ordinateur: 'Ordinateur', ecran: 'Écran', imprimante: 'Imprimante',
  reseau: 'Réseau', projecteur: 'Projecteur', autre: 'Autre',
};
export const STATUSES = {
  disponible: 'Disponible', affecte: 'Affecté', en_panne: 'En panne',
  en_maintenance: 'En maintenance', hors_service: 'Hors service',
};
export const ROLES = { admin: 'Administrateur', technicien: 'Technicien', utilisateur: 'Utilisateur' };
export const INCIDENTS = { ouvert: 'Ouverte', en_cours: 'En cours', resolu: 'Résolue' };

export const Options = ({ labels }) =>
  Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>);

export const Status = ({ value, labels = STATUSES }) => <span className={`status ${value}`}>{labels[value]}</span>;

export const ErrorMessage = ({ text }) => (text ? <p className="error" role="alert">{text}</p> : null);
