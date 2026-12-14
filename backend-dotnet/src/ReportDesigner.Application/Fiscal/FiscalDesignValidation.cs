using System.Text.Json;

namespace ReportDesigner.Application.Fiscal;

public sealed record FiscalDesignFinding(
    string RuleId, string Status, string Category, string Title, string Message,
    string? Source = null, string? Reference = null);

public sealed record FiscalDesignReport(
    string SchemaVersion, string Scope, string CatalogueVersion, string Status, FiscalDesignFinding[] Findings);

public static class FiscalDesignValidation
{
    private const string SchemaVersion = "1.0";
    private static readonly PaperCatalogue Paper = LoadCatalogue();

    public static FiscalDesignReport Evaluate(JsonElement profile, JsonElement page, JsonElement fiscal, JsonElement legacyIsCfe)
    {
        var applicability = Applicability(profile, fiscal, legacyIsCfe);
        var width = PositiveNumber(Property(page, "width"));
        var height = PositiveNumber(Property(page, "height"));
        var medium = String(Property(profile, "medium"));
        FiscalDesignFinding PaperFinding(string id, string title, string applicableMedium, bool fits, string limit)
        {
            var (status, message) = applicability switch
            {
                "not-applicable" => ("not-applicable", "El escenario indica que el documento no es un CFE."),
                _ when applicability is not null => ("pending", applicability),
                _ when medium is not ("sheet" or "roll") || width is null || height is null =>
                    ("pending", "Falta declarar el soporte o aportar dimensiones válidas."),
                _ when medium != applicableMedium => ("not-applicable", "El soporte declarado es otro."),
                _ => (fits ? "pass" : "fail", limit)
            };
            return new FiscalDesignFinding(id, status, "normative", title, message, Paper.Source, Paper.Reference);
        }

        var sheet = Paper.Sheet;
        var shortSide = Math.Min(width ?? 0, height ?? 0);
        var longSide = Math.Max(width ?? 0, height ?? 0);
        var notApplicable = applicability == "not-applicable";
        FiscalDesignFinding[] findings =
        [
            PaperFinding("PAP-01", "Dimensiones declaradas de hoja", "sheet",
                shortSide >= sheet.MinShortMm && longSide >= sheet.MinLongMm &&
                shortSide <= sheet.MaxShortMm && longSide <= sheet.MaxLongMm,
                $"Hoja entre {sheet.MinLongMm} × {sheet.MinShortMm} y {sheet.MaxLongMm} × {sheet.MaxShortMm} mm en ambas orientaciones."),
            PaperFinding("PAP-02", "Ancho declarado de rollo", "roll", width >= Paper.Roll.MinWidthMm,
                $"El rollo requiere un ancho mínimo de {Paper.Roll.MinWidthMm} mm."),
            Coverage(notApplicable, "COB-REP", "Representación final",
                "La presencia y los valores impresos, el sello QR, la adenda y la repetición por página requieren inspeccionar la representación."),
            Coverage(notApplicable, "COB-FIS", "Soporte e impresión física",
                "Los preimpresos, la legibilidad y las medidas físicas requieren evidencia del soporte y de la impresión.")
        ];
        var status = notApplicable ? "not-applicable" :
            findings.Any(finding => finding.Status == "fail") ? "violations" : "incomplete";
        return new FiscalDesignReport(SchemaVersion, "server-declared-design", Paper.CatalogueVersion, status, findings);
    }

    private static FiscalDesignFinding Coverage(bool notApplicable, string id, string title, string message) =>
        new(id, notApplicable ? "not-applicable" : "pending", "technical", title,
            notApplicable ? "El escenario indica que el documento no es un CFE." : message);

    // Only the facts used by the paper rules are resolved here. A profile is an expectation.
    private static string? Applicability(JsonElement profile, JsonElement fiscal, JsonElement legacyIsCfe)
    {
        var hasFiscal = fiscal.ValueKind != JsonValueKind.Undefined;
        if (hasFiscal && String(Property(fiscal, "schemaVersion")) != SchemaVersion)
            return "La versión de los datos fiscales no es compatible.";
        var current = Property(fiscal, "isCfe");
        var declaredType = Property(profile, "cfeType");
        var documentType = Property(fiscal, "cfeType");
        if (!IsFlag(current) || !IsFlag(legacyIsCfe) ||
            (!Missing(current) && !Missing(legacyIsCfe) && current.ValueKind != legacyIsCfe.ValueKind))
            return "Las fuentes tienen un indicador CFE inválido o contradictorio.";
        var flag = Missing(current) ? legacyIsCfe : current;
        if (flag.ValueKind == JsonValueKind.False)
            return Missing(declaredType) && Missing(documentType) ? "not-applicable" :
                "El indicador de no CFE contradice el tipo CFE aportado.";
        if (String(Property(profile, "schemaVersion")) != SchemaVersion ||
            String(Property(profile, "jurisdiction")) != "UY" || String(Property(profile, "output")) != "browser")
            return "Falta un perfil compatible de representación impresa uruguaya.";
        if (flag.ValueKind != JsonValueKind.True || !SupportedType(documentType, out var actual) ||
            !SupportedType(declaredType, out var expected))
            return "Falta un tipo CFE soportado en los datos del comprobante o en el perfil.";
        return actual == expected ? null : "El tipo CFE del comprobante difiere del perfil declarado.";
    }

    private static bool SupportedType(JsonElement value, out int code)
    {
        code = 0;
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out var number) ||
            number is not (101 or 102 or 103 or 111 or 112 or 113 or 181 or 182)) return false;
        code = (int)number;
        return true;
    }

    private static bool Missing(JsonElement value) => value.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null ||
        value.ValueKind == JsonValueKind.String && string.IsNullOrWhiteSpace(value.GetString());
    private static bool IsFlag(JsonElement value) => Missing(value) || value.ValueKind is JsonValueKind.True or JsonValueKind.False;
    private static string? String(JsonElement value) => value.ValueKind == JsonValueKind.String ? value.GetString() : null;
    private static double? PositiveNumber(JsonElement value) => value.ValueKind == JsonValueKind.Number &&
        value.TryGetDouble(out var number) && double.IsFinite(number) && number > 0 ? number : null;
    private static JsonElement Property(JsonElement value, string name) =>
        value.ValueKind == JsonValueKind.Object && value.TryGetProperty(name, out var property) ? property : default;

    private static PaperCatalogue LoadCatalogue()
    {
        using var stream = typeof(FiscalDesignValidation).Assembly.GetManifestResourceStream("fiscal-paper.json")!;
        return JsonSerializer.Deserialize<PaperCatalogue>(stream, JsonSerializerOptions.Web)!;
    }

    private sealed record PaperCatalogue(string CatalogueVersion, string Source, string Reference, SheetLimits Sheet, RollLimits Roll);
    private sealed record SheetLimits(int MinShortMm, int MinLongMm, int MaxShortMm, int MaxLongMm);
    private sealed record RollLimits(int MinWidthMm);
}
