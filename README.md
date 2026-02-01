# INI-CET Prep App

A production-grade exam preparation application built for INI-CET/NEET-PG aspirants. Features a closed-loop study workflow: Notes → QBank → Mistakes → Anki → Review → Tests.

![Dashboard Preview](docs/dashboard.png)

## 🎯 Features

### MVP (Implemented)

- **Topic Workspace**: Track topics with completion checklists, closure requirements, and spaced review hooks
- **QBank Logging**: Log practice sessions with error categorization (concept gaps, execution errors, careless, timing, traps)
- **Analytics Dashboard**: Daily questions, rolling accuracy, weak topics, error distribution, streaks, open loops
- **Anki CSV Generator**: Strict-spec compliant card generation with validation
- **Micro-CRN Generator**: High-yield clinical review notes with rank-deciders, confusers, traps
- **Emergency One-Pager**: System-level revision sheets from Micro-CRNs
- **AI Chat Interface**: Pluggable LLM integration (Anthropic/OpenAI) for study assistance
- **GT/Test Analysis**: Score tracking with auto-generated patch tasks

### Tech Stack

- **Frontend**: Next.js 14 (App Router) + TypeScript + Tailwind CSS
- **Backend**: Express.js + TypeScript
- **Database**: Firebase Firestore
- **Auth**: Firebase Authentication
- **LLM**: Anthropic Claude / OpenAI GPT-4

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- npm 10+
- Firebase project (or use emulators)
- Anthropic API key (or OpenAI)

### 1. Clone and Install

```bash
git clone https://github.com/yourusername/inicet-prep-app.git
cd inicet-prep-app
npm install
```

### 2. Environment Setup

```bash
cp .env.example .env
```

Edit `.env` with your credentials:

```env
# Firebase
FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_API_KEY=your-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id

# LLM (at least one required)
ANTHROPIC_API_KEY=sk-ant-...
```

### 3. Start Development Servers

```bash
# Terminal 1: Start backend
npm run dev:backend

# Terminal 2: Start frontend
npm run dev:frontend
```

Or run both concurrently:

```bash
npm run dev
```

### 4. Open the App

Navigate to [http://localhost:3000](http://localhost:3000)

## 📁 Project Structure

```
inicet-prep-app/
├── frontend/                 # Next.js 14 App
│   ├── src/
│   │   ├── app/             # App Router pages
│   │   ├── components/      # React components
│   │   └── lib/             # Utilities, hooks, stores
│   └── public/
├── backend/                  # Express API Server
│   ├── src/
│   │   ├── routes/          # API endpoints
│   │   ├── services/        # Business logic
│   │   ├── validators/      # Zod schemas, Anki validator
│   │   ├── llm/             # LLM provider abstraction
│   │   └── middleware/      # Auth, rate limiting, errors
│   └── tests/               # Vitest tests
├── shared/                   # Shared types & constants
│   ├── types.ts             # TypeScript interfaces
│   └── anki-spec.ts         # Anki CSV specification
└── infra/                    # Firebase config
```

## 🔧 API Endpoints

### Topics
- `GET /api/topics` - List all topics with stats
- `POST /api/topics` - Create topic
- `PATCH /api/topics/:id` - Update topic
- `PATCH /api/topics/:id/checklist` - Update checklist item

### QBank
- `GET /api/qbank/sessions` - List sessions
- `POST /api/qbank/sessions` - Log new session
- `GET /api/qbank/today` - Today's stats

### Anki
- `GET /api/anki/exports` - List exports
- `POST /api/anki/generate` - Generate cards from content
- `POST /api/anki/validate` - Validate CSV

### Chat
- `GET /api/chat/sessions` - List chat sessions
- `POST /api/chat/sessions/:id/message` - Send message

### Analytics
- `GET /api/analytics/dashboard` - Dashboard data
- `GET /api/analytics/topic/:id` - Topic-specific analytics

## 📝 Anki CSV Specification

Generated cards follow a strict format:

```
Front|Back|Extra|Tags
```

### Rules
1. **Delimiter**: Pipe character (`|`)
2. **Fields**: Exactly 4 fields per line
3. **Cloze Format**: `{{c1::answer}}` or `{{c1::answer::hint}}`
4. **Max Clozes**: 5 per card
5. **Required Tags**: `Type::Cloze`, `Source::<topic>`
6. **Hierarchical Tags**: At least one tag with `::`

### Example Valid Card

```
Li-Fraumeni syndrome is caused by {{c1::p53}} mutation with {{c2::autosomal dominant}} inheritance.||SBLA: Sarcoma, Breast, Leukemia, Adrenal|Subject::Pathology Type::Cloze Source::Cancer_Syndromes
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run with watch mode
npm run test:watch -w backend

# Run specific test file
npm test -- anki-validator
```

## 🚢 Deployment

### Backend (Cloud Run)

```bash
cd backend
docker build -t inicet-api .
gcloud run deploy inicet-api --image inicet-api --region us-central1
```

### Frontend (Firebase Hosting or Vercel)

```bash
cd frontend
npm run build
firebase deploy --only hosting
```

### Environment Variables (Production)

Set these in Cloud Run / Vercel:

- `NODE_ENV=production`
- `FIREBASE_PROJECT_ID`
- `ANTHROPIC_API_KEY`
- `FRONTEND_URL`

## 📊 Database Schema

### Collections

- `users/{userId}` - User settings and stats
- `users/{userId}/topics` - Study topics
- `users/{userId}/qbankSessions` - Practice sessions
- `users/{userId}/ankiExports` - Generated Anki cards
- `users/{userId}/microCrns` - Clinical review notes
- `users/{userId}/e1ps` - Emergency one-pagers
- `users/{userId}/tests` - GT/Test results
- `users/{userId}/chatSessions` - AI chat history
- `auditLogs` - System audit trail

## 🔐 Security

- All API endpoints require Firebase Auth token
- Per-user data scoping in Firestore rules
- LLM API keys stored server-side only
- Rate limiting on all endpoints
- Audit logging for sensitive operations

## 📅 Week Pattern (for reference)

The app is designed around your resident schedule:
- **Mon/Thu/Fri**: Build days (productive)
- **Tue/Wed**: OT-tired (maintenance)
- **Sat**: Half-day
- **Sun**: Tests + Analysis

## 🛣️ Roadmap

### V1 (Planned)
- [ ] Spaced review scheduler with reminders
- [ ] GT patch task automation
- [ ] Mnemonic library with search
- [ ] Mobile-optimized Anki review logging
- [ ] Export to Anki desktop format

### V2 (Future)
- [ ] Collaborative study groups
- [ ] Question submission/sharing
- [ ] AI-powered weak area detection
- [ ] Integration with QBank platforms

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests
5. Submit a pull request

## 📄 License

MIT License - see [LICENSE](LICENSE) for details.

---

Built with ❤️ for medical exam aspirants.
