
# Agent Reach bridge (optional)
Source: https://github.com/Panniantong/Agent-Reach and its docs/install.md. Requires separate Linux/macOS host with Python 3.10+, uv and official Agent Reach CLI. Cloudflare Worker / Pages cannot run this CLI. Use a dedicated non-admin OS account and clean browser profile; do not import personal browser sessions. Do not enable login or private channels. Read official installation instructions before installing.
```sh
uv tool install https://github.com/Panniantong/Agent-Reach/releases/latest/download/agent-reach.zip
agent-reach setup
agent-reach channels
agent-reach web search "test"
```
Verify the public web search command and JSON output on the installed version. Set REACH_TOKEN (random >=32 chars) in your host environment, run python3 server.py. Expose ONLY /search via an authenticated HTTPS reverse proxy on your own host. Do not expose the local HTTP server directly. Add Worker runtime Text REACH_URL=https://YOUR-BRIDGE/search and Secret REACH_TOKEN. Enable ◎ in NOVA to request public web search. Bridge is read-only and has fixed CLI arguments, timeout and cooldown. It is not deployed or tested against a live Agent Reach instance.
