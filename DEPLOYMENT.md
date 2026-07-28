# Deployment Guide — PixelForge SDR

## Option 1: Docker Compose (Recommended for single-server)

### Prerequisites
- Docker 24+ and Docker Compose v2
- A VPS with at least 2GB RAM (4GB recommended)
- Domain name pointing to your server IP
- SSL certificate (use Let's Encrypt / Caddy / Nginx)

### Steps

1. **Clone and configure**
```bash
git clone <repo-url> /opt/pixelforge-sdr
cd /opt/pixelforge-sdr
cp .env.example .env
nano .env  # Fill in all required values
```

2. **Build and start**
```bash
docker-compose up -d --build
```

3. **Run migrations**
```bash
docker-compose exec app npm run db:migrate
docker-compose exec app npm run db:seed
```

4. **Set up reverse proxy (Nginx)**
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

5. **SSL with Certbot**
```bash
certbot --nginx -d your-domain.com
```

6. **Configure email webhooks**
   - In Resend dashboard, set webhook URL to:
     `https://your-domain.com/api/webhooks/email`
   - Subscribe to events: `email.delivered`, `email.bounced`, `email.opened`, `email.replied`

---

## Option 2: PM2 on VPS

### Prerequisites
- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- PM2 (`npm install -g pm2`)

### Steps

1. **Install PostgreSQL**
```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo -u postgres psql -c "CREATE DATABASE ai_sdr;"
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'your-password';"
```

2. **Install Redis**
```bash
sudo apt install redis-server
sudo systemctl enable redis-server
sudo systemctl start redis-server
```

3. **Clone and install**
```bash
git clone <repo-url> /opt/pixelforge-sdr
cd /opt/pixelforge-sdr
npm install
cp .env.example .env
nano .env  # Fill in DATABASE_URL, REDIS_URL, and API keys
```

4. **Build and migrate**
```bash
npm run build
npm run db:migrate
npm run db:seed
```

5. **Start with PM2**
```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Follow the instructions printed
```

6. **Monitor**
```bash
pm2 status     # See all processes
pm2 logs       # View logs
pm2 monit      # Real-time monitor
```

---

## Scaling

### Horizontal scaling
- Run multiple worker processes: increase `instances` in `ecosystem.config.js`
- Use a managed PostgreSQL (RDS, DigitalOcean Managed DB)
- Use a managed Redis (ElastiCache, Upstash)

### Vertical scaling
- Increase PostgreSQL `max_connections` and `shared_buffers`
- Increase Redis `maxmemory`
- Increase Node.js `--max-old-space-size` for workers

### Performance tips
- Add PostgreSQL connection pooling (PgBouncer) for high traffic
- Use Redis Cluster for queue sharding
- Scale workers independently per queue based on load
- Monitor dead letter queue and adjust retry policies

---

## Monitoring

### Logs
- Web: `logs/web-*.log`
- Workers: `logs/worker-*.log`
- Scheduler: `logs/scheduler-*.log`

### Health checks
- App: `GET /api/dashboard` (requires auth)
- Workers: Check `/api/workers` endpoint
- Queue status: Visible in Workers & Queues page

### Alerts
- Slack notifications are sent on: new replies, bounces, meeting requests, worker errors
- Configure `SLACK_WEBHOOK_URL` in `.env`
