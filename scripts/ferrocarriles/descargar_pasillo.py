# Descarga de Overpass (maps.mail.ru) las vías de un pasillo alrededor de una polilínea, con caché en op/<clave>.json y reintentos. FUENTES §11 quater.
# Descarga (con caché y reintentos) las vías de un pasillo alrededor de una polilínea. Uso: op.py clave radio_m lat,lon lat,lon ... [hs]
import json,sys,subprocess,time,os
k,rad=sys.argv[1],sys.argv[2]; pts=[p for p in sys.argv[3:] if p!='hs']; hs='hs' in sys.argv
out=f'op/{k}.json'
if os.path.exists(out) and os.path.getsize(out)>200: sys.exit(0)
filt='[railway~"^(rail|narrow_gauge|disused|preserved)$"]'+('[highspeed=yes]' if hs else '')
q=f'[out:json][timeout:170];way{filt}(around:{rad},{",".join(pts)});out geom qt;'
for i in range(4):
    r=subprocess.run(['curl','-s','--max-time','200','--data-urlencode','data='+q,'https://maps.mail.ru/osm/tools/overpass/api/interpreter'],capture_output=True,text=True).stdout
    try:
        j=json.loads(r); json.dump(j,open(out,'w')); print(k,'ok',len(j['elements'])); break
    except Exception: print(k,'retry',i,r[:60].replace('\n',' ')); time.sleep(30)
