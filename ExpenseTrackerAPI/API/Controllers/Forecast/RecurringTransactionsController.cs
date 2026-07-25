using System.Security.Claims;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.API.Controllers;

[ApiController]
[Authorize]
[Route("api/recurring-transactions")]
public sealed class RecurringTransactionsController
    : ControllerBase
{
    private readonly IRecurringTransactionService _service;

    public RecurringTransactionsController(
        IRecurringTransactionService service)
    {
        _service = service;
    }

    [HttpGet]
    public async Task<ActionResult<
        IReadOnlyList<RecurringTransactionDto>>> GetAll(
        [FromQuery] RecurringTransactionQuery query,
        CancellationToken cancellationToken = default)
    {
        var result = await _service.GetAllAsync(
            GetCurrentUserId(),
            query.IncludeInactive,
            cancellationToken);

        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<RecurringTransactionDto>> GetById(
        int id,
        CancellationToken cancellationToken = default)
    {
        var result = await _service.GetByIdAsync(
            GetCurrentUserId(),
            id,
            cancellationToken);

        return Ok(result);
    }

    [HttpPost]
    public async Task<ActionResult<RecurringTransactionDto>> Create(
        [FromBody] CreateRecurringTransactionRequest request,
        CancellationToken cancellationToken = default)
    {
        var result = await _service.CreateAsync(
            GetCurrentUserId(),
            request,
            cancellationToken);

        return CreatedAtAction(
            nameof(GetById),
            new
            {
                id = result.Id
            },
            result);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<RecurringTransactionDto>> Update(
        int id,
        [FromBody] UpdateRecurringTransactionRequest request,
        CancellationToken cancellationToken = default)
    {
        var result = await _service.UpdateAsync(
            GetCurrentUserId(),
            id,
            request,
            cancellationToken);

        return Ok(result);
    }

    [HttpPatch("{id:int}/active")]
    public async Task<IActionResult> SetActive(
        int id,
        [FromBody] SetRecurringTransactionActiveRequest request,
        CancellationToken cancellationToken = default)
    {
        await _service.SetActiveAsync(
            GetCurrentUserId(),
            id,
            request.IsActive,
            cancellationToken);

        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(
        int id,
        CancellationToken cancellationToken = default)
    {
        await _service.DeleteAsync(
            GetCurrentUserId(),
            id,
            cancellationToken);

        return NoContent();
    }

    private int GetCurrentUserId()
    {
        var rawUserId =
            User.FindFirstValue(ClaimTypes.NameIdentifier) ??
            User.FindFirstValue("userId") ??
            User.FindFirstValue("id") ??
            User.FindFirstValue("sub");

        if (!int.TryParse(rawUserId, out var userId) ||
            userId <= 0)
        {
            throw new UnauthorizedAccessException(
                "Không xác định được người dùng từ access token.");
        }

        return userId;
    }
}
