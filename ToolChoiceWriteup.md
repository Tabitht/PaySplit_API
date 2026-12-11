# PaySplit API — Tool Choices and Technical Decisions

## 1. Project Overview

PaySplit is a salary allocation and financial management backend API designed to help users distribute incoming salary payments across multiple financial destinations using configurable allocation rules.

The project was developed using a TypeScript-based backend architecture, with PostgreSQL for persistent data storage and third-party financial service integrations for payment-related operations.

The technology choices were guided by the need for type safety, maintainability, reliable financial data management, API security, and integration with external services.

## 2. Programming Language and Runtime

### TypeScript

**Purpose:** Primary programming language for backend development.

**Why it was chosen:**

- Provides static typing, helping identify errors during development rather than at runtime.
- Supports strongly typed application interfaces, service contracts, DTOs, and database operations.
- Improves maintainability as the application grows.
- Makes it easier to work with complex business logic involving financial transactions and allocation rules.

### Node.js

**Purpose:** JavaScript runtime for executing the backend application.

**Why it was chosen:**

- Provides a non-blocking, event-driven execution model suitable for handling concurrent API requests.
- Has a mature ecosystem for building APIs and integrating with external services.
- Supports asynchronous operations required for database access, payment processing, and email delivery.

## 3. Backend Framework

### Express.js 5

**Purpose:** HTTP server and API framework.

**Why it was chosen:**

- Provides a lightweight and flexible foundation for building RESTful APIs.
- Supports middleware-based request processing.
- Makes it possible to separate routing, controllers, services, and repositories.
- Provides flexibility when integrating authentication, validation, logging, and security middleware.

The application uses a layered architecture to separate HTTP handling from business logic and data access.

## 4. Database and Data Access

### PostgreSQL

**Purpose:** Primary relational database.

**Why it was chosen:**

- Provides reliable relational data storage.
- Supports transactions and database constraints, which are important for financial operations.
- Supports relationships between users, wallets, beneficiaries, allocation rules, and transactions.
- Provides transaction isolation mechanisms useful for maintaining data consistency during concurrent operations.

### Prisma ORM 7

**Purpose:** Database access, schema management, and migrations.

**Why it was chosen:**

- Provides type-safe database queries.
- Makes database relationships easier to manage.
- Provides schema definitions and migration management.
- Reduces repetitive SQL while still allowing structured database operations.

### Render PostgreSQL

**Purpose:** Hosted PostgreSQL database for the deployed application.

**Why it was chosen:**

- Provides a managed PostgreSQL hosting environment.
- Allows the deployed API to access a persistent database without requiring a separately maintained database server.
- Supports external database access for administration and inspection through tools such as pgAdmin.

## 5. Validation, Authentication, and Security

### Zod

**Purpose:** Environment configuration and request validation.

**Why it was chosen:**

- Validates incoming data against defined schemas.
- Helps reject malformed or invalid requests before they reach business logic.
- Provides useful validation errors.
- Integrates naturally with TypeScript.

### Argon2

**Purpose:** Password hashing.

**Why it was chosen:**

- Uses a password-hashing algorithm designed to resist brute-force attacks.
- Avoids storing users' original passwords.
- Supports secure password verification during authentication.

### JOSE

**Purpose:** JSON Web Token handling.

**Why it was chosen:**

- Provides support for signing and verifying authentication tokens.
- Supports standard JWT-based authentication mechanisms.
- Helps manage token claims and validation.

### Helmet

**Purpose:** HTTP security headers.

**Why it was chosen:**

- Adds security-related HTTP headers.
- Helps reduce exposure to common browser-based vulnerabilities.

### CORS

**Purpose:** Cross-Origin Resource Sharing configuration.

**Why it was chosen:**

- Controls which external origins can access the API from browsers.
- Supports controlled communication between the API and client applications.

### Express Rate Limit

**Purpose:** Request rate limiting.

**Why it was chosen:**

- Helps limit excessive requests to API endpoints.
- Provides an additional layer of protection against abuse and repeated automated requests.
- Is particularly useful for sensitive endpoints such as authentication.

## 6. Logging and Application Monitoring

### Pino

**Purpose:** Application logging.

**Why it was chosen:**

- Provides structured logging.
- Supports different log levels for application events and errors.
- Makes it easier to investigate issues in development and production.
- Has a lightweight implementation suitable for Node.js applications.

## 7. API Documentation and Testing

### OpenAPI and Swagger UI

**Purpose:** API specification and interactive API documentation.

**Why they were chosen:**

- OpenAPI provides a standard format for describing REST API endpoints.
- Swagger UI makes the API documentation accessible through a browser.
- Allows developers and reviewers to inspect endpoint parameters, request bodies, responses, and authentication requirements.
- Provides a convenient way to exercise documented API operations.

### Jest

**Purpose:** Automated testing framework.

**Why it was chosen:**

- Supports unit and integration testing.
- Helps verify application behaviour and business logic.
- Allows tests to be executed repeatedly during development.

### Supertest

**Purpose:** HTTP integration testing.

**Why it was chosen:**

- Allows HTTP requests to be made against the Express application during tests.
- Helps verify endpoint behaviour, status codes, response bodies, and middleware execution.
- Supports testing API functionality without manually running a separate server.

## 8. Background Processing

### PostgreSQL-backed Job Polling

**Purpose:** Background job processing.

**Why it was chosen:**

- Allows background tasks to be coordinated through persistent database records.
- Avoids introducing an additional message broker for the implemented background-processing requirements.
- Provides persistence for jobs that need to be processed asynchronously.
- Fits the application's existing PostgreSQL infrastructure.

This approach is used for background processing where applicable, rather than requiring every operation to execute within the original HTTP request.

## 9. External Service Integrations and Sandboxes

PaySplit integrates with external services to support payment operations, identity verification, and transactional communication.

### Paystack

**Purpose:** Payment processing and transfer-related operations.

**Why it was chosen:**

- Provides APIs for payment-related operations.
- Supports test-mode credentials for development and integration testing.
- Provides webhook notifications for asynchronous payment events.

The PaySplit development setup uses Paystack test-mode credentials to avoid performing real financial transactions during testing.

### Monnify

**Purpose:** Salary virtual account and payment-related operations.

**Why it was chosen:**

- Provides virtual account functionality.
- Supports receiving payment notifications through webhooks.
- Provides a sandbox environment for testing integration behaviour.

### Dojah and Luxand

**Purpose:** Identity verification integrations.

**Why they were selected:**

- Provide external identity verification capabilities.
- Allow identity verification functionality to be integrated without implementing identity verification infrastructure independently.
- Support the project's KYC-related requirements.

### Resend

**Purpose:** Transactional email delivery.

**Why it was selected:**

- Provides an API-based approach to sending transactional emails.
- Supports application-generated messages such as account verification and password reset notifications.
- Separates email delivery from the core application logic.

Email delivery is handled through the application's email integration and background-processing architecture.

## 10. Hosting and Development Platforms

### Render

**Purpose:** API and PostgreSQL deployment.

**Why it was chosen:**

- Supports Node.js application deployment.
- Provides hosted PostgreSQL infrastructure.
- Simplifies deployment without requiring independent server infrastructure.
- Provides environment-variable configuration for production secrets and application settings.

### Git and GitHub

**Purpose:** Source control and public code repository.

**Why they were chosen:**

- Git provides version control throughout development.
- GitHub hosts the source code and project documentation.
- Supports collaboration, code review, and tracking changes.
- Provides reviewers with access to the implementation and setup instructions.

### pnpm

**Purpose:** Package management.

**Why it was chosen:**

- Provides efficient dependency installation and management.
- Uses a lockfile to support reproducible dependency installation.
- Helps maintain consistency across development environments.

### pgAdmin

**Purpose:** PostgreSQL database administration.

**Why it was chosen:**

- Provides a graphical interface for inspecting database schemas and records.
- Makes it easier to execute SQL queries and inspect database state.
- Supports database administration during development and testing.

### Postman

**Purpose:** API request testing and endpoint exploration.

**Why it is useful:**

- Allows endpoints to be tested independently of the application frontend.
- Supports authentication headers, request bodies, and environment variables.
- Makes it easier to demonstrate API workflows and inspect responses.

## 11. Architectural Approach

PaySplit follows a layered backend architecture:

- **Routes:** Define API endpoints and attach middleware.
- **Controllers:** Handle HTTP requests and responses.
- **Services:** Implement application and business logic.
- **Repositories:** Encapsulate database operations.
- **DTOs:** Define data transfer structures.
- **Schemas:** Validate incoming data.
- **Interfaces:** Define application contracts and type structures.
- **Middleware:** Handle authentication, authorization, validation, rate limiting, and error handling.
- **Integrations:** Encapsulate communication with external providers.
- **Jobs and Workers:** Handle asynchronous background processing.
- **Configuration:** Centralizes application configuration and infrastructure initialization.

This separation improves maintainability, makes individual components easier to test, and reduces coupling between business logic and infrastructure.

## 12. Summary

The selected tools were chosen to provide a maintainable, type-safe, and extensible backend foundation.

TypeScript and Express provide the application foundation, PostgreSQL and Prisma handle persistent data management, and the security and validation libraries help protect application operations.

Render provides the deployment infrastructure, while external integrations support payment processing, identity verification, and transactional email delivery.

Together, these technologies support PaySplit's goal of providing a reliable backend for automated salary allocation and financial management.
