using System.Data.Common;

namespace ReportDesigner.Infrastructure.Authentication;

public sealed class SessionDatabase(Func<DbConnection> connect)
{
    public DbConnection CreateConnection() => connect();
    public string Now => "UTC_TIMESTAMP(6)";
    public string LoginCounterSql => """
        INSERT INTO auth_login_limits(key_hash,attempts,window_start) VALUES(@p0,1,UTC_TIMESTAMP(6))
        ON DUPLICATE KEY UPDATE
        attempts=CASE WHEN window_start<UTC_TIMESTAMP(6)-INTERVAL 15 MINUTE THEN 1 ELSE attempts+1 END,
        window_start=CASE WHEN window_start<UTC_TIMESTAMP(6)-INTERVAL 15 MINUTE THEN UTC_TIMESTAMP(6) ELSE window_start END
        """;

    public DbCommand Command(DbConnection connection, string sql, params object[] values)
    {
        var command = connection.CreateCommand(); command.CommandText = sql;
        for (var i = 0; i < values.Length; i++)
        {
            var parameter = command.CreateParameter(); parameter.ParameterName = "p" + i;
            parameter.Value = values[i] is Guid id ? id.ToString() : values[i];
            command.Parameters.Add(parameter);
        }
        return command;
    }

    public static Guid GuidAt(DbDataReader reader, int index) => reader.GetValue(index) is Guid id ? id : Guid.Parse(reader.GetString(index));
}
