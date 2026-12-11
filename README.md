# PaySplit API

PaySplit is a salary allocation and financial management backend API that helps users automatically distribute their salary into multiple financial destinations based on configurable allocation rules.

Users can create wallets, add beneficiaries, configure fixed-amount or percentage-based allocation rules, and automatically distribute incoming salary payments according to their preferences.

The API is built with Node.js, Express, TypeScript, PostgreSQL, and Prisma.

## Live Deployment

NOTE: Render may take a few seconds to start up, so a waiting time of 30-60 seconds for render server to
start up is needed.

API Documentation (Swagger UI): https://paysplit-api-xqiq.onrender.com/api-docs/

Health Check: https://paysplit-api-xqiq.onrender.com/health/ready

Health check: https://paysplit-api-xqiq.onrender.com/health/live

## DEMO Link

https://drive.google.com/file/d/1-_kU2MqHF2C0ZuvK2EkYliby0O9RbyiE/view?usp=drive_link

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Running the Application](#running-the-application)
- [Testing](#testing)
- [Code Quality](#code-quality)
- [API Documentation](#api-documentation)
- [Project Status](#project-status)

## Features

PaySplit is being developed to support the following capabilities:

- User registration, authentication, and email verification.
- Password reset and secure session management.
- Identity verification (KYC) using supported identity verification providers.
- User wallets and beneficiary management.
- Configurable salary allocation rules using fixed amounts or percentages.
- Automatic salary distribution when salary payments are received.
- Manual salary allocation through a Run Now operation.
- Scheduled monthly allocation processing.
- Transaction history, receipts, and account statements.
- Administrative management and monitoring.

Financial operations are subject to identity verification, eligibility checks, and payment provider requirements.

## Technology Stack

| Technology         | Purpose                               |
| ------------------ | ------------------------------------- |
| Node.js            | JavaScript runtime                    |
| TypeScript         | Static typing                         |
| Express 5          | HTTP server and API framework         |
| PostgreSQL         | Relational database                   |
| Prisma ORM 7       | Database access and schema management |
| Zod                | Environment and request validation    |
| Argon2             | Password hashing                      |
| JOSE               | JWT and token handling                |
| Pino               | Application logging                   |
| Helmet             | HTTP security headers                 |
| CORS               | Cross-origin resource sharing         |
| Express Rate Limit | API rate limiting                     |
| Jest               | Testing framework                     |
| Supertest          | HTTP integration testing              |
| ESLint             | Code quality and linting              |
| Prettier           | Code formatting                       |
| Swagger            | API documentation                     |
| Postgresql polling | Background job processing             |

## Project Structure

```text
PaySplit_API/
├── src/
│   ├── config/
│   │   ├── database.ts
│   │   ├── env.ts
│   │   ├── logger.ts
│   │   └── swagger.ts
│   │
│   ├── constants/
│   ├── controllers/
│   ├── dtos/
│   ├── integrations/
│   ├── interfaces/
│   ├── jobs/
│   │   ├── producers/
│   │   ├── queues/
│   │   └── workers/
│   ├── middleware/
│   ├── repositories/
│   ├── routes/
│   ├── schemas/
│   ├── services/
│   ├── types/
│   ├── utils/
│   ├── app.ts
│   └── server.ts
│── dependencies/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
│
├── tests/
│   ├── fixtures/
│   ├── integration/
│   ├── setup/
│   └── unit/
│
│
├── .env
├── .env.example
├── .env.test
├── .gitignore
├── .prettierrc
├── eslint.config.js
├── jest.config.ts
├── package.json
├── pnpm-lock.yaml
├── prisma7.config.ts
├── tsconfig.json
└── tsconfig.test.json
```

### Architecture

The project follows a layered architecture:

- **Routes:** Define API endpoints and attach middleware.
- **Controllers:** Handle HTTP requests and responses.
- **Services:** Contain application and business logic.
- **Repositories:** Handle database operations.
- **DTOs:** Define data transfer structures.
- **Schemas:** Validate incoming request data.
- **Interfaces:** Define application contracts and type structures.
- **Middleware:** Handle authentication, authorization, validation, rate limiting, and error handling.
- **Integrations:** Encapsulate communication with external providers.
- **Jobs:** Handle asynchronous background processing.
- **Config:** Centralize application configuration and infrastructure initialization.

Prisma schema definitions and database migrations are maintained in the root `prisma/` directory.

## Prerequisites

Ensure the following are installed:

- Node.js 22 or later.
- pnpm 10 or later.
- PostgreSQL.
- Git.

Optional infrastructure and provider accounts required as their respective features are implemented:

- SMTP account for transactional emails.
- Dojah account for identity verification.
- Paystack account for payment processing.
- Monnify account for virtual account creation

## Getting Started

### 1. Clone the repository

```bash
git clone <https://github.com/Tabitht/PaySplit_API.git>
cd PaySplit_API
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment variables

Create the required environment files:

```bash
cp .env.example .env
cp .env.example .env.test
```

Update `.env` with your local development configuration and `.env.test` with your test database configuration.

See [Environment Variables](#environment-variables) for the required configuration.

### 4. Create PostgreSQL databases

Create separate databases for development and testing:

Ensure PostgreSQL is running before starting the application or running database integration tests.

### 5. Generate the Prisma Client

```bash
pnpm prisma:generate
```

### 6. Run database migrations

After the Prisma schema has been defined:

```bash
pnpm prisma:migrate
```

This applies database migrations to the development database.

## Environment Variables

The application uses environment variables for configuration and secret management.

Example `.env` configuration:

```env
NODE_ENV=development
PORT=5000
API_PREFIX=/api/v1

APP_URL=http://localhost:5000
CLIENT_URL=http://localhost:3000
SWAGGER_URL=http://localhost:5000

DATABASE_URL=YOUR DATABASE URL

JWT_ACCESS_SECRET=replace_with_a_secure_secret_of_at_least_32_characters
JWT_ACCESS_EXPIRES_IN=
REFRESH_TOKEN_EXPIRES_IN_DAYS=

LOG_LEVEL=info

EMAIL_FROM=

RESEND_API_KEY=

SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASSWORD=

DOJAH_APP_ID=
DOJAH_SECRET_KEY=
DOJAH_BASE_URL=

LUXAND_API_TOKEN=
LUXAND_BASE_URL=https://api.luxand.cloud

PAYSTACK_SECRET_KEY=
PAYSTACK_BASE_URL=https://api.paystack.co

MONNIFY_API_KEY=
MONNIFY_SECRET_KEY=
MONNIFY_CONTRACT_CODE=
MONNIFY_BASE_URL=https://sandbox.monnify.com
```

PaySplit currently accepts only Paystack test-mode secret keys (`sk_test_...`); live keys are rejected by configuration. For end-to-end testing, enable Dedicated Virtual Accounts and Transfers in the Paystack test dashboard. Register `https://<your-public-test-tunnel>/api/v1/paystack/webhook` as the test webhook URL and forward it to your local API on port 5000. The webhook signature uses the same test secret key. A transfer awaiting Paystack authorization can be completed through `POST /api/v1/beneficiary-transfers/otp` using its reference from split execution history.

For salary virtual accounts and salary payments, use Monnify sandbox credentials from the Developers > API Keys & Contracts page. Register `https://<your-public-test-tunnel>/api/v1/monnify/webhook` as the transaction completion webhook URL. The Monnify secret key is used to verify production webhook signatures; sandbox notifications omit the signature header.

Do not paste provider keys into chat, commit them, or use live-mode credentials for these tests.

For `.env.test`, use a separate database connection:

```env
NODE_ENV=test
PORT=5001
API_PREFIX=/api/v1

APP_URL=http://localhost:5001
CLIENT_URL=http://localhost:3000

DATABASE_URL=YOUR DATABASE URL

JWT_ACCESS_SECRET=replace_with_a_separate_test_secret_of_at_least_32_characters
JWT_ACCESS_EXPIRES_IN=
REFRESH_TOKEN_EXPIRES_IN_DAYS=

LOG_LEVEL=silent
```

Optional integration credentials can be added when the corresponding integrations are implemented.

**Important:**

- Never commit `.env` or `.env.test`.
- Never expose provider API keys, database passwords, or JWT secrets.
- Use different secrets and database credentials for production.
- Do not point the test environment at the development or production
