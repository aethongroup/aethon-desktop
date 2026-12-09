import io

p = 'deploy.sh'
s = io.open(p, encoding='utf-8').read()

old_deploy = """echo "-- deploy to $BRANCH"
rm -rf .wrangler
CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-pages-token-aethon-pages-deploy-b80b35/password)" \\
CLOUDFLARE_ACCOUNT_ID=958e5017e0e74e6858938ea978382ae9 \\
npx --yes wrangler@3 pages deploy . --project-name=nur --branch="$BRANCH" --commit-dirty=true"""
new_deploy = """echo "-- deploy to $BRANCH"
rm -rf .wrangler
# keep the wrangler log: it carries this deploy's own immutable address, which is what
# the desktop manifest names so a package can be cut later against these exact bytes
DEPLOY_LOG="$(CLOUDFLARE_API_TOKEN="$(cat /home/sandbox/.vault/cloudflare-pages-token-aethon-pages-deploy-b80b35/password)" \\
CLOUDFLARE_ACCOUNT_ID=958e5017e0e74e6858938ea978382ae9 \\
npx --yes wrangler@3 pages deploy . --project-name=nur --branch="$BRANCH" --commit-dirty=true 2>&1)"
printf '%s\\n' "$DEPLOY_LOG" | tail -6
DEPLOY_URL="$(printf '%s\\n' "$DEPLOY_LOG" | grep -oE 'https://[a-z0-9]+\\.nur-bpc\\.pages\\.dev' | head -1)"
echo "deployment url: $DEPLOY_URL\""""
assert old_deploy in s, 'deploy block not found'
s = s.replace(old_deploy, new_deploy, 1)

old_man = """echo "-- desktop manifest"
python3 desktop_manifest.py . /tmp/nur-files.json
if curl -fsSL"""
new_man = """echo "-- desktop manifest"
python3 desktop_manifest.py . /tmp/nur-files.json
if [ -n "$DEPLOY_URL" ]; then
  python3 deploy_url.py /tmp/nur-files.json "$DEPLOY_URL"
else
  echo "!! no deployment url was parsed from the wrangler output"
fi
if curl -fsSL"""
assert old_man in s, 'manifest block not found'
s = s.replace(old_man, new_man, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('deploy.sh: manifest now names the deploy\'s own address')
