using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using ReportDesigner.Application.Fiscal;

namespace ReportDesigner.Api.Fiscal;

[ApiController]
[Route("api/fiscal/validation")]
public sealed class FiscalValidationController : ControllerBase
{
    [HttpPost]
    [RequestSizeLimit(4096)]
    public IActionResult Validate([FromBody] ValidationRequest request)
    {
        if (request.SchemaVersion != "1.0" || request.Page.ValueKind != JsonValueKind.Object)
            return BadRequest(new { message = "Se requiere un contrato 1.0 y las dimensiones declaradas del molde." });

        var report = FiscalDesignValidation.Evaluate(request.Profile, request.Page, request.Fiscal, request.LegacyIsCfe);
        return new JsonResult(report, JsonSerializerOptions.Web);
    }

    public sealed record ValidationRequest(
        [property: JsonPropertyName("schemaVersion")] string? SchemaVersion,
        [property: JsonPropertyName("page")] JsonElement Page,
        [property: JsonPropertyName("profile")] JsonElement Profile,
        [property: JsonPropertyName("fiscal")] JsonElement Fiscal,
        [property: JsonPropertyName("legacyIsCfe")] JsonElement LegacyIsCfe);
}
