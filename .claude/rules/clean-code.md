# Clean Code

Prefer code that is easy to understand, test and change.

## Prefer

* small classes
* small methods
* descriptive names
* explicit dependencies
* single responsibility
* simple control flow
* clear boundaries
* deterministic business logic where practical

## Avoid

* God classes
* God methods
* unnecessary interfaces
* speculative abstractions
* duplicated business logic
* deep nesting
* hidden side effects
* generic `Manager`
* generic `Helper`
* generic `Utils`

Prefer specific names that describe responsibility.

Examples:

```text
ListingNormalizer
TimeToSellCalculator
RedisStreamConsumer
RawListingRepository
```

instead of:

```text
DataManager
ProcessingHelper
CommonUtils
```

## Abstractions

Do not create abstractions only to make code look architectural.

Introduce an abstraction when there is:

* a real boundary
* a meaningful dependency inversion
* multiple implementations
* a concrete testing need
* a likely variation point

Prefer simple concrete code until an abstraction has a clear purpose.

Clarity is more important than cleverness.
