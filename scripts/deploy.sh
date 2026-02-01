#!/bin/bash

# INI-CET Prep App Deployment Script
# Usage: ./scripts/deploy.sh [backend|frontend|all]

set -e

COMPONENT=${1:-all}

echo "🚀 Starting deployment..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

deploy_backend() {
    echo -e "${YELLOW}Deploying backend to Cloud Run...${NC}"
    
    cd backend
    
    # Build Docker image
    docker build -t gcr.io/${FIREBASE_PROJECT_ID}/inicet-api .
    
    # Push to Google Container Registry
    docker push gcr.io/${FIREBASE_PROJECT_ID}/inicet-api
    
    # Deploy to Cloud Run
    gcloud run deploy inicet-api \
        --image gcr.io/${FIREBASE_PROJECT_ID}/inicet-api \
        --region us-central1 \
        --platform managed \
        --allow-unauthenticated \
        --set-env-vars="NODE_ENV=production,FIREBASE_PROJECT_ID=${FIREBASE_PROJECT_ID}" \
        --set-secrets="ANTHROPIC_API_KEY=anthropic-api-key:latest"
    
    cd ..
    
    echo -e "${GREEN}✅ Backend deployed!${NC}"
}

deploy_frontend() {
    echo -e "${YELLOW}Deploying frontend to Firebase Hosting...${NC}"
    
    cd frontend
    
    # Build Next.js app
    npm run build
    
    # Export static files (if using static export)
    # npm run export
    
    cd ..
    
    # Deploy to Firebase Hosting
    firebase deploy --only hosting
    
    echo -e "${GREEN}✅ Frontend deployed!${NC}"
}

deploy_firestore() {
    echo -e "${YELLOW}Deploying Firestore rules and indexes...${NC}"
    
    firebase deploy --only firestore:rules,firestore:indexes
    
    echo -e "${GREEN}✅ Firestore deployed!${NC}"
}

# Check for required environment variables
if [ -z "$FIREBASE_PROJECT_ID" ]; then
    echo -e "${RED}Error: FIREBASE_PROJECT_ID environment variable not set${NC}"
    exit 1
fi

# Deploy based on component
case $COMPONENT in
    backend)
        deploy_backend
        ;;
    frontend)
        deploy_frontend
        ;;
    firestore)
        deploy_firestore
        ;;
    all)
        deploy_firestore
        deploy_backend
        deploy_frontend
        ;;
    *)
        echo "Usage: ./scripts/deploy.sh [backend|frontend|firestore|all]"
        exit 1
        ;;
esac

echo -e "${GREEN}🎉 Deployment complete!${NC}"
