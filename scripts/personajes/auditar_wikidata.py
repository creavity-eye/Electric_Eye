# Auditoría de años de personajes contra Wikidata (Special:EntityData, una petición por persona: el SPARQL y la API
# por lotes limitan a 1 petición/min). Uso: python3 scripts/personajes/auditar_wikidata.py public/data/personajes.json
# Deja cache/wikidata-personajes.json y lista los cargos cuyo inicio o fin no coincide con Wikidata (27-10-2026: 4,
# los 4 son fines que Wikidata no tiene, puestos en scripts/personajes/coherencia.mjs).
import json,subprocess,sys,time,os
d=json.load(open(sys.argv[1])); P=d['personas']
CACHE='cache/wikidata-personajes.json'; os.makedirs('cache', exist_ok=True)
out=json.load(open(CACHE)) if os.path.exists(CACHE) else {}
def yr(sn):
  try:
    v=sn['datavalue']['value']['time']; s=v[0]; n=int(v[1:v.index('-',1)]); return -n if s=='-' else n
  except Exception: return None
todo=[x['qid'] for x in P if x['qid'] not in out]; espera=5
while todo:
  q=todo[0]
  r=subprocess.run(['curl','-sS','-A',f"ElectricEyeAudit/1.0 ({os.environ.get('EE_CONTACTO', 'https://github.com/creavity-eye/Electric_Eye')})",f'https://www.wikidata.org/wiki/Special:EntityData/{q}.json'],capture_output=True,text=True)
  if not r.stdout.startswith('{"entities'):
    print('espera',espera,r.stdout[:60].replace('\n',' '),flush=True); time.sleep(espera); espera=min(espera*2,300); continue
  espera=5
  for k,e in json.loads(r.stdout)['entities'].items():
    c=e.get('claims',{}); st=[]
    for s in c.get('P39',[]):
      if s.get('rank')=='deprecated': continue
      qq=s.get('qualifiers',{}); pos=s['mainsnak'].get('datavalue',{}).get('value',{}).get('id')
      st.append((pos,yr(qq['P580'][0]) if 'P580' in qq else None,yr(qq['P582'][0]) if 'P582' in qq else None))
    out[q]={'b':[yr(s['mainsnak']) for s in c.get('P569',[])],'m':[yr(s['mainsnak']) for s in c.get('P570',[])],'st':st}
  todo=todo[1:]
  if len(todo)%50==0: json.dump(out,open(CACHE,'w')); print('quedan',len(todo),flush=True)
  time.sleep(0.3)
json.dump(out,open(CACHE,'w')); print('FIN',len(out))
W=out; dif=[]
for x in P:
  st=W[x['qid']]['st']
  for c in x['cargos']:
    m=[s for s in st if s[1]==c['desde']]
    if not m or not any(s[2]==c['hasta'] for s in m): dif.append((x['nombre'],c['cargo'],c['desde'],c['hasta'],sorted({(s[1],s[2]) for s in st},key=str)))
for r in dif: print('DISTINTO',r)
print(len(dif),'cargos distintos de Wikidata')
