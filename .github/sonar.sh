#!/usr/bin/env bash
# Lance un SonarQube temporaire, analyse le code et échoue si le Quality Gate échoue.
set -euo pipefail
url=http://localhost:9000

docker run -d --name sonarqube -p 9000:9000 -e SONAR_ES_BOOTSTRAP_CHECKS_DISABLE=true sonarqube:community
for _ in $(seq 60); do
  curl -s "$url/api/system/status" | grep -q '"UP"' && break
  sleep 5
done

# Compte par défaut de ce serveur jetable : il disparaît avec la machine du pipeline.
token=$(curl -sf -u admin:admin -d name=ci "$url/api/user_tokens/generate" | jq -r .token)

# SonarQube lit les chemins de couverture depuis la racine du dépôt.
sed -i 's#^SF:#SF:backend/#' backend/lcov.info
sed -i 's#^SF:#SF:frontend/#' frontend/coverage/lcov.info

status=0
docker run --rm --network host --user "$(id -u):$(id -g)" -v "$PWD:/usr/src" \
  -e SONAR_HOST_URL="$url" -e SONAR_TOKEN="$token" -e SONAR_USER_HOME=/tmp/sonar \
  sonarsource/sonar-scanner-cli -Dsonar.working.directory=/tmp/scannerwork \
  -Dsonar.scm.disabled=true -Dsonar.qualitygate.wait=true || status=$?

keys=alert_status,bugs,vulnerabilities,security_hotspots,code_smells,coverage,duplicated_lines_density,sqale_index,ncloc
{
  echo '| Indicateur SonarQube | Valeur |'
  echo '|---|---|'
  curl -sf -u "$token:" "$url/api/measures/component?component=gestion-materiel&metricKeys=$keys" |
    jq -r '.component.measures[] | "| \(.metric) | \(.value) |"'
  echo; echo 'Problèmes restants :'
  curl -sf -u "$token:" "$url/api/issues/search?components=gestion-materiel&resolved=false" |
    jq -r '.issues[] | "- \(.component | sub("^gestion-materiel:"; "")):\(.line) \(.message) (\(.rule))"'
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
exit "$status"
