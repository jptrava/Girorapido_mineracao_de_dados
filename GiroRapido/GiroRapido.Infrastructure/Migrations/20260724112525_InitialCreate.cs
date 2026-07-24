using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GiroRapido.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "vehicle_models",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    brand = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    model = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    version = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    model_year = table.Column<int>(type: "integer", nullable: false),
                    fipe_code = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    category = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_vehicle_models", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "dealer_listings",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    source_portal = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    external_id = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    dealer_name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    price = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    mileage = table.Column<int>(type: "integer", nullable: false),
                    state = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false, defaultValue: "SP"),
                    city = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    neighborhood = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    zip_code = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: true),
                    region_ddd = table.Column<int>(type: "integer", nullable: false),
                    vehicle_model_id = table.Column<Guid>(type: "uuid", nullable: false),
                    status = table.Column<int>(type: "integer", nullable: false),
                    first_seen_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    last_seen_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_dealer_listings", x => x.id);
                    table.ForeignKey(
                        name: "FK_dealer_listings_vehicle_models_vehicle_model_id",
                        column: x => x.vehicle_model_id,
                        principalTable: "vehicle_models",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "giro_metrics",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    state = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false, defaultValue: "SP"),
                    city = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    neighborhood = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    region_ddd = table.Column<int>(type: "integer", nullable: false),
                    vehicle_model_id = table.Column<Guid>(type: "uuid", nullable: false),
                    time_to_sell_days = table.Column<double>(type: "double precision", nullable: false),
                    active_supply_count = table.Column<int>(type: "integer", nullable: false),
                    sales_volume_30d = table.Column<int>(type: "integer", nullable: false),
                    giro_score = table.Column<decimal>(type: "numeric(5,2)", nullable: false),
                    calculated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_giro_metrics", x => x.id);
                    table.ForeignKey(
                        name: "FK_giro_metrics_vehicle_models_vehicle_model_id",
                        column: x => x.vehicle_model_id,
                        principalTable: "vehicle_models",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_dealer_listings_location_status",
                table: "dealer_listings",
                columns: new[] { "region_ddd", "city", "neighborhood", "status" });

            migrationBuilder.CreateIndex(
                name: "ix_dealer_listings_portal_external_id",
                table: "dealer_listings",
                columns: new[] { "source_portal", "external_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_dealer_listings_vehicle_model_id",
                table: "dealer_listings",
                column: "vehicle_model_id");

            migrationBuilder.CreateIndex(
                name: "ix_giro_metrics_location_model",
                table: "giro_metrics",
                columns: new[] { "region_ddd", "city", "neighborhood", "vehicle_model_id" });

            migrationBuilder.CreateIndex(
                name: "IX_giro_metrics_vehicle_model_id",
                table: "giro_metrics",
                column: "vehicle_model_id");

            migrationBuilder.CreateIndex(
                name: "ix_vehicle_models_brand_model_year",
                table: "vehicle_models",
                columns: new[] { "brand", "model", "model_year" });

            migrationBuilder.CreateIndex(
                name: "ix_vehicle_models_fipe_code",
                table: "vehicle_models",
                column: "fipe_code");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "dealer_listings");

            migrationBuilder.DropTable(
                name: "giro_metrics");

            migrationBuilder.DropTable(
                name: "vehicle_models");
        }
    }
}
