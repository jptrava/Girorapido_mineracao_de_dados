# Technical Specification: Refatoração de UX, Unificação de Idioma (pt-BR) e Simplificação do Dashboard GiroRápido

## Problem Statement

Automotive store managers in Brazil currently face a cluttered and confusing dashboard layout in the React frontend. The present implementation contains a redundant sidebar navigation with empty/stub pages ("Consulta de Modelos", "Análise de Liquidez"), inconsistent terminology mixing English and Portuguese (`BuyList`, `Hot`, `Cold`, `Analytics`), and extra modal layers that obscure the core value proposition: providing fast, actionable regional automotive market intelligence (Tempo de Pátio, Estoque Concorrente, Vendas 30d, Veredito de Giro).

## Solution

Simplify the frontend into a unified, single-page dashboard that faithfully implements the design and user flow of the original HTML prototype (`Planos_dados_soltos/dashboard_preview.html`). Remove the redundant sidebar layout, integrate all global controls (region, max price, theme toggle, live scraper status) into a clean header, translate 100% of the UI into Brazilian Portuguese, and present a clear three-tier workspace:
1. **KPI Cards Grid**: Overall regional metrics (Giro Médio da Região, Vendas Regionais 30d, Estoque Ativo Concorrente, GiroRápido Score).
2. **Detail Inspection Card**: Interactive deep-dive into the selected vehicle with sales trend chart and analytical verdict.
3. **Ranking de Giro (Buy List Table)**: Interactive table with search, status filters (Alta Liquidez, Médio Giro, Saturado), and period selectors.

## User Stories

1. As an automotive store manager, I want a single-page unified dashboard, so that I can immediately access market intelligence without navigating through empty or redundant sidebar tabs.
2. As a store manager in Brazil, I want all interface text, labels, badges, and statuses to be in Brazilian Portuguese, so that my team can easily understand and operate the system.
3. As a store manager, I want to filter recommendations by geographic region (e.g., Alto Tietê, Vale do Paraíba, DDD 11), so that I get accurate local turnover metrics.
4. As a store manager, I want to filter vehicles by maximum price (e.g., up to R$ 50.000, R$ 75.000), so that I can focus on inventory within my store's budget.
5. As a store manager, I want to see key performance indicators (Giro Médio da Região, Vendas Regionais 30D, Estoque Ativo Concorrente, GiroRápido Score) at the top of the dashboard, so that I can quickly assess the overall regional market temperature.
6. As a store manager, I want to click on any vehicle in the ranking table to inspect its detailed metrics (Tempo de Pátio, Vendas 30d, Estoque Concorrente, Tabela FIPE, e Veredito Analítico), so that I can decide whether to purchase it for my lot.
7. As a store manager, I want to view a historical sales trend chart for the selected vehicle, so that I can evaluate its turnover velocity over 7 days, 30 days, or 90 days.
8. As a store manager, I want to filter the ranking table by liquidity status (Todos, Alta Liquidez, Médio Giro, Saturado), so that I can isolate the fastest-turning inventory opportunities.
9. As a store manager, I want to search for vehicles by brand, model, or version using a real-time search input, so that I can instantly check the market metrics of a specific car I am considering buying.
10. As a store manager, I want to toggle between light and dark themes, so that I can use the dashboard comfortably in any lighting environment.

## Implementation Decisions

- **Layout Simplification**: Remove `Sidebar.tsx` and multi-tab routing in `App.tsx`. Convert the main application shell to a single container layout with header, main content area, and footer.
- **Header Restructuring**: Update `Header.tsx` to include brand identity, live status indicator (`Scrapers B2C Ativos`), region selector dropdown, max price filter dropdown, and theme toggle.
- **Dashboard Component Composition**: Consolidate state in `Dashboard.tsx` for region, price filter, search query, status filter, period filter, and selected vehicle item.
- **Language & Status Mapping**:
  - `hot` → Status Label: "Alto Giro" (Badge styling: green accent)
  - `medium` → Status Label: "Médio Giro" (Badge styling: yellow/amber accent)
  - `cold` → Status Label: "Baixo Giro" (Badge styling: red/danger accent)
  - Replace all occurrences of "BuyList" with "Ranking de Giro".
- **Responsive Theme Support**: Maintain CSS custom properties (`--bg-primary`, `--bg-card`, `--accent-primary`, `--text-main`) for seamless dark/light theme switching.

## Testing Decisions

- **Testing Seam**: The highest-level component integration seam at the `Dashboard` page level (`frontend/src/pages/Dashboard.tsx`). Tests verify end-to-end user behavior (selecting a row updates the `DetailCard`, changing region/filters updates displayed KPIs and table rows).
- **Behavior-Driven Assertions**: Tests will assert user-visible text (e.g., checking that "Alta Liquidez" appears instead of "Hot", checking that filtering by price removes vehicles above max price) rather than testing internal state implementation.
- **Prior Art**: React Testing Library / Vitest component tests in modern React applications.


## Further Notes

- Aligns directly with the design principles in `Planos_dados_soltos/dashboard_preview.html`.
