#!/usr/bin/env bash
# 02_r_java.sh - Generates R.java from Android resources using aapt.
set -euo pipefail

export ANDROID_DATA="${ANDROID_DATA:-/data}"

GEN_DIR="${1:-$BUILD_DIR/gen}"
MANIFEST="${2:-$APP_DIR/src/main/AndroidManifest.xml}"
RES_DIR="${3:-$APP_DIR/src/main/res}"
ANDROID_JAR="${4:-$TOOLS_DIR/android.jar}"
BUILD_RES_DIR="${5:-${BUILD_DIR:-}/res}"

PKG=$(sed -n -E 's/.*package="([^"]+)".*/\1/p' "$MANIFEST" | head -n 1)

RES_ARGS=()
if [ -n "${BUILD_RES_DIR:-}" ] && [ -d "$BUILD_RES_DIR" ]; then
    RES_ARGS+=(-S "$BUILD_RES_DIR")
fi
RES_ARGS+=(-S "$RES_DIR" --auto-add-overlay)

echo "[*] [02_r_java] Generating R.java..."
mkdir -p "$GEN_DIR"
run_aapt_r() {
    local extra_args=("$@")
    if aapt package -f -m -J "$GEN_DIR" -M "$MANIFEST" "${RES_ARGS[@]}" -I "$ANDROID_JAR" "${extra_args[@]}" 2>/dev/null; then
        return 0
    fi
    if command -v aapt2 >/dev/null 2>&1; then
        local flat_dir="$GEN_DIR/.aapt2_flat"
        rm -rf "$flat_dir" && mkdir -p "$flat_dir"
        local zip_args=()
        aapt2 compile --dir "$RES_DIR" -o "$flat_dir/app_res.zip"
        zip_args+=(-R "$flat_dir/app_res.zip")
        if [ -n "${BUILD_RES_DIR:-}" ] && [ -d "$BUILD_RES_DIR" ]; then
            aapt2 compile --dir "$BUILD_RES_DIR" -o "$flat_dir/build_res.zip"
            zip_args+=(-R "$flat_dir/build_res.zip")
        fi
        aapt2 link -I "$ANDROID_JAR" --manifest "$MANIFEST" "${zip_args[@]}" --auto-add-overlay --java "$GEN_DIR" -o "$flat_dir/dummy.apk" "${extra_args[@]}"
        rm -rf "$flat_dir"
        return 0
    fi
    return 1
}

run_aapt_r

# Ensure com.agy.R is always generated for internal source code referencing com.agy.R
# If the manifest package is already com.agy, the first call already generated com.agy.R.
if [ "$PKG" != "com.agy" ]; then
    echo "[*] [02_r_java] Generating fallback com.agy.R for package $PKG..."
    run_aapt_r --custom-package com.agy
fi

echo "[OK] [02_r_java] R.java generated in $GEN_DIR"
