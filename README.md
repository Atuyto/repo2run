# Repo2Run

Interface web self-hosted pour gérer Docker — conteneurs, images, stacks, réseaux, tout au même endroit. Sans ligne de commande.

J'en avais marre de me connecter en SSH juste pour redémarrer un conteneur ou voir ce qui bouffait toute la RAM. Le builder visuel pour composer des environnements multi-services, c'était l'idée de départ — le reste a suivi naturellement.

![screenshot placeholder]

## Ce que ça fait

- Démarrer / arrêter / supprimer des conteneurs, voir les logs en direct et les stats (CPU, mémoire, réseau)
- Gérer les images et les réseaux
- Déployer des stacks Docker Compose depuis l'interface, avec des templates prêts à l'emploi (Postgres, MySQL, Redis…)
- Builder visuel drag-and-drop avec support des tunnels Cloudflare et l'intégration Git
- Multi-utilisateurs avec rôles admin/viewer et auth par JWT
- Tout est persisté en SQLite — pas de base de données externe à gérer

## Prérequis

- Docker + Docker Compose v2
- Hôte Linux (accès à `/var/run/docker.sock` requis)

## Installation

```bash
git clone https://github.com/your-username/repo2run.git
cd repo2run
cp .env.example .env
# éditer .env, au minimum changer JWT_SECRET et ADMIN_PASSWORD
docker compose up -d
```

Ouvrir `http://localhost:8080` et se connecter avec les identifiants définis dans `.env`.

## Configuration

Tout passe par le fichier `.env` :

| Variable | Défaut | Notes |
|---|---|---|
| `APP_PORT` | `8080` | Port exposé sur l'hôte |
| `JWT_SECRET` | — | **À changer.** Chaîne aléatoire longue. |
| `JWT_EXPIRY` | `7d` | Durée de validité des tokens |
| `ADMIN_USERNAME` | `admin` | Compte admin par défaut |
| `ADMIN_PASSWORD` | `admin123` | **À changer avant le premier démarrage.** |
| `COMPOSE_PROJECT_NAME` | `repo2run` | Label du projet Docker Compose |

> Ne pas exposer sur internet sans un reverse proxy avec HTTPS devant. L'appli a accès au socket Docker de l'hôte.

## Développement

Lancer les deux services séparément est plus rapide pour itérer :

```bash
# backend
cd backend && npm install && npm run dev

# frontend (autre terminal)
cd frontend && npm install && npm run dev
```

Le serveur de dev Vite proxifie `/api` vers `localhost:3000`.

## Structure du projet

```
repo2run/
├── backend/
│   └── src/
│       ├── routes/      # conteneurs, images, stacks, compose…
│       ├── services/    # wrapper dockerode, streaming des stats
│       ├── db/          # init SQLite + migrations
│       └── middleware/  # auth JWT
├── frontend/
│   └── src/
│       ├── pages/
│       ├── components/
│       └── api/
├── data/                # base de données (ignorée par git)
└── docker-compose.yml
```

## Contribuer

Voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Sécurité

Lire [SECURITY.md](SECURITY.md) avant de signaler une vulnérabilité.

## Licence

[MIT](LICENSE)
