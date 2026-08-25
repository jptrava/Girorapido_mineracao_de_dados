using GiroRapido.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace GiroRapido.Infrastructure.Persistence.Configurations;

public class GiroMetricConfiguration : IEntityTypeConfiguration<GiroMetric>
{
    public void Configure(EntityTypeBuilder<GiroMetric> builder)
    {
        builder.ToTable("giro_metrics");

        builder.HasKey(m => m.Id);

        builder.Property(m => m.Id)
            .HasColumnName("id");

        builder.Property(m => m.State)
            .HasColumnName("state")
            .HasMaxLength(2)
            .HasDefaultValue("SP")
            .IsRequired();

        builder.Property(m => m.City)
            .HasColumnName("city")
            .HasMaxLength(100);

        builder.Property(m => m.Neighborhood)
            .HasColumnName("neighborhood")
            .HasMaxLength(100);

        builder.Property(m => m.RegionDDD)
            .HasColumnName("region_ddd")
            .IsRequired();

        builder.Property(m => m.VehicleModelId)
            .HasColumnName("vehicle_model_id")
            .IsRequired();

        builder.Property(m => m.TimeToSellDays)
            .HasColumnName("time_to_sell_days")
            .IsRequired();

        builder.Property(m => m.ActiveSupplyCount)
            .HasColumnName("active_supply_count")
            .IsRequired();

        builder.Property(m => m.SalesVolume30d)
            .HasColumnName("sales_volume_30d")
            .IsRequired();

        builder.Property(m => m.GiroScore)
            .HasColumnName("giro_score")
            .HasColumnType("numeric(5,2)")
            .IsRequired();

        builder.Property(m => m.CalculatedAt)
            .HasColumnName("calculated_at")
            .IsRequired();

        // Foreign key to VehicleModel
        builder.HasOne<VehicleModel>()
            .WithMany()
            .HasForeignKey(m => m.VehicleModelId)
            .OnDelete(DeleteBehavior.Cascade);

        // Index for Buy List & Location queries
        builder.HasIndex(m => new { m.RegionDDD, m.City, m.Neighborhood, m.VehicleModelId })
            .HasDatabaseName("ix_giro_metrics_location_model");
    }
}
