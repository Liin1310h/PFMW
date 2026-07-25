using System.Security.Claims;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.DTOs.Budget;
using ExpenseTrackerAPI.Application.Interfaces.User;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.API.Controllers.User;

[ApiController]
[Route("api/default-budgets")]
[Authorize]
public class DefaultBudgetController : ControllerBase
{
    private readonly IDefaultBudgetService _service;

    public DefaultBudgetController(
        IDefaultBudgetService service)
    {
        _service = service;
    }

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        try
        {
            var result =
                await _service
                    .GetDefaultBudgetsAsync(
                        GetUserId());

            return Ok(result);
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody]
        CreateDefaultBudgetRequest request)
    {
        try
        {
            var result =
                await _service
                    .CreateDefaultBudgetAsync(
                        request,
                        GetUserId());

            /*
             * Có thể là tạo mới hoặc ghi đè bản ghi
             * cùng danh mục và cùng tháng bắt đầu.
             */
            return Ok(result);
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update( int id, [FromBody] UpdateDefaultBudgetRequest request)
    {
        try
        {
            var result =
                await _service
                    .UpdateDefaultBudgetAsync(
                        id,
                        request,
                        GetUserId());

            return Ok(result);
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(
        int id)
    {
        try
        {
            await _service
                .DeleteDefaultBudgetAsync(
                    id,
                    GetUserId());

            return NoContent();
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    private int GetUserId()
    {
        var value = User.FindFirstValue(
            ClaimTypes.NameIdentifier);

        if (!int.TryParse(
                value,
                out var userId) ||
            userId <= 0)
        {
            throw new UnauthorizedAccessException(
                "Không xác định được người dùng.");
        }

        return userId;
    }

    private IActionResult HandleException(
        Exception exception)
    {
        return exception switch
        {
            UnauthorizedAccessException =>
                Unauthorized(new
                {
                    Message = exception.Message
                }),

            KeyNotFoundException =>
                NotFound(new
                {
                    Message = exception.Message
                }),

            ArgumentException =>
                BadRequest(new
                {
                    Message = exception.Message
                }),

            InvalidOperationException =>
                Conflict(new
                {
                    Message = exception.Message
                }),

            _ => StatusCode(
                StatusCodes
                    .Status500InternalServerError,
                new
                {
                    Message =
                        "Đã xảy ra lỗi trong quá trình xử lý."
                })
        };
    }
}