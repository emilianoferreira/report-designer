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
exec dotnet ReportDesigner.Api.dll
