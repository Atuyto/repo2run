# Contributing to Repo2Run

PRs and issues are welcome. Here's how things work.

## Reporting bugs

Check the [existing issues](../../issues) first — might already be tracked. If not, open one with the bug template. The most useful things to include are the steps to reproduce and the output of `docker compose logs backend`.

## Suggesting features

Open an issue with the feature request template. I'm more likely to act on it if there's a concrete use case rather than just "it would be cool if".

## Making changes

```bash
# fork + clone
git clone https://github.com/your-username/repo2run.git
cd repo2run
cp .env.example .env

# run the full stack
docker compose up -d

# or for quicker iteration, run services separately:
cd backend && npm install && npm run dev
cd frontend && npm install && npm run dev
```

Create a branch off `main`:

```bash
git checkout -b fix/container-logs-crash
# or
git checkout -b feat/volume-management
```

I loosely follow conventional commits (`feat:`, `fix:`, `chore:`) but I'm not strict about it for small PRs.

## A few things to keep in mind

- TypeScript on both ends, try to keep it typed
- Backend follows the existing Express route pattern — new routes go in `src/routes/`
- Frontend uses functional components + hooks, Tailwind for styles
- Don't commit `.env` or anything with credentials
- Keep PRs focused — one thing at a time is much easier to review
