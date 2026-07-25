using ExpenseTrackerAPI.Application.Interfaces.Admin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.API.Controllers;

[ApiController]
[Route("api/category-templates")]
[Authorize]
public class CategoryTemplatesController : ControllerBase
{
    private readonly IAdminCategoryTemplateService _templateService;

    public CategoryTemplatesController(
        IAdminCategoryTemplateService templateService)
    {
        _templateService = templateService;
    }

    /// <summary>
    /// Lấy danh sách CategoryTemplate đang hoạt động
    /// để người dùng lựa chọn khi tạo UserCategory.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetTemplates(
        [FromQuery] string? search)
    {
        try
        {
            const bool includeInactive = false;

            var result = await _templateService.GetTemplatesAsync(
                search,
                includeInactive);

            return Ok(result);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new
            {
                Message = exception.Message
            });
        }
        catch
        {
            return StatusCode(
                StatusCodes.Status500InternalServerError,
                new
                {
                    Message = "Đã xảy ra lỗi trong quá trình xử lý."
                });
        }
    }
}