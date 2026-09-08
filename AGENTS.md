<!-- # Giro Rápido -->

## Project

Giro Rápido is a data ingestion, processing and analytics platform.

Main flow:

```text
n8n / Scrapers
      ↓
.NET Backend
      ↓
Redis Streams
      ↓
.NET Worker / Data Processing
      ↓
PostgreSQL + MongoDB
      ↓
React Dashboard
```

The system is asynchronous by design.

The Backend is responsible for ingestion and API concerns.

The Worker is responsible for consuming and coordinating asynchronous processing.

The Data Processing service contains the core processing logic used by consumers.

The Frontend is responsible only for presentation and interaction.

## Repository

```text
apps/
├── backend/
├── data-processing/
├── worker/
└── frontend/

shared/
infrastructure/
docs/
```

Application ownership and architectural boundaries are defined in:

@.Codex/rules/architecture.md

Project-wide C# conventions:

@.Codex/rules/csharp.md

Clean code principles:

@.Codex/rules/clean-code.md

Persistence and messaging responsibilities:

@.Codex/rules/data.md

Development workflow:

@.Codex/rules/workflow.md

## Important

Do not invent architecture before inspecting the repository.

Prefer existing project conventions over introducing new patterns.

Make the smallest change that correctly solves the problem.

Avoid broad refactors during unrelated tasks.

When a task introduces architectural impact, explain the proposed approach before implementation.
