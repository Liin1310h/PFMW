using System.Security.Claims;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.API.Controllers.User;

[Authorize]
[ApiController]
[Route("api/categories")]
public class UserCategory : ControllerBase
{
    private readonly IUserCategoryService _categoryService;

    public UserCategory(IUserCategoryService categoryService)
    {
        _categoryService = categoryService;
    }

    /// <summary>
    /// Lấy ID người dùng từ access token.
    /// </summary>
    private int GetUserId()
    {
        var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(claimValue, out var userId) || userId <= 0)
        {
            throw new UnauthorizedAccessException(
                "Không xác định được người dùng hiện tại.");
        }

        return userId;
    }

    /// <summary>
    /// Lấy danh sách Category của người dùng.
    /// Mặc định không trả về các Category đã lưu trữ.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> GetCategories(
        [FromQuery] bool includeArchived = false)
    {
        try
        {
            var categories =
                await _categoryService.GetCategoriesByUserIdAsync(
                    GetUserId(),
                    includeArchived);

            return Ok(categories);
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    /// <summary>
    /// Lấy chi tiết một Category.
    /// </summary>
    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetCategoryById(int id)
    {
        try
        {
            var category =
                await _categoryService.GetCategoryByIdAsync(
                    id,
                    GetUserId());

            if (category == null)
            {
                return NotFound(new
                {
                    Message = "Không tìm thấy danh mục."
                });
            }

            return Ok(category);
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    /// <summary>
    /// Tạo một Category gốc hoặc Category độc lập.
    /// </summary>
    [HttpPost]
    public async Task<IActionResult> CreateCategory(
        [FromBody] CreateUserCategoryRequest request)
    {
        try
        {
            var result =
                await _categoryService.CreateCategoryAsync(
                    request,
                    GetUserId());

            return CreatedAtAction(
                nameof(GetCategoryById),
                new { id = result.Id },
                result);
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    /// <summary>
    /// Thêm một hoặc nhiều Category con vào Category cha.
    ///
    /// Nếu Category cha đã có giao dịch trực tiếp,
    /// MoveExistingTransactionsToChildName phải chỉ ra Category con
    /// nhận các giao dịch cũ.
    /// </summary>
    [HttpPost("{parentCategoryId:int}/children")]
    public async Task<IActionResult> AddChildren(
        int parentCategoryId,
        [FromBody] AddCategoryChildrenRequest request)
    {
        try
        {
            var children =
                await _categoryService.AddChildrenAsync(
                    parentCategoryId,
                    request,
                    GetUserId());

            return Ok(children);
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    /// <summary>
    /// Cập nhật tên, icon, màu, mô tả và thứ tự hiển thị.
    /// Không cập nhật Type, ParentCategoryId hoặc IsFallback.
    /// </summary>
    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateCategory(
        int id,
        [FromBody] UpdateUserCategoryRequest request)
    {
        try
        {
            await _categoryService.UpdateCategoryAsync(
                id,
                request,
                GetUserId());

            return NoContent();
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    /// <summary>
    /// Lưu trữ Category.
    /// Category lưu trữ không xuất hiện khi tạo giao dịch mới.
    /// </summary>
    [HttpPatch("{id:int}/archive")]
    public async Task<IActionResult> ArchiveCategory(int id)
    {
        try
        {
            await _categoryService.ArchiveCategoryAsync(
                id,
                GetUserId());

            return NoContent();
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    /// <summary>
    /// Khôi phục Category đã lưu trữ.
    /// </summary>
    [HttpPatch("{id:int}/restore")]
    public async Task<IActionResult> RestoreCategory(int id)
    {
        try
        {
            await _categoryService.RestoreCategoryAsync(
                id,
                GetUserId());

            return NoContent();
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    /// <summary>
    /// Xóa cứng Category chưa phát sinh dữ liệu liên quan.
    ///
    /// Category đã có Transaction, Budget hoặc DefaultBudget
    /// chỉ được lưu trữ.
    /// </summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        try
        {
            await _categoryService.DeleteCategoryAsync(
                id,
                GetUserId());

            return NoContent();
        }
        catch (Exception ex)
        {
            return HandleException(ex);
        }
    }

    [HttpPost("initialize-from-templates")]
    public async Task<IActionResult> InitializeFromTemplates([FromBody] InitializeCategoriesFromTemplatesRequest request)
    {
        try
        {
            var userId = GetUserId();

            var result =
                await _categoryService
                    .InitializeFromTemplatesAsync(
                        userId,
                        request);

            return Ok(result);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new
            {
                Message = exception.Message
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new
            {
                Message = exception.Message
            });
        }
        catch (KeyNotFoundException exception)
        {
            return NotFound(new
            {
                Message = exception.Message
            });
        }
    }

    private IActionResult HandleException(Exception exception)
    {
        return exception switch
        {
            UnauthorizedAccessException => Unauthorized(new
            {
                Message = exception.Message
            }),

            KeyNotFoundException => NotFound(new
            {
                Message = exception.Message
            }),

            ArgumentException => BadRequest(new
            {
                Message = exception.Message
            }),

            InvalidOperationException => BadRequest(new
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
