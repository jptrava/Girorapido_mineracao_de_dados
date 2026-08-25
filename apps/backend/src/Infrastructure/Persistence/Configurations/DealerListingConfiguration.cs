using GiroRapido.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace GiroRapido.Infrastructure.Persistence.Configurations;

public class DealerListingConfiguration : IEntityTypeConfiguration<DealerListing>
{
    public void Configure(EntityTypeBuilder<DealerListing> builder)
    {
        builder.ToTable("dealer_listings");

        builder.HasKey(l => l.Id);

        builder.Property(l => l.Id)
            .HasColumnName("id");

        builder.Property(l => l.SourcePortal)
            .HasColumnName("source_portal")
            .HasMaxLength(50)
            .IsRequired();

        builder.Property(l => l.ExternalId)
            .HasColumnName("external_id")
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(l => l.DealerName)
            .HasColumnName("dealer_name")
            .HasMaxLength(200);

        builder.Property(l => l.Price)
            .HasColumnName("price")
            .HasColumnType("numeric(18,2)")
            .IsRequired();

        builder.Property(l => l.Mileage)
            .HasColumnName("mileage")
            .IsRequired();

        builder.Property(l => l.State)
            .HasColumnName("state")
            .HasMaxLength(2)
            .HasDefaultValue("SP")
            .IsRequired();

        builder.Property(l => l.City)
            .HasColumnName("city")
            .HasMaxLength(100);

        builder.Property(l => l.Neighborhood)
            .HasColumnName("neighborhood")
            .HasMaxLength(100);

        builder.Property(l => l.ZipCode)
            .HasColumnName("zip_code")
            .HasMaxLength(10);

        builder.Property(l => l.Url)
            .HasColumnName("url")
            .HasMaxLength(500);

        builder.Property(l => l.RegionDDD)
            .HasColumnName("region_ddd")
            .IsRequired();

        builder.Property(l => l.VehicleModelId)
            .HasColumnName("vehicle_model_id")
            .IsRequired();

        builder.Property(l => l.Status)
            .HasColumnName("status")
            .HasConversion<int>()
            .IsRequired();

        builder.Property(l => l.FirstSeenAt)
            .HasColumnName("first_seen_at")
            .IsRequired();

        builder.Property(l => l.LastSeenAt)
            .HasColumnName("last_seen_at")
            .IsRequired();

        // Foreign key to VehicleModel
        builder.HasOne<VehicleModel>()
            .WithMany()
            .HasForeignKey(l => l.VehicleModelId)
            .OnDelete(DeleteBehavior.Restrict);

        // Indexes for location & status queries
        builder.HasIndex(l => new { l.SourcePortal, l.ExternalId })
            .IsUnique()
            .HasDatabaseName("ix_dealer_listings_portal_external_id");

        builder.HasIndex(l => new { l.RegionDDD, l.City, l.Neighborhood, l.Status })
            .HasDatabaseName("ix_dealer_listings_location_status");
    }
}
