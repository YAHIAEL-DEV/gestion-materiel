# Gestion du matériel informatique

Application web de gestion du matériel informatique : inventaire, affectations, réservations, pannes et rapports.

## Lancer le projet

Prérequis : Docker Desktop.

```bash
cp .env.example .env
docker compose up --build
```

Sous Windows (invite de commandes), remplacez `cp` par `copy`.

| Adresse | Contenu |
|---|---|
| http://localhost:8080 | Application |
| http://localhost:8080/api/docs | Documentation de l'API (Swagger) |
| http://localhost:9000 | SonarQube, s'il est lancé |

## Comptes de démonstration

Mot de passe : `demo1234`, sauf si `DEMO_PASSWORD` est défini. Les données sont fictives.

| Rôle | E-mail | Droits |
|---|---|---|
| Administrateur | admin@demo.ma | Tout, dont les comptes et les affectations |
| Technicien | technicien@demo.ma | Pannes, état du matériel, tableau de bord |
| Utilisateur | employe@demo.ma, salma@demo.ma | Consulter, réserver, signaler une panne |

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `POSTGRES_PASSWORD` | Mot de passe de la base (obligatoire) |
| `COOKIE_SECURE` | `true` seulement en HTTPS |
| `DEMO_PASSWORD` | Mot de passe des comptes de démonstration |
| `DATABASE_URL` | Adresse de la base, pour lancer l'API sans Docker |

## Mise en ligne sur Vercel

1. Importez ce dépôt dans Vercel, sans changer les réglages de build.
2. Ajoutez une base PostgreSQL (Storage, puis Neon). Vercel crée `DATABASE_URL`.
3. Ajoutez la variable `DEMO_PASSWORD`, puis déployez. Le build crée les tables et les données de démonstration.

## Organisation du code

```
backend/
  db/migrations/     tables de la base
  db/seed.js         données de démonstration
  src/auth.js        connexion, sessions et rôles
  src/users.js       comptes
  src/equipment.js   matériel : recherche, ajout, modification, état
  src/loans.js       affectations, retours et réservations
  src/incidents.js   pannes et interventions
  src/reports.js     indicateurs, exports PDF et Excel
  src/rules.js       contrôles des données reçues
  tests/             tests unitaires et d'intégration
frontend/src/        pages React et leurs tests
api/index.js               entrée de l'API sur Vercel
.github/workflows/ci.yml   pipeline CI/CD
.github/sonar.sh           analyse SonarQube du pipeline
```

## Choix techniques

- **React** pour l'interface, **Node.js/Express** pour l'API, **PostgreSQL** pour la base.
- **Pas de conflit de réservation :** la contrainte `no_overlap` de PostgreSQL refuse deux périodes qui se chevauchent, même si les demandes arrivent en même temps.
- **État calculé :** « Affecté » et « Disponible » viennent des affectations. L'état affiché ne peut donc pas les contredire.
- **Historique conservé :** un matériel déjà utilisé ne se supprime pas, et un compte se désactive.
- **Connexion :** le navigateur garde un jeton dans un cookie `httpOnly`. La base ne garde que l'empreinte du jeton et du mot de passe.

## Tests

Il faut une base PostgreSQL de test, vidée à chaque test. Son adresse doit contenir le mot `test`.

```bash
docker run -d --name gestion-materiel-test -p 5433:5432 -e POSTGRES_USER=materiel -e POSTGRES_PASSWORD=materiel -e POSTGRES_DB=materiel_test postgres:17-alpine
cd backend
npm ci
DATABASE_URL=postgres://materiel:materiel@localhost:5433/materiel_test npm run test:coverage
cd ../frontend
npm ci
npm run test:coverage
```

Sous PowerShell : `$env:DATABASE_URL="postgres://materiel:materiel@localhost:5433/materiel_test"; npm run test:coverage`

## SonarQube

À chaque Pull Request, le pipeline lance un SonarQube temporaire (`.github/sonar.sh`). Il échoue si le Quality Gate échoue, et le résumé affiche les indicateurs.

En local :

```bash
docker compose --profile qualite up -d sonarqube
```

Ouvrez http://localhost:9000 (admin / admin), créez un projet avec la clé `gestion-materiel`, générez un jeton, puis :

```bash
npx @sonar/scan -Dsonar.host.url=http://localhost:9000 -Dsonar.token=VOTRE_JETON
```

## Limites actuelles

L'application n'envoie pas d'e-mails. Un compte ne peut pas encore changer lui-même son mot de passe.
