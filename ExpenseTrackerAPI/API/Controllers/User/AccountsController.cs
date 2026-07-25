using System.Security.Claims;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Application.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.API.Controllers.User;

[Authorize]
[Route("api/[controller]")]
[ApiController]
public class AccountsController : ControllerBase
{
    private readonly IAccountService _accountService;

    public AccountsController(IAccountService accountService)
        => _accountService = accountService;

    private int GetUserId()
        => int.Parse(
            User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? "0");

   [HttpGet]
    public async Task<ActionResult<AccountsResponseDto>> GetAccounts(
        [FromQuery] bool includeArchived = false)
    {
        try
        {
            var accounts =
                await _accountService.GetAccountsByUserIdAsync(
                    GetUserId(),
                    includeArchived);

            return Ok(accounts);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpGet("{id}")]
    public async Task<ActionResult> GetAccountDetail(int id)
    {
        try
        {
            var account =
                await _accountService.GetAccountByIdAsync(
                    id,
                    GetUserId());

            if (account == null)
            {
                return NotFound(
                    "Không tìm thấy tài khoản hoặc bạn không có quyền.");
            }

            return Ok(account);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPost]
    public async Task<ActionResult<Account>> PostAccount(
        CreateAccountRequest request)
    {
        try
        {
            var result =
                await _accountService.CreateAccountAsync(
                    request,
                    GetUserId());

            return Ok(result);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPut("{id}")]
    public async Task<ActionResult<Account>> PutAccount(
        int id,
        Account account)
    {
        try
        {
            await _accountService.UpdateAccountAsync(
                id,
                account,
                GetUserId());

            return NoContent();
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPatch("{id}/archive")]
    public async Task<IActionResult> ArchiveAccount(int id)
    {
        try
        {
            await _accountService.ArchiveAccountAsync(
                id,
                GetUserId());

            return NoContent();
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPatch("{id}/restore")]
    public async Task<IActionResult> RestoreAccount(int id)
    {
        try
        {
            await _accountService.RestoreAccountAsync(
                id,
                GetUserId());

            return NoContent();
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(ex.Message);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteAccount(int id)
    {
        try
        {
            await _accountService.DeleteAccountAsync(
                id,
                GetUserId());

            return NoContent();
        }
        catch (Exception ex)
        {
            return NotFound(ex.Message);
        }
    }
}