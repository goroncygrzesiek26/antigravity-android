#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UPSTREAM_DIST="${1:-$(cd "$SCRIPT_DIR/../../.." && pwd)/antigravity-add-model/dist}"
TARGET_DIR="$SCRIPT_DIR/dist"

if [ ! -f "$UPSTREAM_DIST/standaloneService.js" ]; then
  echo "ERROR: standaloneService.js not found in $UPSTREAM_DIST" >&2
  exit 1
fi

rm -rf "$TARGET_DIR"
mkdir -p "$TARGET_DIR/proxy/translators" "$TARGET_DIR/node_modules/electron-log"

# Core runtime files required by standaloneService.js + /_addon/ UI
FILES=(
  browserLauncher.js
  chatContext.js
  contextUsagePreload.js
  cryptoStore.js
  customPreload.js
  diagnostics.js
  generationProbe.js
  googleAccessErrors.js
  googleAccounts.js
  googleNativeClient.js
  googleOAuth.js
  googleOnboarding.js
  googlePoolPolicy.js
  modelActions.js
  modelDelegation.js
  modelIdentity.js
  modelManagement.js
  modelStore.js
  providers.js
  proxy.js
  schemaValidator.js
  standaloneService.js
  proxy/artifactMetadata.js
  proxy/circuitBreaker.js
  proxy/cloudCodeRouting.js
  proxy/customRequest.js
  proxy/googlePoolFailover.js
  proxy/listen.js
  proxy/loopbackSecurity.js
  proxy/modelCatalog.js
  proxy/modelUtils.js
  proxy/nativeSubagentResponse.js
  proxy/reasoningReplay.js
  proxy/registry.js
  proxy/requestOptions.js
  proxy/shared.js
  proxy/subagentModels.js
  proxy/subagentRouting.js
  proxy/translators/anthropic.js
  proxy/translators/google.js
  proxy/translators/images.js
  proxy/translators/openai.js
  proxy/translators/utils.js
)

for f in "${FILES[@]}"; do
  cp "$UPSTREAM_DIST/$f" "$TARGET_DIR/$f"
done

cp "$SCRIPT_DIR/android_entry.js" "$TARGET_DIR/android_entry.js"
cp "$SCRIPT_DIR/electron_log_shim.js" "$TARGET_DIR/node_modules/electron-log/index.js"
printf '{"name":"electron-log","version":"0.0.0","main":"index.js"}\n' > "$TARGET_DIR/node_modules/electron-log/package.json"

# Allow embedding /_addon/ inside Antigravity Android's loopback WebView iframe
sed -i "s/frame-ancestors 'none'/frame-ancestors 'self' https:\/\/127.0.0.1:* http:\/\/127.0.0.1:*/g" "$TARGET_DIR/standaloneService.js"

echo "[OK] Synced ${#FILES[@]} proxy files into $TARGET_DIR"
