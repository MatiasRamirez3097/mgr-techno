@echo off
rem Tarea programada: Claude investiga peso, medidas y codigos de productos y los sube al sitio (ver README.md)
cd /d "%~dp0..\.."
echo ==== %date% %time% >> "%~dp0product-data-review.log"
call claude -p --model sonnet --permission-mode dontAsk --strict-mcp-config --no-session-persistence ^
  --allowedTools "WebSearch" "WebFetch" "Bash(npx --no-install tsx tools/product-data-review/cli.ts *)" "Read(tools/product-data-review/**)" "Edit(tools/product-data-review/work/**)" ^
  < "%~dp0PROMPT.md" >> "%~dp0product-data-review.log" 2>&1
