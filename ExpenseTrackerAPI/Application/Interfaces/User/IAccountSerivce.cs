using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Domain.Entities;

namespace ExpenseTrackerAPI.Application.Interfaces.User;

public interface IAccountService
{
    Task<AccountsResponseDto> GetAccountsByUserIdAsync(int userId, bool includeArchived=false);

    Task<AccountDetailDto?> GetAccountByIdAsync(int id, int userId);

    Task<Account> CreateAccountAsync(
        CreateAccountRequest request,
        int userId);

    Task UpdateAccountAsync(
        int id,
        Account account,
        int userId);

    Task ArchiveAccountAsync(int id, int userId);

    Task RestoreAccountAsync(int id, int userId);

    Task DeleteAccountAsync(int id, int userId);
}