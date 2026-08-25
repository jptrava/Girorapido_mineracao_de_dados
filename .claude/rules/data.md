# Data and Messaging

The system uses PostgreSQL, MongoDB and Redis for different responsibilities.

## PostgreSQL

Use for structured relational data.

Examples:

* listings
* metrics
* relational business data

## MongoDB

Use for raw or semi-structured ingestion payloads.

## Redis

Use primarily for:

* Redis Streams
* asynchronous buffering
* messaging between ingestion and processing

Do not use Redis as a default persistence layer.

## Boundaries

Database-specific details belong in infrastructure code.

Redis-specific types should not leak into business logic.

Business logic should operate on domain/application concepts rather than persistence-specific objects.

## Messaging

The Backend should publish ingestion data and return quickly.

The Worker consumes messages and coordinates processing.

Expensive normalization, matching and metric calculations belong to the processing side, not the ingestion API.

Message handling should account for:

* cancellation
* retries
* failures
* observability
* idempotency where required
