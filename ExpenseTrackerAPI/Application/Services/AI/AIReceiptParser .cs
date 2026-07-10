using ExpenseTrackerAPI.Application.DTOs.AI;
using ExpenseTrackerAPI.Application.DTOs.Ocr;
using ExpenseTrackerAPI.Application.Interfaces.AI;

namespace ExpenseTrackerAPI.Application.Services.AI
{
    /// <summary>
    /// Gửi raw text lên AI, nhận về JSON đã parse sẵn
    /// </summary>
    public class AIReceiptParser : IAIReceiptParser
    {
        private readonly HttpClient _http;

        public AIReceiptParser(HttpClient http)
        {
            _http = http;
        }

        /// <summary>
        /// Hàm gửi raw text lên AI
        /// </summary>
        /// <param name="rawText"></param>
        /// <returns></returns>
        public async Task<ParsedReceiptDto?> ParseAsync(string rawText)
        {
            // Tạo prompt
            var prompt = BuildPrompt(rawText);

            // Tạo request body
            var request = new
            {
                model = "gpt-5.4-mini",
                messages = new[]
                {
                new { role = "user", content = prompt }
            },
                temperature = 0
            };

            // Gửi request và nhận về response
            var response = await _http.PostAsJsonAsync(
                "v1/chat/completions",
                request
            );

            // Đọc response content
            var json = await response.Content.ReadAsStringAsync();
            Console.WriteLine($">>>>> PHẢN HỒI THỰC TẾ TỪ OPENAI: {json}");
            // parse response → ParsedReceiptDto
            return ParseJson(json);
        }

        /// <summary>
        /// Build response json=> Dto
        /// </summary>
        /// <param name="json"></param>
        /// <returns></returns>
        private ParsedReceiptDto? ParseJson(string json)
        {
            try
            {
                var options = new System.Text.Json.JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                };
                // Map JSON => object
                var openAiResponse = System.Text.Json.JsonSerializer.Deserialize<OpenAIResponse>(json,options);
                // Lấy nội dung
                var content = openAiResponse?
                    .Choices?
                    .FirstOrDefault()?
                    .Message?
                    .Content;

                if (string.IsNullOrWhiteSpace(content))
                {
                    Console.WriteLine("LỖI: Content lấy từ OpenAI bị rỗng. Có thể mapping OpenAIResponse bị sai.");
                    return null;
                }
                content = content.Replace("```json", "").Replace("```", "").Trim();

                // parse JSON do AI trả về
                var aiData = System.Text.Json.JsonSerializer.Deserialize<AIReceiptDto>(content,options);

                if (aiData == null) 
                {
                    Console.WriteLine("LỖI: Parse DTO nghiệp vụ thất bại.");
                    return null;
                }

                return new ParsedReceiptDto
                {
                    Merchant = aiData.merchant,
                    TransactionDate = ParseDate(aiData.date),
                    TotalAmount = aiData.total,
                    VatAmount = aiData.vat,
                    Items = aiData.items?.Select(x => new ParsedReceiptItemDto
                    {
                        Name = x.name,
                        Amount = x.amount
                    }).ToList() ?? new(),
                    Success = true,
                    Currency = "VND",
                    ParseConfidence = 0.85 // AI mặc định cao hơn rule
                };
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Parse JSON Error: {ex.Message}");
                return null;
            }
        }
        private DateTime? ParseDate(string? date)
        {
            if (DateTime.TryParse(date, out var result))
                return result;

            return null;
        }

        /// <summary>
        /// Hàm xây prompt gửi lên AI
        /// </summary>
        /// <param name="rawText"></param>
        /// <returns></returns>
        private string BuildPrompt(string rawText)
        {
            return $@"You are an AI that extracts structured data from Vietnamese receipts.

                    Return ONLY valid JSON.

                    Schema:
                    {{
                      ""merchant"": string | null,
                      ""date"": string | null,
                      ""total"": number | null,
                      ""vat"": number | null,
                      ""items"": [{{ ""name"": string, ""amount"": number }}]
                    }}

                    Receipt:
                    {rawText}";
        }
    }

}
