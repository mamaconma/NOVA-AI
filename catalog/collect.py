"""Discovery only. No secrets, inference, model downloads, or paid requests."""
import csv,json,urllib.request,urllib.parse,datetime,pathlib,math
OUT=pathlib.Path("catalog-output");OUT.mkdir(exist_ok=True)
rows=[];errors=[];seen=set()
def get(url):
    req=urllib.request.Request(url,headers={"User-Agent":"NOVA-AI-catalog/1.0","Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=35) as r:
        raw=r.read(24_000_001)
        if len(raw)>24_000_000: raise ValueError("response too large")
        return json.loads(raw)
def num(x):
    try:
        if x is None or x=="": return None
        v=float(x)
        return v if math.isfinite(v) else None
    except (ValueError,TypeError): return None
def price(p):
    if not isinstance(p,dict):return "unknown"
    vals=[num(x) for x in p.values()]
    if any(x is not None and x>0 for x in vals):return "paid"
    if num(p.get("prompt"))!=0 or num(p.get("completion"))!=0 or not all(x==0 for x in vals):return "unknown"
    return "free_limited"
def add(provider,id,category,license="",url="",note="",context=""):
    k=(provider,id)
    if k in seen:return
    seen.add(k);rows.append(dict(provider=provider,model=id,category=category,license=license,url=url,note=note,context=context))
try:
    for m in get("https://openrouter.ai/api/v1/models").get("data",[]):
        id=m.get("id")
        if not isinstance(id,str):continue
        c=price(m.get("pricing"))
        add("OpenRouter",id,c,url="https://openrouter.ai/"+id,note="Provider catalog price; account quota and other terms apply. No inference tested.",context=m.get("context_length",""))
except Exception as e:errors.append("OpenRouter: "+str(e))
count=0
for lic in ["apache-2.0","mit","bsd-3-clause","bsd-2-clause"]:
    if count>=1500:break
    try:
        u="https://huggingface.co/api/models?"+urllib.parse.urlencode({"filter":"license:"+lic,"pipeline_tag":"text-generation","sort":"downloads","direction":"-1","limit":1000,"full":"true"})
        for m in get(u):
            id=m.get("id") or m.get("modelId")
            if not isinstance(id,str) or m.get("private") or m.get("gated") or "license:"+lic not in m.get("tags",[]):continue
            before=len(rows)
            add("Hugging Face",id,"self_host_candidate",lic,"https://huggingface.co/"+id,"License metadata only; review model card and actual license; compute not free.")
            count+=len(rows)-before
            if count>=1500:break
    except Exception as e:errors.append("Hugging Face "+lic+": "+str(e))
for p in json.loads(pathlib.Path("catalog/providers.json").read_text()):
    add("Directory",p["name"],p["category"],url=p["url"],note=p["note"])
counts={}
for r in rows:counts[r["category"]]=counts.get(r["category"],0)+1
summary={"collected_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"total":len(rows),"self_host_candidates":count,"counts":counts,"errors":errors}
(OUT/"summary.json").write_text(json.dumps(summary,indent=2,ensure_ascii=False))
(OUT/"sources.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2))
with (OUT/"sources.csv").open("w",encoding="utf-8-sig",newline="") as h:
    w=csv.DictWriter(h,fieldnames=["provider","model","category","license","url","note","context"]);w.writeheader()
    for row in rows:w.writerow({k:("'"+v if isinstance(v,str) and v.startswith(("=","+","-","@")) else v) for k,v in row.items()})
print(json.dumps(summary,ensure_ascii=False))
