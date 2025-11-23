#!/bin/bash

echo "🚀 Sales Analysis API - Deployment Setup"
echo "========================================"
echo ""

# Check if git is initialized
if [ ! -d ".git" ]; then
    echo "📦 Initializing Git repository..."
    git init
    git add .
    git commit -m "Initial commit: Sales Analysis API for watsonx integration"
    echo "✅ Git repository initialized"
else
    echo "✅ Git repository already exists"
fi

echo ""
echo "📝 Next Steps:"
echo ""
echo "1. Create a GitHub repository:"
echo "   - Go to https://github.com/new"
echo "   - Name: sales-analysis-api"
echo "   - Keep it Private"
echo "   - Don't initialize with README"
echo ""
echo "2. Push to GitHub (replace YOUR_USERNAME):"
echo "   git remote add origin https://github.com/YOUR_USERNAME/sales-analysis-api.git"
echo "   git branch -M main"
echo "   git push -u origin main"
echo ""
echo "3. Deploy to Render:"
echo "   - Go to https://render.com"
echo "   - New + → Web Service"
echo "   - Connect your GitHub repo"
echo "   - Add environment variable: SUPABASE_KEY"
echo ""
echo "4. Get your permanent URL:"
echo "   https://sales-analysis-api-XXXX.onrender.com"
echo ""
echo "✨ Your API will be permanently hosted!"
