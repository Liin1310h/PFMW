using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.Admin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.API.Controllers.Admin;

[ApiController]
[Route("api/admin/categories")]
[Authorize(Roles = "Admin")]
public class AdminCategoryTemplatesController : ControllerBase
{
    private readonly IAdminCategoryTemplateService _templateService;

    public AdminCategoryTemplatesController(
        IAdminCategoryTemplateService templateService)
    {
        _templateService = templateService;
    }

    /// <summary>
    /// Lấy danh sách CategoryTemplate dạng cây.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetTemplates(
        [FromQuery] string? search,
        [FromQuery] bool includeInactive = true)
    {
        try
        {
            var result = await _templateService.GetTemplatesAsync(
                search,
                includeInactive);

            return Ok(result);
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    /// <summary>
    /// Lấy chi tiết một CategoryTemplate.
    /// </summary>
    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetTemplateById(int id)
    {
        try
        {
            var result = await _templateService
                .GetTemplateByIdAsync(id);

            return Ok(result);
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    /// <summary>
    /// Tạo CategoryTemplate cha hoặc con.
    /// </summary>
    [HttpPost]
    public async Task<IActionResult> CreateTemplate(
        [FromBody] CreateCategoryTemplateRequest request)
    {
        try
        {
            var result = await _templateService
                .CreateTemplateAsync(request);

            return CreatedAtAction(
                nameof(GetTemplateById),
                new { id = result.Id },
                result);
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    /// <summary>
    /// Cập nhật thông tin hiển thị của CategoryTemplate.
    /// Không cập nhật Code, Type, ParentTemplateId hoặc IsFallback.
    /// </summary>
    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateTemplate(
        int id,
        [FromBody] UpdateCategoryTemplateRequest request)
    {
        try
        {
            var result = await _templateService
                .UpdateTemplateAsync(id, request);

            return Ok(result);
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    /// <summary>
    /// Ngừng đề xuất CategoryTemplate.
    /// Không ảnh hưởng đến UserCategory đã được sao chép trước đó.
    /// </summary>
    [HttpPatch("{id:int}/deactivate")]
    public async Task<IActionResult> DeactivateTemplate(int id)
    {
        try
        {
            await _templateService.DeactivateTemplateAsync(id);

            return NoContent();
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    /// <summary>
    /// Khôi phục CategoryTemplate đã ngừng đề xuất.
    /// </summary>
    [HttpPatch("{id:int}/restore")]
    public async Task<IActionResult> RestoreTemplate(int id)
    {
        try
        {
            await _templateService.RestoreTemplateAsync(id);

            return NoContent();
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    /// <summary>
    /// Xóa cứng CategoryTemplate.
    /// Template phải được ngừng đề xuất trước.
    /// </summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteTemplate(int id)
    {
        try
        {
            await _templateService.DeleteTemplateAsync(id);

            return NoContent();
        }
        catch (Exception exception)
        {
            return HandleException(exception);
        }
    }

    private IActionResult HandleException(Exception exception)
    {
        return exception switch
        {
            KeyNotFoundException => NotFound(new
            {
                Message = exception.Message
            }),

            ArgumentException => BadRequest(new
            {
                Message = exception.Message
            }),

            InvalidOperationException => Conflict(new
            {
                Message = exception.Message
            }),

            _ => StatusCode(
                StatusCodes.Status500InternalServerError,
                new
                {
                    Message = "Đã xảy ra lỗi trong quá trình xử lý."
                })
        };
    }
}