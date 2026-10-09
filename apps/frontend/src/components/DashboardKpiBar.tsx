import { motion } from 'motion/react';
import type { RankingLevel, RankingOverview } from "../types";
import { rowLabel } from "../utils/matrixUtils";
import AnimatedCounter from "./AnimatedCounter";

interface DashboardKpiBarProps {
  overview: RankingOverview | null;
  region: string;
  level: RankingLevel;
}

/** KPIs vindos de GET /ranking/overview: contagens somadas e médias ponderadas (nada calculado aqui). */
export default function DashboardKpiBar({ overview, region, level }: DashboardKpiBarProps) {
  if (!overview || overview.rowCount === 0) return null;

  const avgGiro = overview.weightedAvgDaysOnLot;
  const avgPrice = overview.weightedAvgPriceActive;
  const top = overview.top;

  const cards = [
    {
      label: level === "model" ? "Modelos Monitorados" : "Modelos/Ano Monitorados",
      value: <AnimatedCounter value={overview.rowCount} suffix={level === "model" ? " modelos" : " linhas"} />,
      sub: `${overview.activeCount} anúncios ativos em ${region}`,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
          <circle cx="7" cy="17" r="2" />
          <path d="M9 17h6" />
          <circle cx="17" cy="17" r="2" />
        </svg>
      ),
      highlight: false,
    },
    {
      label: "Giro Médio Regional",
      value: avgGiro != null ? <AnimatedCounter value={Math.round(avgGiro)} suffix=" dias" /> : "—",
      sub: `Média ponderada por ${overview.soldCount} vendas`,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      ),
      highlight: true,
    },
    {
      label: "Líder de Giro (#1)",
      value: top ? rowLabel(top) : "—",
      sub: top ? `Saída em ${Math.round(top.medianDaysOnLot)} dias (mediana)` : "Sem vendas no período",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      ),
      highlight: false,
    },
    {
      label: "Preço Médio de Estoque",
      value: avgPrice != null ? <AnimatedCounter value={Math.round(avgPrice)} prefix="R$ " /> : "—",
      sub: "Média anunciada, ponderada pelo estoque",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="1" x2="12" y2="23" />
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      ),
      highlight: false,
    },
  ];

  return (
    <motion.div
      className="dashboard-kpi-bar"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
    >
      {cards.map((card, idx) => (
        <motion.div
          key={card.label}
          className={"dashboard-kpi-card" + (card.highlight ? " dashboard-kpi-card--highlight" : "")}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: idx * 0.08 }}
          whileHover={{ y: -3, transition: { duration: 0.18 } }}
        >
          <div className="dashboard-kpi-card__head">
            <span className="dashboard-kpi-card__icon">{card.icon}</span>
            <span className="dashboard-kpi-card__label">{card.label}</span>
          </div>
          <div className="dashboard-kpi-card__val">{card.value}</div>
          <div className="dashboard-kpi-card__sub">{card.sub}</div>
        </motion.div>
      ))}
    </motion.div>
  );
}

