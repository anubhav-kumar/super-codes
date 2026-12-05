# LibreChat on the EC2 instance — consolidated runbook

## 0. Connect

```bash
ssh -i ~/.ssh/id_ed25519_personal ec2-user@<public-ip>
```

## 1. Install and verify Docker

```bash
sudo dnf update -y
sudo dnf install -y docker git curl --allowerasing
```

Verify the package and service unit exist **before** enabling Docker:

```bash
rpm -q docker
systemctl list-unit-files | grep docker
```

Both commands must return output (`docker-...` and `docker.service`). If `docker.service` is missing, the package did not install - reinstall it and check the output before continuing.

```bash
sudo systemctl enable --now docker
sudo systemctl status docker --no-pager
```

Add your user to the docker group and apply it:

```bash
sudo usermod -aG docker $USER
newgrp docker
```

Final check:

```bash
docker ps    # must work without sudo and show an empty container table
```

## 2. Install the Compose plugin

```bash
sudo mkdir -p /usr/libexec/docker/cli-plugins
sudo curl -SL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-$(uname -m)" \
  -o /usr/libexec/docker/cli-plugins/docker-compose
sudo chmod +x /usr/libexec/docker/cli-plugins/docker-compose

docker compose version
```

## 3. Clone LibreChat

```bash
git clone https://github.com/danny-avila/LibreChat.git
cd LibreChat
cp .env.example .env
```

## 4. Configure `.env`

Generate secrets:

```bash
sed -i '/^CREDS_KEY=/d; /^CREDS_IV=/d; /^JWT_SECRET=/d; /^JWT_REFRESH_SECRET=/d; /^SESSION_SECRET=/d' .env

{
    echo "CREDS_KEY=$(openssl rand -hex 32)"
    echo "CREDS_IV=$(openssl rand -hex 16)"
    echo "JWT_SECRET=$(openssl rand -hex 32)"
    echo "JWT_REFRESH_SECRET=$(openssl rand -hex 32)"
    echo "SESSION_SECRET=$(openssl rand -hex 32)"
} >> .env

chmod 600 .env

```

Add OpenRouter API Key and fix the `UID`/`GID` warnings:
```bash
echo 'OPENROUTER_API_KEY=<your-openrouter-api-key>' >> .env
echo "UID=$(id -u)" >> .env
echo "GID=$(id -g)" >> .env
```

## 5. Start the stack

```bash
docker compose up -d
docker compose ps
docker compose config --services   # names used by logs, e.g. api
docker compose logs -f api         # Ctrl+C to stop following
```

## 6. Access it

Directly (port 3080 is open in the security group):

```
http://<public-ip>:3080
```

or via tunnel:

```bash
ssh -L 3080:localhost:3080 -i ~/.ssh/id_ed25519_personal ec2-user@<public-ip>
```

Then browse `http://localhost:3080`. The first registered account becomes admin.

## 7. Harden & maintain

- After creating users, set `ALLOW_REGISTRATION=false` in `.env` and re-run `docker compose up -d`.
- Optional config: `librechat.yaml` (see docs.librechat.ai).
- Update:

```bash
git pull
docker compose pull
docker compose up -d
```

## Troubleshooting cheat sheet

| Symptom | Fix |
|---|---|
| `permission denied ... docker.sock` | `sudo usermod -aG docker $USER`, then re-login |
| `docker.service does not exist` | Docker not installed: `sudo dnf install -y docker` (AL2: `sudo amazon-linux-extras install docker -y`) |
| `WARN: "UID"/"GID" variable is not set` | Append `UID=$(id -u)` / `GID=$(id -g)` to `.env` |
| `no such service: librechat` | Check real names with `docker compose config --services` |
| Port 3080 unreachable | Confirm instance is running and security group allows 3080 |
