using GiroRapido.Infrastructure.Persistence;
using GiroRapido.Domain.Entities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GiroRapido.Api.Controllers;
    [ApiController]
    [Route("teste")]
public class VehicleTesteController : ControllerBase
    {
        private readonly GiroDbContext _context;

        public VehicleTesteController(GiroDbContext context)
        {
            _context = context;
        }

        [HttpGet("todos")]
        public async Task<IActionResult> GetAll()
        {
            var vehicles = await _context.VehicleModels
                .AsNoTracking()
                .ToListAsync();

            return Ok(vehicles);
        }
    }

