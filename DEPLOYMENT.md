# INI-CET Prep App - Deployment Guide

## Quick Deploy (Beta)

### Prerequisites
- GitHub account with your code pushed
- Railway account (railway.app)
- Vercel account (vercel.com)
- Firebase project with Authentication enabled
- Anthropic API key

---

## Step 1: Deploy Backend to Railway

### 1.1 Create Railway Project
1. Go to [railway.app](https://railway.app) and sign in
2. Click "New Project" → "Deploy from GitHub repo"
3. Select your repository
4. Choose the `backend` folder as the root directory

### 1.2 Configure Environment Variables
In Railway dashboard → Variables, add:

```
NODE_ENV=production
PORT=8080
FIREBASE_PROJECT_ID=inicet-prep-app
FIREBASE_SERVICE_ACCOUNT=<your-service-account-json-as-single-line>
ANTHROPIC_API_KEY=<your-anthropic-key>
DEFAULT_LLM_PROVIDER=anthropic
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
LLM_RATE_LIMIT_PER_MINUTE=20
```

**Getting FIREBASE_SERVICE_ACCOUNT:**
1. Go to Firebase Console → Project Settings → Service Accounts
2. Click "Generate new private key"
3. Copy the entire JSON content
4. Minify it to a single line (use a JSON minifier)
5. Paste as the FIREBASE_SERVICE_ACCOUNT value

### 1.3 Get Your Backend URL
After deployment, Railway provides a URL like:
`https://inicet-prep-backend.up.railway.app`

Copy this URL - you'll need it for the frontend.

---

## Step 2: Deploy Frontend to Vercel

### 2.1 Create Vercel Project
1. Go to [vercel.com](https://vercel.com) and sign in
2. Click "Add New" → "Project"
3. Import your GitHub repository
4. Set "Root Directory" to `frontend`
5. Framework Preset: Next.js (auto-detected)

### 2.2 Configure Environment Variables
In Vercel dashboard → Settings → Environment Variables, add:

```
NEXT_PUBLIC_API_URL=https://your-backend.up.railway.app
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=inicet-prep-app.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=inicet-prep-app
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=inicet-prep-app.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=872291073097
NEXT_PUBLIC_FIREBASE_APP_ID=1:872291073097:web:...
```

### 2.3 Deploy
Click "Deploy" - Vercel will build and deploy automatically.

---

## Step 3: Update Backend CORS (if using custom domain)

If you're using a custom domain for your frontend, update the CORS settings in Railway:

Add `FRONTEND_URL` environment variable with your domain:
```
FRONTEND_URL=https://your-custom-domain.com
```

The backend is already configured to allow:
- Your FRONTEND_URL
- All *.vercel.app domains
- localhost for development

---

## Step 4: Firebase Configuration

### Enable Authentication
1. Go to Firebase Console → Authentication
2. Click "Get Started"
3. Enable "Email/Password" provider

### Update Authorized Domains
1. Go to Authentication → Settings → Authorized domains
2. Add your Vercel domain (e.g., `your-app.vercel.app`)
3. Add your custom domain if using one

### Firestore Security Rules
Make sure your Firestore rules allow authenticated users:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

---

## Verification

1. Open your Vercel URL
2. Create an account or sign in
3. Go to Schedule page
4. Click "AI Assistant" button
5. Try creating a study plan

---

## Troubleshooting

### "Failed to load" errors
- Check Railway logs for backend errors
- Verify all environment variables are set correctly
- Ensure FIREBASE_SERVICE_ACCOUNT is properly formatted (valid JSON, single line)

### Authentication issues
- Verify Firebase authorized domains include your frontend URL
- Check browser console for Firebase errors
- Ensure NEXT_PUBLIC_FIREBASE_* variables are all set

### CORS errors
- Add your frontend domain to FRONTEND_URL in Railway
- Check that the domain matches exactly (http vs https, www vs non-www)

### AI Chat not working
- Verify ANTHROPIC_API_KEY is set in Railway
- Check Railway logs for API errors
- Ensure rate limits aren't being hit

---

## Cost Estimates

### Railway (Backend)
- Free tier: 500 hours/month, $5 credit
- Hobby plan: $5/month for always-on

### Vercel (Frontend)
- Free tier: Unlimited for personal projects
- Pro: $20/month for team features

### Firebase
- Free tier: 50K reads, 20K writes, 20K deletes per day
- Usually free for beta testing

### Anthropic API
- Pay per use: ~$0.01-0.03 per chat interaction
- Set rate limits to control costs
