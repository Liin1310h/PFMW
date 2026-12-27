using ExpenseTrackerAPI.Application.DTOs;

namespace ExpenseTrackerAPI.Application.Interfaces.User;

public interface IStarterSetupService
{
    /// <summary>
    /// Tạo tài khoản "Tiền mặt" và bộ danh mục phổ biến cho người mới.
    /// Phần nào đã có thì giữ nguyên, nên gọi lại nhiều lần vẫn an toàn.
    /// </summary>
    Task SetupAsync(int userId, StarterSetupRequest request);
}
