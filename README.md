# EventHub — Event Ticket Booking System (TDD Kata)

A full-stack **Event Ticket Booking System** built with **NestJS**, **PostgreSQL**, **Prisma ORM**, **React**, **TypeScript**, and **Tailwind CSS** using strict **Test-Driven Development (Red → Green → Refactor)**.

---

## 1. Project Overview

### Tech Stack
- **Backend:** NestJS (TypeScript), Prisma ORM, PostgreSQL 17, JWT (`@nestjs/jwt` + `passport-jwt`), `bcryptjs`, `class-validator`, `class-transformer`
- **Frontend:** React 18 (TypeScript), Vite, Tailwind CSS, React Router, Lucide Icons
- **Testing:** Jest + Supertest (Backend Unit & E2E against PostgreSQL), Vitest + React Testing Library (Frontend Component/Unit)

### Architecture
- **Backend (`backend/src/`):**
  - `PrismaModule` / `PrismaService`: Centralized PostgreSQL connection and transactional context (`prisma.$transaction`).
  - `AuthModule`: Registration (`USER` role enforced), login, `bcryptjs` password hashing, `JwtStrategy`, `JwtAuthGuard`, and `RolesGuard` (`USER` / `ADMIN`).
  - `EventsModule`: Event catalog CRUD (Admin-protected mutations), multi-criteria search (`name`, `venue`, `category`, date range, price range), case-insensitive unique `eventCode` enforcement, and atomic seat additions (`add-seats`).
  - `BookingsModule`: Transactional ticket booking with atomic conditional seat decrement (`seatsAvailable >= tickets`) to prevent concurrent overselling, `totalPrice` snapshot at booking time, `GET /api/bookings/me`, and owner-only pre-event cancellation with atomic status transition and seat restoration.
- **Frontend (`frontend/src/`):**
  - Modular API client (`src/api/client.ts`), persistent `AuthContext`, `Navbar`, `EventCard`, and dedicated pages for **Events Dashboard**, **Auth (Login / Register)**, **My Bookings**, and **Admin Event Management**.

### Enforced Domain & Business Rules
- Unique `eventCode` across all events (rejected with `409 Conflict` on duplicate create or update).
- Ticket count must be a whole integer `>= 1` and `<= seatsAvailable`; invalid counts leave `seatsAvailable` unchanged.
- Past or already-started events (`eventDateTime <= now`) cannot be booked (`400 Bad Request` on API; **Book Tickets** button disabled in UI).
- Sold-out events (`seatsAvailable === 0`) disable booking in UI and reject booking requests on API.
- Concurrent booking requests execute inside `prisma.$transaction` with atomic conditional seat decrements so seats can never be oversold.
- Bookings persist `userId`, `eventId`, `tickets`, `totalPrice` (`ticketPriceAtBooking * tickets`), `bookedAt`, and `status` (`CONFIRMED` | `CANCELLED`).
- Only the booking owner can cancel a booking, and only before `eventDateTime`; cancellation marks `CANCELLED`, restores seats to `seatsAvailable`, and rejects double-cancellation (`409 Conflict`).

### REST API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new `USER` account and return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT |
| `GET` | `/api/events` | Public | List all events ordered by date/time |
| `GET` | `/api/events/search` | Public | Search by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice` |
| `POST` | `/api/events` | `ADMIN` | Create event (enforces unique `eventCode`) |
| `PUT` | `/api/events/:id` | `ADMIN` | Update event details |
| `DELETE` | `/api/events/:id` | `ADMIN` | Delete event |
| `POST` | `/api/events/:id/add-seats` | `ADMIN` | Atomically add seats (`{ "seats": 50 }`) |
| `POST` | `/api/events/:id/book` | Protected | Book tickets (`{ "tickets": 2 }`) inside DB transaction |
| `GET` | `/api/bookings/me` | Protected | List authenticated user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Protected (Owner) | Cancel upcoming `CONFIRMED` booking and restore seats |

---

## 2. Local Setup & Running Instructions

### Prerequisites
- Node.js `v20+` (developed on `v25.9.0`) & npm
- PostgreSQL `15+` running locally

### 1. Database & Environment Setup
Create two PostgreSQL databases locally (development and isolated test database):
```sql
CREATE DATABASE event_booking_db;
CREATE DATABASE event_booking_test_db;
```

Copy the example environment files and fill in your local PostgreSQL credentials and JWT secret (never commit `.env` files):
```bash
cp backend/.env.example backend/.env
cp backend/.env.example backend/.env.test
cp frontend/.env.example frontend/.env
```
Update `backend/.env` (`DATABASE_URL` pointing to `event_booking_db`) and `backend/.env.test` (`DATABASE_URL` pointing to `event_booking_test_db`).

### 2. Backend Setup, Migrations & Seed
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npx dotenv -e .env.test -- npx prisma migrate deploy
npx prisma db seed
```

Default local demo accounts created by `prisma/seed.ts` (overridable via `SEED_ADMIN_PASSWORD` / `SEED_USER_PASSWORD`):
- **Admin:** `admin@eventhub.local` / `Admin@12345`
- **User:** `demo@eventhub.local` / `User@12345`

Start the NestJS API server (runs on `http://localhost:3000`):
```bash
npm run start:dev
```

### 3. Frontend Setup
In a separate terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Running Automated Tests
```bash
# Backend unit tests
cd backend && npm test

# Backend E2E integration tests (uses backend/.env.test -> event_booking_test_db)
cd backend && npm run test:e2e

# Frontend component/unit tests
cd frontend && npm test -- --run
```

---

## 3. Screenshots

> Replace the placeholder links below after capturing screenshots of the running application and placing the image files inside `docs/screenshots/`.

- **Events Dashboard (Search, Filters, Sold-Out & Past Event Disabled States):**  
  `![Events Dashboard](docs/screenshots/01-events-dashboard.png)` *(Placeholder — add screenshot)*

- **Authentication (Sign In / Register):**  
  `![Auth Page](docs/screenshots/02-auth-page.png)` *(Placeholder — add screenshot)*

- **My Bookings & Cancellation Flow:**  
  `![My Bookings](docs/screenshots/03-my-bookings.png)` *(Placeholder — add screenshot)*

- **Admin Event & Seat Management:**  
  `![Admin Dashboard](docs/screenshots/04-admin-dashboard.png)` *(Placeholder — add screenshot)*

---

## 4. My AI Usage

### AI Tools & Workflow Used
- **Assistant:** Antigravity AI (Google DeepMind agentic coding assistant)
- **Structured Multi-Role Workflow:**
  1. **Orchestrator Agent:** Planned the architecture, enforced strict Red → Green → Refactor commit progression, maintained `prompts/` transparency logs, and ensured `.env` secrets stayed untracked.
  2. **Backend Architect & TDD Agent:** Drafted failing Jest unit specs and Supertest E2E specs first (**Red**), then implemented NestJS `AuthModule`, `EventsModule`, and `BookingsModule` (**Green**), followed by helper extraction and guard test coverage (**Refactor**).
  3. **Database & Domain Rules Agent:** Designed the Prisma PostgreSQL schema and verified transactional invariants (unique `eventCode`, integer ticket bounds, past-event guards, `totalPrice` snapshots, owner-only cancellation, and atomic `updateMany` seat/status transitions against concurrent requests).
  4. **Frontend SPA Agent:** Built the React + TypeScript + Tailwind SPA (`AuthPage`, `EventsDashboard`, `MyBookingsPage`, `AdminDashboard`) and Vitest + React Testing Library component tests.
  5. **QA, Docs & Git Release Agent:** Executed full backend/frontend test suites and production builds, compiled this `README.md` & Test Report, and verified Git history and co-authorship trailers.

### Reflection on Productivity, Verification & Responsible AI Use
- **Productivity:** AI accelerated boilerplate scaffolding (NestJS modules, DTOs, Prisma schema, Tailwind layouts) while keeping focus on domain invariants and test cases.
- **Verification Discipline:** AI outputs were never accepted blindly—every feature started with failing tests, real PostgreSQL E2E tests (including a concurrent `Promise.all` oversell race test) were run against `event_booking_test_db`, and environment issues (such as Node 25's `--localstorage-file` warning in Vitest/JSDOM and TypeScript `vite/client` types) were caught and resolved by running the full test suites and builds.
- **Privacy & Transparency:** Local credentials were isolated to gitignored `.env` / `.env.test` files, sensitive credentials in session prompts were redacted (`[REDACTED]`), all AI-assisted commits carry `Co-authored-by: Antigravity AI <antigravity@users.noreply.github.com>`, and verbatim session prompts/exports are tracked in `prompts/`.

---

## 5. Test Report

All automated tests and production builds were executed after the final code changes with **zero skipped or relaxed assertions**:

### Summary
| Suite | Command | Test Files / Suites | Tests Passed | Status |
| :--- | :--- | :--- | :--- | :--- |
| Backend Unit Tests | `cd backend && npm test` | 4 passed (4 total) | 26 / 26 | **PASS** |
| Backend E2E Tests (PostgreSQL) | `cd backend && npm run test:e2e` | 3 passed (3 total) | 10 / 10 | **PASS** |
| Backend Production Build | `cd backend && npm run build` | — | — | **PASS** |
| Frontend Component Tests | `cd frontend && npm test -- --run` | 3 passed (3 total) | 5 / 5 | **PASS** |
| Frontend Production Build | `cd frontend && npm run build` | — | — | **PASS** |

### Covered Scenarios
- **Auth (`auth.service.spec.ts`, `roles.guard.spec.ts`, `auth.e2e-spec.ts`):**
  - Password hashing with `bcryptjs`, email normalization, `passwordHash` omitted from responses, default `USER` role enforcement, duplicate email `409 Conflict`, invalid DTO `400 Bad Request`, login credential verification, and `RolesGuard` RBAC checks.
- **Events (`events.service.spec.ts`, `events.e2e-spec.ts`):**
  - Admin-only creation/update/deletion/`add-seats` (`403 Forbidden` for `USER`), case-insensitive unique `eventCode` enforcement (`409 Conflict`), multi-filter search (`name`, `venue`, `category`, date range, price range), price range validation, and transactional seat additions.
- **Bookings & Concurrency (`bookings.service.spec.ts`, `bookings.e2e-spec.ts`):**
  - Integer ticket count validation (`0`, decimals, exceeding available seats rejected with `400`), past-event booking rejection, `totalPrice` calculation snapshot, concurrent `Promise.all` booking race test confirming no overselling, `GET /api/bookings/me`, owner-only cancellation (`403` for non-owners), seat restoration, and double-cancellation rejection (`409`).
- **Frontend UI (`EventCard.test.tsx`, `EventsDashboard.test.tsx`, `MyBookingsPage.test.tsx`):**
  - Book button disabled when `seatsAvailable === 0` (`Sold Out`) or `eventDateTime <= now` (`Event Started`), ticket quantity selection, search filter submission, and Cancel button visibility/state transition for eligible upcoming `CONFIRMED` bookings.
