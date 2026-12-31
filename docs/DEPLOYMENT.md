# LSC ExamHub — Production Deployment & DevOps Runbook

## 1. Architecture Overview

In production, LSC ExamHub operates under a high-performance reverse proxy topology:
```
[ HTTPS Traffic (Port 443) ]
             │
             ▼
     [ Nginx Web Server ]
             │
      ┌──────┴──────┐
      │ /api/*      │ /*
      ▼             ▼
[ Express API ]  [ Next.js Node ]
 (Port 5000)      (Port 3000)
      │
      ▼
[ MySQL 8.0+ Database ] (Port 3306)
```

---

## 2. Infrastructure Prerequisites

- **Operating System**: Ubuntu 22.04 LTS or Debian 12 (Linux), or Windows Server 2022.
- **Node.js Runtime**: Node.js v18.x or v20.x+ LTS and npm v9+.
- **Database Engine**: MySQL Server 8.0+ with InnoDB storage engine.
- **Process Manager**: PM2 (`npm install -g pm2`).
- **Reverse Proxy**: Nginx 1.22+ with Certbot Let's Encrypt SSL.

---

## 3. Environment Configuration

### 3.1 Backend `.env` (`backend/.env`)
```ini
NODE_ENV=production
PORT=5000
DATABASE_URL="mysql://lsc_user:SuperSecretPassword123!@localhost:3306/lsc_examhub"
JWT_ACCESS_SECRET="lsc_examhub_secure_production_access_key_9981248"
JWT_REFRESH_SECRET="lsc_examhub_secure_production_refresh_key_4451290"
JWT_ACCESS_EXPIRY="15m"
JWT_REFRESH_EXPIRY="7d"
COOKIE_SECRET="lsc_cookie_secure_salt_772189"
CORS_ORIGIN="https://examhub.learnstudycenter.com"
API_PREFIX="/api/v1"
```

### 3.2 Frontend `.env.production` (`frontend/.env.production`)
```ini
NEXT_PUBLIC_API_URL="https://examhub.learnstudycenter.com/api/v1"
```

---

## 4. Step-by-Step Deployment Procedure

### Step 1: Clone Repository & Install Dependencies
```bash
git clone https://github.com/learnstudycenter/examhub.git /var/www/lsc-examhub
cd /var/www/lsc-examhub

# Install monorepo root dependencies
npm install

# Install backend dependencies
cd backend && npm install --production=false

# Install frontend dependencies
cd ../frontend && npm install
```

### Step 2: Provision Database & Run Migrations
```bash
# Log into MySQL and create database
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS lsc_examhub CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# Push schema and seed baseline data
cd /var/www/lsc-examhub/backend
npx prisma db push
npx prisma generate
node prisma/seed.js
```

### Step 3: Compile Frontend Production Bundle
```bash
cd /var/www/lsc-examhub/frontend
npm run build
```

### Step 4: Configure PM2 Process Manager
Create `/var/www/lsc-examhub/ecosystem.config.js`:
```javascript
module.exports = {
  apps: [
    {
      name: 'lsc-api',
      cwd: './backend',
      script: 'src/server.js',
      instances: 2,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
    },
    {
      name: 'lsc-frontend',
      cwd: './frontend',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000',
      instances: 2,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
```
Start processes and enable boot startup:
```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

---

## 5. Nginx Reverse Proxy Configuration

Create `/etc/nginx/sites-available/examhub.learnstudycenter.com`:
```nginx
server {
    server_name examhub.learnstudycenter.com;

    client_max_body_size 20M;

    # Static file uploads
    location /uploads/ {
        alias /var/www/lsc-examhub/backend/uploads/;
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }

    # API endpoints
    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 90;
    }

    # Next.js Frontend
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    listen 80;
}
```
Enable site and obtain SSL certificate:
```bash
ln -s /etc/nginx/sites-available/examhub.learnstudycenter.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d examhub.learnstudycenter.com
```

---

## 6. Health Checks & Maintenance

- **Health Check Endpoint**: `GET https://examhub.learnstudycenter.com/api/v1/health`  
  Returns `{ "status": "healthy", "system": "LSC ExamHub API" }`.
- **Database Backup Cron**:
```bash
0 2 * * * mysqldump -u lsc_user -pSuperSecretPassword123! lsc_examhub | gzip > /var/backups/db/lsc_examhub_$(date +\%F).sql.gz
```
