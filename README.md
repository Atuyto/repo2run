# Repo2Run

Self-hosted Docker manager — containers, images, stacks, networks, all in one place. No CLI needed.

I built this because I was tired of SSH-ing into my server just to restart a container or check what was eating all the RAM. The visual stack builder to compose multi-service setups was the main thing I wanted, everything else kind of grew from there.

![screenshot placeholder]

## What it does

- Start / stop / delete containers, view live logs and stats (CPU, memory, network I/O)
- Manage images and networks
- Deploy Docker Compose stacks from the UI, with template support for common services (Postgres, MySQL, Redis…)
- Visual drag-and-drop stack builder with Cloudflare tunnel and Git integration nodes
- Multi-user setup with admin/viewer roles and JWT auth
- Everything persisted in SQLite — no extra database to manage

## Requirements

- Docker + Docker Compose v2
- Linux host (needs access to `/var/run/docker.sock`)

## Setup

```bash
git clone https://github.com/your-username/repo2run.git
cd repo2run
cp .env.example .env
# edit .env, at least change JWT_SECRET and ADMIN_PASSWORD
docker compose up -d
```

Then open `http://localhost:8080` and log in with the credentials from your `.env`.

## Configuration

Everything goes through `.env`:

| Variable | Default | Notes |
|---|---|---|
| `APP_PORT` | `8080` | Port exposed on the host |
| `JWT_SECRET` | — | **Change this.** Long random string. |
| `JWT_EXPIRY` | `7d` | How long tokens stay valid |
| `ADMIN_USERNAME` | `admin` | First admin account |
| `ADMIN_PASSWORD` | `admin123` | **Change this before first launch.** |
| `COMPOSE_PROJECT_NAME` | `repo2run` | Docker Compose project label |

> Don't expose this on the public internet without putting it behind a reverse proxy with HTTPS first. It has access to your Docker socket.

## Dev setup

Running both services separately is faster for development:

```bash
# backend
cd backend && npm install && npm run dev

# frontend (separate terminal)
cd frontend && npm install && npm run dev
```

The Vite dev server proxies `/api` to `localhost:3000`.

## Project structure

```
repo2run/
├── backend/
│   └── src/
│       ├── routes/      # containers, images, stacks, compose…
│       ├── services/    # dockerode wrapper, stats streaming
│       ├── db/          # SQLite init + migrations
│       └── middleware/  # JWT auth
├── frontend/
│   └── src/
│       ├── pages/
│       ├── components/
│       └── api/
├── data/                # database (gitignored)
└── docker-compose.yml
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

Please read [SECURITY.md](SECURITY.md) before reporting vulnerabilities.

## License

[MIT](LICENSE)
