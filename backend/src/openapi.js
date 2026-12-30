const route = (tag, summary, body) => ({
  tags: [tag],
  summary,
  ...(body && { requestBody: { content: { 'application/json': { example: body } } } }),
  responses: { default: { description: 'Réponse JSON, ou { "error": "message" } en cas de refus' } },
});
const id = [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }];
const filters = ['q', 'category', 'status'].map((name) => ({ name, in: 'query', schema: { type: 'string' } }));
const equipment = {
  name: 'Dell Latitude 5440', category: 'ordinateur', serial_number: 'DL-5440-010', location: 'Salle 3', purchase_date: '2026-09-01',
};
const file = (summary) => ({ ...route('Rapports', summary), parameters: filters });

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'API Gestion du matériel informatique', version: '1.0.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/auth/login': { post: route('Connexion', 'Se connecter', { email: 'admin@demo.ma', password: 'demo1234' }) },
    '/auth/logout': { post: route('Connexion', 'Se déconnecter') },
    '/auth/me': { get: route('Connexion', 'Personne connectée') },
    '/users': {
      get: route('Comptes', 'Liste des comptes (administrateur)'),
      post: route('Comptes', 'Créer un compte', { name: 'Sara', email: 'sara@example.com', password: 'motdepasse', role: 'utilisateur' }),
    },
    '/users/{id}': { parameters: id, patch: route('Comptes', 'Changer le rôle ou désactiver', { role: 'technicien', active: true }) },
    '/equipment': {
      get: { ...route('Matériel', 'Rechercher et filtrer'), parameters: filters },
      post: route('Matériel', 'Ajouter un matériel', equipment),
    },
    '/equipment/{id}': {
      parameters: id,
      get: route('Matériel', 'Détails, historique et réservations'),
      put: route('Matériel', 'Modifier', equipment),
      delete: route('Matériel', 'Supprimer un matériel sans historique'),
    },
    '/equipment/{id}/condition': { parameters: id, patch: route('Matériel', "Mettre à jour l'état", { condition: 'hors_service' }) },
    '/assignments': {
      get: route('Affectations', 'Historique des affectations'),
      post: route('Affectations', 'Affecter un matériel', { equipment_id: 1, user_id: 3 }),
    },
    '/assignments/{id}/return': { parameters: id, post: route('Affectations', 'Enregistrer le retour', { note: 'Bon état' }) },
    '/reservations': {
      get: route('Réservations', 'Mes réservations, ou toutes pour le personnel'),
      post: route('Réservations', 'Réserver une période', {
        equipment_id: 1, starts_at: '2027-01-11T09:00:00Z', ends_at: '2027-01-11T12:00:00Z',
      }),
    },
    '/reservations/{id}': { parameters: id, delete: route('Réservations', 'Annuler') },
    '/incidents': {
      get: route('Pannes', 'Liste des pannes et des interventions'),
      post: route('Pannes', 'Signaler une panne', { equipment_id: 1, description: "L'écran ne s'allume plus" }),
    },
    '/incidents/{id}/status': { parameters: id, patch: route('Pannes', 'Prendre en charge ou résoudre', { status: 'en_cours' }) },
    '/incidents/{id}/interventions': { parameters: id, post: route('Pannes', 'Ajouter une intervention', { note: 'Câble remplacé' }) },
    '/reports/stats': { get: route('Rapports', 'Indicateurs du tableau de bord') },
    '/reports/equipment.xlsx': { get: file('Exporter en Excel') },
    '/reports/equipment.pdf': { get: file('Exporter en PDF') },
  },
};
