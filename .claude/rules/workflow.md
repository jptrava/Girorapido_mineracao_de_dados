# Development Workflow

For non-trivial changes:

1. Inspect the repository and relevant files.
2. Identify the existing architecture and conventions.
3. Determine the smallest appropriate change.
4. Implement only the required scope.
5. Run relevant tests and build checks.
6. Review the resulting diff.
7. Summarize changes and remaining risks.

Before changing architecture, explain:

* the current problem
* the proposed design
* affected components
* relevant trade-offs

Do not:

* perform unrelated refactors
* introduce frameworks without a concrete need
* rewrite working code unnecessarily
* duplicate existing functionality
* change behavior without justification

When uncertain, inspect existing code before creating a new pattern.
