package com.girorapido.worker.job;

import java.math.BigDecimal;
import java.math.RoundingMode;

public class MetricAccumulator {

    private int activeListingsCount;
    private int soldLast7Days;
    private int soldLast30Days;

    private double totalDaysOnLot;
    private int soldWithDaysOnLot;

    public void incrementActive() {
        activeListingsCount++;
    }

    public void incrementSoldLast7Days() {
        soldLast7Days++;
    }

    public void incrementSoldLast30Days() {
        soldLast30Days++;
    }

    public void addDaysOnLot(double days) {
        totalDaysOnLot += days;
        soldWithDaysOnLot++;
    }

    public int activeListingsCount() {
        return activeListingsCount;
    }

    public int soldLast7Days() {
        return soldLast7Days;
    }

    public int soldLast30Days() {
        return soldLast30Days;
    }

    public BigDecimal averageDaysOnLot() {

        if (soldWithDaysOnLot == 0) {
            return null;
        }

        return BigDecimal.valueOf(totalDaysOnLot / soldWithDaysOnLot).setScale(2, RoundingMode.HALF_UP);
    }
}