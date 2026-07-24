using GiroRapido.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace GiroRapido.Infrastructure.Persistence.Configurations;

public class VehicleModelConfiguration : IEntityTypeConfiguration<VehicleModel>
{
    public void Configure(EntityTypeBuilder<VehicleModel> builder)
    {
        builder.ToTable("vehicle_models");

        builder.HasKey(v => v.Id);

        builder.Property(v => v.Id)
            .HasColumnName("id");

        builder.Property(v => v.Brand)
            .HasColumnName("brand")
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(v => v.Model)
            .HasColumnName("model")
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(v => v.Version)
            .HasColumnName("version")
            .HasMaxLength(150);

        builder.Property(v => v.ModelYear)
            .HasColumnName("model_year")
            .IsRequired();

        builder.Property(v => v.FipeCode)
            .HasColumnName("fipe_code")
            .HasMaxLength(20);

        builder.Property(v => v.Category)
            .HasColumnName("category")
            .HasMaxLength(50);

        builder.Property(v => v.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        // Indexes for high performance lookup
        builder.HasIndex(v => v.FipeCode)
            .HasDatabaseName("ix_vehicle_models_fipe_code");

        builder.HasIndex(v => new { v.Brand, v.Model, v.ModelYear })
            .HasDatabaseName("ix_vehicle_models_brand_model_year");
    }
}
