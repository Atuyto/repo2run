# Security

## Reporting a vulnerability

Don't open a public issue for security problems. Use GitHub's private vulnerability reporting instead (*Security → Report a vulnerability* on the repo page), or reach out via the email on my profile.

Include what the issue is, how to reproduce it, and roughly what the impact is. I'll get back to you as fast as I can.

## Self-hosting notes

Repo2Run mounts `/var/run/docker.sock` — that's full access to the Docker daemon on your host. A few things worth knowing:

- Don't put it on the public internet without a reverse proxy + HTTPS in front of it (Caddy is the easiest option)
- Change `JWT_SECRET` and `ADMIN_PASSWORD` before the first launch, not after
- `JWT_SECRET` should be a long random string — generate one with `openssl rand -hex 32`
- Keep the Docker images updated, especially the backend which handles auth
