#!/bin/bash
set -e

echo "📥 Pulling latest changes from GitHub..."
git pull origin main

echo "📦 Installing any new dependencies..."
npm install

echo "⚙️ Building React application..."
npm run build

echo "🔄 Restarting backend process in PM2..."
pm2 restart odoo-backend || NODE_ENV=production pm2 start "npx tsx server.ts" --name "odoo-backend"
pm2 save

echo "✅ Update complete!"
