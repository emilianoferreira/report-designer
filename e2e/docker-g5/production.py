"""Check only the rendered production model with inert, synthetic inputs."""
import json
import os
import subprocess

env = {key: os.environ[key] for key in ("PATH", "HOME")}
env.update(RELEASE_TAG="offline", PUBLIC_HOST="reports.invalid", SECRETS_DIR="/nonexistent",
           TLS_CERT_FILE="/nonexistent/chain", TLS_KEY_FILE="/nonexistent/key")
for index, name in enumerate(("WEB", "DOTNET", "GATEWAY"), 1):
    env[name + "_IMAGE"] = f"example.invalid/{name.lower()}@sha256:{index:064d}"

model = json.loads(subprocess.check_output([
    "docker", "compose", "--env-file", "/dev/null", "-p", "g5-offline",
    "-f", "deployment/compose.yaml", "-f", "deployment/production.compose.yaml",
    "config", "--format", "json"
], env=env))
services = model["services"]
assert set(services) == {"web", "api-dotnet", "gateway"}
assert not model.get("volumes")
assert set(model["secrets"]) == {"mysql_ca", "dotnet_connection", "https_certificate", "https_private_key"}
for name, service in services.items():
    assert "build" not in service and "@sha256:" in service["image"]
    assert service["read_only"] and service["healthcheck"]
    assert bool(service.get("ports")) == (name == "gateway")
    assert ("data" in service["networks"]) == (name == "api-dotnet")
assert not model["networks"]["data"].get("internal")
api = services["api-dotnet"]["environment"]
assert api["Auth__SecureCookie"] == "true" and api["Database__Provider"] == "MySql"
assert api["LabelPrinting__Provider"] == "Disabled"
edge = services["gateway"]
assert edge["environment"]["MAINTENANCE_MODE"] == "1"
assert edge["environment"]["HTTPS_PORT"] == "443"
assert {port["published"] for port in edge["ports"]} == {"80", "443"}
print("PASS offline production composition")
