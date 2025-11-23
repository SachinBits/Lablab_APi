# Sales Analysis API

A Node.js/Express API for analyzing sales data with Supabase backend integration. Designed for IBM watsonx Orchestrate integration.

## 🚀 Deployment on Render.com

### Prerequisites
- GitHub account
- Render.com account (free)

### Deployment Steps

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin YOUR_GITHUB_REPO_URL
   git push -u origin main
   ```

2. **Deploy on Render**
   - Go to [render.com](https://render.com)
   - Click "New +" → "Web Service"
   - Connect your GitHub repository
   - Configure:
     - **Name**: `sales-analysis-api`
     - **Environment**: `Node`
     - **Build Command**: `npm install`
     - **Start Command**: `npm start`
     - **Environment Variables**:
       - `SUPABASE_KEY`: (your Supabase anon key)

3. **Get Your Permanent URL**
   - Render will provide a URL like: `https://sales-analysis-api.onrender.com`
   - This URL is **permanent** and **always online**!

## 📡 API Endpoints

- `GET /api/health` - Health check
- `POST /api/sales/generate-report` - Generate sales report
- `POST /api/orders/create` - Create new order
- `GET /api/openapi.json` - OpenAPI specification

## 🔧 Local Development

```bash
npm install
npm run dev
```

## 🌐 Environment Variables

- `SUPABASE_KEY` - Your Supabase anon key
- `PORT` - Server port (default: 3001)
