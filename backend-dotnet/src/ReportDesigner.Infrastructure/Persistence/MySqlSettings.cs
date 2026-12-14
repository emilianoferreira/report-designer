using MySql.Data.MySqlClient;

namespace ReportDesigner.Infrastructure.Persistence;

public static class MySqlSettings
{
    public static string ValidatedConnection(string? value, string setting)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new InvalidOperationException($"Configure {setting} before starting.");
        MySqlConnectionStringBuilder mysql;
        try { mysql = new MySqlConnectionStringBuilder(value); }
        catch (Exception ex) when (ex is ArgumentException or FormatException or OverflowException)
        {
            throw new InvalidOperationException($"{setting} is invalid.");
        }
        if (string.IsNullOrWhiteSpace(mysql.Server) || string.IsNullOrWhiteSpace(mysql.Database)
            || string.IsNullOrWhiteSpace(mysql.UserID))
            throw new InvalidOperationException($"{setting} requires Server, Database and User ID.");
        if (mysql.SslMode is not (MySqlSslMode.VerifyCA or MySqlSslMode.VerifyFull))
            throw new InvalidOperationException("MySQL requires TLS with VerifyCA or VerifyFull.");
        return mysql.ConnectionString;
    }
}
