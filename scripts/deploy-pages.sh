#!/usr/bin/env bash
set -euo pipefail

commit_message="${1:-Update web}"
repo_root="$(git rev-parse --show-toplevel)"
web_dir="$repo_root/web"

if [[ ! -f "$web_dir/package.json" ]]; then
  echo "错误：没有在完整的 tiny-habit 仓库中找到 web/package.json。" >&2
  exit 1
fi

if ! git -C "$repo_root" remote get-url github-web >/dev/null 2>&1; then
  echo "错误：Git 远程 github-web 不存在。" >&2
  exit 1
fi

echo "[1/3] 检查生产构建"
(
  cd "$web_dir"
  GHPAGES=1 npm run build
)

echo "[2/3] 提交 web 目录"
git -C "$repo_root" add -- web

if git -C "$repo_root" diff --cached --quiet -- web; then
  echo "web 目录没有需要提交的改动。"
else
  git -C "$repo_root" commit -m "$commit_message" -- web
fi

echo "[3/3] 推送到 GitHub 并触发 Pages 部署"
git -C "$repo_root" subtree push --prefix=web github-web main

echo "推送完成：https://falcon9-9.github.io/tiny-habit/"
