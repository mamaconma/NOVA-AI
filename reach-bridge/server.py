"""Optional, private bridge for official Agent Reach CLI. Public web search only."""
import hmac, json, os, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
TOKEN = os.environ.get("REACH_TOKEN", "")
if len(TOKEN) < 32:
    raise SystemExit("Set REACH_TOKEN to a random secret of at least 32 characters")
LOCK = threading.Lock()
LAST = 0.0
class Handler(BaseHTTPRequestHandler):
    def send_json(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_POST(self):
        global LAST
        if self.path != "/search":
            return self.send_json(404, {"error":"not found"})
        if not hmac.compare_digest(self.headers.get("Authorization",""), "Bearer "+TOKEN):
            return self.send_json(401, {"error":"unauthorized"})
        try:
            n = int(self.headers.get("Content-Length","0"))
            if not 0 < n <= 4096:
                raise ValueError()
            q = json.loads(self.rfile.read(n)).get("query","")
            if not isinstance(q,str) or not 0 < len(q.strip()) <= 500 or q.strip().startswith("-"):
                raise ValueError()
        except Exception:
            return self.send_json(400, {"error":"invalid query"})
        if not LOCK.acquire(blocking=False):
            return self.send_json(429, {"error":"busy"})
        try:
            if time.monotonic()-LAST < 10:
                return self.send_json(429, {"error":"cooldown"})
            LAST = time.monotonic()
            # No shell, no arbitrary commands, no account login, no URL fetch.
            p = subprocess.run(["agent-reach","web","search",q.strip()], capture_output=True, text=True, timeout=35, check=False)
            if p.returncode != 0 or len(p.stdout)>500000:
                return self.send_json(502, {"error":"search unavailable"})
            data=json.loads(p.stdout)
            if data.get("ok") is not True:
                return self.send_json(502, {"error":"upstream unavailable"})
            result=data.get("result") or data
            items=result.get("items",[]) if isinstance(result,dict) else []
            if not items and isinstance(data.get("items"),list): items=data["items"]
            lines=[]
            for item in items[:8]:
                if not isinstance(item,dict):continue
                lines.append(str(item.get("title",""))[:300]+"\n"+str(item.get("url",""))[:500]+"\n"+str(item.get("text",""))[:900])
            return self.send_json(200,{"text":"\n\n".join(lines)[:8000] or "Không có kết quả có văn bản."})
        except (subprocess.TimeoutExpired, OSError, ValueError):
            return self.send_json(502, {"error":"search unavailable"})
        finally:
            LOCK.release()
    def log_message(self, *args):
        pass
ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("PORT","8788"))), Handler).serve_forever()
