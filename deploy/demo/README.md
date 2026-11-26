# Hosted demo

Public link: `https://demo.ronitsaxena.in`

The VM runs the UI, reasoning API, Qdrant, and Neo4j. Synthesis goes to Packet Token Factory. Surya and the ingestion API stay off this host. Queries use the `medical_papers` collection only.

## 1. Wire the model locally

`config/app.yaml` reads `LLM_MODEL` and `LLM_FALLBACK_MODEL`. Unset, those stay `ollama/medgemma:4b`.

Copy `deploy/demo/secrets.env.example` to `secrets.env` and set:

- `LLM_API_KEY` from the Token Factory dashboard
- `SGLANG_BASE_URL` to that API's `/v1` base URL
- `LLM_MODEL` and `LLM_FALLBACK_MODEL` to `sglang/<id>`, where `<id>` is one of the ids from `GET $SGLANG_BASE_URL/models`

Then:

```bash
make demo-smoke-llm
```

A successful run prints the model id, a short reply, and token usage. It does not print the key.

## 2. Freeze the corpus

Ingest the public papers you want on the demo, then download the retrieval weights and snapshot while Qdrant and Neo4j are stopped:

```bash
make reasoning-download-models
docker compose -f docker-compose.local.yml stop qdrant neo4j
make demo-snapshot
```

`NEO4J_PASSWORD` on the VM has to be the password already stored in that Neo4j directory. A volume created by `docker-compose.local.yml` uses `testpassword` unless you changed `NEO4J_AUTH` before the first boot.

The tarball is `data/demo-snapshots/<stamp>.tar.gz`.

## 3. Provision the VM

In the Hetzner console, create a **CPX32** (Ubuntu 24.04) with your SSH key. Open ports **22, 80, and 443** on the Cloud firewall. CPX22 also boots; the script adds a 4 GB swapfile for that size.

```bash
ssh root@<ip> 'bash -s' < deploy/demo/provision-hetzner.sh
```

This installs Docker, enables the firewall, and clones the repo to `/opt/demo`. It does not start the stack.

## 4. DNS and first boot

Create an A record: `demo.ronitsaxena.in` → the VM address. Wait until it resolves, then copy the env files and the snapshot:

```bash
scp .env secrets.env root@<ip>:/opt/demo/
scp data/demo-snapshots/<stamp>.tar.gz root@<ip>:/opt/demo/data/demo-snapshots/
```

`.env` comes from `deploy/demo/.env.example`. Keep the bcrypt hash and the API key in `secrets.env` only. Compose strips `$` signs out of `.env`, which breaks a bcrypt hash.

On the VM:

```bash
cd /opt/demo
tar -C data/demo-snapshots -xzf data/demo-snapshots/<stamp>.tar.gz
bash deploy/demo/rollback-snapshot.sh data/demo-snapshots/<stamp>
docker compose --env-file .env -f docker-compose.demo.yml up -d --build
```

Check, in order:

```bash
curl -sf https://demo.ronitsaxena.in/api/live
curl -sf https://demo.ronitsaxena.in/api/health
```

`/api/live` only proves the process is up. `/api/health` lists the Token Factory model and does not run a completion. Then log in at `https://demo.ronitsaxena.in` and run one question you know is in the frozen corpus.

Generate the demo login before the first boot:

```bash
make auth-setup PASSWORD='choose-a-demo-password'
```

Paste the hash and `AUTH_JWT_SECRET` into `secrets.env`.

## 5. Abuse limits and rollback

The compose file sets 12 query phases per minute, 400 per day, and 10 login attempts per minute per IP. A UI question is two phases (retrieval, then synthesis). Change the numbers in `.env` and recreate the reasoning container.

In the Packet billing dashboard, set a spend alert before sharing the link.

A bad republish rolls back by swapping directories:

```bash
bash deploy/demo/rollback-snapshot.sh data/demo-snapshots/<previous-stamp>
```

The directory you just replaced is kept under `data/demo-snapshots/pre-rollback-<stamp>`.
