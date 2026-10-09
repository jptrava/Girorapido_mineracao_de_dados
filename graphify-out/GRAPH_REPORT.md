# Graph Report - src  (2026-09-29)

## Corpus Check
- 31 files · ~330,297 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 1 file(s) not represented in the graph (top: .css 1)

## Summary
- 130 nodes · 307 edges · 9 communities (7 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7

## God Nodes (most connected - your core abstractions)
1. `Dashboard()` - 16 edges
2. `RankingTable()` - 13 edges
3. `FilterToolbar()` - 12 edges
4. `RankingItem` - 10 edges
5. `OpportunityMatrix()` - 8 edges
6. `PeriodType` - 8 edges
7. `RankingFilters` - 8 edges
8. `QuadrantFilter` - 8 edges
9. `DetailModal()` - 7 edges
10. `getRanking()` - 6 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `Dashboard()`  [EXTRACTED]
  App.tsx → pages/Dashboard.tsx
- `DashboardKpiBarProps` --references--> `RankingItem`  [EXTRACTED]
  components/DashboardKpiBar.tsx → types/index.ts
- `FilterToolbarProps` --references--> `QuadrantFilter`  [EXTRACTED]
  components/FilterToolbar.tsx → utils/matrixUtils.ts
- `MetricCardsProps` --references--> `RankingDetail`  [EXTRACTED]
  components/MetricCards.tsx → types/index.ts
- `PeriodFilterProps` --references--> `PeriodType`  [EXTRACTED]
  components/PeriodFilter.tsx → types/index.ts

## Import Cycles
- None detected.

## Communities (9 total, 2 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.12
Nodes (26): App(), ProtectedRoute(), assets_images_g63_ofra, assets_logos_isotipo_gr, Header(), LoginPage(), ref_axios, ref_react_dom (+18 more)

### Community 1 - "Community 1"
Cohesion: 0.18
Nodes (15): BackgroundAtmosphere(), LoadingSkeleton(), PeriodFilter(), PeriodFilterProps, RegionFilter(), RegionFilterProps, Dashboard(), ref_motion (+7 more)

### Community 2 - "Community 2"
Cohesion: 0.18
Nodes (15): FilterDropdownProps, FilterToolbarProps, BrazilianState, COMMON_BRANDS, DEFAULT_RANKING_FILTERS, GIRO_FILTER_LABELS, GiroFilter, ListingSummary (+7 more)

### Community 3 - "Community 3"
Cohesion: 0.29
Nodes (13): OpportunityMatrix(), OpportunityMatrixProps, RankingTableProps, RankingItem, formatBRL(), formatShortBRL(), getPrice(), getSampleSize() (+5 more)

### Community 4 - "Community 4"
Cohesion: 0.22
Nodes (11): Pagination(), PaginationProps, getGiroStatus(), getPositionClass(), hasActiveFilters(), nextSort(), RankingTable(), handleSort() (+3 more)

### Community 6 - "Community 6"
Cohesion: 0.33
Nodes (9): DetailModal(), DetailModalProps, formatCurrency(), formatMileage(), formatCurrency(), MetricCards(), MetricCardsProps, getRankingDetail() (+1 more)

### Community 7 - "Community 7"
Cohesion: 0.36
Nodes (6): AnimatedCounter(), AnimatedCounterProps, DashboardKpiBar(), DashboardKpiBarProps, ref_react, RankingOverviewKpis

## Knowledge Gaps
- **14 isolated node(s):** `AnimatedCounterProps`, `DetailModalProps`, `FilterDropdownProps`, `PaginationProps`, `RegionFilterProps` (+9 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 29 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Dashboard()` connect `Community 1` to `Community 0`, `Community 3`, `Community 4`, `Community 6`, `Community 7`?**
  _High betweenness centrality (0.005) - this node is a cross-community bridge._
- **Why does `RankingTable()` connect `Community 4` to `Community 3`, `Community 5`?**
  _High betweenness centrality (0.005) - this node is a cross-community bridge._
- **What connects `AnimatedCounterProps`, `DetailModalProps`, `FilterDropdownProps` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.12258064516129032 - nodes in this community are weakly interconnected._