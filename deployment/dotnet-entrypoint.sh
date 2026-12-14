#!/bin/sh
set -eu
case "${Database__Provider:-MySql}" in
    MySql)
        test -s /run/secrets/mysql-ca.pem
        ConnectionStrings__MySql=$(cat /run/secrets/ConnectionStrings__MySql)
        test -n "$ConnectionStrings__MySql"
        export ConnectionStrings__MySql
        ;;
    Postgres)
        ConnectionStrings__Postgres=$(cat /run/secrets/ConnectionStrings__Postgres)
        test -n "$ConnectionStrings__Postgres"
        export ConnectionStrings__Postgres
        ;;
    *) exit 64 ;;
esac
if [ "${FiscalAdvice__Enabled:-false}" = true ]; then
    FiscalAdvice__OpenAI__ApiKey=$(cat /run/secrets/fiscal_advice_key)
    test -n "$FiscalAdvice__OpenAI__ApiKey"
    export FiscalAdvice__OpenAI__ApiKey
    cat /etc/ssl/certs/ca-certificates.crt /run/secrets/mysql-ca.pem > /tmp/api-ca.pem
    export SSL_CERT_FILE=/tmp/api-ca.pem
fi
exec dotnet ReportDesigner.Api.dll
