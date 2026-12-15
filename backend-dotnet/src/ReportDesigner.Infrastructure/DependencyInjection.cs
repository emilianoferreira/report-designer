using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MySql.Data.MySqlClient;
using ReportDesigner.Infrastructure.Persistence;
using ReportDesigner.Application.Templates;
using ReportDesigner.Infrastructure.Templates;
using ReportDesigner.Application.Invoices;
using ReportDesigner.Infrastructure.Invoices;
using ReportDesigner.Infrastructure.Authentication;

namespace ReportDesigner.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var provider = configuration["Database:Provider"] ?? "MySql";
        if (provider != "MySql") throw new InvalidOperationException("Only MySql is supported.");

        var mysql = MySqlSettings.ValidatedConnection(configuration.GetConnectionString("MySql"), "ConnectionStrings:MySql");
        services.AddSingleton(new SessionDatabase(() => new MySqlConnection(mysql)));
        services.AddScoped<SessionStore>();
        var zone = configuration["InvoiceData:TimeZone"];
        if (string.IsNullOrWhiteSpace(zone)) throw new InvalidOperationException("Configure InvoiceData:TimeZone for invoice dates.");
        services.AddSingleton(TimeZoneInfo.FindSystemTimeZoneById(zone));
        services.AddDbContext<MySqlReportDesignerDbContext>(options => options.UseMySQL(mysql));
        services.AddScoped<ITemplateQueries, MySqlTemplateQueries>();
        services.AddScoped<ITemplateCommands, MySqlTemplateCommands>();
        services.AddScoped<MySqlInvoiceDataSource>();
        services.AddScoped<IInvoiceQueries, MySqlInvoiceQueries>();
        services.AddHealthChecks().AddCheck<MySqlHealthCheck>("mysql", tags: ["ready"]);
        return services;
    }
}
