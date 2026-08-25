# Architecture

## Applications

### `apps/backend`

HTTP-facing application.

Owns:

* API endpoints
* request/response models
* transport validation
* application use cases
* publishing ingestion messages

Controllers/endpoints must remain thin.

Do not perform expensive processing synchronously inside the API.

### `apps/worker`

Asynchronous infrastructure application.

Owns:

* Redis Stream consumption
* message lifecycle
* retries
* scheduling/background execution
* invoking processing use cases

The Worker coordinates processing but should not contain duplicated business logic.

### `apps/data-processing`

Core data processing service.

Owns business-oriented processing logic such as:

* normalization
* fuzzy matching
* listing transformation
* metric calculations
* time-to-sell calculations

Processing logic should be organized into clear, independently testable components.

Consumers call processing functionality rather than implementing processing rules themselves.

### `apps/frontend`

React dashboard.

Communicates with backend APIs.

Do not place backend business rules here.

### `shared`

Only genuinely shared code belongs here.

Good examples:

* contracts
* shared primitives
* small generic utilities

Do not use `shared` as a dumping ground.

Do not place application-specific repositories, services or business rules here.

### `infrastructure`

Operational and deployment concerns.

Examples:

* Docker
* n8n configuration
* deployment configuration
* local infrastructure

## Layering

Backend and processing code should preserve clear boundaries between:

```text
Transport
    ↓
Application
    ↓
Domain / Processing Logic
    ↓
Infrastructure
```

Infrastructure details must not leak into business logic.

Business logic must not depend directly on:

* Redis
* PostgreSQL
* MongoDB
* HTTP
* ASP.NET Core
* n8n

## Dependency Rule

Before adding code, identify:

1. Which application owns it?
2. Which layer owns it?
3. Which component consumes it?
4. Which dependency does it introduce?

Prefer dependencies pointing toward business logic, not infrastructure details.
